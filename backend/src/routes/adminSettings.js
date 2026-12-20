import express from 'express';
import { config } from '../config.js';
import { getDb, logActivity } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { ensureInquirySettings } from '../db/seed.js';
import {
  encryptSecret,
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from '../utils/security.js';
import {
  getOrInitAdminSecuritySettings,
  isWhatsappApiConfigured,
  maskApiToken,
} from '../utils/whatsappOtpService.js';

const router = express.Router();
router.use(requireAuth);
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  next();
});

function parseBoolFlag(value, fallback = false) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  const s = String(value).trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'on' || s === 'yes') return true;
  if (s === 'false' || s === '0' || s === 'off' || s === 'no') return false;
  return fallback;
}

function formatAdminSettingsResponse(db, userId) {
  const userRow = db.prepare(`
    SELECT id, name, login_id, email, secondary_email, role, created_at, updated_at, last_login_at
    FROM users WHERE id = ?
  `).get(userId);
  if (!userRow) return null;

  const sec = getOrInitAdminSecuritySettings(db, userId);

  return {
    loginId: userRow.login_id || userRow.name,
    name: userRow.name,
    email: userRow.email,
    secondaryEmail: userRow.secondary_email || '',
    role: userRow.role,
    otpEnabled: Boolean(sec?.otp_enabled),
    whatsappNumber: String(sec?.whatsapp_number || '+91 6355925557'),
    whatsappProvider: String(sec?.whatsapp_provider || 'meta_cloud_api'),
    whatsappPhoneNumberId: String(sec?.whatsapp_phone_number_id || ''),
    whatsappTemplateName: String(sec?.whatsapp_template_name || 'admin_login_otp'),
    whatsappWebhookUrl: String(sec?.whatsapp_webhook_url || ''),
    hasWhatsappApiToken: Boolean(sec?.whatsapp_api_token_enc || process.env.WHATSAPP_API_TOKEN),
    maskedWhatsappApiToken: maskApiToken(sec),
    whatsappApiConfigured: isWhatsappApiConfigured(sec),
    passwordUpdatedAt: userRow.updated_at,
    lastLoginAt: userRow.last_login_at,
    settingsUpdatedAt: sec?.updated_at || userRow.updated_at,
  };
}

router.get('/', (req, res) => {
  const db = getDb();
  const settings = formatAdminSettingsResponse(db, req.user.id);
  if (!settings) return res.status(404).json({ error: 'Admin account not found.' });
  res.json({ settings });
});

