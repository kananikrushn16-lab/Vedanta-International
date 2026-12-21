import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';

/**
 * Minimal RFC-5321 SMTP dispatch when SMTP_HOST is configured; otherwise persists
 * a structured outbound notification record inside SQLite `email_notifications`
 * so administrators can monitor every business email notification cleanly.
 */
function sendSmtpMail({ host, port, secure, user, pass, from, to, subject, text }) {
  return new Promise((resolve, reject) => {
    const useTls = Boolean(secure) || Number(port) === 465;
    const socket = useTls
      ? tls.connect({ host, port: Number(port) || 465, rejectUnauthorized: false })
      : net.connect({ host, port: Number(port) || 587 });

    socket.setTimeout(10000);
    let step = 0;
    let buf = '';

    const cleanFail = (err) => {
      try { socket.destroy(); } catch {}
      reject(err);
    };

    socket.on('timeout', () => cleanFail(new Error('SMTP connection timeout')));
    socket.on('error', cleanFail);

    const commands = [
      () => `EHLO vedanta-admin.local\r\n`,
      ...(user && pass ? [
        () => `AUTH LOGIN\r\n`,
        () => `${Buffer.from(user).toString('base64')}\r\n`,
        () => `${Buffer.from(pass).toString('base64')}\r\n`,
      ] : []),
      () => `MAIL FROM:<${from}>\r\n`,
      () => `RCPT TO:<${to}>\r\n`,
      () => `DATA\r\n`,
      () =>
        `From: "Vedanta International" <${from}>\r\n` +
        `To: <${to}>\r\n` +
        `Subject: ${subject}\r\n` +
        `Content-Type: text/plain; charset=utf-8\r\n` +
        `Date: ${new Date().toUTCString()}\r\n` +
        `\r\n${text.replace(/\r?\n/g, '\r\n')}\r\n.\r\n`,
      () => `QUIT\r\n`,
    ];

    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split('\r\n');
      if (lines[lines.length - 1] !== '') return; // wait for complete line
      buf = '';

      const lastLine = lines.filter(Boolean).pop() || '';
      const code = parseInt(lastLine.slice(0, 3), 10);
      if (/^\d{3}-/.test(lastLine)) {
        buf = '';
        return; // multiline continuation
      }

      if (code >= 400) {
        return cleanFail(new Error(`SMTP error (${lastLine})`));
      }

      if (step < commands.length) {
        const nextCmd = commands[step++]();
        socket.write(nextCmd);
      } else {
        try { socket.end(); } catch {}
        resolve({ delivered: true, smtpResponse: lastLine });
      }
    });
  });
}

function formatSubmittedTimestamp(iso) {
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
    return `${formatted} IST (${d.toISOString()})`;
  } catch {
    return d.toISOString();
  }
}

function buildCompleteInquiryLines(inquiryId, inquiryData, fallbackIso) {
  const contactPhone = inquiryData.phoneFull || `${inquiryData.phoneCode || ''} ${inquiryData.phoneNumber || ''}`.trim() || 'Not provided';
  const lines = [
    `Reference ID: ${inquiryId}`,
    `Date & Time: ${formatSubmittedTimestamp(inquiryData.createdAt || fallbackIso)}`,
    `Customer Name: ${inquiryData.fullName}`,
    `Company Name: ${inquiryData.companyName || 'Not provided'}`,
    `Country: ${inquiryData.country}`,
    `Email Address: ${inquiryData.email}`,
    `WhatsApp / Contact Number: ${contactPhone}`,
    `Product Name: ${inquiryData.productName}`,
  ];
  if (inquiryData.quantity) lines.push(`Quantity: ${inquiryData.quantity}`);
  if (inquiryData.packagingPreference) lines.push(`Packaging: ${inquiryData.packagingPreference}`);
  if (inquiryData.destinationPort) lines.push(`Destination Port: ${inquiryData.destinationPort}`);
  lines.push(`Additional Details: ${inquiryData.message || 'None'}`);
  return lines;
}

