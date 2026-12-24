import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import {
  dispatchBusinessInquiryNotification,
  dispatchMobileInquiryNotification,
  getNotificationConfigSummary,
  retryEmailNotification,
  retryMobileNotification,
} from '../utils/emailNotifier.js';
import { defaultInquirySettings, ensureInquirySettings } from '../db/seed.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';
import { recordSiteConfigChange } from '../utils/changeHistory.js';

const router = express.Router();
const ipHits = new Map();

function checkPublicInquiryRate(ip) {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const list = (ipHits.get(ip) || []).filter((t) => now - t < windowMs);
  if (list.length >= 20) return false;
  list.push(now);
  ipHits.set(ip, list);
  return true;
}

function cleanSingleLine(val, maxLen = 180) {
  return String(val || '')
    .replace(/[\x00-\x1F\x7F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanMultiline(val, maxLen = 4000) {
  return String(val || '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/g, '')
    .trim()
    .slice(0, maxLen);
}

function countLinks(str = '') {
  const m = String(str).match(/https?:\/\/|www\./gi);
  return m ? m.length : 0;
}

function getPublishedContactPageConfig(db) {
  try {
    const row = db.prepare("SELECT published_value FROM site_configs WHERE key = 'contact_page_config'").get();
    return row ? JSON.parse(row.published_value || '{}') : {};
  } catch {
    return {};
  }
}

function getPublishedInquirySettings(db) {
  ensureInquirySettings(db);
  const base = defaultInquirySettings();
  let parsed = {};
  try {
    const row = db.prepare("SELECT published_value FROM site_configs WHERE key = 'inquiry_settings'").get();
    parsed = row?.published_value ? JSON.parse(row.published_value) : {};
  } catch {
    parsed = {};
  }
  const contactCfg = getPublishedContactPageConfig(db);
  const fallbackEmail =
    contactCfg?.form?.notificationEmail ||
    contactCfg?.details?.cards?.email?.value ||
    base.receivingEmail;
  return {
    receivingEmail: String(parsed.receivingEmail || fallbackEmail || base.receivingEmail).trim(),
    receivingMobile: String(parsed.receivingMobile || base.receivingMobile).trim(),
    emailNotificationsEnabled: parsed.emailNotificationsEnabled !== false,
    mobileNotificationsEnabled: parsed.mobileNotificationsEnabled !== false,
    updatedAt: parsed.updatedAt || null,
  };
}

// Public Business Inquiry & Export Quote endpoint
router.post('/', async (req, res) => {
  const ip = getClientIp(req);
  if (!checkPublicInquiryRate(ip)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute before sending another inquiry.' });
  }

  const b = req.body || {};

  // Spam protection: honeypot & instant-submit bot check
  const hpVal = String(b.website || b.companyWebsite || b.hpField || '').trim();
  if (hpVal.length > 0) {
    return res.status(400).json({ error: 'Invalid form submission detected.' });
  }
  if (b.formRenderedAt !== undefined && b.formRenderedAt !== null && b.formRenderedAt !== '') {
    const renderedMs = Number(b.formRenderedAt);
    if (Number.isFinite(renderedMs) && Date.now() - renderedMs < 700) {
      return res.status(400).json({ error: 'Please review your details before submitting your inquiry.' });
    }
  }

  const db = getDb();
  const sourceType = String(b.sourceType || 'export-quote').trim();
  const isContactBusinessForm = sourceType === 'contact-business-inquiry';
  const isProductPageForm = sourceType === 'product-page-inquiry';

  const fullName = cleanSingleLine(b.fullName, 120);
  const email = cleanSingleLine(b.email, 180);
  const companyName = cleanSingleLine(b.companyName, 180);
  const country = cleanSingleLine(b.country, 100);
  const phoneCode = cleanSingleLine(b.phoneCode, 8);
  const phoneNumber = cleanSingleLine(b.phoneNumber, 24);
  const categorySlug = cleanSingleLine(b.categorySlug || b.categoryName || b.productCategory, 100);
  const productName = cleanSingleLine(b.productName || b.productInquiry, 200);
  const rawQuantity = cleanSingleLine(b.quantity || b.orderQuantity, 80);
  const quantityUnit = cleanSingleLine(b.quantityUnit, 40);
  const packagingPreference = cleanSingleLine(b.packagingPreference, 160);
  const destinationPort = cleanSingleLine(b.destinationPort, 160);
  const message = cleanMultiline(b.message || b.additionalRequirements || b.additionalDetails, 4000);

  if (countLinks(message) > 2 || countLinks(fullName) > 0 || countLinks(companyName) > 0) {
    return res.status(400).json({ error: 'Spam links are not allowed in business inquiry fields.' });
  }

  const contactCfg = getPublishedContactPageConfig(db);

  if (isContactBusinessForm) {
    const fCfg = contactCfg?.form?.fields || {};
    const need = (k, fallbackReq) => (fCfg[k]?.visible !== false) && (fCfg[k]?.required !== undefined ? Boolean(fCfg[k].required) : fallbackReq);

    if (need('fullName', true) && (!fullName || fullName.length < 2)) {
      return res.status(400).json({ error: 'Please enter your Full Name.' });
    }
    if (need('country', true) && !country) {
      return res.status(400).json({ error: 'Please select your Country.' });
    }
    if (need('companyName', false) && !companyName) {
      return res.status(400).json({ error: 'Please enter your Company Name.' });
    }
    if (need('email', true) && !email) {
      return res.status(400).json({ error: 'Please enter your Email Address.' });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid Email Address.' });
    }
    if (need('phone', true)) {
      const digitsOnly = phoneNumber.replace(/\D/g, '');
      if (!/^\+\d{1,4}$/.test(phoneCode) || digitsOnly.length < 6 || digitsOnly.length > 15) {
        return res.status(400).json({ error: 'Please select a valid country calling code and enter a 6 to 15 digit mobile number.' });
      }
    } else if (phoneNumber) {
      const digitsOnly = phoneNumber.replace(/\D/g, '');
      if (digitsOnly.length < 6 || digitsOnly.length > 15) {
        return res.status(400).json({ error: 'Please enter a valid mobile number (6 to 15 digits).' });
      }
    }
    if (need('productName', true) && !productName) {
      return res.status(400).json({ error: 'Please enter the Product Name.' });
    }
    if (need('additionalDetails', false) && !message) {
      return res.status(400).json({ error: 'Please provide Additional Details.' });
    }
  } else if (isProductPageForm) {
    if (!fullName || !email || !country || !categorySlug || !productName) {
      return res.status(400).json({ error: 'Please complete all required fields: Full Name, Business Email, Country, Product Category, and Product Name.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid business email address.' });
    }
  } else {
    if (!fullName || !email || !companyName || !country || !productName || !message) {
      return res.status(400).json({ error: 'Please complete all required export inquiry fields.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid business email address.' });
    }
  }

  // Prevent duplicate or accidental double-click submissions
  const cutoff2m = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const cutoff5m = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const dup = db.prepare(`
    SELECT id FROM export_inquiries
    WHERE (
      lower(email) = lower(?) AND lower(product_name) = lower(?) AND created_at > ?
    ) OR (
      lower(full_name) = lower(?) AND lower(email) = lower(?) AND lower(product_name) = lower(?)
      AND lower(message) = lower(?) AND created_at > ?
    )
    ORDER BY created_at DESC LIMIT 1
  `).get(
    email,
    productName,
    cutoff2m,
    fullName,
    email,
    productName,
    message || (packagingPreference ? `Packaging: ${packagingPreference}` : 'Business inquiry submitted'),
    cutoff5m
  );
  if (dup) {
    return res.status(409).json({
      error: `A similar inquiry (${dup.id}) was already submitted moments ago. Please wait a couple of minutes before submitting again.`,
    });
  }

  const formattedQuantity = rawQuantity && quantityUnit && !rawQuantity.toLowerCase().includes(quantityUnit.toLowerCase())
    ? `${rawQuantity} ${quantityUnit}`
    : rawQuantity;

  const id = `inq_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const now = new Date().toISOString();

  // Destination 1: Permanently save inquiry to Admin Panel database first (independent of Email/WhatsApp delivery)
  try {
    db.prepare(`
      INSERT INTO export_inquiries (
        id, product_id, product_name, category_slug, full_name, email,
        company_name, country, quantity, quantity_unit, packaging_preference, destination_port,
        incoterm, message, source_url, source_type, phone_code, phone_number, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)
    `).run(
      id,
      cleanSingleLine(b.productId, 100),
      productName,
      categorySlug,
      fullName,
      email,
      companyName || 'Not provided',
      country,
      formattedQuantity,
      quantityUnit,
      packagingPreference,
      destinationPort,
      cleanSingleLine(b.incoterm || 'FOB', 40) || 'FOB',
      message || (packagingPreference ? `Packaging: ${packagingPreference}` : 'Business inquiry submitted'),
      cleanSingleLine(b.sourceUrl || req.headers.referer || '', 300),
      sourceType,
      phoneCode,
      phoneNumber,
      now
    );
  } catch (dbErr) {
    console.error('[Inquiry DB Save Error]', dbErr);
    return res.status(500).json({ error: 'Unable to save your business inquiry right now. Please try again.' });
  }

  // Destination 2 & 3: Trigger Email & WhatsApp independently after DB save (failure in one never blocks DB save or the other channel)
  const inquirySettings = getPublishedInquirySettings(db);
  const recipientEmail = inquirySettings.receivingEmail;
  const recipientMobile = inquirySettings.receivingMobile;
  const payloadData = {
    fullName,
    companyName: companyName || 'Not provided',
    email,
    country,
    phoneCode,
    phoneNumber,
    phoneFull: `${phoneCode} ${phoneNumber}`.trim(),
    productName,
    quantity: formattedQuantity,
    packagingPreference,
    destinationPort,
    message: message || (packagingPreference ? `Packaging: ${packagingPreference}` : ''),
    createdAt: now,
  };

  const [emailSettled, mobileSettled] = await Promise.allSettled([
    inquirySettings.emailNotificationsEnabled
      ? dispatchBusinessInquiryNotification(db, {
          inquiryId: id,
          recipientEmail,
          inquiryData: payloadData,
        })
      : Promise.resolve({ id: null, status: 'disabled', recipientEmail, errorMessage: '' }),
    inquirySettings.mobileNotificationsEnabled
      ? dispatchMobileInquiryNotification(db, {
          inquiryId: id,
          recipientMobile,
          inquiryData: payloadData,
        })
      : Promise.resolve({ id: null, status: 'disabled', channel: 'whatsapp', recipientMobile, errorMessage: '' }),
  ]);

  const emailDispatch = emailSettled.status === 'fulfilled'
    ? emailSettled.value
    : { id: null, status: 'failed', recipientEmail, errorMessage: emailSettled.reason?.message || 'Unexpected email error' };
  const mobileDispatch = mobileSettled.status === 'fulfilled'
    ? mobileSettled.value
    : { id: null, status: 'failed', channel: 'whatsapp', recipientMobile, errorMessage: mobileSettled.reason?.message || 'Unexpected WhatsApp error' };

  logActivity(db, {
    userEmail: email || fullName,
    action: 'EXPORT_INQUIRY_SUBMITTED',
    targetType: 'inquiry',
    targetId: id,
    details: `Business inquiry for "${productName}" from ${fullName} (${country}${phoneNumber ? `, ${phoneCode} ${phoneNumber}` : ''}) -> notified ${recipientEmail} (${emailDispatch.status}) & ${recipientMobile} (${mobileDispatch.status})`,
    ipAddress: ip,
  });

  const configuredSuccess = isContactBusinessForm && contactCfg?.form?.successMessage
    ? contactCfg.form.successMessage
    : null;

  res.status(201).json({
    success: true,
    referenceId: id,
    createdAt: now,
    emailNotification: {
      recipient: emailDispatch.recipientEmail,
      status: emailDispatch.status,
    },
    mobileNotification: {
      recipient: mobileDispatch.recipientMobile,
      status: mobileDispatch.status,
      channel: mobileDispatch.channel,
    },
    message:
      configuredSuccess ||
      (isProductPageForm
        ? 'Thank you for your inquiry! Our team has received your request and will review your requirements.'
        : `Thank you, ${fullName}. Your business inquiry (${id}) has been received and forwarded to our trade desk.`),
  });
});

// Admin-only Inquiry Management, Settings & Notification endpoints
router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const status = String(req.query.status || '').trim().toLowerCase();
  const country = String(req.query.country || '').trim().toLowerCase();
  const dateFrom = String(req.query.dateFrom || '').trim();
  const dateTo = String(req.query.dateTo || '').trim();

  let inquiries = db.prepare('SELECT * FROM export_inquiries ORDER BY created_at DESC LIMIT 1000').all();
  const newCount = inquiries.filter((i) => i.status === 'new').length;

  const emailMap = new Map();
  for (const row of db.prepare('SELECT inquiry_id, status, error_message, attempt_count, sent_at, created_at FROM email_notifications ORDER BY created_at DESC LIMIT 1000').all()) {
    if (!emailMap.has(row.inquiry_id)) emailMap.set(row.inquiry_id, row);
  }
  const waMap = new Map();
  for (const row of db.prepare('SELECT inquiry_id, status, error_message, channel, attempt_count, sent_at, created_at FROM mobile_notifications ORDER BY created_at DESC LIMIT 1000').all()) {
    if (!waMap.has(row.inquiry_id)) waMap.set(row.inquiry_id, row);
  }
  inquiries = inquiries.map((inq) => {
    const e = emailMap.get(inq.id);
    const w = waMap.get(inq.id);
    return {
      ...inq,
      email_status: e?.status || 'none',
      email_error: e?.error_message || '',
      whatsapp_status: w?.status || 'none',
      whatsapp_error: w?.error_message || '',
    };
  });

  if (q) {
    inquiries = inquiries.filter((i) =>
      [
        i.id,
        i.full_name,
        i.company_name,
        i.email,
        i.country,
        `${i.phone_code || ''} ${i.phone_number || ''}`,
        i.product_name,
        i.message,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }
  if (status && status !== 'all') {
    inquiries = inquiries.filter((i) => String(i.status || '').toLowerCase() === status);
  }
  if (country && country !== 'all') {
    inquiries = inquiries.filter((i) => String(i.country || '').toLowerCase() === country);
  }
  if (dateFrom) {
    inquiries = inquiries.filter((i) => String(i.created_at || '').slice(0, 10) >= dateFrom);
  }
  if (dateTo) {
    inquiries = inquiries.filter((i) => String(i.created_at || '').slice(0, 10) <= dateTo);
  }

  res.json({ inquiries, newCount });
});

router.get('/settings', requireAuth, (_req, res) => {
  const db = getDb();
  const settings = getPublishedInquirySettings(db);
  res.json({ settings: { ...settings, receivingWhatsapp: settings.receivingMobile } });
});

router.put('/settings', requireAuth, requireCsrf, (req, res) => {
  const db = getDb();
  const prevSettings = getPublishedInquirySettings(db);
  const b = req.body || {};

  const receivingEmail = String(b.receivingEmail ?? prevSettings.receivingEmail ?? '').trim();
  const receivingMobile = String(b.receivingWhatsapp ?? b.receivingMobile ?? prevSettings.receivingMobile ?? '').trim();
  const emailNotificationsEnabled = b.emailNotificationsEnabled !== undefined ? Boolean(b.emailNotificationsEnabled) : prevSettings.emailNotificationsEnabled;
  const mobileNotificationsEnabled = b.mobileNotificationsEnabled !== undefined ? Boolean(b.mobileNotificationsEnabled) : prevSettings.mobileNotificationsEnabled;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(receivingEmail)) {
    return res.status(400).json({ error: 'Please enter a valid receiving email address.' });
  }
  const mobileDigits = receivingMobile.replace(/\D/g, '');
  if (!receivingMobile || mobileDigits.length < 7 || mobileDigits.length > 16) {
    return res.status(400).json({ error: 'Please enter a valid receiving mobile number with country code (e.g. +91 6355925557).' });
  }

  const now = new Date().toISOString();
  const nextSettings = {
    receivingEmail,
    receivingMobile,
    emailNotificationsEnabled,
    mobileNotificationsEnabled,
    updatedAt: now,
  };
  const jsonStr = JSON.stringify(nextSettings);

  db.prepare(`
    UPDATE site_configs
    SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
    WHERE key = 'inquiry_settings'
  `).run(jsonStr, jsonStr, now, now);

  // Also keep Admin Settings WhatsApp number synchronized when updated here
  try {
    db.prepare(`
      UPDATE admin_security_settings
      SET whatsapp_number = ?, updated_at = ?
      WHERE user_id = ?
    `).run(receivingMobile, now, req.user.id);
  } catch {
    // non-fatal
  }

  // Sync receivingEmail into contact_page_config.form.notificationEmail cleanly
  try {
    const cRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'contact_page_config'").get();
    if (cRow) {
      const cDraft = JSON.parse(cRow.draft_value || '{}');
      const cPub = JSON.parse(cRow.published_value || '{}');
      if (cDraft.form) cDraft.form.notificationEmail = receivingEmail;
      if (cPub.form) cPub.form.notificationEmail = receivingEmail;
      db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = 'contact_page_config'")
        .run(JSON.stringify(cDraft), JSON.stringify(cPub), now);
    }
  } catch {
    // non-fatal
  }

  exportPublishedIntegrationBundle(db);

  recordSiteConfigChange(db, {
    key: 'inquiry_settings',
    pageSlug: 'contact',
    pageName: 'Contact Us',
    sectionName: 'Inquiry Settings',
    prevVal: prevSettings,
    nextVal: nextSettings,
    action: 'approve_publish',
    adminUser: req.user.email,
    isLive: true,
    isFinalApproved: true,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'INQUIRY_SETTINGS_UPDATED',
    targetType: 'inquiry_settings',
    details: `Updated inquiry notification recipients: Email="${receivingEmail}", Mobile="${receivingMobile}"`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, settings: { ...nextSettings, receivingWhatsapp: nextSettings.receivingMobile } });
});

router.get('/notifications', requireAuth, (_req, res) => {
  const db = getDb();
  const notifications = db.prepare('SELECT * FROM email_notifications ORDER BY created_at DESC LIMIT 200').all();
  const mobileNotifications = db.prepare('SELECT * FROM mobile_notifications ORDER BY created_at DESC LIMIT 200').all();
  res.json({
    notifications,
    mobileNotifications,
    configStatus: getNotificationConfigSummary(db),
  });
});

router.post('/:id/retry-notifications', requireAuth, requireCsrf, async (req, res) => {
  const db = getDb();
  const inquiryRow = db.prepare('SELECT * FROM export_inquiries WHERE id = ?').get(req.params.id);
  if (!inquiryRow) return res.status(404).json({ error: 'Inquiry not found.' });

  const channel = ['email', 'whatsapp', 'all'].includes(String(req.body?.channel || 'all'))
    ? String(req.body?.channel || 'all')
    : 'all';
  const settings = getPublishedInquirySettings(db);
  const existingEmail = db.prepare('SELECT * FROM email_notifications WHERE inquiry_id = ? ORDER BY created_at DESC LIMIT 1').get(inquiryRow.id);
  const existingWa = db.prepare('SELECT * FROM mobile_notifications WHERE inquiry_id = ? ORDER BY created_at DESC LIMIT 1').get(inquiryRow.id);

  let emailResult = null;
  let whatsappResult = null;

  if (channel === 'all' || channel === 'email') {
    emailResult = await retryEmailNotification(db, {
      inquiryRow,
      existingLogRow: existingEmail,
      recipientEmail: settings.receivingEmail,
    });
  }
  if (channel === 'all' || channel === 'whatsapp') {
    whatsappResult = await retryMobileNotification(db, {
      inquiryRow,
      existingLogRow: existingWa,
      recipientMobile: settings.receivingMobile,
    });
  }

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'INQUIRY_NOTIFICATION_RETRIED',
    targetType: 'inquiry',
    targetId: inquiryRow.id,
    details: `Retried ${channel} notifications for ${inquiryRow.id}: email=${emailResult?.status || 'skipped'}, whatsapp=${whatsappResult?.status || 'skipped'}`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, inquiryId: inquiryRow.id, emailResult, whatsappResult });
});

router.post('/notifications/retry-failed', requireAuth, requireCsrf, async (req, res) => {
  const db = getDb();
  const settings = getPublishedInquirySettings(db);
  const failedEmails = db.prepare("SELECT * FROM email_notifications WHERE status IN ('failed', 'not_configured', 'queued_local') ORDER BY created_at DESC LIMIT 50").all();
  const failedWa = db.prepare("SELECT * FROM mobile_notifications WHERE status IN ('failed', 'not_configured', 'queued_local') ORDER BY created_at DESC LIMIT 50").all();

  const summary = { emailAttempted: 0, emailSent: 0, whatsappAttempted: 0, whatsappSent: 0 };
  for (const logRow of failedEmails) {
    const inq = db.prepare('SELECT * FROM export_inquiries WHERE id = ?').get(logRow.inquiry_id);
    if (!inq) continue;
    summary.emailAttempted++;
    const r = await retryEmailNotification(db, { inquiryRow: inq, existingLogRow: logRow, recipientEmail: settings.receivingEmail });
    if (r.status === 'sent') summary.emailSent++;
  }
  for (const logRow of failedWa) {
    const inq = db.prepare('SELECT * FROM export_inquiries WHERE id = ?').get(logRow.inquiry_id);
    if (!inq) continue;
    summary.whatsappAttempted++;
    const r = await retryMobileNotification(db, { inquiryRow: inq, existingLogRow: logRow, recipientMobile: settings.receivingMobile });
    if (r.status === 'sent') summary.whatsappSent++;
  }

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'INQUIRY_NOTIFICATIONS_BULK_RETRY',
    targetType: 'inquiry_settings',
    details: `Retried failed inquiry notifications: ${JSON.stringify(summary)}`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, summary });
});

router.post('/test-notifications', requireAuth, requireCsrf, async (req, res) => {
  const db = getDb();
  const settings = getPublishedInquirySettings(db);
  const testId = `TEST_${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const now = new Date().toISOString();
  const testPayload = {
    fullName: 'Admin Notification Test',
    country: 'India',
    companyName: 'Vedanta International Verification',
    email: settings.receivingEmail,
    phoneCode: '+91',
    phoneNumber: '6355925557',
    phoneFull: '+91 6355925557',
    productName: 'Test Export Inquiry Dispatch',
    message: 'Automated 3-channel delivery verification from Admin Panel.',
    createdAt: now,
  };

  const [emailRes, waRes] = await Promise.all([
    dispatchBusinessInquiryNotification(db, {
      inquiryId: testId,
      recipientEmail: settings.receivingEmail,
      inquiryData: testPayload,
    }),
    dispatchMobileInquiryNotification(db, {
      inquiryId: testId,
      recipientMobile: settings.receivingMobile,
      inquiryData: testPayload,
    }),
  ]);

  res.json({
    success: true,
    testId,
    configStatus: getNotificationConfigSummary(db),
    emailResult: { status: emailRes.status, recipient: emailRes.recipientEmail, errorMessage: emailRes.errorMessage },
    whatsappResult: { status: waRes.status, recipient: waRes.recipientMobile, channel: waRes.channel, errorMessage: waRes.errorMessage },
  });
});

router.patch('/:id/status', requireAuth, requireCsrf, (req, res) => {
  const db = getDb();
  const status = ['new', 'reviewed', 'quoted', 'closed'].includes(String(req.body?.status)) ? String(req.body.status) : 'new';
  const resUpd = db.prepare('UPDATE export_inquiries SET status = ? WHERE id = ?').run(status, req.params.id);
  if (resUpd.changes === 0) return res.status(404).json({ error: 'Inquiry not found.' });
  res.json({ success: true, status });
});

router.delete('/:id', requireAuth, requireCsrf, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM export_inquiries WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
