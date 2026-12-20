import express from 'express';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { getDb, logActivity } from '../db/database.js';
import {
  checkLoginRateLimit,
  getClientIp,
  recordLoginAttempt,
  requireAuth,
  requireCsrf,
  SESSION_COOKIE_NAME,
} from '../middleware/auth.js';
import {
  generateToken,
  hashPassword,
  signValue,
  validatePasswordStrength,
  verifyPassword,
} from '../utils/security.js';
import {
  getOrInitAdminSecuritySettings,
  isWhatsappApiConfigured,
  maskWhatsappNumber,
  sendWhatsappOtp,
} from '../utils/whatsappOtpService.js';

const router = express.Router();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_OTP_ATTEMPTS = 5;

function createSessionAndSetCookie(res, db, user, req) {
  const sessionId = generateToken(24);
  const csrfToken = generateToken(24);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  db.prepare(`
    INSERT INTO sessions (id, user_id, csrf_token, ip_address, user_agent, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    sessionId,
    user.id,
    csrfToken,
    getClientIp(req),
    String(req.headers['user-agent'] || '').slice(0, 200),
    expiresAt,
    now.toISOString()
  );

  const signed = signValue(sessionId, config.sessionSecret);
  res.cookie(SESSION_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.cookieSecure,
    path: '/',
    maxAge: SESSION_TTL_MS,
  });

  return csrfToken;
}

router.get('/status', (req, res) => {
  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) as c FROM users').get();
  const needsSetup = countRow.c === 0;

  if (req.user && req.session) {
    return res.json({
      needsSetup: false,
      authenticated: true,
      user: req.user,
      csrfToken: req.session.csrfToken,
    });
  }

  return res.json({
    needsSetup,
    authenticated: false,
    user: null,
    csrfToken: null,
  });
});

router.post('/setup', (req, res) => {
  const db = getDb();
  const countRow = db.prepare('SELECT COUNT(*) as c FROM users').get();
  if (countRow.c > 0) {
    return res.status(403).json({ error: 'Initial admin account has already been configured.' });
  }

  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const secondaryEmail = String(req.body?.secondaryEmail || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!name || name.length < 2) {
    return res.status(400).json({ error: 'Admin name is required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (secondaryEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secondaryEmail) || secondaryEmail === email)) {
    return res.status(400).json({ error: 'Secondary email must be a valid email different from the primary email.' });
  }
  const strength = validatePasswordStrength(password);
  if (!strength.valid) {
    return res.status(400).json({ error: strength.message });
  }

  const now = new Date().toISOString();
  const userId = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const passwordHash = hashPassword(password);

  db.prepare(`
    INSERT INTO users (id, name, login_id, email, secondary_email, password_hash, role, created_at, updated_at, last_login_at)
    VALUES (?, ?, ?, ?, ?, ?, 'admin', ?, ?, ?)
  `).run(userId, name, name, email, secondaryEmail, passwordHash, now, now, now);

  getOrInitAdminSecuritySettings(db, userId);

  const user = {
    id: userId,
    name,
    loginId: name,
    email,
    secondaryEmail,
    role: 'admin',
  };
  const csrfToken = createSessionAndSetCookie(res, db, user, req);

  logActivity(db, {
    userId,
    userEmail: email,
    action: 'ADMIN_INITIAL_SETUP',
    targetType: 'user',
    targetId: userId,
    details: 'Admin account created via First-Time Setup',
    ipAddress: getClientIp(req),
  });

  return res.status(201).json({ success: true, user, csrfToken });
});

router.post('/login', checkLoginRateLimit, async (req, res) => {
  const db = getDb();
  const ip = getClientIp(req);
  const identifier = String(req.body?.email || req.body?.identifier || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!identifier || !password) {
    return res.status(400).json({ error: 'Admin Email/ID and password are required.' });
  }

  const userRow = db.prepare(`
    SELECT * FROM users
    WHERE LOWER(email) = ?
       OR (secondary_email != '' AND LOWER(secondary_email) = ?)
       OR (login_id != '' AND LOWER(login_id) = ?)
       OR (login_id = '' AND LOWER(name) = ?)
  `).get(identifier, identifier, identifier, identifier);

  if (!userRow || !verifyPassword(password, userRow.password_hash)) {
    recordLoginAttempt(db, { ip, email: identifier, success: false });
    logActivity(db, {
      userEmail: identifier,
      action: 'LOGIN_FAILED',
      targetType: 'auth',
      details: 'Invalid credentials',
      ipAddress: ip,
    });
    return res.status(401).json({ error: 'Invalid Admin Email/ID or password.' });
  }

  const secSettings = getOrInitAdminSecuritySettings(db, userRow.id);
  const otpActive = Boolean(secSettings?.otp_enabled) && isWhatsappApiConfigured(secSettings);

  if (otpActive) {
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const challengeId = `otp_${generateToken(16)}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS).toISOString();

    db.prepare(`
      INSERT INTO admin_otp_challenges (id, user_id, otp_hash, whatsapp_number, attempts, expires_at, created_at)
      VALUES (?, ?, ?, ?, 0, ?, ?)
    `).run(challengeId, userRow.id, hashPassword(otpCode), secSettings.whatsapp_number, expiresAt, now.toISOString());

    try {
      await sendWhatsappOtp({
        settingsRow: secSettings,
        toNumber: secSettings.whatsapp_number,
        otpCode,
      });
    } catch (err) {
      db.prepare('DELETE FROM admin_otp_challenges WHERE id = ?').run(challengeId);
      return res.status(502).json({
        error: err?.message || 'Failed to send WhatsApp verification code.',
      });
    }

    return res.json({
      requiresOtp: true,
      challengeId,
      maskedWhatsapp: maskWhatsappNumber(secSettings.whatsapp_number),
      expiresInSeconds: 300,
    });
  }

  const matchedSecondary = Boolean(userRow.secondary_email) && identifier === userRow.secondary_email.toLowerCase();
  const loginEmailForLog = matchedSecondary ? userRow.secondary_email : userRow.email;

  recordLoginAttempt(db, { ip, email: loginEmailForLog, success: true });
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), userRow.id);

  const user = {
    id: userRow.id,
    name: userRow.name,
    loginId: userRow.login_id || userRow.name,
    email: userRow.email,
    secondaryEmail: userRow.secondary_email || '',
    role: userRow.role,
  };
  const csrfToken = createSessionAndSetCookie(res, db, user, req);

  logActivity(db, {
    userId: user.id,
    userEmail: loginEmailForLog,
    action: 'LOGIN_SUCCESS',
    targetType: 'auth',
    details: matchedSecondary
      ? `Admin signed in securely via secondary email (${loginEmailForLog})`
      : `Admin signed in securely (${loginEmailForLog})`,
    ipAddress: ip,
  });

  return res.json({ success: true, user, csrfToken });
});

