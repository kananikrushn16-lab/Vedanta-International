import crypto from 'node:crypto';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { createBackup } from './backupService.js';
import { exportPublishedIntegrationBundle } from './bundleExporter.js';
import {
  computeObjectDiff,
  getPageDisplayName,
  recordChangeHistory,
  recordPageChanges,
  recordSiteConfigChange,
} from './changeHistory.js';
import {
  renderWebsitePage,
  renderCategoryCataloguePage,
  renderProductCatalogueDetailPage,
} from './previewRenderer.js';
import { sanitizeRichHtml, slugify } from './security.js';
import { normalizeSocialMediaConfig, validateSocialMediaConfig } from './socialConfig.js';
import { compareProductsAlphabetically, syncAlphabeticalProductOrders } from './catalogRenderer.js';

const IN_FLIGHT_PUBLISH_IDS = new Set();

function safeJsonParse(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function getTzOffsetMinutes(timeZone, refDate = new Date()) {
  if (!timeZone || timeZone === 'Asia/Kolkata' || timeZone === 'Asia/Calcutta') return 330;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(refDate);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    const m = tzPart.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/i);
    if (!m) return 330;
    const sign = m[1] === '-' ? -1 : 1;
    return sign * (Number(m[2] || 0) * 60 + Number(m[3] || 0));
  } catch {
    return 330;
  }
}

export function parseScheduleTimestamp({ date, time, scheduledAtIso, timezone = 'Asia/Kolkata' }) {
  const tz = String(timezone || 'Asia/Kolkata').trim() || 'Asia/Kolkata';

  if (scheduledAtIso) {
    const d = new Date(scheduledAtIso);
    if (Number.isNaN(d.getTime())) throw new Error('Invalid scheduled date/time.');
    return { iso: d.toISOString(), timezone: tz };
  }

  const dateStr = String(date || '').trim();
  const timeStr = String(time || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error('Please choose a valid publication date (YYYY-MM-DD).');
  }
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(timeStr)) {
    throw new Error('Please choose a valid publication time (HH:MM).');
  }

  const [y, mo, day] = dateStr.split('-').map(Number);
  const [h, mi, sec = 0] = timeStr.split(':').map(Number);
  const approxUtc = new Date(Date.UTC(y, mo - 1, day, h, mi, sec));
  const offsetMinutes = getTzOffsetMinutes(tz, approxUtc);
  const utcMs = Date.UTC(y, mo - 1, day, h, mi, sec) - offsetMinutes * 60 * 1000;
  const finalDate = new Date(utcMs);
  if (Number.isNaN(finalDate.getTime())) throw new Error('Invalid date/time combination.');
  return { iso: finalDate.toISOString(), timezone: tz };
}

export function getLiveSnapshotForTarget(db, targetType, targetId, payload = {}) {
  if (targetType === 'page') {
    const row = db.prepare('SELECT * FROM pages WHERE slug = ?').get(targetId);
    if (!row) return null;
    return {
      slug: row.slug,
      title: row.title,
      sections: safeJsonParse(row.published_sections || row.draft_sections, []),
      seo: safeJsonParse(row.published_seo || row.draft_seo, {}),
      meta: {
        title: row.title,
        description: row.description || '',
        showInNav: Boolean(row.show_in_nav),
        showInFooter: Boolean(row.show_in_footer),
        isPublished: Boolean(row.is_published),
      },
    };
  }

  if (targetType === 'site_configs') {
    const keys = Object.keys(payload?.configs || {});
    const targetKeys = keys.length > 0 ? keys : [targetId];
    const configs = {};
    for (const k of targetKeys) {
      const row = db.prepare('SELECT published_value, draft_value FROM site_configs WHERE key = ?').get(k);
      if (row) configs[k] = safeJsonParse(row.published_value || row.draft_value, {});
    }
    return { configs };
  }

  if (targetType === 'product') {
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(targetId);
    if (!row) return null;
    return { product: safeJsonParse(row.published_data || row.draft_data, {}) };
  }

  if (targetType === 'product_order') {
    const catRow = db.prepare('SELECT slug, name FROM product_categories WHERE slug = ?').get(targetId);
    const rows = db.prepare('SELECT id, slug, draft_data, published_data, sort_order, published_sort_order FROM products WHERE category = ? ORDER BY COALESCE(published_sort_order, sort_order) ASC, id ASC').all(targetId);
    const items = rows.map((r, i) => {
      const d = safeJsonParse(r.published_data || r.draft_data, {});
      return { id: r.id, slug: r.slug, name: d.name || r.id, position: i + 1 };
    });
    return {
      category: targetId,
      categoryName: catRow?.name || targetId,
      orderedIds: items.map((x) => x.id),
      items,
    };
  }

  if (targetType === 'category') {
    const row = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(targetId);
    if (!row) return null;
    const base = safeJsonParse(row.published_data || row.draft_data, {});
    return {
      category: {
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description || '',
        intro: row.intro || '',
        image: row.image || '',
        bannerImage: row.banner_image || '',
        imageAlt: row.image_alt || '',
        isVisible: Boolean(row.is_visible),
        seo: safeJsonParse(row.seo_json, {}),
        ...base,
      },
    };
  }

  if (targetType === 'blog') {
    const row = db.prepare('SELECT * FROM blogs WHERE id = ?').get(targetId);
    if (!row) return null;
    return { blog: safeJsonParse(row.published_data || row.draft_data, {}) };
  }

  if (targetType === 'media') {
    const row = db.prepare('SELECT id, original_name, alt_text, title, seo_filename, description FROM media_files WHERE id = ?').get(targetId);
    if (!row) return null;
    return {
      media: {
        id: row.id,
        original_name: row.original_name,
        alt_text: row.alt_text || '',
        title: row.title || '',
        seo_filename: row.seo_filename || '',
        description: row.description || '',
      },
    };
  }

  return {};
}

export function computeQueueDiffs(targetType, prevSnapshot, nextPayload, sectionId = '') {
  const prev = prevSnapshot || {};
  const next = nextPayload || {};

  if (targetType === 'page') {
    const diffs = [];
    const prevSections = Array.isArray(prev.sections) ? prev.sections : [];
    const nextSections = Array.isArray(next.sections) ? next.sections : [];
    const prevMap = new Map(prevSections.map((s) => [s.id, s]));
    const nextMap = new Map(nextSections.map((s) => [s.id, s]));

    const ids = new Set([
      ...(sectionId ? [sectionId] : []),
      ...nextSections.map((s) => s.id),
      ...prevSections.map((s) => s.id),
    ]);

    for (const id of ids) {
      const pSec = prevMap.get(id);
      const nSec = nextMap.get(id);
      const secLabel = (nSec || pSec)?.name || id;
      if (!pSec && nSec) {
        diffs.push({ field: `section:${id}`, sectionName: secLabel, changeType: 'added', before: null, after: nSec });
      } else if (pSec && !nSec) {
        diffs.push({ field: `section:${id}`, sectionName: secLabel, changeType: 'removed', before: pSec, after: null });
      } else if (pSec && nSec && JSON.stringify(pSec) !== JSON.stringify(nSec)) {
        for (const d of computeObjectDiff(pSec, nSec, `sections.${secLabel}`, [], { sectionId: id, sectionName: secLabel })) {
          diffs.push({ ...d, sectionName: secLabel });
        }
      }
    }

    if (next.seo && JSON.stringify(prev.seo || {}) !== JSON.stringify(next.seo || {})) {
      diffs.push(...computeObjectDiff(prev.seo || {}, next.seo || {}, 'seo'));
    }
    if (next.meta && JSON.stringify(prev.meta || {}) !== JSON.stringify(next.meta || {})) {
      diffs.push(...computeObjectDiff(prev.meta || {}, next.meta || {}, 'pageSettings'));
    }
    return diffs.slice(0, 120);
  }

  if (targetType === 'site_configs') {
    const prevCfgs = prev.configs || {};
    const nextCfgs = next.configs || {};
    const diffs = [];
    for (const key of new Set([...Object.keys(prevCfgs), ...Object.keys(nextCfgs)])) {
      if (key === 'social_media_config') {
        const pNorm = normalizeSocialMediaConfig(prevCfgs[key] || { accounts: [] });
        const nNorm = normalizeSocialMediaConfig(nextCfgs[key] || { accounts: [] });
        if (JSON.stringify(pNorm) !== JSON.stringify(nNorm)) {
          diffs.push(...computeObjectDiff(pNorm, nNorm, 'social_media'));
        }
      } else {
        diffs.push(...computeObjectDiff(prevCfgs[key] || {}, nextCfgs[key] || {}, key));
      }
    }
    return diffs.slice(0, 120);
  }

  if (targetType === 'product') return computeObjectDiff(prev.product || {}, next.product || {}, 'product').slice(0, 120);
  if (targetType === 'product_order') {
    const prevItems = Array.isArray(prev.items) ? prev.items : [];
    const nextItems = Array.isArray(next.items) ? next.items : [];
    const prevPos = new Map(prevItems.map((it, i) => [it.id, it.position || i + 1]));
    const diffs = [];
    nextItems.forEach((it, idx) => {
      const nextP = it.position || idx + 1;
      const oldP = prevPos.get(it.id);
      if (oldP !== nextP) {
        diffs.push({
          field: `position.${it.id}`,
          sectionName: `${next.categoryName || next.category || ''} Display Order`.trim(),
          elementName: it.name || it.id,
          fieldName: 'Display Position',
          label: `${it.name || it.id} — Display Position`,
          type: 'modified',
          previous: oldP ? `Position #${oldP}` : 'Unranked',
          current: `Position #${nextP}`,
        });
      }
    });
    return diffs.slice(0, 120);
  }
  if (targetType === 'category') return computeObjectDiff(prev.category || {}, next.category || {}, 'category').slice(0, 120);
  if (targetType === 'blog') return computeObjectDiff(prev.blog || {}, next.blog || {}, 'blog').slice(0, 120);
  if (targetType === 'media') return computeObjectDiff(prev.media || {}, next.media || {}, 'media').slice(0, 80);

  return computeObjectDiff(prev, next).slice(0, 100);
}

