import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { getDb, logActivity } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { createBackup, restoreBackupFromSnapshot } from '../utils/backupService.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';

const router = express.Router();
router.use(requireAuth);

const jsonUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

router.get('/', (req, res) => {
  const db = getDb();
  const backups = db.prepare('SELECT * FROM backups ORDER BY created_at DESC LIMIT 100').all();
  const entityType = String(req.query.entityType || '').trim();
  let versionsQuery = 'SELECT id, entity_type, entity_id, entity_label, action, changed_summary, created_by, created_at FROM version_history';
  const params = [];
  if (entityType && entityType !== 'all') {
    versionsQuery += ' WHERE entity_type = ?';
    params.push(entityType);
  }
  versionsQuery += ' ORDER BY created_at DESC LIMIT 100';
  const versions = db.prepare(versionsQuery).all(...params);

  res.json({ backups, versions });
});

router.post('/create', requireCsrf, (req, res) => {
  const db = getDb();
  const label = String(req.body?.label || `Manual Backup ${new Date().toLocaleDateString()}`).trim();
  const backup = createBackup(db, {
    label,
    backupType: 'manual',
    createdBy: req.user.email,
  });
  res.status(201).json({ success: true, backup });
});

router.get('/:id/download', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM backups WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Backup not found.' });

  const filePath = path.join(config.backupsDir, row.file_path);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Backup file missing from disk.' });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'BACKUP_DOWNLOADED',
    targetType: 'backup',
    targetId: row.id,
    details: `Downloaded backup "${row.label}"`,
    ipAddress: getClientIp(req),
  });

  res.download(filePath, row.file_path);
});

router.post('/:id/restore', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM backups WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Backup not found.' });

  const filePath = path.join(config.backupsDir, row.file_path);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Backup file missing from disk.' });

  const snapshot = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  restoreBackupFromSnapshot(db, snapshot, { sourceLabel: row.label, actorEmail: req.user.email });
  exportPublishedIntegrationBundle(db);

  res.json({ success: true, message: `Backup "${row.label}" restored successfully.` });
});

router.post('/restore-upload', requireCsrf, jsonUpload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No backup JSON file uploaded.' });
    const snapshot = JSON.parse(req.file.buffer.toString('utf8'));
    const db = getDb();
    restoreBackupFromSnapshot(db, snapshot, { sourceLabel: req.file.originalname, actorEmail: req.user.email });
    exportPublishedIntegrationBundle(db);
    res.json({ success: true, message: `Uploaded backup "${req.file.originalname}" restored successfully.` });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Invalid backup file.' });
  }
});

router.delete('/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM backups WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Backup not found.' });

  const filePath = path.join(config.backupsDir, row.file_path);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  db.prepare('DELETE FROM backups WHERE id = ?').run(row.id);

  res.json({ success: true });
});

router.get('/versions/:versionId', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM version_history WHERE id = ?').get(req.params.versionId);
  if (!row) return res.status(404).json({ error: 'Version entry not found.' });
  res.json({
    version: {
      ...row,
      snapshot: JSON.parse(row.snapshot_json),
    },
  });
});

router.post('/versions/:versionId/restore', requireCsrf, (req, res) => {
  const db = getDb();
  const vh = db.prepare('SELECT * FROM version_history WHERE id = ?').get(req.params.versionId);
  if (!vh) return res.status(404).json({ error: 'Version entry not found.' });

  const snap = JSON.parse(vh.snapshot_json);
  const now = new Date().toISOString();

  if (vh.entity_type === 'page') {
    db.prepare('UPDATE pages SET draft_sections = ?, draft_seo = ?, has_unpublished_changes = 1, updated_at = ? WHERE slug = ?')
      .run(JSON.stringify(snap.sections), JSON.stringify(snap.seo), now, vh.entity_id);
  } else if (vh.entity_type === 'product') {
    db.prepare('UPDATE products SET draft_data = ?, has_unpublished_changes = 1, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(snap), now, vh.entity_id);
  } else if (vh.entity_type === 'blog') {
    db.prepare('UPDATE blogs SET draft_data = ?, has_unpublished_changes = 1, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(snap), now, vh.entity_id);
  } else if (vh.entity_type === 'design' || vh.entity_type === 'settings' || vh.entity_type === 'seo') {
    if (vh.entity_type === 'seo' && vh.entity_id === 'global_seo' && (snap.globalSeo || snap.internationalSeo || snap.localSeo || snap.googleIntegrations || snap.redirects)) {
      const mapping = {
        globalSeo: 'global_seo',
        internationalSeo: 'international_seo',
        localSeo: 'local_seo',
        googleIntegrations: 'google_integrations',
        redirects: 'redirects',
      };
      const upd = db.prepare('UPDATE site_configs SET draft_value = ?, has_unpublished_changes = 1, updated_at = ? WHERE key = ?');
      for (const [field, cfgKey] of Object.entries(mapping)) {
        if (snap[field] !== undefined) {
          upd.run(JSON.stringify(snap[field]), now, cfgKey);
        }
      }
    } else {
      const targetVal = vh.entity_id === 'global_seo' && snap.globalSeo ? snap.globalSeo : snap;
      db.prepare('UPDATE site_configs SET draft_value = ?, has_unpublished_changes = 1, updated_at = ? WHERE key = ?')
        .run(JSON.stringify(targetVal), now, vh.entity_id);
    }
  } else {
    return res.status(400).json({ error: 'This system snapshot cannot be restored individually; use Backup Restore.' });
  }

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'VERSION_RESTORED',
    targetType: vh.entity_type,
    targetId: vh.entity_id,
    details: `Restored ${vh.entity_label} to version from ${vh.created_at}`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, entityType: vh.entity_type, entityId: vh.entity_id });
});

export default router;
