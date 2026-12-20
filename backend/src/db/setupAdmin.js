import crypto from 'node:crypto';
import { config } from '../config.js';
import { getDb, logActivity } from './database.js';
import { hashPassword, validatePasswordStrength } from '../utils/security.js';

export function ensureAdminFromEnv(db = getDb()) {
  const existing = db.prepare('SELECT id, email FROM users LIMIT 1').get();
  if (existing) {
    return { created: false, user: existing };
  }

  if (!config.adminInitialEmail || !config.adminInitialPassword) {
    return { created: false, reason: 'ADMIN_INITIAL_EMAIL or ADMIN_INITIAL_PASSWORD not set in .env' };
  }

  const strength = validatePasswordStrength(config.adminInitialPassword);
  if (!strength.valid) {
    throw new Error(`ADMIN_INITIAL_PASSWORD rejected: ${strength.message}`);
  }

  const now = new Date().toISOString();
  const id = `usr_${crypto.randomUUID().slice(0, 8)}`;
  const passwordHash = hashPassword(config.adminInitialPassword);

  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'admin', ?, ?)
  `).run(id, config.adminInitialName, config.adminInitialEmail.toLowerCase(), passwordHash, now, now);

  logActivity(db, {
    userId: id,
    userEmail: config.adminInitialEmail.toLowerCase(),
    action: 'ADMIN_BOOTSTRAPPED',
    targetType: 'user',
    targetId: id,
    details: 'Initial admin account created via environment configuration',
  });

  return { created: true, user: { id, email: config.adminInitialEmail.toLowerCase(), name: config.adminInitialName } };
}

// Run directly if invoked via CLI
const isDirect = process.argv[1] && process.argv[1].endsWith('setupAdmin.js');
if (isDirect) {
  const db = getDb();
  const res = ensureAdminFromEnv(db);
  if (res.created) {
    console.log(`Admin account created for ${res.user.email}`);
  } else if (res.user) {
    console.log(`Admin account already exists (${res.user.email})`);
  } else {
    console.log(`Skipped: ${res.reason}. Use the First-Time Setup screen in the Admin UI or set ADMIN_INITIAL_EMAIL and ADMIN_INITIAL_PASSWORD in .env.`);
  }
}
