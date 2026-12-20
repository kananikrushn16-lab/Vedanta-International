import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';
import { recordSiteConfigChange } from '../utils/changeHistory.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const db = getDb();
  const row = db.prepare("SELECT * FROM site_configs WHERE key = 'website_settings'").get();
  res.json({
    settings: row ? {
      draft: JSON.parse(row.draft_value),
      published: JSON.parse(row.published_value),
      hasUnpublishedChanges: Boolean(row.has_unpublished_changes),
      updatedAt: row.updated_at,
      publishedAt: row.published_at,
    } : {},
  });
});

router.put('/draft', requireCsrf, (req, res) => {
  const db = getDb();
  const value = req.body?.settings;
  if (!value || typeof value !== 'object') return res.status(400).json({ error: 'Invalid settings payload.' });

  const existing = db.prepare("SELECT draft_value FROM site_configs WHERE key = 'website_settings'").get();
  const prevDraft = existing ? JSON.parse(existing.draft_value) : {};
  const now = new Date().toISOString();
  db.prepare("UPDATE site_configs SET draft_value = ?, has_unpublished_changes = 1, updated_at = ? WHERE key = 'website_settings'")
    .run(JSON.stringify(value), now);

  recordSiteConfigChange(db, {
    key: 'website_settings',
    pageName: 'Global / Website Settings',
    sectionName: 'Website Settings',
    prevVal: prevDraft,
    nextVal: value,
    action: 'save_draft',
    adminUser: req.user.email,
    isLive: false,
  });

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'settings',
    entityId: 'website_settings',
    entityLabel: 'Website Settings',
    action: 'save_draft',
    snapshot: value,
    summary: 'Saved Website Settings draft',
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'SETTINGS_DRAFT_SAVED',
    targetType: 'settings',
    details: 'Updated Website Settings draft',
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, updatedAt: now });
});

router.post('/publish', requireCsrf, (req, res) => {
  const db = getDb();
  const prevRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'website_settings'").get();
  const prevPub = prevRow ? JSON.parse(prevRow.published_value) : {};
  const now = new Date().toISOString();
  db.prepare("UPDATE site_configs SET published_value = draft_value, has_unpublished_changes = 0, published_at = ?, updated_at = ? WHERE key = 'website_settings'")
    .run(now, now);

  exportPublishedIntegrationBundle(db);

  const row = db.prepare("SELECT published_value FROM site_configs WHERE key = 'website_settings'").get();
  const nextPub = JSON.parse(row.published_value);
  recordSiteConfigChange(db, {
    key: 'website_settings',
    pageName: 'Global / Website Settings',
    sectionName: 'Website Settings',
    prevVal: prevPub,
    nextVal: nextPub,
    action: 'publish',
    adminUser: req.user.email,
    isLive: true,
  });
  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'settings',
    entityId: 'website_settings',
    entityLabel: 'Website Settings',
    action: 'publish',
    snapshot: JSON.parse(row.published_value),
    summary: 'Published Website Settings',
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'SETTINGS_PUBLISHED',
    targetType: 'settings',
    details: 'Published Website Settings',
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, publishedAt: now });
});

router.post('/discard', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare("SELECT published_value FROM site_configs WHERE key = 'website_settings'").get();
  if (!row) return res.status(404).json({ error: 'Settings not found.' });
  const now = new Date().toISOString();
  db.prepare("UPDATE site_configs SET draft_value = published_value, has_unpublished_changes = 0, updated_at = ? WHERE key = 'website_settings'").run(now);
  res.json({ success: true, settings: JSON.parse(row.published_value) });
});

router.get('/activity-logs', (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const limit = Math.min(200, parseInt(req.query.limit || '100', 10));
  let rows = db.prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT ?').all(limit);
  if (q) {
    rows = rows.filter((r) => `${r.action} ${r.user_email} ${r.details} ${r.target_type}`.toLowerCase().includes(q));
  }
  res.json({ logs: rows });
});

export default router;
