import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { dispatchBusinessInquiryNotification, dispatchMobileInquiryNotification } from '../utils/emailNotifier.js';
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

  const fullName = String(b.fullName || '').trim();
  const email = String(b.email || '').trim();
  const companyName = String(b.companyName || '').trim();
  const country = String(b.country || '').trim();
  const phoneCode = String(b.phoneCode || '').trim();
  const phoneNumber = String(b.phoneNumber || '').trim();
  const categorySlug = String(b.categorySlug || b.categoryName || b.productCategory || '').trim();
  const productName = String(b.productName || b.productInquiry || '').trim();
  const rawQuantity = String(b.quantity || b.orderQuantity || '').trim();
  const quantityUnit = String(b.quantityUnit || '').trim();
  const packagingPreference = String(b.packagingPreference || '').trim();
  const destinationPort = String(b.destinationPort || '').trim();
  const message = String(b.message || b.additionalRequirements || b.additionalDetails || '').trim();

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

  // Prevent accidental duplicate submissions within 2 minutes
  const cutoffIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const dup = db.prepare(`
    SELECT id FROM export_inquiries
    WHERE lower(email) = lower(?) AND lower(product_name) = lower(?) AND created_at > ?
    ORDER BY created_at DESC LIMIT 1
  `).get(email, productName, cutoffIso);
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

  db.prepare(`
    INSERT INTO export_inquiries (
      id, product_id, product_name, category_slug, full_name, email,
      company_name, country, quantity, quantity_unit, packaging_preference, destination_port,
      incoterm, message, source_url, source_type, phone_code, phone_number, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)
  `).run(
    id,
    String(b.productId || '').trim(),
    productName,
    categorySlug,
    fullName,
    email,
    companyName || '—',
    country,
    formattedQuantity,
    quantityUnit,
    packagingPreference,
    destinationPort,
    String(b.incoterm || 'FOB').trim(),
    message || (packagingPreference ? `Packaging: ${packagingPreference}` : 'Business inquiry submitted'),
    String(b.sourceUrl || req.headers.referer || '').slice(0, 300),
    sourceType,
    phoneCode,
    phoneNumber,
    now
  );

  // Dispatch notifications to company's configured receiving email and mobile number
  const inquirySettings = getPublishedInquirySettings(db);
  const recipientEmail = inquirySettings.receivingEmail;
  const recipientMobile = inquirySettings.receivingMobile;
  const payloadData = {
    fullName,
    companyName: companyName || '—',
    email,
    country,
    phoneCode,
    phoneNumber,
    phoneFull: `${phoneCode} ${phoneNumber}`.trim(),
    productName,
    quantity: formattedQuantity,
    packagingPreference,
    destinationPort,
    message: message || (packagingPreference ? `Packaging: ${packagingPreference}` : 'Business inquiry submitted'),
    createdAt: now,
  };

  const emailDispatch = inquirySettings.emailNotificationsEnabled
    ? await dispatchBusinessInquiryNotification(db, {
        inquiryId: id,
        recipientEmail,
        inquiryData: payloadData,
      })
    : { id: null, status: 'disabled', recipientEmail, errorMessage: '' };

  if (emailDispatch.status === 'failed') {
    db.prepare('DELETE FROM export_inquiries WHERE id = ?').run(id);
    return res.status(502).json({
      error: `We could not send the email notification (${emailDispatch.errorMessage || 'SMTP failure'}). Please try again or contact ${recipientEmail} directly.`,
    });
  }

  const mobileDispatch = inquirySettings.mobileNotificationsEnabled
    ? await dispatchMobileInquiryNotification(db, {
        inquiryId: id,
        recipientMobile,
        inquiryData: payloadData,
      })
    : { id: null, status: 'disabled', channel: 'sms_whatsapp', recipientMobile, errorMessage: '' };

  if (mobileDispatch.status === 'failed') {
    db.prepare('DELETE FROM export_inquiries WHERE id = ?').run(id);
    return res.status(502).json({
      error: `We could not send the mobile alert (${mobileDispatch.errorMessage || 'Mobile gateway failure'}). Please try again shortly.`,
    });
  }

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
  res.json({ notifications, mobileNotifications });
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
