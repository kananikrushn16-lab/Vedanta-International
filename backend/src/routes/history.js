import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { createBackup } from '../utils/backupService.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';
import {
  computeObjectDiff,
  getPageDisplayName,
  recordChangeHistory,
  recordPageChanges,
  recordSiteConfigChange,
  restoreChangeHistoryEntry,
} from '../utils/changeHistory.js';

const router = express.Router();
router.use(requireAuth);

// Full Page Version History (put before /:id)
router.get('/page-versions/list', (req, res) => {
  const db = getDb();
  const slug = String(req.query.slug || '').trim();
  const pages = db.prepare('SELECT slug, title, file_name, is_core, sort_order FROM pages ORDER BY sort_order ASC').all();

  let sql = `
    SELECT id, entity_type, entity_id, entity_label, action, changed_summary, created_by, created_at
    FROM version_history
    WHERE entity_type = 'page'
  `;
  const params = [];
  if (slug && slug !== 'all') {
    sql += ' AND entity_id = ?';
    params.push(slug);
  }
  sql += ' ORDER BY created_at DESC LIMIT 200';

  const rows = db.prepare(sql).all(...params).map((r) => ({
    ...r,
    pageSlug: r.entity_id,
    pageName: getPageDisplayName(r.entity_id, r.entity_label),
  }));

  res.json({
    versions: rows,
    pages: pages.map((p) => ({
      slug: p.slug,
      title: p.title,
      displayName: getPageDisplayName(p.slug, p.title),
      fileName: p.file_name,
    })),
  });
});

router.get('/page-versions/:versionId', (req, res) => {
  const db = getDb();
  const vh = db.prepare("SELECT * FROM version_history WHERE id = ? AND entity_type = 'page'").get(req.params.versionId);
  if (!vh) return res.status(404).json({ error: 'Page version not found.' });

  const snap = JSON.parse(vh.snapshot_json);
  const pageRow = db.prepare('SELECT * FROM pages WHERE slug = ?').get(vh.entity_id);
  const currentLive = pageRow
    ? { sections: JSON.parse(pageRow.published_sections || '[]'), seo: JSON.parse(pageRow.published_seo || '{}') }
    : null;

  const sectionDiffs = currentLive
    ? computeObjectDiff(snap.sections || [], currentLive.sections || [], 'sections')
    : [];
  const seoDiffs = currentLive ? computeObjectDiff(snap.seo || {}, currentLive.seo || {}, 'seo') : [];

  res.json({
    version: {
      id: vh.id,
      pageSlug: vh.entity_id,
      pageName: getPageDisplayName(vh.entity_id, vh.entity_label),
      action: vh.action,
      summary: vh.changed_summary,
      createdBy: vh.created_by,
      createdAt: vh.created_at,
      snapshot: snap,
    },
    currentLive,
    diffsVsLive: [...sectionDiffs, ...seoDiffs].slice(0, 60),
  });
});

router.post('/page-versions/:versionId/restore', requireCsrf, (req, res) => {
  const db = getDb();
  const vh = db.prepare("SELECT * FROM version_history WHERE id = ? AND entity_type = 'page'").get(req.params.versionId);
  if (!vh) return res.status(404).json({ error: 'Page version not found.' });

  const pageRow = db.prepare('SELECT * FROM pages WHERE slug = ?').get(vh.entity_id);
  if (!pageRow) return res.status(404).json({ error: `Page "${vh.entity_id}" not found.` });

  const snap = JSON.parse(vh.snapshot_json);
  const currentLive = {
    sections: JSON.parse(pageRow.published_sections || '[]'),
    seo: JSON.parse(pageRow.published_seo || '{}'),
  };

  // 1. Automatic backup before restoration
  createBackup(db, {
    label: `Auto Pre-Restore Page Version (${pageRow.title})`,
    backupType: 'automatic',
    createdBy: req.user.email,
  });

  // 2. Preserve current live version safely before restoring
  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'page',
    entityId: pageRow.slug,
    entityLabel: pageRow.title,
    action: 'pre_restore',
    snapshot: currentLive,
    summary: `Auto-saved live version before restoring ${vh.created_at}`,
    createdBy: req.user.email,
  });

  // 3. Restore selected full page version to both draft and live published state
  const now = new Date().toISOString();
  const secStr = JSON.stringify(snap.sections || []);
  const seoStr = JSON.stringify(snap.seo || {});
  db.prepare(`
    UPDATE pages
    SET draft_sections = ?, published_sections = ?,
        draft_seo = ?, published_seo = ?,
        has_unpublished_changes = 0, updated_at = ?, published_at = ?
    WHERE slug = ?
  `).run(secStr, secStr, seoStr, seoStr, now, now, pageRow.slug);

  // 4. Record new restore version + Change History record (never deleting older versions)
  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'page',
    entityId: pageRow.slug,
    entityLabel: pageRow.title,
    action: 'restore',
    snapshot: snap,
    summary: `Restored full page from version ${new Date(vh.created_at).toLocaleString()}`,
    createdBy: req.user.email,
  });

  recordChangeHistory(db, {
    entityType: 'page',
    entityId: pageRow.slug,
    pageSlug: pageRow.slug,
    pageName: getPageDisplayName(pageRow.slug, pageRow.title),
    sectionId: 'full-page',
    sectionName: 'Full Page Version',
    changeSummary: `Restored full ${getPageDisplayName(pageRow.slug, pageRow.title)} page version from ${new Date(vh.created_at).toLocaleString()}`,
    action: 'restore',
    previousValue: currentLive,
    newValue: snap,
    adminUser: req.user.email,
    isLive: true,
  });

  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PAGE_VERSION_RESTORED_LIVE',
    targetType: 'page',
    targetId: pageRow.slug,
    details: `Restored full ${pageRow.title} version ${vh.id} to live website`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, restoredAt: now, pageSlug: pageRow.slug });
});