function validateQueuePayload(targetType, payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Update payload must be an object.');
  }
  if (targetType === 'site_configs' && payload.configs?.social_media_config) {
    const check = validateSocialMediaConfig(payload.configs.social_media_config);
    if (!check.valid) {
      const msg = Object.values(check.itemErrors || {})[0] || 'Invalid social media settings.';
      throw new Error(msg);
    }
    payload.configs.social_media_config = check.normalized;
  }
}

function syncDraftToEntityTables(db, { targetType, targetId, payload, now }) {
  if (targetType === 'page') {
    const existing = db.prepare('SELECT id, draft_sections, draft_seo FROM pages WHERE slug = ?').get(targetId);
    if (existing) {
      const nextSections = payload.sections !== undefined ? payload.sections : safeJsonParse(existing.draft_sections, []);
      const nextSeo = payload.seo !== undefined ? payload.seo : safeJsonParse(existing.draft_seo, {});
      db.prepare(`
        UPDATE pages SET draft_sections = ?, draft_seo = ?, has_unpublished_changes = 1, updated_at = ? WHERE slug = ?
      `).run(JSON.stringify(nextSections), JSON.stringify(nextSeo), now, targetId);
    }
  } else if (targetType === 'site_configs') {
    const stmt = db.prepare(`
      UPDATE site_configs SET draft_value = ?, has_unpublished_changes = 1, updated_at = ? WHERE key = ?
    `);
    for (const [k, v] of Object.entries(payload?.configs || {})) {
      stmt.run(JSON.stringify(v), now, k);
    }
  } else if (targetType === 'product' && payload?.product) {
    const row = db.prepare('SELECT id FROM products WHERE id = ?').get(targetId);
    if (row) {
      db.prepare('UPDATE products SET draft_data = ?, has_unpublished_changes = 1, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(payload.product), now, row.id);
      syncAlphabeticalProductOrders(db);
    }
  } else if (targetType === 'product_order' && Array.isArray(payload?.orderedIds)) {
    const rows = db.prepare('SELECT id, draft_data FROM products WHERE category = ?').all(targetId);
    const map = new Map(rows.map((r) => [r.id, r]));
    const stmt = db.prepare('UPDATE products SET published_sort_order = COALESCE(published_sort_order, sort_order), sort_order = ?, draft_data = ?, has_unpublished_changes = 1, updated_at = ? WHERE id = ? AND category = ?');
    payload.orderedIds.forEach((pid, idx) => {
      const r = map.get(pid);
      if (!r) return;
      const pos = idx + 1;
      const dd = safeJsonParse(r.draft_data, {});
      dd.sortOrder = pos;
      stmt.run(pos, JSON.stringify(dd), now, pid, targetId);
    });
  } else if (targetType === 'category' && payload?.category) {
    const row = db.prepare('SELECT id FROM product_categories WHERE id = ?').get(targetId);
    if (row) {
      const c = payload.category;
      db.prepare(`
        UPDATE product_categories
        SET draft_data = ?, image = ?, banner_image = ?, intro = ?, image_alt = ?, seo_json = ?,
            has_unpublished_changes = 1, updated_at = ?
        WHERE id = ?
      `).run(JSON.stringify(c), c.image || '', c.bannerImage || '', c.intro || '', c.imageAlt || '', JSON.stringify(c.seo || {}), now, row.id);
    }
  } else if (targetType === 'blog' && payload?.blog) {
    const row = db.prepare('SELECT id FROM blogs WHERE id = ?').get(targetId);
    if (row) {
      db.prepare('UPDATE blogs SET draft_data = ?, has_unpublished_changes = 1, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(payload.blog), now, row.id);
    }
  }
}

function resolveDefaultPreviewSlug(targetType, targetId, previewSlug) {
  if (previewSlug) return previewSlug;
  if (targetType === 'page') return targetId;
  if (targetType === 'blog') return 'blog';
  if (targetType === 'product' || targetType === 'category') return 'products';
  return 'home';
}

function formatQueueRow(row, includeHeavy = false) {
  const diffs = safeJsonParse(row.diff_json, []);
  return {
    id: row.id,
    title: row.title,
    targetType: row.target_type,
    targetId: row.target_id,
    pageSlug: row.page_slug,
    pageName: row.page_name,
    sectionId: row.section_id,
    sectionName: row.section_name,
    category: row.category,
    status: row.status,
    origin: row.origin,
    previewSlug: row.preview_slug || row.page_slug || 'home',
    scheduledAt: row.scheduled_at,
    timezone: row.timezone || 'Asia/Kolkata',
    submittedBy: row.submitted_by,
    submittedAt: row.submitted_at,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    rejectReason: row.reject_reason,
    failureError: row.failure_error,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    diffCount: Array.isArray(diffs) ? diffs.length : 0,
    ...(includeHeavy ? { payload: safeJsonParse(row.payload_json, {}) } : {}),
  };
}

export function getQueueCounts(db) {
  const rows = db.prepare(`
    SELECT category, status, COUNT(*) as count
    FROM publishing_queue
    GROUP BY category, status
  `).all();

  let approvalActiveCount = 0;
  let pendingApprovalCount = 0;
  let scheduledCount = 0;
  let failedCount = 0;
  let draftCount = 0;
  let publishedCount = 0;
  let rejectedCount = 0;

  for (const r of rows) {
    const c = Number(r.count || 0);
    if (r.status === 'draft' && r.category === 'draft') draftCount += c;
    if (r.status === 'pending_approval') {
      pendingApprovalCount += c;
      approvalActiveCount += c;
    }
    if (r.status === 'scheduled') {
      scheduledCount += c;
      approvalActiveCount += c;
    }
    if (r.status === 'failed') {
      failedCount += c;
      approvalActiveCount += c;
    }
    if (r.status === 'published') publishedCount += c;
    if (r.status === 'rejected') rejectedCount += c;
  }

  return {
    approvalActiveCount,
    pendingApprovalCount,
    scheduledCount,
    failedCount,
    draftCount,
    publishedCount,
    rejectedCount,
  };
}

export function listQueueItems(db, { category = 'approval', statusFilter = 'active', q = '', page = 'all' } = {}) {
  let rows;
  if (category === 'draft') {
    rows = db.prepare(`
      SELECT * FROM publishing_queue
      WHERE category = 'draft' AND status = 'draft'
      ORDER BY updated_at DESC
    `).all();
  } else {
    // Category A: Approval
    if (statusFilter === 'pending_approval' || statusFilter === 'scheduled' || statusFilter === 'published' || statusFilter === 'rejected' || statusFilter === 'failed') {
      rows = db.prepare(`
        SELECT * FROM publishing_queue
        WHERE category = 'approval' AND status = ?
        ORDER BY CASE WHEN status = 'scheduled' THEN COALESCE(scheduled_at, updated_at) ELSE updated_at END DESC
      `).all(statusFilter);
    } else if (statusFilter === 'all') {
      rows = db.prepare(`
        SELECT * FROM publishing_queue
        WHERE category = 'approval' AND status != 'draft'
        ORDER BY updated_at DESC LIMIT 200
      `).all();
    } else {
      // Default active view in Approval shows Pending Approval, Scheduled, and Failed (keeps Approval operational)
      rows = db.prepare(`
        SELECT * FROM publishing_queue
        WHERE category = 'approval' AND status IN ('pending_approval', 'scheduled', 'failed')
        ORDER BY
          CASE status WHEN 'failed' THEN 0 WHEN 'pending_approval' THEN 1 WHEN 'scheduled' THEN 2 ELSE 3 END ASC,
          COALESCE(scheduled_at, submitted_at, updated_at) DESC
      `).all();
    }
  }

  let list = rows.map((r) => formatQueueRow(r, false));
  const query = String(q || '').trim().toLowerCase();
  if (query) {
    list = list.filter((it) =>
      `${it.title} ${it.pageName} ${it.sectionName} ${it.submittedBy} ${it.createdBy}`.toLowerCase().includes(query)
    );
  }
  const pg = String(page || '').trim().toLowerCase();
  if (pg && pg !== 'all') {
    list = list.filter((it) => it.pageSlug.toLowerCase() === pg || it.pageName.toLowerCase().includes(pg));
  }
  return list;
}

export function getQueueItemById(db, id) {
  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) return null;
  const payload = safeJsonParse(row.payload_json, {});
  const liveSnap = row.status === 'published'
    ? safeJsonParse(row.previous_snapshot_json, {})
    : (getLiveSnapshotForTarget(db, row.target_type, row.target_id, payload) || safeJsonParse(row.previous_snapshot_json, {}));
  const diffs = row.status === 'published'
    ? safeJsonParse(row.diff_json, [])
    : computeQueueDiffs(row.target_type, liveSnap, payload, row.section_id);

  return {
    ...formatQueueRow(row, true),
    previousSnapshot: liveSnap,
    payload,
    diffs,
  };
}

function recordDetailedQueueHistory(db, {
  queueId = '',
  targetType,
  targetId,
  pageSlug = '',
  pageName = '',
  sectionId = '',
  sectionName = '',
  title = '',
  action,
  status,
  prevSnapshot = {},
  nextPayload = {},
  diffs = [],
  adminUser = 'admin',
  approvedBy = '',
  approvedAt = null,
  publishedAt = null,
  isLive = false,
  isFinalApproved = false,
  summaryOverride = '',
}) {
  const resolvedPageSlug = pageSlug || (targetType === 'page' ? targetId : '');
  const resolvedPageName = getPageDisplayName(resolvedPageSlug, pageName || targetType);

  if (
    targetType === 'page' &&
    Array.isArray(prevSnapshot?.sections) &&
    Array.isArray(nextPayload?.sections)
  ) {
    const ids = recordPageChanges(db, {
      pageRow: { slug: targetId, title: resolvedPageName },
      prevSections: prevSnapshot.sections,
      nextSections: nextPayload.sections,
      prevSeo: prevSnapshot.seo || {},
      nextSeo: nextPayload.seo !== undefined ? nextPayload.seo : (prevSnapshot.seo || {}),
      action,
      status,
      adminUser,
      approvedBy,
      approvedAt,
      publishedAt,
      queueId,
      isLive,
      isFinalApproved,
    });
    if (ids.length > 0) return ids;
  }

  if (targetType === 'site_configs' && nextPayload?.configs && typeof nextPayload.configs === 'object') {
    const ids = [];
    for (const [k, nextVal] of Object.entries(nextPayload.configs)) {
      const prevVal = prevSnapshot?.configs?.[k] ?? {};
      const chId = recordSiteConfigChange(db, {
        key: k,
        pageName: k === 'footer_config' ? 'Footer' : (resolvedPageName || 'Global Settings'),
        sectionName: sectionName || k,
        prevVal,
        nextVal,
        action,
        status,
        adminUser,
        approvedBy,
        approvedAt,
        publishedAt,
        queueId,
        isLive,
        isFinalApproved,
        customSummary: summaryOverride,
      });
      if (chId) ids.push(chId);
    }
    if (ids.length > 0) return ids;
  }

  return [
    recordChangeHistory(db, {
      entityType: targetType,
      entityId: String(targetId),
      pageSlug: resolvedPageSlug,
      pageName: resolvedPageName,
      sectionId: String(sectionId || ''),
      sectionName: sectionName || title || targetType,
      changeSummary: summaryOverride || `${action}: "${title}"`,
      action,
      status,
      previousValue: prevSnapshot,
      newValue: nextPayload,
      diff: diffs,
      adminUser,
      approvedBy,
      approvedAt,
      publishedAt,
      queueId,
      isLive,
      isFinalApproved,
    }),
  ];
}

export function createOrUpdateQueueEntry(db, {
  updateId = '',
  title,
  targetType,
  targetId,
  pageSlug = '',
  pageName,
  sectionId = '',
  sectionName,
  previewSlug = '',
  payload,
  intent = 'submit',
  adminUser = 'admin',
  ipAddress = '',
}) {
  if (!targetType || !targetId) throw new Error('targetType and targetId are required.');
  const isDraftIntent = intent === 'draft';
  const nextCategory = isDraftIntent ? 'draft' : 'approval';
  const nextStatus = isDraftIntent ? 'draft' : 'pending_approval';

  const cleanPayload = JSON.parse(JSON.stringify(payload || {}));
  validateQueuePayload(targetType, cleanPayload);

  const now = new Date().toISOString();
  const prevSnapshot = getLiveSnapshotForTarget(db, targetType, targetId, cleanPayload) || {};
  const diffs = computeQueueDiffs(targetType, prevSnapshot, cleanPayload, sectionId);

  const resolvedPageSlug = pageSlug || (targetType === 'page' ? targetId : '');
  const resolvedPageName = pageName || getPageDisplayName(resolvedPageSlug || targetType, targetType);
  const resolvedSectionName = sectionName || 'Website Content';
  const resolvedTitle = String(title || '').trim() || `${resolvedPageName} — ${resolvedSectionName}`;
  const resolvedPreviewSlug = resolveDefaultPreviewSlug(targetType, targetId, previewSlug);

  let existing = updateId
    ? db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(updateId)
    : null;

  if (!existing) {
    existing = db.prepare(`
      SELECT * FROM publishing_queue
      WHERE target_type = ? AND target_id = ? AND section_id = ? AND status IN ('draft', 'pending_approval', 'failed')
      ORDER BY updated_at DESC LIMIT 1
    `).get(targetType, String(targetId), String(sectionId || ''));
  }

  const finalId = existing?.id || `pub_${crypto.randomUUID().slice(0, 10)}`;

  if (existing) {
    db.prepare(`
      UPDATE publishing_queue
      SET title = ?, page_slug = ?, page_name = ?, section_id = ?, section_name = ?,
          category = ?, status = ?, origin = ?, previous_snapshot_json = ?, payload_json = ?, diff_json = ?,
          preview_slug = ?, scheduled_at = NULL, approved_by = '', approved_at = NULL, reject_reason = '', failure_error = '',
          submitted_by = CASE WHEN ? = 'pending_approval' THEN ? ELSE submitted_by END,
          submitted_at = CASE WHEN ? = 'pending_approval' THEN ? ELSE submitted_at END,
          updated_at = ?
      WHERE id = ?
    `).run(
      resolvedTitle,
      resolvedPageSlug,
      resolvedPageName,
      String(sectionId || ''),
      resolvedSectionName,
      nextCategory,
      nextStatus,
      isDraftIntent ? 'draft' : 'submitted',
      JSON.stringify(prevSnapshot),
      JSON.stringify(cleanPayload),
      JSON.stringify(diffs),
      resolvedPreviewSlug,
      nextStatus,
      adminUser,
      nextStatus,
      now,
      now,
      finalId
    );
  } else {
    db.prepare(`
      INSERT INTO publishing_queue (
        id, title, target_type, target_id, page_slug, page_name, section_id, section_name,
        category, status, origin, previous_snapshot_json, payload_json, diff_json, preview_slug,
        scheduled_at, timezone, submitted_by, submitted_at, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'Asia/Kolkata', ?, ?, ?, ?, ?)
    `).run(
      finalId,
      resolvedTitle,
      targetType,
      String(targetId),
      resolvedPageSlug,
      resolvedPageName,
      String(sectionId || ''),
      resolvedSectionName,
      nextCategory,
      nextStatus,
      isDraftIntent ? 'draft' : 'submitted',
      JSON.stringify(prevSnapshot),
      JSON.stringify(cleanPayload),
      JSON.stringify(diffs),
      resolvedPreviewSlug,
      isDraftIntent ? '' : adminUser,
      isDraftIntent ? null : now,
      adminUser,
      now,
      now
    );
  }

  syncDraftToEntityTables(db, { targetType, targetId, payload: cleanPayload, now });

  recordDetailedQueueHistory(db, {
    queueId: finalId,
    targetType,
    targetId: String(targetId),
    pageSlug: resolvedPageSlug,
    pageName: resolvedPageName,
    sectionId: String(sectionId || ''),
    sectionName: resolvedSectionName,
    title: resolvedTitle,
    summaryOverride: isDraftIntent
      ? `Saved draft "${resolvedTitle}"`
      : `Submitted "${resolvedTitle}" to Content Approval & Publishing Manager`,
    action: isDraftIntent ? (existing ? 'edit_draft' : 'save_draft') : 'submit_approval',
    status: isDraftIntent ? 'draft' : 'pending_approval',
    prevSnapshot,
    nextPayload: cleanPayload,
    diffs,
    adminUser,
    isLive: false,
    isFinalApproved: false,
  });

  logActivity(db, {
    userEmail: adminUser,
    action: isDraftIntent ? 'CONTENT_DRAFT_SAVED' : 'CONTENT_SUBMITTED_FOR_APPROVAL',
    targetType: 'publishing_queue',
    targetId: finalId,
    details: `${isDraftIntent ? 'Saved draft' : 'Submitted for approval'}: ${resolvedTitle}`,
    ipAddress,
  });

  return getQueueItemById(db, finalId);
}

export function editQueueItem(db, {
  id,
  title,
  pageName,
  sectionName,
  payload,
  saveAsDraft = false,
  adminUser = 'admin',
  ipAddress = '',
}) {
  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) throw new Error('Queue record not found.');
  if (row.status === 'published') {
    throw new Error('Published updates are already live and cannot be edited here.');
  }

  const nextPayload = payload !== undefined ? JSON.parse(JSON.stringify(payload)) : safeJsonParse(row.payload_json, {});
  validateQueuePayload(row.target_type, nextPayload);

  const prevPayload = safeJsonParse(row.payload_json, {});
  const liveSnap = getLiveSnapshotForTarget(db, row.target_type, row.target_id, nextPayload) || safeJsonParse(row.previous_snapshot_json, {});
  const diffs = computeQueueDiffs(row.target_type, liveSnap, nextPayload, row.section_id);
  const now = new Date().toISOString();

  // Rule: Editing an approved or scheduled update resets status to Pending Approval (requires approval again).
  // Drafts saved with saveAsDraft=true remain in Draft.
  const staysDraft = row.status === 'draft' && saveAsDraft;
  const nextCategory = staysDraft ? 'draft' : 'approval';
  const nextStatus = staysDraft ? 'draft' : 'pending_approval';
  const nextTitle = title !== undefined ? String(title).trim() || row.title : row.title;
  const nextPageName = pageName !== undefined ? String(pageName).trim() || row.page_name : row.page_name;
  const nextSectionName = sectionName !== undefined ? String(sectionName).trim() || row.section_name : row.section_name;

  db.prepare(`
    UPDATE publishing_queue
    SET title = ?, page_name = ?, section_name = ?,
        category = ?, status = ?, previous_snapshot_json = ?, payload_json = ?, diff_json = ?,
        scheduled_at = NULL, approved_by = '', approved_at = NULL, reject_reason = '', failure_error = '',
        submitted_by = CASE WHEN ? = 'pending_approval' THEN ? ELSE submitted_by END,
        submitted_at = CASE WHEN ? = 'pending_approval' THEN ? ELSE submitted_at END,
        updated_at = ?
    WHERE id = ?
  `).run(
    nextTitle,
    nextPageName,
    nextSectionName,
    nextCategory,
    nextStatus,
    JSON.stringify(liveSnap),
    JSON.stringify(nextPayload),
    JSON.stringify(diffs),
    nextStatus,
    adminUser,
    nextStatus,
    now,
    now,
    row.id
  );

  syncDraftToEntityTables(db, { targetType: row.target_type, targetId: row.target_id, payload: nextPayload, now });

  recordDetailedQueueHistory(db, {
    queueId: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    pageSlug: row.page_slug,
    pageName: nextPageName,
    sectionId: row.section_id,
    sectionName: nextSectionName,
    title: nextTitle,
    summaryOverride: staysDraft
      ? `Edited draft "${nextTitle}"`
      : row.status === 'scheduled'
      ? `Edited scheduled update "${nextTitle}" — approval reset (requires approval again)`
      : `Edited "${nextTitle}"`,
    action: staysDraft ? 'edit_draft' : 'edit_update',
    status: staysDraft ? 'draft' : 'pending_approval',
    prevSnapshot: prevPayload,
    nextPayload,
    diffs,
    adminUser,
    isLive: false,
    isFinalApproved: false,
  });

  logActivity(db, {
    userEmail: adminUser,
    action: staysDraft ? 'CONTENT_DRAFT_EDITED' : 'CONTENT_UPDATE_EDITED',
    targetType: 'publishing_queue',
    targetId: row.id,
    details: `Edited "${nextTitle}" (${row.status} -> ${nextStatus})`,
    ipAddress,
  });

  return getQueueItemById(db, row.id);
}

