import crypto from 'node:crypto';
import { config } from '../config.js';
import { getDb, logActivity } from './database.js';
import { hashPassword, validatePasswordStrength } from '../utils/security.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ensureAdminFromEnv(db = getDb()) {
  const existing = db.prepare('SELECT id, name, login_id, email, secondary_email FROM users LIMIT 1').get();
  if (existing) {
    return { created: false, user: existing };
  }

  const primaryEmail = (config.adminInitialEmail || '').trim().toLowerCase();
  const secondaryEmail = (config.adminSecondaryEmail || '').trim().toLowerCase();

  if (!primaryEmail || !config.adminInitialPassword) {
    return {
      created: false,
      reason: 'ADMIN_LOGIN_EMAIL_1/ADMIN_LOGIN_EMAIL_2 (or ADMIN_INITIAL_EMAIL) or ADMIN_INITIAL_PASSWORD not set in environment',
    };
  }

  if (!EMAIL_RE.test(primaryEmail)) {
    throw new Error(`ADMIN_LOGIN_EMAIL_1 / ADMIN_INITIAL_EMAIL rejected: "${primaryEmail}" is not a valid email address.`);
  }
  if (secondaryEmail && !EMAIL_RE.test(secondaryEmail)) {
    throw new Error(`ADMIN_LOGIN_EMAIL_2 / ADMIN_INITIAL_EMAIL rejected: "${secondaryEmail}" is not a valid email address.`);
  }

  const strength = validatePasswordStrength(config.adminInitialPassword);
  if (!strength.valid) {
    throw new Error(`ADMIN_INITIAL_PASSWORD rejected: ${strength.message}`);
  }

  const now = new Date().toISOString();
  const id = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const adminName = config.adminInitialName || 'Vedanta International';
  const passwordHash = hashPassword(config.adminInitialPassword);

  db.prepare(`
    INSERT INTO users (id, name, login_id, email, secondary_email, password_hash, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'admin', ?, ?)
  `).run(id, adminName, adminName, primaryEmail, secondaryEmail, passwordHash, now, now);

  const emailSummary = secondaryEmail ? `${primaryEmail}, ${secondaryEmail}` : primaryEmail;
  logActivity(db, {
    userId: id,
    userEmail: primaryEmail,
    action: 'ADMIN_BOOTSTRAPPED',
    targetType: 'user',
    targetId: id,
    details: `Initial admin account created via environment configuration (${emailSummary})`,
  });

  return {
    created: true,
    user: { id, name: adminName, loginId: adminName, email: primaryEmail, secondaryEmail },
  };
}

// Run directly if invoked via CLI
const isDirect = process.argv[1] && process.argv[1].endsWith('setupAdmin.js');
if (isDirect) {
  const db = getDb();
  const res = ensureAdminFromEnv(db);
  if (res.created) {
    const emails = res.user.secondaryEmail
      ? `${res.user.email}, ${res.user.secondaryEmail}`
      : res.user.email;
    console.log(`Admin account created for ${emails}`);
  } else if (res.user) {
    const emails = res.user.secondary_email
      ? `${res.user.email}, ${res.user.secondary_email}`
      : res.user.email;
    console.log(`Admin account already exists (${emails})`);
  } else {
    console.log(`Skipped: ${res.reason}. Use the First-Time Setup screen in the Admin UI or set ADMIN_LOGIN_EMAIL_1, ADMIN_LOGIN_EMAIL_2, and ADMIN_INITIAL_PASSWORD in environment variables.`);
  }
}