// Record discarded unsaved Visual Editor session changes in All Change History (never in Final Approved Changes)
router.post('/record-discard', requireCsrf, (req, res) => {
  const db = getDb();
  const pageSlug = String(req.body?.pageSlug || 'home').trim();
  const pageRow = db.prepare('SELECT slug, title FROM pages WHERE slug = ?').get(pageSlug) || { slug: pageSlug, title: getPageDisplayName(pageSlug) };

  const prevSections = Array.isArray(req.body?.prevSections) ? req.body.prevSections : [];
  const discardedSections = Array.isArray(req.body?.discardedSections) ? req.body.discardedSections : [];
  const prevSeo = req.body?.prevSeo && typeof req.body.prevSeo === 'object' ? req.body.prevSeo : {};
  const discardedSeo = req.body?.discardedSeo && typeof req.body.discardedSeo === 'object' ? req.body.discardedSeo : {};
  const prevFooter = req.body?.prevFooter && typeof req.body.prevFooter === 'object' ? req.body.prevFooter : null;
  const discardedFooter = req.body?.discardedFooter && typeof req.body.discardedFooter === 'object' ? req.body.discardedFooter : null;

  const recordedIds = recordPageChanges(db, {
    pageRow,
    prevSections,
    nextSections: discardedSections,
    prevSeo,
    nextSeo: discardedSeo,
    action: 'discard_unsaved',
    status: 'discarded',
    adminUser: req.user.email,
    isLive: false,
    isFinalApproved: false,
  });

  if (prevFooter && discardedFooter && JSON.stringify(prevFooter) !== JSON.stringify(discardedFooter)) {
    const fId = recordSiteConfigChange(db, {
      key: 'footer_config',
      pageName: 'Footer',
      sectionName: 'Footer (Global)',
      prevVal: prevFooter,
      nextVal: discardedFooter,
      action: 'discard_unsaved',
      status: 'discarded',
      adminUser: req.user.email,
      isLive: false,
      isFinalApproved: false,
      customSummary: 'Discarded unsaved Footer visual edits',
    });
    if (fId) recordedIds.push(fId);
  }

  res.json({ success: true, recordedIds });
});