export function submitDraftToApproval(db, { id, adminUser = 'admin', ipAddress = '' }) {
  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) throw new Error('Draft not found.');
  if (row.status !== 'draft') {
    throw new Error('Only items in Draft can be submitted for approval.');
  }

  const payload = safeJsonParse(row.payload_json, {});
  validateQueuePayload(row.target_type, payload);
  const liveSnap = getLiveSnapshotForTarget(db, row.target_type, row.target_id, payload) || {};
  const diffs = computeQueueDiffs(row.target_type, liveSnap, payload, row.section_id);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE publishing_queue
    SET category = 'approval',
        status = 'pending_approval',
        origin = 'submitted',
        previous_snapshot_json = ?,
        diff_json = ?,
        submitted_by = ?,
        submitted_at = ?,
        approved_by = '',
        approved_at = NULL,
        reject_reason = '',
        failure_error = '',
        updated_at = ?
    WHERE id = ? AND status = 'draft'
  `).run(JSON.stringify(liveSnap), JSON.stringify(diffs), adminUser, now, now, row.id);

  recordDetailedQueueHistory(db, {
    queueId: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    pageSlug: row.page_slug,
    pageName: row.page_name,
    sectionId: row.section_id,
    sectionName: row.section_name,
    title: row.title,
    summaryOverride: `Submitted draft "${row.title}" for approval`,
    action: 'submit_approval',
    status: 'pending_approval',
    prevSnapshot: liveSnap,
    nextPayload: payload,
    diffs,
    adminUser,
    isLive: false,
    isFinalApproved: false,
  });

  logActivity(db, {
    userEmail: adminUser,
    action: 'DRAFT_SUBMITTED_FOR_APPROVAL',
    targetType: 'publishing_queue',
    targetId: row.id,
    details: `Submitted draft "${row.title}" to Approval`,
    ipAddress,
  });

  return getQueueItemById(db, row.id);
}

function applyPayloadToLiveTables(db, row, payload, adminUser, now) {
  const type = row.target_type;
  const id = row.target_id;

  if (type === 'page') {
    const pageRow = db.prepare('SELECT * FROM pages WHERE slug = ?').get(id);
    if (!pageRow) throw new Error(`Target page "${id}" was not found.`);

    const prevSections = safeJsonParse(pageRow.published_sections, []);
    const prevSeo = safeJsonParse(pageRow.published_seo, {});

    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'page',
      entityId: pageRow.slug,
      entityLabel: pageRow.title,
      action: 'pre_publish_snapshot',
      snapshot: { sections: prevSections, seo: prevSeo },
      summary: `Pre-publish backup before applying "${row.title}"`,
      createdBy: adminUser,
    });

    const nextSections = payload.sections !== undefined ? payload.sections : prevSections;
    const nextSeo = payload.seo !== undefined ? { ...prevSeo, ...payload.seo } : prevSeo;
    const meta = payload.meta || {};

    db.prepare(`
      UPDATE pages
      SET title = ?, description = ?, show_in_nav = ?, show_in_footer = ?, is_published = ?,
          draft_sections = ?, published_sections = ?,
          draft_seo = ?, published_seo = ?,
          has_unpublished_changes = 0, updated_at = ?, published_at = ?
      WHERE slug = ?
    `).run(
      meta.title !== undefined ? String(meta.title) : pageRow.title,
      meta.description !== undefined ? String(meta.description) : pageRow.description,
      meta.showInNav !== undefined ? (meta.showInNav ? 1 : 0) : pageRow.show_in_nav,
      meta.showInFooter !== undefined ? (meta.showInFooter ? 1 : 0) : pageRow.show_in_footer,
      meta.isPublished !== undefined ? (meta.isPublished ? 1 : 0) : 1,
      JSON.stringify(nextSections),
      JSON.stringify(nextSections),
      JSON.stringify(nextSeo),
      JSON.stringify(nextSeo),
      now,
      now,
      id
    );

    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'page',
      entityId: pageRow.slug,
      entityLabel: meta.title || pageRow.title,
      action: 'publish',
      snapshot: { sections: nextSections, seo: nextSeo },
      summary: `Published "${row.title}"`,
      createdBy: adminUser,
    });

    return {
      prevValue: { sections: prevSections, seo: prevSeo },
      nextValue: { sections: nextSections, seo: nextSeo },
    };
  }

  if (type === 'site_configs') {
    const cfgs = payload.configs || {};
    const prevAll = {};
    const nextAll = {};
    for (const [k, val] of Object.entries(cfgs)) {
      const existing = db.prepare('SELECT published_value FROM site_configs WHERE key = ?').get(k);
      const prevVal = existing ? safeJsonParse(existing.published_value, {}) : {};
      prevAll[k] = prevVal;
      nextAll[k] = val;

      recordVersion(db, {
        id: `vh_${crypto.randomUUID().slice(0, 8)}`,
        entityType: k === 'social_media_config' ? 'social_media' : k.includes('seo') ? 'seo' : 'site_config',
        entityId: k,
        entityLabel: row.section_name || k,
        action: 'pre_publish_snapshot',
        snapshot: prevVal,
        summary: `Pre-publish backup of ${k} before "${row.title}"`,
        createdBy: adminUser,
      });

      const str = JSON.stringify(val);
      if (existing) {
        db.prepare(`
          UPDATE site_configs
          SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
          WHERE key = ?
        `).run(str, str, now, now, k);
      } else {
        db.prepare(`
          INSERT INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
          VALUES (?, ?, ?, 0, ?, ?)
        `).run(k, str, str, now, now);
      }

      recordVersion(db, {
        id: `vh_${crypto.randomUUID().slice(0, 8)}`,
        entityType: k === 'social_media_config' ? 'social_media' : k.includes('seo') ? 'seo' : 'site_config',
        entityId: k,
        entityLabel: row.section_name || k,
        action: 'publish',
        snapshot: val,
        summary: `Published "${row.title}"`,
        createdBy: adminUser,
      });
    }
    return { prevValue: { configs: prevAll }, nextValue: { configs: nextAll } };
  }

  if (type === 'product' && payload.product) {
    const prod = payload.product;
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    const prevVal = existing ? safeJsonParse(existing.published_data || existing.draft_data, {}) : {};
    const str = JSON.stringify(prod);
    if (existing) {
      db.prepare(`
        UPDATE products
        SET category = ?, subcategory = ?, is_visible = ?, draft_data = ?, published_data = ?,
            has_unpublished_changes = 0, updated_at = ?, published_at = ?
        WHERE id = ?
      `).run(prod.category || existing.category, prod.subcategory || '', prod.isVisible !== false ? 1 : 0, str, str, now, now, existing.id);
    } else {
      const sortMax = db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 as nxt FROM products WHERE category = ?').get(prod.category || 'spices').nxt;
      db.prepare(`
        INSERT INTO products (id, slug, category, subcategory, sort_order, published_sort_order, is_visible, draft_data, published_data, has_unpublished_changes, created_at, updated_at, published_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
      `).run(id, slugify(prod.slug || prod.name || id), prod.category || 'spices', prod.subcategory || '', sortMax, sortMax, prod.isVisible !== false ? 1 : 0, str, str, now, now, now);
    }
    syncAlphabeticalProductOrders(db);
    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'product',
      entityId: id,
      entityLabel: prod.name || row.section_name,
      action: 'publish',
      snapshot: prod,
      summary: `Published "${prod.name || row.title}"`,
      createdBy: adminUser,
    });
    return { prevValue: { product: prevVal }, nextValue: { product: prod } };
  }

  if (type === 'product_order' && Array.isArray(payload?.orderedIds)) {
    const catSlug = payload.category || id;
    const catRow = db.prepare('SELECT slug, name FROM product_categories WHERE slug = ?').get(catSlug);
    const catName = payload.categoryName || catRow?.name || catSlug;
    const existingRows = db.prepare('SELECT id, slug, draft_data, published_data, sort_order, published_sort_order FROM products WHERE category = ? ORDER BY COALESCE(published_sort_order, sort_order) ASC, id ASC').all(catSlug);
    const prevSnapshot = {
      category: catSlug,
      categoryName: catName,
      orderedIds: existingRows.map((r) => r.id),
      items: existingRows.map((r, i) => ({
        id: r.id,
        slug: r.slug,
        name: safeJsonParse(r.published_data || r.draft_data, {}).name || r.id,
        position: i + 1,
      })),
    };

    const rowMap = new Map(existingRows.map((r) => [r.id, r]));
    const updStmt = db.prepare(`
      UPDATE products
      SET sort_order = ?, published_sort_order = ?, draft_data = ?, published_data = ?,
          has_unpublished_changes = ?, updated_at = ?, published_at = ?
      WHERE id = ? AND category = ?
    `);

    const nextItems = [];
    payload.orderedIds.forEach((pid, idx) => {
      const r = rowMap.get(pid);
      if (!r) return;
      const pos = idx + 1;
      const dd = safeJsonParse(r.draft_data, {});
      dd.sortOrder = pos;
      const pd = r.published_data ? safeJsonParse(r.published_data, {}) : { ...dd };
      pd.sortOrder = pos;
      const ddStr = JSON.stringify(dd);
      const pdStr = JSON.stringify(pd);
      updStmt.run(pos, pos, ddStr, pdStr, ddStr === pdStr ? 0 : r.has_unpublished_changes, now, now, pid, catSlug);
      nextItems.push({ id: pid, slug: r.slug, name: pd.name || dd.name || pid, position: pos });
    });

    const nextSnapshot = {
      category: catSlug,
      categoryName: catName,
      orderedIds: nextItems.map((x) => x.id),
      items: nextItems,
    };

    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'product_order',
      entityId: catSlug,
      entityLabel: `${catName} Display Order`,
      action: 'publish',
      snapshot: nextSnapshot,
      summary: `Published display positions for ${catName}`,
      createdBy: adminUser,
    });

    return { prevValue: prevSnapshot, nextValue: nextSnapshot };
  }

  if (type === 'category' && payload.category) {
    const c = payload.category;
    const existing = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(id);
    const prevVal = existing ? safeJsonParse(existing.published_data || existing.draft_data, {}) : {};
    const nextSlug = slugify(c.slug || c.name || id);
    const str = JSON.stringify({ ...c, slug: nextSlug });
    if (existing) {
      if (nextSlug !== existing.slug) {
        const affected = db.prepare('SELECT id, draft_data, published_data FROM products WHERE category = ?').all(existing.slug);
        for (const p of affected) {
          const dd = safeJsonParse(p.draft_data, {});
          dd.category = nextSlug;
          const dp = p.published_data ? safeJsonParse(p.published_data, null) : null;
          if (dp) dp.category = nextSlug;
          db.prepare('UPDATE products SET category = ?, draft_data = ?, published_data = ?, updated_at = ? WHERE id = ?')
            .run(nextSlug, JSON.stringify(dd), dp ? JSON.stringify(dp) : null, now, p.id);
        }
      }
      db.prepare(`
        UPDATE product_categories
        SET slug = ?, name = ?, description = ?, is_visible = ?, image = ?, banner_image = ?, intro = ?,
            image_alt = ?, seo_json = ?, draft_data = ?, published_data = ?, is_published = 1,
            has_unpublished_changes = 0, updated_at = ?, published_at = ?
        WHERE id = ?
      `).run(nextSlug, c.name || existing.name, c.description || '', c.isVisible !== false ? 1 : 0, c.image || '', c.bannerImage || '', c.intro || '', c.imageAlt || '', JSON.stringify(c.seo || {}), str, str, now, now, existing.id);
    } else {
      const sortMax = db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 as nxt FROM product_categories').get().nxt;
      db.prepare(`
        INSERT INTO product_categories (
          id, slug, name, description, sort_order, is_visible, image, banner_image, intro, image_alt,
          seo_json, is_published, has_unpublished_changes, draft_data, published_data, updated_at, published_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, ?)
      `).run(id, nextSlug, c.name || 'Category', c.description || '', sortMax, c.isVisible !== false ? 1 : 0, c.image || '', c.bannerImage || '', c.intro || '', c.imageAlt || '', JSON.stringify(c.seo || {}), str, str, now, now);
    }
    return { prevValue: { category: prevVal }, nextValue: { category: c } };
  }

  if (type === 'blog' && payload.blog) {
    const blog = { ...payload.blog };
    const existing = db.prepare('SELECT * FROM blogs WHERE id = ?').get(id);
    const prevVal = existing ? safeJsonParse(existing.published_data || existing.draft_data, {}) : {};
    blog.status = 'published';
    blog.scheduledAt = null;
    if (blog.content) blog.content = sanitizeRichHtml(blog.content);
    const str = JSON.stringify(blog);
    const slug = slugify(blog.slug || blog.title || id);

    if (existing) {
      db.prepare(`
        UPDATE blogs
        SET slug = ?, category = ?, status = 'published', scheduled_at = NULL,
            draft_data = ?, published_data = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
        WHERE id = ?
      `).run(slug, blog.category || existing.category, str, str, now, now, existing.id);
    } else {
      db.prepare(`
        INSERT INTO blogs (id, slug, category, status, scheduled_at, draft_data, published_data, has_unpublished_changes, created_at, updated_at, published_at)
        VALUES (?, ?, ?, 'published', NULL, ?, ?, 0, ?, ?, ?)
      `).run(id, slug, blog.category || 'Market Insights', str, str, now, now, now);
    }
    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'blog',
      entityId: id,
      entityLabel: blog.title || row.section_name,
      action: 'publish',
      snapshot: blog,
      summary: `Published "${blog.title || row.title}"`,
      createdBy: adminUser,
    });
    return { prevValue: { blog: prevVal }, nextValue: { blog } };
  }

  if (type === 'media' && payload.media) {
    const m = payload.media;
    const existing = db.prepare('SELECT * FROM media_files WHERE id = ?').get(id);
    if (!existing) throw new Error('Target media file no longer exists.');
    const prevVal = {
      alt_text: existing.alt_text || '',
      title: existing.title || '',
      seo_filename: existing.seo_filename || '',
      description: existing.description || '',
    };
    db.prepare(`
      UPDATE media_files SET alt_text = ?, title = ?, seo_filename = ?, description = ?, updated_at = ? WHERE id = ?
    `).run(m.alt_text || '', m.title || '', m.seo_filename || '', m.description || '', now, existing.id);
    return { prevValue: { media: prevVal }, nextValue: { media: m } };
  }

  throw new Error(`Unsupported target type "${type}".`);
}

function executePublication(db, {
  id,
  allowedStatuses,
  actionType,
  adminUser = 'admin',
  ipAddress = '',
}) {
  if (IN_FLIGHT_PUBLISH_IDS.has(id)) {
    throw new Error('Publication already in progress for this update (duplicate publish prevented).');
  }
  IN_FLIGHT_PUBLISH_IDS.add(id);

  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) {
    IN_FLIGHT_PUBLISH_IDS.delete(id);
    throw new Error('Update record not found.');
  }
  if (!allowedStatuses.includes(row.status)) {
    IN_FLIGHT_PUBLISH_IDS.delete(id);
    throw new Error(`Cannot publish update in "${row.status}" status.`);
  }

  // Atomic state claim prevents duplicate concurrent execution
  const placeholders = allowedStatuses.map(() => '?').join(',');
  const claim = db.prepare(`
    UPDATE publishing_queue SET status = 'publishing', updated_at = ?
    WHERE id = ? AND status IN (${placeholders})
  `).run(new Date().toISOString(), id, ...allowedStatuses);

  if (claim.changes === 0) {
    IN_FLIGHT_PUBLISH_IDS.delete(id);
    throw new Error('Update was already claimed for publishing.');
  }

  const payload = safeJsonParse(row.payload_json, {});
  const now = new Date().toISOString();

  try {
    validateQueuePayload(row.target_type, payload);

    createBackup(db, {
      label: `Auto Pre-Publish (${row.title})`,
      backupType: 'automatic',
      createdBy: adminUser,
    });

    let applied;
    db.exec('BEGIN TRANSACTION;');
    try {
      applied = applyPayloadToLiveTables(db, row, payload, adminUser, now);
      const diffs = computeQueueDiffs(row.target_type, applied.prevValue, applied.nextValue, row.section_id);

      db.prepare(`
        UPDATE publishing_queue
        SET category = 'approval',
            status = 'published',
            previous_snapshot_json = ?,
            diff_json = ?,
            failure_error = '',
            approved_by = COALESCE(NULLIF(approved_by, ''), ?),
            approved_at = COALESCE(approved_at, ?),
            published_at = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        JSON.stringify(applied.prevValue),
        JSON.stringify(diffs),
        adminUser,
        now,
        now,
        now,
        row.id
      );

      const summaryMap = {
        approve_publish: `Approved & published "${row.title}" immediately`,
        draft_publish_now: `Published draft "${row.title}" immediately to live website`,
        scheduled_publish: `Auto-published scheduled update "${row.title}" (${row.timezone || 'Asia/Kolkata'})`,
      };
      const wasSubmittedForApproval =
        actionType === 'approve_publish' ||
        (actionType === 'scheduled_publish' && Boolean(row.submitted_at || row.origin === 'submitted'));
      const resolvedApprovedBy = wasSubmittedForApproval ? (row.approved_by || adminUser) : '';
      const resolvedApprovedAt = wasSubmittedForApproval ? (row.approved_at || now) : null;

      recordDetailedQueueHistory(db, {
        queueId: row.id,
        targetType: row.target_type,
        targetId: row.target_id,
        pageSlug: row.page_slug,
        pageName: row.page_name,
        sectionId: row.section_id,
        sectionName: row.section_name,
        title: row.title,
        summaryOverride: summaryMap[actionType] || `Published "${row.title}"`,
        action: actionType,
        status: 'published',
        prevSnapshot: applied.prevValue,
        nextPayload: applied.nextValue,
        diffs,
        adminUser,
        approvedBy: resolvedApprovedBy,
        approvedAt: resolvedApprovedAt,
        publishedAt: now,
        isLive: true,
        isFinalApproved: wasSubmittedForApproval,
      });

      db.exec('COMMIT;');
    } catch (txErr) {
      try { db.exec('ROLLBACK;'); } catch { /* ignore */ }
      throw txErr;
    }

    exportPublishedIntegrationBundle(db);

    logActivity(db, {
      userEmail: adminUser,
      action: actionType === 'scheduled_publish' ? 'SCHEDULED_PUBLISH_SUCCESS' : 'PUBLISH_SUCCESS',
      targetType: 'publishing_queue',
      targetId: row.id,
      details: `Published "${row.title}"`,
      ipAddress,
    });

    return getQueueItemById(db, row.id);
  } catch (err) {
    const failNow = new Date().toISOString();
    const errMsg = err?.message || 'Publication failed unexpectedly.';

    db.prepare(`
      UPDATE publishing_queue
      SET category = 'approval',
          status = 'failed',
          failure_error = ?,
          updated_at = ?
      WHERE id = ?
    `).run(errMsg, failNow, row.id);

    recordDetailedQueueHistory(db, {
      queueId: row.id,
      targetType: row.target_type,
      targetId: row.target_id,
      pageSlug: row.page_slug,
      pageName: row.page_name,
      sectionId: row.section_id,
      sectionName: row.section_name,
      title: row.title,
      summaryOverride: `Failed publication for "${row.title}": ${errMsg}`,
      action: 'publish_failed',
      status: 'failed',
      prevSnapshot: safeJsonParse(row.previous_snapshot_json, {}),
      nextPayload: payload,
      adminUser,
      isLive: false,
      isFinalApproved: false,
    });

    logActivity(db, {
      userEmail: adminUser,
      action: 'PUBLISH_FAILED',
      targetType: 'publishing_queue',
      targetId: row.id,
      details: `Failed "${row.title}": ${errMsg}`,
      ipAddress,
    });

    throw err;
  } finally {
    IN_FLIGHT_PUBLISH_IDS.delete(id);
  }
}