router.post('/verify-otp', checkLoginRateLimit, (req, res) => {
  const db = getDb();
  const ip = getClientIp(req);
  const challengeId = String(req.body?.challengeId || '').trim();
  const otpCode = String(req.body?.otpCode || '').trim();

  if (!challengeId || !/^\d{6}$/.test(otpCode)) {
    return res.status(400).json({ error: 'Please enter the 6-digit WhatsApp verification code.' });
  }

  const challenge = db.prepare('SELECT * FROM admin_otp_challenges WHERE id = ?').get(challengeId);
  if (!challenge || challenge.verified_at) {
    return res.status(400).json({ error: 'Verification session is invalid or has already been used. Please sign in again.' });
  }

  if (new Date(challenge.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM admin_otp_challenges WHERE id = ?').run(challengeId);
    return res.status(400).json({ error: 'Verification code expired. Please sign in again to request a new code.' });
  }

  if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
    return res.status(429).json({ error: 'Too many invalid OTP attempts. Please sign in again.' });
  }

  if (!verifyPassword(otpCode, challenge.otp_hash)) {
    db.prepare('UPDATE admin_otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(challengeId);
    recordLoginAttempt(db, { ip, email: challenge.user_id, success: false });
    return res.status(401).json({ error: 'Invalid 6-digit verification code.' });
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(challenge.user_id);
  if (!userRow) {
    return res.status(401).json({ error: 'Admin account not found.' });
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE admin_otp_challenges SET verified_at = ? WHERE id = ?').run(now, challengeId);
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, userRow.id);
  recordLoginAttempt(db, { ip, email: userRow.email, success: true });

  const user = {
    id: userRow.id,
    name: userRow.name,
    loginId: userRow.login_id || userRow.name,
    email: userRow.email,
    secondaryEmail: userRow.secondary_email || '',
    role: userRow.role,
  };
  const csrfToken = createSessionAndSetCookie(res, db, user, req);

  logActivity(db, {
    userId: user.id,
    userEmail: user.email,
    action: 'LOGIN_OTP_VERIFIED',
    targetType: 'auth',
    details: 'Admin signed in securely after WhatsApp OTP verification',
    ipAddress: ip,
  });

  return res.json({ success: true, user, csrfToken });
});

router.post('/logout', requireAuth, requireCsrf, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE id = ?').run(req.session.id);
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'LOGOUT',
    targetType: 'auth',
    details: 'Admin signed out cleanly',
    ipAddress: getClientIp(req),
  });

  return res.json({ success: true });
});

router.post('/change-password', requireAuth, requireCsrf, (req, res) => {
  const db = getDb();
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }

  const strength = validatePasswordStrength(newPassword);
  if (!strength.valid) {
    return res.status(400).json({ error: strength.message });
  }

  const newHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    newHash,
    new Date().toISOString(),
    req.user.id
  );

  // Invalidate other sessions for security
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(req.user.id, req.session.id);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PASSWORD_CHANGED',
    targetType: 'user',
    targetId: req.user.id,
    details: 'Admin password updated and other sessions revoked',
    ipAddress: getClientIp(req),
  });

  return res.json({ success: true, message: 'Password updated successfully.' });
});

export default router;
