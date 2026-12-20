import crypto from 'node:crypto';
import { config } from '../config.js';
import { getDb, logActivity } from '../db/database.js';
import { verifySignedValue } from '../utils/security.js';

export const SESSION_COOKIE_NAME = 'vi_admin_sid';
const WINDOW_MINUTES = 15;
const MAX_FAILED_ATTEMPTS = 5;

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      cookies[key] = val;
    }
  }
  return cookies;
}

export function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

export function attachSession(req, res, next) {
  const cookies = parseCookies(req);
  const rawCookie = cookies[SESSION_COOKIE_NAME];
  if (!rawCookie) return next();

  const sessionId = verifySignedValue(rawCookie, config.sessionSecret);
  if (!sessionId) return next();

  const db = getDb();
  const row = db.prepare(`
    SELECT s.id as session_id, s.csrf_token, s.expires_at,
           u.id as user_id, u.name, u.login_id, u.email, u.secondary_email, u.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ?
  `).get(sessionId);

  if (!row) return next();

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    return next();
  }

  req.session = {
    id: row.session_id,
    csrfToken: row.csrf_token,
    expiresAt: row.expires_at,
  };
  req.user = {
    id: row.user_id,
    name: row.name,
    loginId: row.login_id || row.name,
    email: row.email,
    secondaryEmail: row.secondary_email || '',
    role: row.role,
  };
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user || !req.session) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden: administrator access required.' });
  }
  next();
}

export function requireCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (!req.session) {
    return res.status(401).json({ error: 'Invalid or expired session.' });
  }
  const token = req.headers['x-csrf-token'];
  if (typeof token !== 'string' || !token) {
    return res.status(403).json({ error: 'Missing CSRF token.' });
  }
  const a = Buffer.from(token);
  const b = Buffer.from(req.session.csrfToken);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(403).json({ error: 'Invalid CSRF token.' });
  }
  next();
}

export function checkLoginRateLimit(req, res, next) {
  const db = getDb();
  const ip = getClientIp(req);
  const cutoff = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString();

  const row = db.prepare(`
    SELECT COUNT(*) as failures
    FROM login_attempts
    WHERE ip_address = ? AND success = 0 AND created_at >= ?
  `).get(ip, cutoff);

  if (row && row.failures >= MAX_FAILED_ATTEMPTS) {
    logActivity(db, {
      userEmail: req.body?.email || 'unknown',
      action: 'LOGIN_RATE_LIMITED',
      targetType: 'auth',
      details: `Blocked after ${row.failures} failed attempts in ${WINDOW_MINUTES}m`,
      ipAddress: ip,
    });
    res.setHeader('Retry-After', String(WINDOW_MINUTES * 60));
    return res.status(429).json({
      error: `Too many failed login attempts. Please wait ${WINDOW_MINUTES} minutes before trying again.`,
    });
  }
  next();
}

export function recordLoginAttempt(db, { ip, email, success }) {
  db.prepare(`
    INSERT INTO login_attempts (ip_address, email, success, created_at)
    VALUES (?, ?, ?, ?)
  `).run(ip, String(email || '').toLowerCase(), success ? 1 : 0, new Date().toISOString());
}
