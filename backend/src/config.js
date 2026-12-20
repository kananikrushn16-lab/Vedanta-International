import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..', '..');

// Load .env from workspace root if present
const rootEnvPath = path.join(ROOT_DIR, '.env');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else {
  dotenv.config();
}

function resolveFromRoot(p, fallbackRel) {
  const val = p || fallbackRel;
  return path.isAbsolute(val) ? val : path.resolve(ROOT_DIR, val);
}

function normalizeOrigin(raw, fallback) {
  const val = String(raw || fallback || '').trim().replace(/\/+$/, '');
  return val;
}

function parseAdminEmails(raw) {
  const parts = String(raw || '')
    .split(/[,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(parts)];
}

function resolveAdminEmails() {
  const email1 = String(process.env.ADMIN_LOGIN_EMAIL_1 || '').trim().toLowerCase();
  const email2 = String(process.env.ADMIN_LOGIN_EMAIL_2 || '').trim().toLowerCase();
  const legacyList = parseAdminEmails(process.env.ADMIN_INITIAL_EMAIL);
  return [...new Set([email1, email2, ...legacyList].filter(Boolean))];
}

function buildAllowedOrigins(frontendOrigin, publicSiteOrigin, port) {
  const set = new Set();
  for (const origin of [frontendOrigin, publicSiteOrigin]) {
    if (!origin) continue;
    set.add(origin);
    try {
      const u = new URL(origin);
      if (u.hostname.startsWith('www.')) {
        set.add(`${u.protocol}//${u.hostname.slice(4)}${u.port ? `:${u.port}` : ''}`);
      } else if (!u.hostname.includes('localhost') && !/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) {
        set.add(`${u.protocol}//www.${u.hostname}${u.port ? `:${u.port}` : ''}`);
      }
    } catch {
      // ignore invalid URL string
    }
  }
  set.add(`http://localhost:${port}`);
  set.add(`http://127.0.0.1:${port}`);
  return [...set];
}

// Ephemeral dev fallback secret only if not provided in env (never hardcoded fixed string)
const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

const port = parseInt(process.env.PORT || '4000', 10);
const nodeEnv = process.env.NODE_ENV || 'development';
const publicSiteOrigin = normalizeOrigin(
  process.env.PUBLIC_SITE_ORIGIN,
  'https://vedantainternational.com'
);
const frontendOrigin = normalizeOrigin(
  process.env.FRONTEND_ORIGIN,
  nodeEnv === 'production' ? publicSiteOrigin : 'http://localhost:5173'
);
const adminInitialEmails = resolveAdminEmails();

export const config = {
  port,
  nodeEnv,
  dbPath: resolveFromRoot(process.env.DB_PATH, 'backend/data/vedanta_admin.sqlite'),
  sessionSecret: process.env.SESSION_SECRET || runtimeFallbackSecret,
  hasExplicitSessionSecret: Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32),
  frontendOrigin,
  publicSiteOrigin,
  allowedOrigins: buildAllowedOrigins(frontendOrigin, publicSiteOrigin, port),
  adminBasePath: '/admin',
  referenceSiteDir: resolveFromRoot(process.env.REFERENCE_SITE_DIR, 'reference-site'),
  uploadsDir: resolveFromRoot(process.env.UPLOADS_DIR, 'backend/uploads'),
  backupsDir: resolveFromRoot(process.env.BACKUPS_DIR, 'backend/backups'),
  integrationBundleDir: resolveFromRoot(process.env.INTEGRATION_BUNDLE_DIR, 'integration/published-bundle'),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  adminInitialName: (process.env.ADMIN_INITIAL_NAME || 'Vedanta International').trim(),
  adminInitialEmail: adminInitialEmails[0] || '',
  adminSecondaryEmail: adminInitialEmails[1] || '',
  adminInitialEmails,
  adminInitialPassword: process.env.ADMIN_INITIAL_PASSWORD || '',
};

// Ensure writable directories exist
for (const dir of [
  path.dirname(config.dbPath),
  config.uploadsDir,
  config.backupsDir,
  config.integrationBundleDir,
]) {
  fs.mkdirSync(dir, { recursive: true });
}