export function approveAndPublishNow(db, { id, adminUser = 'admin', ipAddress = '' }) {
  return executePublication(db, {
    id,
    allowedStatuses: ['pending_approval', 'failed'],
    actionType: 'approve_publish',
    adminUser,
    ipAddress,
  });
}

export function publishDraftNow(db, { id, adminUser = 'admin', ipAddress = '' }) {
  return executePublication(db, {
    id,
    allowedStatuses: ['draft'],
    actionType: 'draft_publish_now',
    adminUser,
    ipAddress,
  });
}

function scheduleQueueEntry(db, {
  id,
  allowedStatuses,
  originLabel,
  date,
  time,
  scheduledAtIso,
  timezone = 'Asia/Kolkata',
  adminUser = 'admin',
  ipAddress = '',
}) {
  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) throw new Error('Update record not found.');
  if (!allowedStatuses.includes(row.status)) {
    throw new Error(`Cannot schedule item from "${row.status}" status.`);
  }

  const parsed = parseScheduleTimestamp({ date, time, scheduledAtIso, timezone });
  if (new Date(parsed.iso).getTime() <= Date.now()) {
    throw new Error('Scheduled publication date and time must be in the future.');
  }

  const now = new Date().toISOString();
  const payload = safeJsonParse(row.payload_json, {});
  validateQueuePayload(row.target_type, payload);
  const liveSnap = getLiveSnapshotForTarget(db, row.target_type, row.target_id, payload) || {};
  const diffs = computeQueueDiffs(row.target_type, liveSnap, payload, row.section_id);

  // Scheduled updates live in Approval category (removed from Draft if scheduled from Draft)
  db.prepare(`
    UPDATE publishing_queue
    SET category = 'approval',
        status = 'scheduled',
        scheduled_at = ?,
        timezone = ?,
        approved_by = ?,
        approved_at = ?,
        failure_error = '',
        diff_json = ?,
        updated_at = ?
    WHERE id = ?
  `).run(parsed.iso, parsed.timezone, adminUser, now, JSON.stringify(diffs), now, row.id);

  recordDetailedQueueHistory(db, {
    queueId: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    pageSlug: row.page_slug,
    pageName: row.page_name,
    sectionId: row.section_id,
    sectionName: row.section_name,
    title: row.title,
    summaryOverride: `${originLabel === 'draft' ? 'Scheduled draft' : 'Approved & scheduled'} "${row.title}" for ${parsed.iso} (${parsed.timezone})`,
    action: originLabel === 'draft' ? 'draft_schedule_publish' : 'approve_schedule',
    status: 'scheduled',
    prevSnapshot: liveSnap,
    nextPayload: payload,
    diffs,
    adminUser,
    approvedBy: adminUser,
    approvedAt: now,
    isLive: false,
    isFinalApproved: false,
  });

  logActivity(db, {
    userEmail: adminUser,
    action: 'UPDATE_SCHEDULED',
    targetType: 'publishing_queue',
    targetId: row.id,
    details: `Scheduled "${row.title}" at ${parsed.iso} (${parsed.timezone})`,
    ipAddress,
  });

  return getQueueItemById(db, row.id);
}