// Change History List with All / Final Approved category + search & filters
router.get('/', (req, res) => {
  const db = getDb();
  const category = String(req.query.category || 'all').trim();
  const pageFilter = String(req.query.page || '').trim();
  const sectionFilter = String(req.query.section || '').trim().toLowerCase();
  const adminUserFilter = String(req.query.adminUser || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || '').trim().toLowerCase();
  const entityType = String(req.query.entityType || '').trim();
  const q = String(req.query.q || '').trim().toLowerCase();
  const dateFrom = String(req.query.dateFrom || '').trim();
  const dateTo = String(req.query.dateTo || '').trim();
  const limit = Math.min(500, Math.max(10, parseInt(String(req.query.limit || '200'), 10) || 200));

  let sql = `
    SELECT id, entity_type, entity_id, page_slug, page_name, section_id, section_name,
           element_name, changed_field, change_summary, action, status, diff_json,
           admin_user, approved_by, approved_at, published_at, queue_id,
           is_live, is_final_approved, created_at
    FROM change_history
    WHERE 1=1
  `;
  const params = [];

  if (category === 'final_approved') {
    sql += " AND is_final_approved = 1 AND status = 'published' AND is_live = 1";
  }

  if (pageFilter && pageFilter !== 'all') {
    sql += ' AND (page_slug = ? OR LOWER(page_name) = LOWER(?))';
    params.push(pageFilter, pageFilter);
  }
  if (entityType && entityType !== 'all') {
    sql += ' AND entity_type = ?';
    params.push(entityType);
  }
  if (statusFilter && statusFilter !== 'all') {
    sql += ' AND LOWER(status) = ?';
    params.push(statusFilter);
  }
  if (adminUserFilter && adminUserFilter !== 'all') {
    sql += ' AND LOWER(admin_user) = ?';
    params.push(adminUserFilter);
  }
  if (dateFrom) {
    sql += " AND date(created_at, '+330 minutes') >= ?";
    params.push(dateFrom);
  }
  if (dateTo) {
    sql += " AND date(created_at, '+330 minutes') <= ?";
    params.push(dateTo);
  }

  sql += ' ORDER BY created_at DESC LIMIT ?';
  params.push(limit);

  let rows = db.prepare(sql).all(...params);

  if (sectionFilter && sectionFilter !== 'all') {
    rows = rows.filter(
      (r) =>
        (r.section_id || '').toLowerCase() === sectionFilter ||
        (r.section_name || '').toLowerCase().includes(sectionFilter)
    );
  }

  if (q) {
    rows = rows.filter((r) =>
      `${r.page_name} ${r.section_name} ${r.element_name} ${r.changed_field} ${r.change_summary} ${r.admin_user} ${r.approved_by} ${r.status} ${r.action} ${r.entity_type} ${r.diff_json || ''}`
        .toLowerCase()
        .includes(q)
    );
  }

  const allMeta = db
    .prepare('SELECT DISTINCT page_slug, page_name, section_id, section_name, admin_user, status FROM change_history ORDER BY page_name ASC, section_name ASC')
    .all();

  const pageMap = new Map();
  const sectionSet = new Set();
  const adminSet = new Set();
  const statusSet = new Set();
  for (const m of allMeta) {
    const pKey = m.page_slug || m.page_name;
    if (pKey) pageMap.set(pKey, m.page_name || pKey);
    if (m.section_name) sectionSet.add(m.section_name);
    if (m.admin_user) adminSet.add(m.admin_user);
    if (m.status) statusSet.add(m.status);
  }

  const countRow = db.prepare(`
    SELECT
      COUNT(*) as allCount,
      SUM(CASE WHEN is_final_approved = 1 AND status = 'published' AND is_live = 1 THEN 1 ELSE 0 END) as finalApprovedCount
    FROM change_history
  `).get();

  res.json({
    entries: rows.map((r) => ({
      ...r,
      diffs: (() => {
        try {
          return JSON.parse(r.diff_json || '[]');
        } catch {
          return [];
        }
      })(),
    })),
    counts: {
      allCount: Number(countRow?.allCount || 0),
      finalApprovedCount: Number(countRow?.finalApprovedCount || 0),
    },
    pages: Array.from(pageMap.entries()).map(([slug, name]) => ({ slug, name })),
    sections: Array.from(sectionSet),
    adminUsers: Array.from(adminSet).sort(),
    statuses: Array.from(statusSet).sort(),
  });
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM change_history WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Change history record not found.' });

  const previousValue = JSON.parse(row.previous_value);
  const newValue = JSON.parse(row.new_value);
  let currentLiveValue = null;

  if (row.entity_type === 'section') {
    const p = db.prepare('SELECT published_sections FROM pages WHERE slug = ?').get(row.page_slug || row.entity_id);
    if (p) {
      const secs = JSON.parse(p.published_sections || '[]');
      currentLiveValue = secs.find((s) => s.id === row.section_id) || null;
    }
  } else if (row.entity_type === 'seo' && row.page_slug && row.page_slug !== 'global') {
    const p = db.prepare('SELECT published_seo FROM pages WHERE slug = ?').get(row.page_slug);
    if (p) currentLiveValue = JSON.parse(p.published_seo || '{}');
  } else if (row.entity_type === 'social' || row.entity_type === 'design' || row.entity_type === 'settings' || row.entity_type === 'seo' || row.entity_type === 'site_configs') {
    const cfgKey = row.section_id || row.entity_id;
    const cfg = db.prepare('SELECT published_value FROM site_configs WHERE key = ?').get(cfgKey) ||
      db.prepare('SELECT published_value FROM site_configs WHERE key = ?').get(row.entity_id);
    if (cfg) currentLiveValue = JSON.parse(cfg.published_value);
  } else if (row.entity_type === 'product_order') {
    const rows = db.prepare('SELECT id, draft_data, published_data FROM products WHERE category = ? ORDER BY COALESCE(published_sort_order, sort_order) ASC, id ASC').all(row.entity_id);
    currentLiveValue = {
      category: row.entity_id,
      orderedIds: rows.map((r) => r.id),
      items: rows.map((r, i) => ({ id: r.id, name: JSON.parse(r.published_data || r.draft_data).name, position: i + 1 })),
    };
  } else if (row.entity_type === 'page') {
    const p = db.prepare('SELECT published_sections, published_seo FROM pages WHERE slug = ?').get(row.page_slug || row.entity_id);
    if (p) currentLiveValue = { sections: JSON.parse(p.published_sections || '[]'), seo: JSON.parse(p.published_seo || '{}') };
  }

  res.json({
    entry: {
      ...row,
      previousValue,
      newValue,
      currentLiveValue,
      diffs: JSON.parse(row.diff_json || '[]'),
    },
  });
});

router.post('/:id/restore', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM change_history WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Change history record not found.' });

  try {
    const result = restoreChangeHistoryEntry(db, row, {
      actorEmail: req.user.email,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not restore this change.' });
  }
});

router.delete('/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT id, change_summary FROM change_history WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Change history record not found.' });

  db.prepare('DELETE FROM change_history WHERE id = ?').run(row.id);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'CHANGE_HISTORY_DELETED',
    targetType: 'change_history',
    targetId: row.id,
    details: `Authorized admin explicitly deleted history entry "${row.change_summary}"`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true });
});

export default router;
