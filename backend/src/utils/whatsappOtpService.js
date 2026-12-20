import { config } from '../config.js';
import { decryptSecret } from './security.js';

function getDefaultWhatsappNumber(db) {
  try {
    const row = db.prepare("SELECT published_value FROM site_configs WHERE key = 'inquiry_settings'").get();
    if (row?.published_value) {
      const parsed = JSON.parse(row.published_value);
      const mobile = String(parsed?.receivingMobile || parsed?.receivingWhatsapp || '').trim();
      if (mobile) return mobile;
    }
  } catch {
    // ignore parse failure
  }
  return '+91 6355925557';
}

export function getOrInitAdminSecuritySettings(db, userId) {
  const existing = db.prepare('SELECT * FROM admin_security_settings WHERE user_id = ?').get(userId);
  if (existing) return existing;

  const now = new Date().toISOString();
  const defaultWhatsapp = getDefaultWhatsappNumber(db);
  db.prepare(`
    INSERT OR IGNORE INTO admin_security_settings (
      user_id, otp_enabled, whatsapp_number, whatsapp_provider,
      whatsapp_phone_number_id, whatsapp_api_token_enc, whatsapp_template_name, whatsapp_webhook_url, updated_at
    ) VALUES (?, 0, ?, 'meta_cloud_api', '', '', 'admin_login_otp', '', ?)
  `).run(userId, defaultWhatsapp, now);

  return db.prepare('SELECT * FROM admin_security_settings WHERE user_id = ?').get(userId);
}

export function isWhatsappApiConfigured(settingsRow) {
  if (!settingsRow) return false;
  const provider = String(settingsRow.whatsapp_provider || 'meta_cloud_api');
  const savedToken = decryptSecret(settingsRow.whatsapp_api_token_enc || '', config.sessionSecret);
  const envToken = String(process.env.WHATSAPP_API_TOKEN || '').trim();
  const envPhoneId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const envWebhook = String(process.env.WHATSAPP_OTP_WEBHOOK_URL || '').trim();

  if (provider === 'webhook') {
    const webhookUrl = String(settingsRow.whatsapp_webhook_url || envWebhook || '').trim();
    return /^https?:\/\/.+/i.test(webhookUrl);
  }

  const phoneNumberId = String(settingsRow.whatsapp_phone_number_id || envPhoneId || '').trim();
  const accessToken = String(savedToken || envToken || '').trim();
  return Boolean(phoneNumberId && accessToken);
}

export function maskWhatsappNumber(phone) {
  const clean = String(phone || '').trim();
  if (!clean) return 'configured WhatsApp number';
  const digits = clean.replace(/\s+/g, '');
  if (digits.length <= 4) return '••••';
  const tail = digits.slice(-4);
  const prefix = digits.startsWith('+') ? digits.slice(0, 3) + ' ' : '';
  return `${prefix}••••••${tail}`;
}

export function maskApiToken(settingsRow) {
  const token = decryptSecret(settingsRow?.whatsapp_api_token_enc || '', config.sessionSecret);
  if (!token) return '';
  if (token.length <= 6) return '••••••';
  return `••••••${token.slice(-4)}`;
}

export async function sendWhatsappOtp({ settingsRow, toNumber, otpCode }) {
  const provider = String(settingsRow?.whatsapp_provider || 'meta_cloud_api');
  const savedToken = decryptSecret(settingsRow?.whatsapp_api_token_enc || '', config.sessionSecret);
  const accessToken = String(savedToken || process.env.WHATSAPP_API_TOKEN || '').trim();
  const normalizedPhone = String(toNumber || '').replace(/[^\d]/g, '');

  if (!normalizedPhone) {
    throw new Error('WhatsApp number is missing for OTP delivery.');
  }

  if (provider === 'webhook') {
    const webhookUrl = String(settingsRow?.whatsapp_webhook_url || process.env.WHATSAPP_OTP_WEBHOOK_URL || '').trim();
    if (!/^https?:\/\/.+/i.test(webhookUrl)) {
      throw new Error('WhatsApp OTP webhook URL is not configured.');
    }
    const headers = { 'Content-Type': 'application/json' };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const resp = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        purpose: 'admin_login_otp',
        to: toNumber,
        phoneDigits: normalizedPhone,
        otp: otpCode,
        message: `Your Vedanta International Admin verification code is ${otpCode}. It expires in 5 minutes.`,
      }),
    });
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      throw new Error(`WhatsApp webhook rejected OTP delivery (${resp.status}): ${errBody.slice(0, 140)}`);
    }
    return { delivered: true, provider: 'webhook' };
  }

  const phoneNumberId = String(settingsRow?.whatsapp_phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  if (!phoneNumberId || !accessToken) {
    throw new Error('WhatsApp Business Cloud API credentials are not configured.');
  }

  const templateName = String(settingsRow?.whatsapp_template_name || 'admin_login_otp').trim();
  const endpoint = `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`;
  const payload = templateName
    ? {
        messaging_product: 'whatsapp',
        to: normalizedPhone,
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'en_US' },
          components: [
            {
              type: 'body',
              parameters: [{ type: 'text', text: otpCode }],
            },
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        to: normalizedPhone,
        type: 'text',
        text: {
          preview_url: false,
          body: `Vedanta International Admin OTP: ${otpCode}. Valid for 5 minutes.`,
        },
      };

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`WhatsApp Cloud API error (${resp.status}): ${errText.slice(0, 160)}`);
  }

  return { delivered: true, provider: 'meta_cloud_api' };
}