export function approveAndSchedule(db, opts) {
  return scheduleQueueEntry(db, {
    ...opts,
    allowedStatuses: ['pending_approval', 'failed'],
    originLabel: 'approval',
  });
}

export function scheduleDraftAndPublish(db, opts) {
  return scheduleQueueEntry(db, {
    ...opts,
    allowedStatuses: ['draft'],
    originLabel: 'draft',
  });
}

export function rescheduleQueueItem(db, {
  id,
  date,
  time,
  scheduledAtIso,
  timezone = 'Asia/Kolkata',
  adminUser = 'admin',
  ipAddress = '',
}) {
  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) throw new Error('Update not found.');
  if (row.status !== 'scheduled') throw new Error('Only scheduled updates can be rescheduled.');

  const parsed = parseScheduleTimestamp({ date, time, scheduledAtIso, timezone });
  if (new Date(parsed.iso).getTime() <= Date.now()) {
    throw new Error('New scheduled date and time must be in the future.');
  }

  const now = new Date().toISOString();
  const prevSchedule = { scheduledAt: row.scheduled_at, timezone: row.timezone };
  const nextSchedule = { scheduledAt: parsed.iso, timezone: parsed.timezone };

  db.prepare(`
    UPDATE publishing_queue
    SET scheduled_at = ?, timezone = ?, approved_by = ?, approved_at = ?, updated_at = ?
    WHERE id = ?
  `).run(parsed.iso, parsed.timezone, adminUser, now, now, row.id);

  recordChangeHistory(db, {
    entityType: row.target_type,
    entityId: row.target_id,
    pageSlug: row.page_slug,
    pageName: row.page_name,
    sectionId: row.section_id,
    sectionName: row.section_name,
    elementName: 'Schedule Settings',
    changedField: 'Scheduled Date & Time',
    changeSummary: `Rescheduled "${row.title}" to ${parsed.iso} (${parsed.timezone})`,
    action: 'reschedule',
    status: 'scheduled',
    previousValue: prevSchedule,
    newValue: nextSchedule,
    adminUser,
    approvedBy: adminUser,
    approvedAt: now,
    queueId: row.id,
    isLive: false,
    isFinalApproved: false,
  });

  logActivity(db, {
    userEmail: adminUser,
    action: 'SCHEDULED_UPDATE_RESCHEDULED',
    targetType: 'publishing_queue',
    targetId: row.id,
    details: `Rescheduled "${row.title}" to ${parsed.iso} (${parsed.timezone})`,
    ipAddress,
  });

  return getQueueItemById(db, row.id);
}

