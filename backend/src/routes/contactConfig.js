import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';
import { recordSiteConfigChange } from '../utils/changeHistory.js';
import { defaultContactPageConfig, ensureContactPageConfig } from '../db/seed.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const db = getDb();
  ensureContactPageConfig(db);
  const row = db.prepare("SELECT * FROM site_configs WHERE key = 'contact_page_config'").get();
  res.json({
    config: row
      ? {
          draft: JSON.parse(row.draft_value),
          published: JSON.parse(row.published_value),
          hasUnpublishedChanges: Boolean(row.has_unpublished_changes),
          updatedAt: row.updated_at,
          publishedAt: row.published_at,
        }
      : {
          draft: defaultContactPageConfig(),
          published: defaultContactPageConfig(),
          hasUnpublishedChanges: false,
          updatedAt: null,
          publishedAt: null,
        },
  });
});

router.put('/draft', requireCsrf, (req, res) => {
  const db = getDb();
  ensureContactPageConfig(db);
  const value = req.body?.config;
  if (!value || typeof value !== 'object') {
    return res.status(400).json({ error: 'Invalid contact configuration payload.' });
  }

  const existing = db.prepare("SELECT draft_value FROM site_configs WHERE key = 'contact_page_config'").get();
  const prevDraft = existing ? JSON.parse(existing.draft_value) : defaultContactPageConfig();
  const now = new Date().toISOString();

  db.prepare("UPDATE site_configs SET draft_value = ?, has_unpublished_changes = 1, updated_at = ? WHERE key = 'contact_page_config'")
    .run(JSON.stringify(value), now);

  recordSiteConfigChange(db, {
    key: 'contact_page_config',
    pageSlug: 'contact',
    pageName: 'Contact Us',
    sectionName: 'Contact Us Form & Company Details',
    prevVal: prevDraft,
    nextVal: value,
    action: 'save_draft',
    adminUser: req.user.email,
    isLive: false,
  });

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'contact_config',
    entityId: 'contact_page_config',
    entityLabel: 'Contact Us Sections',
    action: 'save_draft',
    snapshot: value,
    summary: 'Saved Contact Us form & company details draft',
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'CONTACT_CONFIG_DRAFT_SAVED',
    targetType: 'contact_config',
    details: 'Updated Contact Us Business Inquiry Form & Company Details draft',
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, updatedAt: now, hasUnpublishedChanges: true });
});

router.post('/publish', requireCsrf, (req, res) => {
  const db = getDb();
  ensureContactPageConfig(db);
  const incoming = req.body?.config;
  const now = new Date().toISOString();

  const existing = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'contact_page_config'").get();
  const prevPub = existing ? JSON.parse(existing.published_value) : defaultContactPageConfig();
  const nextRaw = incoming && typeof incoming === 'object' ? JSON.stringify(incoming) : existing.draft_value;
  const nextPub = JSON.parse(nextRaw);

  db.prepare(`
    UPDATE site_configs
    SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, published_at = ?, updated_at = ?
    WHERE key = 'contact_page_config'
  `).run(nextRaw, nextRaw, now, now);

  // Sync contact email, phone, address & hours cleanly with local_seo and website_settings
  try {
    const cards = nextPub?.details?.cards || {};
    const emailVal = cards.email?.value || nextPub?.form?.notificationEmail;
    const phoneVal = cards.phone?.value;
    const addrVal = cards.address?.value;
    const hrsVal = cards.hours?.value;

    const wsRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'website_settings'").get();
    if (wsRow) {
      const wsPub = JSON.parse(wsRow.published_value || '{}');
      const wsDraft = JSON.parse(wsRow.draft_value || '{}');
      if (emailVal) { wsPub.contactEmail = emailVal; wsDraft.contactEmail = emailVal; }
      if (phoneVal) { wsPub.phoneNumber = phoneVal; wsDraft.phoneNumber = phoneVal; }
      if (addrVal) { wsPub.address = addrVal; wsDraft.address = addrVal; }
      if (hrsVal) { wsPub.operatingHours = hrsVal; wsDraft.operatingHours = hrsVal; }
      db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = 'website_settings'")
        .run(JSON.stringify(wsDraft), JSON.stringify(wsPub), now);
    }

    const lsRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'local_seo'").get();
    if (lsRow) {
      const lsPub = JSON.parse(lsRow.published_value || '{}');
      const lsDraft = JSON.parse(lsRow.draft_value || '{}');
      if (emailVal) { lsPub.email = emailVal; lsDraft.email = emailVal; }
      if (phoneVal) { lsPub.phone = phoneVal; lsDraft.phone = phoneVal; }
      if (addrVal) { lsPub.address = addrVal; lsDraft.address = addrVal; }
      db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = 'local_seo'")
        .run(JSON.stringify(lsDraft), JSON.stringify(lsPub), now);
    }

    const notifyEmail = nextPub?.form?.notificationEmail;
    if (notifyEmail) {
      const inqRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'inquiry_settings'").get();
      if (inqRow) {
        const iDraft = JSON.parse(inqRow.draft_value || '{}');
        const iPub = JSON.parse(inqRow.published_value || '{}');
        iDraft.receivingEmail = notifyEmail;
        iPub.receivingEmail = notifyEmail;
        iDraft.updatedAt = now;
        iPub.updatedAt = now;
        db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ?, published_at = ? WHERE key = 'inquiry_settings'")
          .run(JSON.stringify(iDraft), JSON.stringify(iPub), now, now);
      }
    }
  } catch {
    // ignore optional sync
  }

  exportPublishedIntegrationBundle(db);

  recordSiteConfigChange(db, {
    key: 'contact_page_config',
    pageSlug: 'contact',
    pageName: 'Contact Us',
    sectionName: 'Contact Us Form & Company Details',
    prevVal: prevPub,
    nextVal: nextPub,
    action: 'approve_publish',
    adminUser: req.user.email,
    isLive: true,
    isFinalApproved: true,
  });

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'contact_config',
    entityId: 'contact_page_config',
    entityLabel: 'Contact Us Sections',
    action: 'publish',
    snapshot: nextPub,
    summary: 'Published Contact Us form & company details',
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'CONTACT_CONFIG_PUBLISHED',
    targetType: 'contact_config',
    details: 'Published Contact Us Business Inquiry Form & Company Details',
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, publishedAt: now, hasUnpublishedChanges: false });
});

router.post('/discard', requireCsrf, (req, res) => {
  const db = getDb();
  ensureContactPageConfig(db);
  const row = db.prepare("SELECT published_value FROM site_configs WHERE key = 'contact_page_config'").get();
  const now = new Date().toISOString();
  db.prepare("UPDATE site_configs SET draft_value = published_value, has_unpublished_changes = 0, updated_at = ? WHERE key = 'contact_page_config'")
    .run(now);
  res.json({ success: true, config: JSON.parse(row.published_value) });
});

export default router;
