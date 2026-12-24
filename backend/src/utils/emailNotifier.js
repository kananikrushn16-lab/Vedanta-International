import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';
import { config } from '../config.js';
import { decryptSecret } from './security.js';

export const INQUIRY_EMAIL_SUBJECT = 'New Business Inquiry – Vedanta International';

function sanitizeHeader(val = '') {
  return String(val || '').replace(/[\r\n\0]+/g, ' ').trim();
}

function escapeHtml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function encodeMimeHeader(value = '') {
  const clean = sanitizeHeader(value);
  return /^[\x20-\x7E]*$/.test(clean)
    ? clean
    : `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function dotStuff(str = '') {
  return String(str)
    .replace(/\r?\n/g, '\r\n')
    .replace(/^\./gm, '..');
}

/**
 * RFC-5321 SMTP transport supporting:
 * - Implicit TLS (port 465 or SMTP_SECURE=true)
 * - STARTTLS upgrade on plain ports (e.g. 587 / 25)
 * - AUTH LOGIN & AUTH PLAIN
 * - Multipart HTML + plain-text email with UTF-8 headers
 */
export function sendSmtpMail({
  host,
  port,
  secure,
  user,
  pass,
  from,
  to,
  replyTo,
  subject,
  text,
  html,
}) {
  return new Promise((resolve, reject) => {
    const portNum = Number(port) || (secure ? 465 : 587);
    const implicitTls = Boolean(secure) || portNum === 465;
    const cleanFrom = sanitizeHeader(from);
    const cleanTo = sanitizeHeader(to);
    const cleanReplyTo = sanitizeHeader(replyTo);
    const boundary = `----=_VedantaIntl_${crypto.randomBytes(12).toString('hex')}`;

    const rawMime = [
      `From: ${encodeMimeHeader('Vedanta International')} <${cleanFrom}>`,
      `To: <${cleanTo}>`,
      ...(cleanReplyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanReplyTo) ? [`Reply-To: <${cleanReplyTo}>`] : []),
      `Subject: ${encodeMimeHeader(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${crypto.randomUUID()}@vedantainternational.com>`,
      `MIME-Version: 1.0`,
      html
        ? `Content-Type: multipart/alternative; boundary="${boundary}"`
        : `Content-Type: text/plain; charset=utf-8`,
      ``,
      ...(html
        ? [
            `--${boundary}`,
            `Content-Type: text/plain; charset=utf-8`,
            `Content-Transfer-Encoding: 8bit`,
            ``,
            dotStuff(text),
            `--${boundary}`,
            `Content-Type: text/html; charset=utf-8`,
            `Content-Transfer-Encoding: 8bit`,
            ``,
            dotStuff(html),
            `--${boundary}--`,
          ]
        : [dotStuff(text)]),
    ].join('\r\n');

    let socket = implicitTls
      ? tls.connect({ host, port: portNum, rejectUnauthorized: process.env.SMTP_REJECT_UNAUTHORIZED !== 'false' })
      : net.connect({ host, port: portNum });

    let finished = false;
    let buf = '';
    let state = 'GREETING'; // GREETING -> EHLO -> STARTTLS? -> EHLO_TLS -> AUTH -> MAIL -> RCPT -> DATA -> BODY -> QUIT
    let lastServerLine = '';
    let ehloCaps = '';

    const fail = (err) => {
      if (finished) return;
      finished = true;
      try { socket.destroy(); } catch { /* ignore */ }
      reject(err instanceof Error ? err : new Error(String(err || 'SMTP error')));
    };

    const succeed = (respLine) => {
      if (finished) return;
      finished = true;
      try { socket.end(); } catch { /* ignore */ }
      resolve({ delivered: true, smtpResponse: respLine });
    };

    const sendLine = (line) => {
      socket.write(`${line}\r\n`);
    };

    const attachSocketHandlers = (sock) => {
      sock.setTimeout(15000);
      sock.on('timeout', () => fail(new Error('SMTP connection timeout')));
      sock.on('error', fail);
      sock.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        while (true) {
          const nlIdx = buf.indexOf('\r\n');
          if (nlIdx === -1) break;
          const line = buf.slice(0, nlIdx);
          buf = buf.slice(nlIdx + 2);
          if (!line) continue;

          if (state === 'EHLO' || state === 'EHLO_TLS') {
            ehloCaps += `${line}\n`;
          }

          if (/^\d{3}-/.test(line)) {
            continue; // multi-line response continues
          }

          lastServerLine = line;
          const code = parseInt(line.slice(0, 3), 10);
          if (Number.isNaN(code) || code >= 400) {
            return fail(new Error(`SMTP error (${line})`));
          }

          if (state === 'GREETING') {
            state = 'EHLO';
            ehloCaps = '';
            sendLine('EHLO vedantainternational.com');
          } else if (state === 'EHLO') {
            if (!implicitTls && /STARTTLS/i.test(ehloCaps)) {
              state = 'STARTTLS';
              sendLine('STARTTLS');
            } else if (user && pass) {
              state = 'AUTH_USER';
              sendLine('AUTH LOGIN');
            } else {
              state = 'MAIL_FROM';
              sendLine(`MAIL FROM:<${cleanFrom}>`);
            }
          } else if (state === 'STARTTLS') {
            const plainSock = socket;
            plainSock.removeAllListeners('data');
            plainSock.removeAllListeners('error');
            plainSock.removeAllListeners('timeout');
            buf = '';
            socket = tls.connect({
              socket: plainSock,
              servername: host,
              rejectUnauthorized: process.env.SMTP_REJECT_UNAUTHORIZED !== 'false',
            }, () => {
              state = 'EHLO_TLS';
              ehloCaps = '';
              sendLine('EHLO vedantainternational.com');
            });
            attachSocketHandlers(socket);
            return;
          } else if (state === 'EHLO_TLS') {
            if (user && pass) {
              state = 'AUTH_USER';
              sendLine('AUTH LOGIN');
            } else {
              state = 'MAIL_FROM';
              sendLine(`MAIL FROM:<${cleanFrom}>`);
            }
          } else if (state === 'AUTH_USER') {
            state = 'AUTH_PASS';
            sendLine(Buffer.from(user, 'utf8').toString('base64'));
          } else if (state === 'AUTH_PASS') {
            state = 'MAIL_FROM';
            sendLine(`MAIL FROM:<${cleanFrom}>`);
          } else if (state === 'MAIL_FROM') {
            state = 'RCPT_TO';
            sendLine(`RCPT TO:<${cleanTo}>`);
          } else if (state === 'RCPT_TO') {
            state = 'DATA_CMD';
            sendLine('DATA');
          } else if (state === 'DATA_CMD') {
            state = 'DATA_BODY';
            socket.write(`${rawMime}\r\n.\r\n`);
          } else if (state === 'DATA_BODY') {
            state = 'QUIT';
            sendLine('QUIT');
          } else if (state === 'QUIT') {
            succeed(lastServerLine);
            return;
          }
        }
      });
    };

    attachSocketHandlers(socket);
  });
}

export function formatSubmittedTimestamp(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return String(iso || new Date().toISOString());
  try {
    const formatted = d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
    return `${formatted} IST`;
  } catch {
    return d.toISOString();
  }
}

export function buildCompleteInquiryLines(inquiryId, inquiryData, fallbackIso) {
  const contactPhone = inquiryData.phoneFull || `${inquiryData.phoneCode || ''} ${inquiryData.phoneNumber || ''}`.trim() || 'Not provided';
  const lines = [
    `Reference ID: ${inquiryId}`,
    `Submission Date & Time: ${formatSubmittedTimestamp(inquiryData.createdAt || fallbackIso)}`,
    `Full Name: ${inquiryData.fullName}`,
    `Country: ${inquiryData.country}`,
    `Company Name: ${inquiryData.companyName || 'Not provided'}`,
    `Email Address: ${inquiryData.email}`,
    `Contact Number: ${contactPhone}`,
    `Product Name: ${inquiryData.productName}`,
  ];
  if (inquiryData.quantity) lines.push(`Quantity: ${inquiryData.quantity}`);
  if (inquiryData.packagingPreference) lines.push(`Packaging: ${inquiryData.packagingPreference}`);
  if (inquiryData.destinationPort) lines.push(`Destination Port: ${inquiryData.destinationPort}`);
  if (inquiryData.message) lines.push(`Additional Details: ${inquiryData.message}`);
  return lines;
}

function buildInquiryEmailHtml(inquiryId, inquiryData, fallbackIso) {
  const submittedAt = formatSubmittedTimestamp(inquiryData.createdAt || fallbackIso);
  const contactPhone = inquiryData.phoneFull || `${inquiryData.phoneCode || ''} ${inquiryData.phoneNumber || ''}`.trim() || 'Not provided';
  const rows = [
    ['Reference ID', inquiryId],
    ['Submission Date & Time', submittedAt],
    ['Full Name', inquiryData.fullName],
    ['Country', inquiryData.country],
    ['Company Name', inquiryData.companyName || 'Not provided'],
    ['Email Address', inquiryData.email],
    ['Contact Number', contactPhone],
    ['Product Name', inquiryData.productName],
    ...(inquiryData.quantity ? [['Quantity', inquiryData.quantity]] : []),
    ...(inquiryData.packagingPreference ? [['Packaging', inquiryData.packagingPreference]] : []),
    ...(inquiryData.destinationPort ? [['Destination Port', inquiryData.destinationPort]] : []),
    ['Additional Details', inquiryData.message || 'Not provided'],
  ];

  return `
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#F3F8FC;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">
  <div style="max-width:640px;margin:0 auto;background:#FFFFFF;border:1px solid #CFE7F5;border-radius:12px;overflow:hidden;">
    <div style="background:#0B3765;padding:20px 24px;color:#FFFFFF;">
      <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#8ED8F8;font-weight:700;">Vedanta International</div>
      <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;">New Business Inquiry (${escapeHtml(inquiryId)})</h1>
    </div>
    <div style="padding:22px 24px;">
      <p style="margin:0 0 16px;font-size:14px;color:#334155;">
        A customer submitted a new business inquiry via the Vedanta International website. Details are below:
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <tbody>
          ${rows.map(([k, v]) => `
            <tr>
              <td style="padding:9px 12px;border:1px solid #E2E8F0;background:#F8FAFC;font-weight:700;color:#0B3765;width:36%;vertical-align:top;">${escapeHtml(k)}</td>
              <td style="padding:9px 12px;border:1px solid #E2E8F0;color:#0F172A;white-space:pre-line;">${escapeHtml(v)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    <div style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:12px 24px;font-size:11px;color:#64748B;">
      Saved automatically in Vedanta International Admin Panel &bull; Reference ${escapeHtml(inquiryId)}
    </div>
  </div>
</body>
</html>`.trim();
}

function getWhatsappCredentials(db) {
  let dbFallback = {};
  try {
    const row = db.prepare('SELECT whatsapp_provider, whatsapp_phone_number_id, whatsapp_api_token_enc, whatsapp_webhook_url FROM admin_security_settings LIMIT 1').get();
    if (row) dbFallback = row;
  } catch { /* ignore */ }

  const envToken = String(process.env.WHATSAPP_CLOUD_TOKEN || process.env.WHATSAPP_API_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const savedToken = dbFallback.whatsapp_api_token_enc ? decryptSecret(dbFallback.whatsapp_api_token_enc, config.sessionSecret) : '';
  const cloudToken = envToken || savedToken;
  const phoneNumberId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || dbFallback.whatsapp_phone_number_id || '').trim();
  const graphVersion = String(process.env.WHATSAPP_GRAPH_VERSION || 'v21.0').trim();
  const templateName = String(process.env.WHATSAPP_INQUIRY_TEMPLATE_NAME || '').trim();
  const templateLang = String(process.env.WHATSAPP_INQUIRY_TEMPLATE_LANG || 'en').trim();
  const twilioSid = String(process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = String(process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = String(process.env.TWILIO_FROM_NUMBER || '').trim();
  const webhookUrl = String(process.env.WHATSAPP_WEBHOOK_URL || process.env.MOBILE_NOTIFY_WEBHOOK_URL || dbFallback.whatsapp_webhook_url || '').trim();

  return {
    cloudToken,
    phoneNumberId,
    graphVersion,
    templateName,
    templateLang,
    twilioSid,
    twilioToken,
    twilioFrom,
    webhookUrl,
  };
}

export function getNotificationConfigSummary(db) {
  const smtpHost = String(process.env.SMTP_HOST || '').trim();
  const smtpUser = String(process.env.SMTP_USER || '').trim();
  const smtpPass = String(process.env.SMTP_PASS || '').trim();
  const wa = getWhatsappCredentials(db);

  let whatsappProvider = 'none';
  if (wa.cloudToken && wa.phoneNumberId) whatsappProvider = wa.templateName ? 'meta_cloud_template' : 'meta_cloud_api';
  else if (wa.twilioSid && wa.twilioToken && wa.twilioFrom) whatsappProvider = 'twilio';
  else if (wa.webhookUrl) whatsappProvider = 'webhook';

  return {
    smtpConfigured: Boolean(smtpHost),
    smtpAuthConfigured: Boolean(smtpHost && smtpUser && smtpPass),
    smtpHost: smtpHost || null,
    smtpPort: Number(process.env.SMTP_PORT) || (process.env.SMTP_SECURE === 'true' ? 465 : 587),
    whatsappConfigured: whatsappProvider !== 'none',
    whatsappProvider,
    whatsappTemplateConfigured: Boolean(wa.templateName),
    whatsappTemplateName: wa.templateName || null,
  };
}

async function performEmailSend({ recipientEmail, inquiryId, inquiryData, createdAtIso }) {
  const cleanRecipient = sanitizeHeader(recipientEmail || 'info@vedantainternational.com') || 'info@vedantainternational.com';
  const subject = INQUIRY_EMAIL_SUBJECT;
  const bodyText = [
    `Vedanta International — New Business Inquiry (${inquiryId})`,
    `--------------------------------------------------`,
    ...buildCompleteInquiryLines(inquiryId, inquiryData, createdAtIso),
  ].join('\n');
  const bodyHtml = buildInquiryEmailHtml(inquiryId, inquiryData, createdAtIso);

  const smtpHost = String(process.env.SMTP_HOST || '').trim();
  if (!smtpHost) {
    return {
      status: 'not_configured',
      provider: 'smtp',
      recipientEmail: cleanRecipient,
      subject,
      bodyText,
      errorMessage: 'SMTP server not configured (set SMTP_HOST, SMTP_USER, SMTP_PASS in server environment).',
      sentAt: null,
      externalMessageId: '',
    };
  }

  try {
    const res = await sendSmtpMail({
      host: smtpHost,
      port: process.env.SMTP_PORT || 587,
      secure: process.env.SMTP_SECURE === 'true',
      user: String(process.env.SMTP_USER || '').trim(),
      pass: String(process.env.SMTP_PASS || ''),
      from: String(process.env.SMTP_FROM || process.env.SMTP_USER || cleanRecipient).trim(),
      to: cleanRecipient,
      replyTo: inquiryData.email,
      subject,
      text: bodyText,
      html: bodyHtml,
    });
    return {
      status: 'sent',
      provider: 'smtp',
      recipientEmail: cleanRecipient,
      subject,
      bodyText,
      errorMessage: '',
      sentAt: new Date().toISOString(),
      externalMessageId: String(res.smtpResponse || '').slice(0, 120),
    };
  } catch (err) {
    return {
      status: 'failed',
      provider: 'smtp',
      recipientEmail: cleanRecipient,
      subject,
      bodyText,
      errorMessage: err?.message || 'SMTP delivery failed',
      sentAt: null,
      externalMessageId: '',
    };
  }
}

async function performWhatsappSend(db, { recipientMobile, inquiryId, inquiryData, createdAtIso }) {
  const cleanMobile = sanitizeHeader(recipientMobile || process.env.WHATSAPP_RECIPIENT_NUMBER || '+91 6355925557') || '+91 6355925557';
  const submittedAt = formatSubmittedTimestamp(inquiryData.createdAt || createdAtIso);
  const contactPhone = inquiryData.phoneFull || `${inquiryData.phoneCode || ''} ${inquiryData.phoneNumber || ''}`.trim() || 'Not provided';
  const messageText = [
    `*New Business Inquiry – Vedanta International*`,
    ...buildCompleteInquiryLines(inquiryId, inquiryData, createdAtIso),
  ].join('\n');

  const creds = getWhatsappCredentials(db);

  if (creds.cloudToken && creds.phoneNumberId) {
    const normalizedDigits = cleanMobile.replace(/\D/g, '');
    const channel = creds.templateName ? 'whatsapp_cloud_template' : 'whatsapp_cloud';
    const provider = creds.templateName ? 'meta_cloud_template' : 'meta_cloud_api';

    try {
      const apiBody = creds.templateName
        ? {
            messaging_product: 'whatsapp',
            to: normalizedDigits,
            type: 'template',
            template: {
              name: creds.templateName,
              language: { code: creds.templateLang || 'en' },
              components: [
                {
                  type: 'body',
                  parameters: [
                    { type: 'text', text: String(inquiryData.fullName || 'N/A').slice(0, 1024) },
                    { type: 'text', text: String(inquiryData.country || 'N/A').slice(0, 1024) },
                    { type: 'text', text: String(inquiryData.companyName || 'Not provided').slice(0, 1024) },
                    { type: 'text', text: String(inquiryData.email || 'N/A').slice(0, 1024) },
                    { type: 'text', text: String(contactPhone).slice(0, 1024) },
                    { type: 'text', text: String(inquiryData.productName || 'N/A').slice(0, 1024) },
                    { type: 'text', text: String(inquiryData.message || 'None').slice(0, 1024) },
                    { type: 'text', text: String(submittedAt).slice(0, 1024) },
                  ],
                },
              ],
            },
          }
        : {
            messaging_product: 'whatsapp',
            to: normalizedDigits,
            type: 'text',
            text: { preview_url: false, body: messageText },
          };

      const r = await fetch(`https://graph.facebook.com/${encodeURIComponent(creds.graphVersion)}/${encodeURIComponent(creds.phoneNumberId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${creds.cloudToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(apiBody),
      });
      const respJson = await r.json().catch(() => ({}));
      if (!r.ok) {
        const msg = respJson?.error?.message || `HTTP ${r.status}`;
        throw new Error(`WhatsApp Cloud API error: ${String(msg).slice(0, 180)}`);
      }
      return {
        status: 'sent',
        channel,
        provider,
        recipientMobile: cleanMobile,
        messageText,
        errorMessage: '',
        sentAt: new Date().toISOString(),
        externalMessageId: String(respJson?.messages?.[0]?.id || ''),
      };
    } catch (err) {
      return {
        status: 'failed',
        channel,
        provider,
        recipientMobile: cleanMobile,
        messageText,
        errorMessage: err?.message || 'WhatsApp Cloud delivery failed',
        sentAt: null,
        externalMessageId: '',
      };
    }
  }

  if (creds.twilioSid && creds.twilioToken && creds.twilioFrom) {
    const channel = creds.twilioFrom.startsWith('whatsapp:') ? 'twilio_whatsapp' : 'twilio_sms';
    try {
      const normalizedTo = cleanMobile.replace(/[^\d+]/g, '');
      const toVal = creds.twilioFrom.startsWith('whatsapp:') && !normalizedTo.startsWith('whatsapp:')
        ? `whatsapp:${normalizedTo}`
        : normalizedTo;
      const body = new URLSearchParams({ From: creds.twilioFrom, To: toVal, Body: messageText });
      const auth = Buffer.from(`${creds.twilioSid}:${creds.twilioToken}`).toString('base64');
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(creds.twilioSid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
      const respJson = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(`Twilio error ${r.status}: ${String(respJson?.message || '').slice(0, 160)}`);
      }
      return {
        status: 'sent',
        channel,
        provider: 'twilio',
        recipientMobile: cleanMobile,
        messageText,
        errorMessage: '',
        sentAt: new Date().toISOString(),
        externalMessageId: String(respJson?.sid || ''),
      };
    } catch (err) {
      return {
        status: 'failed',
        channel,
        provider: 'twilio',
        recipientMobile: cleanMobile,
        messageText,
        errorMessage: err?.message || 'Twilio delivery failed',
        sentAt: null,
        externalMessageId: '',
      };
    }
  }

  if (/^https?:\/\/.+/i.test(creds.webhookUrl)) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (creds.cloudToken) headers.Authorization = `Bearer ${creds.cloudToken}`;
      const r = await fetch(creds.webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event: 'new_business_inquiry',
          inquiryId,
          channel: 'whatsapp',
          recipientMobile: cleanMobile,
          recipientWhatsapp: cleanMobile,
          message: messageText,
          inquiryData,
        }),
      });
      if (!r.ok) {
        const errTxt = await r.text().catch(() => '');
        throw new Error(`WhatsApp webhook error ${r.status}: ${errTxt.slice(0, 120)}`);
      }
      return {
        status: 'sent',
        channel: 'whatsapp_webhook',
        provider: 'webhook',
        recipientMobile: cleanMobile,
        messageText,
        errorMessage: '',
        sentAt: new Date().toISOString(),
        externalMessageId: '',
      };
    } catch (err) {
      return {
        status: 'failed',
        channel: 'whatsapp_webhook',
        provider: 'webhook',
        recipientMobile: cleanMobile,
        messageText,
        errorMessage: err?.message || 'WhatsApp webhook delivery failed',
        sentAt: null,
        externalMessageId: '',
      };
    }
  }

  return {
    status: 'not_configured',
    channel: 'whatsapp_cloud',
    provider: 'meta_cloud_api',
    recipientMobile: cleanMobile,
    messageText,
    errorMessage: 'WhatsApp Business API credentials not configured (set WHATSAPP_CLOUD_TOKEN & WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_WEBHOOK_URL in server environment).',
    sentAt: null,
    externalMessageId: '',
  };
}

export async function dispatchBusinessInquiryNotification(db, { inquiryId, recipientEmail, inquiryData }) {
  const id = `eml_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const now = new Date().toISOString();
  const result = await performEmailSend({ recipientEmail, inquiryId, inquiryData, createdAtIso: now });

  db.prepare(`
    INSERT INTO email_notifications (
      id, inquiry_id, recipient_email, subject, body_text, status, error_message, attempt_count, last_attempt_at, provider, external_message_id, sent_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
  `).run(
    id,
    inquiryId,
    result.recipientEmail,
    result.subject,
    result.bodyText,
    result.status,
    result.errorMessage,
    now,
    result.provider,
    result.externalMessageId,
    result.sentAt,
    now
  );

  return { id, ...result };
}

export async function dispatchMobileInquiryNotification(db, { inquiryId, recipientMobile, inquiryData }) {
  const id = `mob_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const now = new Date().toISOString();
  const result = await performWhatsappSend(db, { recipientMobile, inquiryId, inquiryData, createdAtIso: now });

  db.prepare(`
    INSERT INTO mobile_notifications (
      id, inquiry_id, recipient_mobile, channel, message_text, status, error_message, attempt_count, last_attempt_at, provider, external_message_id, sent_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
  `).run(
    id,
    inquiryId,
    result.recipientMobile,
    result.channel,
    result.messageText,
    result.status,
    result.errorMessage,
    now,
    result.provider,
    result.externalMessageId,
    result.sentAt,
    now
  );

  return { id, ...result };
}

export function buildInquiryPayloadFromRow(inqRow) {
  return {
    fullName: inqRow.full_name,
    companyName: inqRow.company_name || '—',
    email: inqRow.email,
    country: inqRow.country,
    phoneCode: inqRow.phone_code || '',
    phoneNumber: inqRow.phone_number || '',
    phoneFull: `${inqRow.phone_code || ''} ${inqRow.phone_number || ''}`.trim(),
    productName: inqRow.product_name,
    quantity: inqRow.quantity || '',
    packagingPreference: inqRow.packaging_preference || '',
    destinationPort: inqRow.destination_port || '',
    message: inqRow.message || '',
    createdAt: inqRow.created_at,
  };
}

export async function retryEmailNotification(db, { inquiryRow, existingLogRow, recipientEmail }) {
  const now = new Date().toISOString();
  const targetEmail = sanitizeHeader(recipientEmail || existingLogRow?.recipient_email || 'info@vedantainternational.com');
  const inquiryData = buildInquiryPayloadFromRow(inquiryRow);
  const result = await performEmailSend({
    recipientEmail: targetEmail,
    inquiryId: inquiryRow.id,
    inquiryData,
    createdAtIso: inquiryRow.created_at,
  });

  if (existingLogRow) {
    db.prepare(`
      UPDATE email_notifications
      SET recipient_email = ?, subject = ?, body_text = ?, status = ?, error_message = ?,
          attempt_count = COALESCE(attempt_count, 1) + 1, last_attempt_at = ?, provider = ?,
          external_message_id = ?, sent_at = COALESCE(?, sent_at)
      WHERE id = ?
    `).run(
      result.recipientEmail,
      result.subject,
      result.bodyText,
      result.status,
      result.errorMessage,
      now,
      result.provider,
      result.externalMessageId,
      result.sentAt,
      existingLogRow.id
    );
    return { id: existingLogRow.id, ...result };
  }

  return dispatchBusinessInquiryNotification(db, {
    inquiryId: inquiryRow.id,
    recipientEmail: targetEmail,
    inquiryData,
  });
}

export async function retryMobileNotification(db, { inquiryRow, existingLogRow, recipientMobile }) {
  const now = new Date().toISOString();
  const targetMobile = sanitizeHeader(recipientMobile || existingLogRow?.recipient_mobile || '+91 6355925557');
  const inquiryData = buildInquiryPayloadFromRow(inquiryRow);
  const result = await performWhatsappSend(db, {
    recipientMobile: targetMobile,
    inquiryId: inquiryRow.id,
    inquiryData,
    createdAtIso: inquiryRow.created_at,
  });

  if (existingLogRow) {
    db.prepare(`
      UPDATE mobile_notifications
      SET recipient_mobile = ?, channel = ?, message_text = ?, status = ?, error_message = ?,
          attempt_count = COALESCE(attempt_count, 1) + 1, last_attempt_at = ?, provider = ?,
          external_message_id = ?, sent_at = COALESCE(?, sent_at)
      WHERE id = ?
    `).run(
      result.recipientMobile,
      result.channel,
      result.messageText,
      result.status,
      result.errorMessage,
      now,
      result.provider,
      result.externalMessageId,
      result.sentAt,
      existingLogRow.id
    );
    return { id: existingLogRow.id, ...result };
  }

  return dispatchMobileInquiryNotification(db, {
    inquiryId: inquiryRow.id,
    recipientMobile: targetMobile,
    inquiryData,
  });
}
