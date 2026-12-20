import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { createBackup } from '../utils/backupService.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';
import { recordSiteConfigChange } from '../utils/changeHistory.js';

const router = express.Router();
router.use(requireAuth);

const DESIGN_KEYS = ['design_colors', 'design_typography', 'design_layout', 'header_config', 'footer_config'];

router.get('/', (req, res) => {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM site_configs WHERE key IN (${DESIGN_KEYS.map(() => '?').join(',')})`).all(...DESIGN_KEYS);
  const result = {};
  for (const r of rows) {
    result[r.key] = {
      draft: JSON.parse(r.draft_value),
      published: JSON.parse(r.published_value),
      hasUnpublishedChanges: Boolean(r.has_unpublished_changes),
      updatedAt: r.updated_at,
      publishedAt: r.published_at,
    };
  }
  res.json(result);
});

router.put('/:key/draft', requireCsrf, (req, res) => {
  const key = req.params.key;
  if (!DESIGN_KEYS.includes(key)) {
    return res.status(400).json({ error: 'Invalid design configuration key.' });
  }
  const db = getDb();
  const value = req.body?.value;
  if (!value || typeof value !== 'object') {
    return res.status(400).json({ error: 'Configuration payload must be an object.' });
  }

  const existingRow = db.prepare('SELECT draft_value FROM site_configs WHERE key = ?').get(key);
  const prevDraft = existingRow ? JSON.parse(existingRow.draft_value) : {};
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE site_configs SET draft_value = ?, has_unpublished_changes = 1, updated_at = ? WHERE key = ?
  `).run(JSON.stringify(value), now, key);

  recordSiteConfigChange(db, {
    key,
    pageName: 'Global / Design, Header & Footer',
    sectionName: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    prevVal: prevDraft,
    nextVal: value,
    action: 'save_draft',
    adminUser: req.user.email,
    isLive: false,
  });

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'design',
    entityId: key,
    entityLabel: key.replace('_', ' ').toUpperCase(),
    action: 'save_draft',
    snapshot: value,
    summary: `Saved draft changes to ${key}`,
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'DESIGN_DRAFT_SAVED',
    targetType: 'design',
    targetId: key,
    details: `Updated draft for ${key}`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, updatedAt: now });
});

router.post('/publish', requireCsrf, (req, res) => {
  const db = getDb();
  const keys = Array.isArray(req.body?.keys) && req.body.keys.length > 0
    ? req.body.keys.filter((k) => DESIGN_KEYS.includes(k))
    : DESIGN_KEYS;

  createBackup(db, {
    label: 'Auto Pre-Publish (Design, Header & Footer)',
    backupType: 'automatic',
    createdBy: req.user.email,
  });

  const now = new Date().toISOString();
  for (const k of keys) {
    const row = db.prepare('SELECT draft_value, published_value FROM site_configs WHERE key = ?').get(k);
    if (row) {
      const prevPub = JSON.parse(row.published_value);
      const nextPub = JSON.parse(row.draft_value);
      db.prepare(`
        UPDATE site_configs SET published_value = draft_value, has_unpublished_changes = 0, published_at = ?, updated_at = ? WHERE key = ?
      `).run(now, now, k);

      recordSiteConfigChange(db, {
        key: k,
        pageName: 'Global / Design, Header & Footer',
        sectionName: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        prevVal: prevPub,
        nextVal: nextPub,
        action: 'publish',
        adminUser: req.user.email,
        isLive: true,
      });

      recordVersion(db, {
        id: `vh_${crypto.randomUUID().slice(0, 8)}`,
        entityType: 'design',
        entityId: k,
        entityLabel: k.replace('_', ' ').toUpperCase(),
        action: 'publish',
        snapshot: nextPub,
        summary: `Published ${k}`,
        createdBy: req.user.email,
      });
    }
  }

  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'DESIGN_PUBLISHED',
    targetType: 'design',
    targetId: keys.join(','),
    details: `Published global design/header/footer (${keys.join(', ')})`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, publishedAt: now });
});

router.post('/:key/discard', requireCsrf, (req, res) => {
  const key = req.params.key;
  if (!DESIGN_KEYS.includes(key)) {
    return res.status(400).json({ error: 'Invalid design configuration key.' });
  }
  const db = getDb();
  const row = db.prepare('SELECT published_value FROM site_configs WHERE key = ?').get(key);
  if (!row) return res.status(404).json({ error: 'Config not found.' });

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE site_configs SET draft_value = published_value, has_unpublished_changes = 0, updated_at = ? WHERE key = ?
  `).run(now, key);

  res.json({ success: true, value: JSON.parse(row.published_value) });
});

export default router;
