import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { createBackup } from '../utils/backupService.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';
import { recordSiteConfigChange } from '../utils/changeHistory.js';
import {
  ensureSocialMediaDefaults,
  normalizeSocialMediaConfig,
  validateSocialMediaConfig,
} from '../utils/socialConfig.js';

const router = express.Router();
router.use(requireAuth);

const CONFIG_KEY = 'social_media_config';

function readSocialConfigRow(db) {
  ensureSocialMediaDefaults(db);
  return db.prepare('SELECT * FROM site_configs WHERE key = ?').get(CONFIG_KEY);
}

router.get('/', (_req, res) => {
  const db = getDb();
  const row = readSocialConfigRow(db);
  res.json({
    draft: normalizeSocialMediaConfig(JSON.parse(row.draft_value)),
    published: normalizeSocialMediaConfig(JSON.parse(row.published_value)),
    hasUnpublishedChanges: Boolean(row.has_unpublished_changes),
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
  });
});

router.put('/draft', requireCsrf, (req, res) => {
  const db = getDb();
  const row = readSocialConfigRow(db);
  const prevDraft = normalizeSocialMediaConfig(JSON.parse(row.draft_value));
  const { valid, itemErrors, normalized } = validateSocialMediaConfig(req.body?.value);

  if (!valid) {
    const firstMsg = Object.values(itemErrors)[0] || 'Invalid social media settings.';
    return res.status(400).json({ error: firstMsg, itemErrors });
  }

  const now = new Date().toISOString();
  const draftStr = JSON.stringify(normalized);
  const hasUnpublished = draftStr !== JSON.stringify(normalizeSocialMediaConfig(JSON.parse(row.published_value))) ? 1 : 0;

  db.prepare(`
    UPDATE site_configs
    SET draft_value = ?, has_unpublished_changes = ?, updated_at = ?
    WHERE key = ?
  `).run(draftStr, hasUnpublished, now, CONFIG_KEY);

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'social',
    entityId: CONFIG_KEY,
    entityLabel: 'Social Media Management',
    action: 'save_draft',
    snapshot: normalized,
    summary: 'Saved draft Social Media Management settings',
    createdBy: req.user.email,
  });

  recordSiteConfigChange(db, {
    key: CONFIG_KEY,
    pageName: 'Global / Website Footer',
    sectionName: 'Social Media Management (Draft)',
    prevVal: prevDraft,
    nextVal: normalized,
    action: 'save_draft',
    adminUser: req.user.email,
    isLive: false,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'SOCIAL_DRAFT_SAVED',
    targetType: 'social',
    targetId: CONFIG_KEY,
    details: `Updated Social Media Management draft (${normalized.accounts.length} account(s))`,
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    draft: normalized,
    hasUnpublishedChanges: Boolean(hasUnpublished),
    updatedAt: now,
  });
});

router.post('/publish', requireCsrf, (req, res) => {
  const db = getDb();
  const row = readSocialConfigRow(db);
  const prevPublished = normalizeSocialMediaConfig(JSON.parse(row.published_value));
  const candidate = req.body?.value ? req.body.value : JSON.parse(row.draft_value);
  const { valid, itemErrors, normalized } = validateSocialMediaConfig(candidate);

  if (!valid) {
    const firstMsg = Object.values(itemErrors)[0] || 'Invalid social media settings.';
    return res.status(400).json({ error: firstMsg, itemErrors });
  }

  createBackup(db, {
    label: 'Auto Pre-Publish (Social Media Management)',
    backupType: 'automatic',
    createdBy: req.user.email,
  });

  const now = new Date().toISOString();
  const valStr = JSON.stringify(normalized);

  db.prepare(`
    UPDATE site_configs
    SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, published_at = ?, updated_at = ?
    WHERE key = ?
  `).run(valStr, valStr, now, now, CONFIG_KEY);

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'social',
    entityId: CONFIG_KEY,
    entityLabel: 'Social Media Management',
    action: 'publish',
    snapshot: normalized,
    summary: 'Published Social Media Management settings to live website',
    createdBy: req.user.email,
  });

  recordSiteConfigChange(db, {
    key: CONFIG_KEY,
    pageName: 'Global / Website Footer',
    sectionName: 'Social Media Management',
    prevVal: prevPublished,
    nextVal: normalized,
    action: 'publish',
    adminUser: req.user.email,
    isLive: true,
  });

  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'SOCIAL_PUBLISHED',
    targetType: 'social',
    targetId: CONFIG_KEY,
    details: `Published Social Media Management (${normalized.accounts.filter((a) => a.enabled && a.url).length} active icon(s))`,
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    published: normalized,
    publishedAt: now,
  });
});

router.post('/reset', requireCsrf, (req, res) => {
  const db = getDb();
  const row = readSocialConfigRow(db);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE site_configs
    SET draft_value = published_value, has_unpublished_changes = 0, updated_at = ?
    WHERE key = ?
  `).run(now, CONFIG_KEY);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'SOCIAL_DRAFT_DISCARDED',
    targetType: 'social',
    targetId: CONFIG_KEY,
    details: 'Reset Social Media draft to last published settings',
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    draft: normalizeSocialMediaConfig(JSON.parse(row.published_value)),
    updatedAt: now,
  });
});

export default router;