export async function dispatchBusinessInquiryNotification(db, { inquiryId, recipientEmail, inquiryData }) {
  const cleanRecipient = String(recipientEmail || 'info@vedantainternational.com').trim();
  const id = `eml_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const now = new Date().toISOString();

  const subject = `[Vedanta International] New Business Inquiry (${inquiryId}) — ${inquiryData.productName}`;
  const bodyText = [
    `Vedanta International — New Customer Inquiry (${inquiryId})`,
    `--------------------------------------------------`,
    ...buildCompleteInquiryLines(inquiryId, inquiryData, now),
  ].join('\n');

  const smtpHost = (process.env.SMTP_HOST || '').trim();
  let status = 'queued_local';
  let errorMessage = '';
  let sentAt = null;

  if (smtpHost) {
    try {
      await sendSmtpMail({
        host: smtpHost,
        port: process.env.SMTP_PORT || 587,
        secure: process.env.SMTP_SECURE === 'true',
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || '',
        from: process.env.SMTP_FROM || cleanRecipient,
        to: cleanRecipient,
        subject,
        text: bodyText,
      });
      status = 'sent';
      sentAt = new Date().toISOString();
    } catch (err) {
      status = 'failed';
      errorMessage = err?.message || 'SMTP delivery failed';
    }
  } else {
    sentAt = now;
  }

  db.prepare(`
    INSERT INTO email_notifications (
      id, inquiry_id, recipient_email, subject, body_text, status, error_message, sent_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, inquiryId, cleanRecipient, subject, bodyText, status, errorMessage, sentAt, now);

  return { id, status, recipientEmail: cleanRecipient, errorMessage };
}

export async function dispatchMobileInquiryNotification(db, { inquiryId, recipientMobile, inquiryData }) {
  const cleanMobile = String(recipientMobile || '+91 6355925557').trim();
  const id = `mob_${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const now = new Date().toISOString();

  const messageText = [
    `*Vedanta International — New Customer Inquiry (${inquiryId})*`,
    ...buildCompleteInquiryLines(inquiryId, inquiryData, now),
  ].join('\n');

  const waCloudToken = (process.env.WHATSAPP_CLOUD_TOKEN || '').trim();
  const waPhoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
  const webhookUrl = (process.env.WHATSAPP_WEBHOOK_URL || process.env.MOBILE_NOTIFY_WEBHOOK_URL || '').trim();

  let status = 'queued_local';
  let channel = 'whatsapp';
  let errorMessage = '';
  let sentAt = now;

  if (waCloudToken && waPhoneNumberId) {
    channel = 'whatsapp_cloud';
    try {
      const normalizedDigits = cleanMobile.replace(/\D/g, '');
      const r = await fetch(`https://graph.facebook.com/v19.0/${encodeURIComponent(waPhoneNumberId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waCloudToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: normalizedDigits,
          type: 'text',
          text: { body: messageText },
        }),
      });
      if (!r.ok) {
        const errTxt = await r.text().catch(() => '');
        throw new Error(`WhatsApp Cloud API error ${r.status}: ${errTxt.slice(0, 120)}`);
      }
      status = 'sent';
      sentAt = new Date().toISOString();
    } catch (err) {
      status = 'failed';
      errorMessage = err?.message || 'WhatsApp Cloud delivery failed';
    }
  } else if (twilioSid && twilioToken && twilioFrom) {
    channel = twilioFrom.startsWith('whatsapp:') ? 'twilio_whatsapp' : 'twilio_sms';
    try {
      const normalizedTo = cleanMobile.replace(/[^\d+]/g, '');
      const toVal = twilioFrom.startsWith('whatsapp:') && !normalizedTo.startsWith('whatsapp:')
        ? `whatsapp:${normalizedTo}`
        : normalizedTo;
      const body = new URLSearchParams({ From: twilioFrom, To: toVal, Body: messageText });
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
      if (!r.ok) {
        const errTxt = await r.text().catch(() => '');
        throw new Error(`Twilio error ${r.status}: ${errTxt.slice(0, 120)}`);
      }
      status = 'sent';
      sentAt = new Date().toISOString();
    } catch (err) {
      status = 'failed';
      errorMessage = err?.message || 'Mobile gateway delivery failed';
    }
  } else if (webhookUrl) {
    channel = 'whatsapp_webhook';
    try {
      const r = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inquiryId,
          channel: 'whatsapp',
          recipientMobile: cleanMobile,
          recipientWhatsapp: cleanMobile,
          message: messageText,
          inquiryData,
        }),
      });
      if (!r.ok) throw new Error(`Webhook error ${r.status}`);
      status = 'sent';
      sentAt = new Date().toISOString();
    } catch (err) {
      status = 'failed';
      errorMessage = err?.message || 'WhatsApp webhook delivery failed';
    }
  }

  db.prepare(`
    INSERT INTO mobile_notifications (
      id, inquiry_id, recipient_mobile, channel, message_text, status, error_message, sent_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, inquiryId, cleanMobile, channel, messageText, status, errorMessage, sentAt, now);

  return { id, status, channel, recipientMobile: cleanMobile, errorMessage };
}