router.put('/', requireCsrf, (req, res) => {
  const db = getDb();
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!userRow) return res.status(404).json({ error: 'Admin account not found.' });

  const secRow = getOrInitAdminSecuritySettings(db, userRow.id);
  const b = req.body || {};

  const nextLoginId = String(b.loginId ?? (userRow.login_id || userRow.name) ?? '').trim();
  const nextEmail = String(b.email ?? userRow.email ?? '').trim().toLowerCase();
  const nextSecondaryEmail = String(b.secondaryEmail ?? userRow.secondary_email ?? '').trim().toLowerCase();
  const nextWhatsapp = String(b.whatsappNumber ?? secRow.whatsapp_number ?? '').trim();
  const nextOtpEnabled = parseBoolFlag(b.otpEnabled, Boolean(secRow.otp_enabled));

  const nextProvider = b.whatsappProvider === 'webhook' ? 'webhook' : 'meta_cloud_api';
  const nextPhoneNumberId = String(b.whatsappPhoneNumberId ?? secRow.whatsapp_phone_number_id ?? '').trim();
  const nextTemplateName = String(b.whatsappTemplateName ?? secRow.whatsapp_template_name ?? 'admin_login_otp').trim() || 'admin_login_otp';
  const nextWebhookUrl = String(b.whatsappWebhookUrl ?? secRow.whatsapp_webhook_url ?? '').trim();
  const newRawApiToken = typeof b.whatsappApiToken === 'string' ? b.whatsappApiToken.trim() : '';

  const currentPassword = String(b.currentPassword || '');
  const newPassword = String(b.newPassword || '');
  const confirmPassword = String(b.confirmPassword ?? newPassword);
  const wantsPasswordChange = Boolean(newPassword);

  // Validation before any DB writes
  if (!nextLoginId || nextLoginId.length < 3 || nextLoginId.length > 80) {
    return res.status(400).json({ error: 'Login ID must be between 3 and 80 characters.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
    return res.status(400).json({ error: 'Please enter a valid registered Email Address.' });
  }
  if (nextSecondaryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextSecondaryEmail)) {
    return res.status(400).json({ error: 'Please enter a valid Secondary Admin Email Address (or leave blank).' });
  }
  if (nextSecondaryEmail && nextSecondaryEmail === nextEmail) {
    return res.status(400).json({ error: 'Secondary Admin Email must be different from the primary Email Address.' });
  }
  const whatsappDigits = nextWhatsapp.replace(/\D/g, '');
  if (!nextWhatsapp || whatsappDigits.length < 7 || whatsappDigits.length > 16) {
    return res.status(400).json({ error: 'Please enter a valid WhatsApp Number with country code (e.g. +91 6355925557).' });
  }
  if (nextWebhookUrl && !/^https?:\/\/.+/i.test(nextWebhookUrl)) {
    return res.status(400).json({ error: 'WhatsApp API Webhook URL must start with http:// or https://.' });
  }

  // Uniqueness checks against other user rows (if multiple exist)
  const dupEmail = db.prepare(
    'SELECT id FROM users WHERE (LOWER(email) = ? OR (secondary_email != \'\' AND LOWER(secondary_email) = ?)) AND id != ?'
  ).get(nextEmail, nextEmail, userRow.id);
  if (dupEmail) {
    return res.status(409).json({ error: 'That Email Address is already in use by another account.' });
  }
  if (nextSecondaryEmail) {
    const dupSecondary = db.prepare(
      'SELECT id FROM users WHERE (LOWER(email) = ? OR (secondary_email != \'\' AND LOWER(secondary_email) = ?)) AND id != ?'
    ).get(nextSecondaryEmail, nextSecondaryEmail, userRow.id);
    if (dupSecondary) {
      return res.status(409).json({ error: 'That Secondary Email Address is already in use by another account.' });
    }
  }
  const dupLogin = db.prepare('SELECT id FROM users WHERE LOWER(login_id) = ? AND id != ?').get(nextLoginId.toLowerCase(), userRow.id);
  if (dupLogin) {
    return res.status(409).json({ error: 'That Login ID is already in use by another account.' });
  }

  let nextPasswordHash = userRow.password_hash;
  if (wantsPasswordChange) {
    if (!currentPassword) {
      return res.status(400).json({ error: 'Please enter your Current Password to set a new password.' });
    }
    if (!verifyPassword(currentPassword, userRow.password_hash)) {
      return res.status(400).json({ error: 'Current Password is incorrect.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New Password and Confirm Password do not match.' });
    }
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({ error: strength.message });
    }
    nextPasswordHash = hashPassword(newPassword);
  }

  const nextTokenEnc = newRawApiToken
    ? encryptSecret(newRawApiToken, config.sessionSecret)
    : (secRow.whatsapp_api_token_enc || '');

  const now = new Date().toISOString();
  const changedFields = [];
  if (nextLoginId !== (userRow.login_id || userRow.name)) changedFields.push('Login ID');
  if (nextEmail !== userRow.email) changedFields.push('Email Address');
  if (nextSecondaryEmail !== (userRow.secondary_email || '')) changedFields.push('Secondary Email');
  if (wantsPasswordChange) changedFields.push('Password');
  if (nextOtpEnabled !== Boolean(secRow.otp_enabled)) changedFields.push(`OTP (${nextOtpEnabled ? 'ON' : 'OFF'})`);
  if (nextWhatsapp !== secRow.whatsapp_number) changedFields.push('WhatsApp Number');
  if (
    nextProvider !== secRow.whatsapp_provider ||
    nextPhoneNumberId !== (secRow.whatsapp_phone_number_id || '') ||
    nextWebhookUrl !== (secRow.whatsapp_webhook_url || '') ||
    Boolean(newRawApiToken)
  ) {
    changedFields.push('WhatsApp API Config');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      UPDATE users
      SET login_id = ?, email = ?, secondary_email = ?, password_hash = ?, updated_at = ?
      WHERE id = ?
    `).run(nextLoginId, nextEmail, nextSecondaryEmail, nextPasswordHash, now, userRow.id);

    db.prepare(`
      INSERT INTO admin_security_settings (
        user_id, otp_enabled, whatsapp_number, whatsapp_provider,
        whatsapp_phone_number_id, whatsapp_api_token_enc, whatsapp_template_name, whatsapp_webhook_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        otp_enabled = excluded.otp_enabled,
        whatsapp_number = excluded.whatsapp_number,
        whatsapp_provider = excluded.whatsapp_provider,
        whatsapp_phone_number_id = excluded.whatsapp_phone_number_id,
        whatsapp_api_token_enc = excluded.whatsapp_api_token_enc,
        whatsapp_template_name = excluded.whatsapp_template_name,
        whatsapp_webhook_url = excluded.whatsapp_webhook_url,
        updated_at = excluded.updated_at
    `).run(
      userRow.id,
      nextOtpEnabled ? 1 : 0,
      nextWhatsapp,
      nextProvider,
      nextPhoneNumberId,
      nextTokenEnc,
      nextTemplateName,
      nextWebhookUrl,
      now
    );

    if (wantsPasswordChange) {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(userRow.id, req.session.id);
    }

    // Keep inquiry notification WhatsApp number synchronized (non-fatal)
    try {
      ensureInquirySettings(db);
      const inqRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'inquiry_settings'").get();
      if (inqRow) {
        const pubInq = JSON.parse(inqRow.published_value || '{}');
        const draftInq = JSON.parse(inqRow.draft_value || '{}');
        pubInq.receivingMobile = nextWhatsapp;
        pubInq.updatedAt = now;
        draftInq.receivingMobile = nextWhatsapp;
        draftInq.updatedAt = now;
        db.prepare(`
          UPDATE site_configs
          SET draft_value = ?, published_value = ?, updated_at = ?, published_at = ?
          WHERE key = 'inquiry_settings'
        `).run(JSON.stringify(draftInq), JSON.stringify(pubInq), now, now);
      }
    } catch (syncErr) {
      console.warn('[AdminSettings Inquiry Sync Warning]', syncErr?.message || syncErr);
    }

    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    console.error('[AdminSettings Save Error]', err);
    return res.status(500).json({ error: err?.message || 'Failed to save admin settings.' });
  }

  logActivity(db, {
    userId: userRow.id,
    userEmail: nextEmail,
    action: 'ADMIN_SETTINGS_UPDATED',
    targetType: 'admin_settings',
    targetId: userRow.id,
    details: changedFields.length > 0
      ? `Updated Admin Settings: ${changedFields.join(', ')}`
      : 'Saved Admin Settings',
    ipAddress: getClientIp(req),
  });

  const updated = formatAdminSettingsResponse(db, userRow.id);
  return res.json({
    success: true,
    message: wantsPasswordChange
      ? 'Admin settings and new password saved securely.'
      : 'Admin settings saved securely.',
    settings: updated,
  });
});

router.post('/clear-whatsapp-token', requireCsrf, (req, res) => {
  const db = getDb();
  const now = new Date().toISOString();
  getOrInitAdminSecuritySettings(db, req.user.id);
  db.prepare(`
    UPDATE admin_security_settings
    SET whatsapp_api_token_enc = '', updated_at = ?
    WHERE user_id = ?
  `).run(now, req.user.id);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'ADMIN_WHATSAPP_TOKEN_CLEARED',
    targetType: 'admin_settings',
    targetId: req.user.id,
    details: 'Cleared stored WhatsApp Business API token',
    ipAddress: getClientIp(req),
  });

  return res.json({ success: true, settings: formatAdminSettingsResponse(db, req.user.id) });
});

export default router;