export function cancelScheduleQueueItem(db, {
  id,
  returnTo,
  adminUser = 'admin',
  ipAddress = '',
}) {
  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) throw new Error('Update not found.');
  if (row.status !== 'scheduled') throw new Error('Only scheduled updates can be cancelled.');

  const moveToDraft = returnTo === 'draft' || (returnTo === undefined && row.origin === 'draft');
  const nextCategory = moveToDraft ? 'draft' : 'approval';
  const nextStatus = moveToDraft ? 'draft' : 'pending_approval';
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE publishing_queue
    SET category = ?, status = ?, scheduled_at = NULL, approved_by = '', approved_at = NULL, updated_at = ?
    WHERE id = ?
  `).run(nextCategory, nextStatus, now, row.id);

  recordChangeHistory(db, {
    entityType: row.target_type,
    entityId: row.target_id,
    pageSlug: row.page_slug,
    pageName: row.page_name,
    sectionId: row.section_id,
    sectionName: row.section_name,
    elementName: 'Schedule Settings',
    changedField: 'Publication Status',
    changeSummary: `Cancelled schedule for "${row.title}" (returned to ${moveToDraft ? 'Draft' : 'Pending Approval'})`,
    action: 'cancel_schedule',
    status: nextStatus,
    previousValue: { status: 'scheduled', scheduledAt: row.scheduled_at, timezone: row.timezone },
    newValue: { status: nextStatus, scheduledAt: null },
    adminUser,
    queueId: row.id,
    isLive: false,
    isFinalApproved: false,
  });

  logActivity(db, {
    userEmail: adminUser,
    action: 'SCHEDULED_UPDATE_CANCELLED',
    targetType: 'publishing_queue',
    targetId: row.id,
    details: `Cancelled schedule for "${row.title}"`,
    ipAddress,
  });

  return getQueueItemById(db, row.id);
}

export function rejectQueueItem(db, { id, reason = '', adminUser = 'admin', ipAddress = '' }) {
  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) throw new Error('Update not found.');
  if (!['pending_approval', 'scheduled', 'failed'].includes(row.status)) {
    throw new Error(`Cannot reject item in "${row.status}" state.`);
  }

  const now = new Date().toISOString();
  const payload = safeJsonParse(row.payload_json, {});
  const liveSnap = safeJsonParse(row.previous_snapshot_json, {});
  const cleanReason = String(reason || '').trim();

  db.prepare(`
    UPDATE publishing_queue
    SET category = 'approval',
        status = 'rejected',
        scheduled_at = NULL,
        approved_by = ?,
        approved_at = ?,
        reject_reason = ?,
        updated_at = ?
    WHERE id = ?
  `).run(adminUser, now, cleanReason, now, row.id);

  recordDetailedQueueHistory(db, {
    queueId: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    pageSlug: row.page_slug,
    pageName: row.page_name,
    sectionId: row.section_id,
    sectionName: row.section_name,
    title: row.title,
    summaryOverride: cleanReason ? `Rejected "${row.title}": ${cleanReason}` : `Rejected "${row.title}"`,
    action: 'reject_update',
    status: 'rejected',
    prevSnapshot: liveSnap,
    nextPayload: payload,
    diffs: safeJsonParse(row.diff_json, []),
    adminUser,
    approvedBy: adminUser,
    approvedAt: now,
    isLive: false,
    isFinalApproved: false,
  });

  logActivity(db, {
    userEmail: adminUser,
    action: 'CONTENT_UPDATE_REJECTED',
    targetType: 'publishing_queue',
    targetId: row.id,
    details: `Rejected "${row.title}"${cleanReason ? ` (${cleanReason})` : ''}`,
    ipAddress,
  });

  return getQueueItemById(db, row.id);
}

export function deleteDraftItem(db, { id, adminUser = 'admin', ipAddress = '' }) {
  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) throw new Error('Draft not found.');
  if (!['draft', 'rejected'].includes(row.status)) {
    throw new Error('Only drafts or rejected items can be deleted.');
  }

  db.prepare('DELETE FROM publishing_queue WHERE id = ?').run(row.id);

  recordDetailedQueueHistory(db, {
    queueId: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    pageSlug: row.page_slug,
    pageName: row.page_name,
    sectionId: row.section_id,
    sectionName: row.section_name,
    title: row.title,
    summaryOverride: `Deleted draft "${row.title}"`,
    action: 'delete_draft',
    status: 'deleted',
    prevSnapshot: safeJsonParse(row.payload_json, {}),
    nextPayload: {},
    diffs: safeJsonParse(row.diff_json, []),
    adminUser,
    isLive: false,
    isFinalApproved: false,
  });

  logActivity(db, {
    userEmail: adminUser,
    action: 'DRAFT_DELETED',
    targetType: 'publishing_queue',
    targetId: row.id,
    details: `Deleted draft "${row.title}"`,
    ipAddress,
  });

  return { deleted: true, id: row.id };
}

function createOverlayDb(realDb, row, payload) {
  const type = row.target_type;
  const targetId = row.target_id;

  return {
    prepare(sql) {
      const normalized = String(sql).replace(/\s+/g, ' ').trim();
      const realStmt = realDb.prepare(sql);

      if (normalized.startsWith('SELECT draft_value, published_value FROM site_configs WHERE key =')) {
        return {
          get(key) {
            const actualKey = key || (normalized.includes("'website_settings'") ? 'website_settings' : '');
            const base = key ? realStmt.get(key) : realStmt.get();
            if (type === 'site_configs' && payload?.configs && Object.prototype.hasOwnProperty.call(payload.configs, actualKey)) {
              const str = JSON.stringify(payload.configs[actualKey]);
              return { draft_value: str, published_value: str };
            }
            return base;
          },
          all: (...args) => realStmt.all(...args),
        };
      }

      if (normalized.startsWith('SELECT * FROM pages WHERE slug = ?')) {
        return {
          get(slug) {
            const base = realStmt.get(slug);
            if (!base) return null;
            if (type === 'page' && slug === targetId) {
              const nextSecStr = payload.sections !== undefined ? JSON.stringify(payload.sections) : (base.published_sections || base.draft_sections);
              const nextSeoStr = payload.seo !== undefined
                ? JSON.stringify({ ...safeJsonParse(base.published_seo, {}), ...payload.seo })
                : (base.published_seo || base.draft_seo);
              const meta = payload.meta || {};
              return {
                ...base,
                title: meta.title !== undefined ? meta.title : base.title,
                description: meta.description !== undefined ? meta.description : base.description,
                show_in_nav: meta.showInNav !== undefined ? (meta.showInNav ? 1 : 0) : base.show_in_nav,
                show_in_footer: meta.showInFooter !== undefined ? (meta.showInFooter ? 1 : 0) : base.show_in_footer,
                is_published: 1,
                draft_sections: nextSecStr,
                published_sections: nextSecStr,
                draft_seo: nextSeoStr,
                published_seo: nextSeoStr,
              };
            }
            return base;
          },
          all: (...args) => realStmt.all(...args),
        };
      }

      if (normalized.startsWith('SELECT * FROM blogs')) {
        return {
          get: (...args) => realStmt.get(...args),
          all(...args) {
            const list = realStmt.all(...args);
            if (type !== 'blog' || !payload?.blog) return list;
            const b = { ...payload.blog, status: 'published', scheduledAt: null };
            const str = JSON.stringify(b);
            let found = false;
            const mapped = list.map((item) => {
              if (item.id === targetId || item.slug === b.slug) {
                found = true;
                return { ...item, status: 'published', draft_data: str, published_data: str };
              }
              return item;
            });
            if (!found) {
              mapped.unshift({
                id: targetId,
                slug: b.slug || targetId,
                category: b.category || 'Market Insights',
                status: 'published',
                draft_data: str,
                published_data: str,
                created_at: new Date().toISOString(),
              });
            }
            return mapped;
          },
        };
      }

      if (normalized.startsWith('SELECT * FROM product_categories')) {
        return {
          get: (...args) => realStmt.get(...args),
          all(...args) {
            const list = realStmt.all(...args);
            if (type !== 'category' || !payload?.category) return list;
            const c = payload.category;
            const str = JSON.stringify(c);
            let found = false;
            const mapped = list.map((item) => {
              if (item.id === targetId) {
                found = true;
                return {
                  ...item,
                  slug: c.slug || item.slug,
                  name: c.name || item.name,
                  description: c.description || '',
                  is_visible: c.isVisible !== false ? 1 : 0,
                  image: c.image || '',
                  banner_image: c.bannerImage || '',
                  intro: c.intro || '',
                  image_alt: c.imageAlt || '',
                  seo_json: JSON.stringify(c.seo || {}),
                  is_published: 1,
                  draft_data: str,
                  published_data: str,
                };
              }
              return item;
            });
            if (!found) {
              mapped.push({
                id: targetId,
                slug: c.slug || targetId,
                name: c.name || 'New Category',
                description: c.description || '',
                sort_order: mapped.length + 1,
                is_visible: c.isVisible !== false ? 1 : 0,
                image: c.image || '',
                banner_image: c.bannerImage || '',
                intro: c.intro || '',
                image_alt: c.imageAlt || '',
                seo_json: JSON.stringify(c.seo || {}),
                is_published: 1,
                draft_data: str,
                published_data: str,
              });
            }
            return mapped;
          },
        };
      }

      if (normalized.includes('FROM products')) {
        return {
          get: (...args) => realStmt.get(...args),
          all(...args) {
            const list = realStmt.all(...args);
            if (type === 'product_order' && Array.isArray(payload?.orderedIds)) {
              const catSlug = payload.category || targetId;
              const idxMap = new Map(payload.orderedIds.map((pid, idx) => [pid, idx + 1]));
              const mapped = list.map((item) => {
                if (item.category !== catSlug || !idxMap.has(item.id)) return item;
                const pos = idxMap.get(item.id);
                const pd = safeJsonParse(item.published_data || item.draft_data, {});
                pd.sortOrder = pos;
                return {
                  ...item,
                  sort_order: pos,
                  published_sort_order: pos,
                  published_data: JSON.stringify(pd),
                };
              });
              mapped.sort((a, b) => (a.published_sort_order ?? a.sort_order) - (b.published_sort_order ?? b.sort_order));
              return mapped;
            }
            if (type !== 'product' || !payload?.product) return list;
            const p = payload.product;
            const str = JSON.stringify(p);
            let found = false;
            const mapped = list.map((item) => {
              if (item.id === targetId) {
                found = true;
                return {
                  ...item,
                  slug: p.slug || item.slug,
                  category: p.category || item.category,
                  subcategory: p.subcategory || '',
                  is_visible: p.isVisible !== false ? 1 : 0,
                  draft_data: str,
                  published_data: str,
                };
              }
              return item;
            });
            if (!found) {
              mapped.push({
                id: targetId,
                slug: p.slug || targetId,
                category: p.category || 'spices',
                subcategory: p.subcategory || '',
                sort_order: mapped.length + 1,
                is_visible: p.isVisible !== false ? 1 : 0,
                draft_data: str,
                published_data: str,
              });
            }
            mapped.sort((a, b) =>
              compareProductsAlphabetically(
                { ...(safeJsonParse(a.published_data || a.draft_data, {})), id: a.id },
                { ...(safeJsonParse(b.published_data || b.draft_data, {})), id: b.id }
              )
            );
            return mapped;
          },
        };
      }

      return realStmt;
    },
  };
}

export function renderQueuePreviewHtml(db, id, { compareMode = 'proposed' } = {}) {
  const row = db.prepare('SELECT * FROM publishing_queue WHERE id = ?').get(id);
  if (!row) throw new Error('Update record not found.');
  const payload = safeJsonParse(row.payload_json, {});

  const useDb = compareMode === 'baseline' ? db : createOverlayDb(db, row, payload);
  let html = '';

  if (row.target_type === 'product_order' && payload?.category) {
    html = renderCategoryCataloguePage(useDb, {
      categorySlug: payload.category,
      mode: 'published',
      assetPrefix: '/preview-assets/',
    }) || '';
  } else if (row.target_type === 'category' && payload?.category?.slug) {
    html = renderCategoryCataloguePage(useDb, {
      categorySlug: payload.category.slug,
      mode: 'published',
      assetPrefix: '/preview-assets/',
    }) || '';
  } else if (row.target_type === 'product' && payload?.product?.category && payload?.product?.slug) {
    html = renderProductCatalogueDetailPage(useDb, {
      categorySlug: payload.product.category,
      productSlug: payload.product.slug,
      mode: 'published',
      assetPrefix: '/preview-assets/',
    }) || '';
  }

  if (!html) {
    const pageSlug = row.preview_slug || row.page_slug || 'home';
    html = renderWebsitePage(useDb, {
      pageSlug,
      mode: 'published',
      visual: false,
      assetPrefix: '/preview-assets/',
    });
  }

  const scrollTarget = row.target_type === 'product_order'
    ? 'product-grid'
    : row.target_type === 'site_configs' &&
      (Object.keys(payload?.configs || {}).includes('footer_config') || Object.keys(payload?.configs || {}).includes('social_media_config'))
    ? 'footer'
    : row.section_id || '';

  if (scrollTarget) {
    const script = `<script>
      window.addEventListener('DOMContentLoaded', function() {
        var el = ${scrollTarget === 'footer'
          ? "document.querySelector('footer')"
          : scrollTarget === 'product-grid'
          ? "document.querySelector('#categoryProductsGrid')"
          : `document.querySelector('[data-cms-section="${String(scrollTarget).replace(/"/g, '')}"]')`};
        if (el && el.scrollIntoView) {
          setTimeout(function(){ el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.style.outline = '3px solid #0088C8'; el.style.outlineOffset = '-3px'; }, 200);
        }
      });
    </script></body>`;
    html = html.replace('</body>', script);
  }

  return html;
}

export function runDueScheduledPublishing(dbInstance = null) {
  const db = dbInstance || getDb();
  const nowIso = new Date().toISOString();
  const dueRows = db.prepare(`
    SELECT id, approved_by, submitted_by, created_by, title
    FROM publishing_queue
    WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?
    ORDER BY scheduled_at ASC
  `).all(nowIso);

  const results = [];
  for (const r of dueRows) {
    try {
      const published = executePublication(db, {
        id: r.id,
        allowedStatuses: ['scheduled'],
        actionType: 'scheduled_publish',
        adminUser: r.approved_by || r.submitted_by || r.created_by || 'scheduler',
        ipAddress: 'scheduler',
      });
      results.push({ id: r.id, status: 'published', title: r.title, update: published });
    } catch (err) {
      results.push({ id: r.id, status: 'failed', title: r.title, error: err.message });
    }
  }
  return results;
}

export function startPublishingScheduler(dbInstance = null, intervalMs = 10000) {
  const runTick = () => {
    try {
      runDueScheduledPublishing(dbInstance);
    } catch (err) {
      console.error('Publishing scheduler tick error:', err.message);
    }
  };

  runTick();
  const timer = setInterval(runTick, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();
  return {
    runNow: () => runDueScheduledPublishing(dbInstance),
    stop: () => clearInterval(timer),
  };
}
