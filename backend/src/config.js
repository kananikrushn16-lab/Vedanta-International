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

// Ephemeral dev fallback secret only if not provided in env (never hardcoded fixed string)
const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  dbPath: resolveFromRoot(process.env.DB_PATH, 'backend/data/vedanta_admin.sqlite'),
  sessionSecret: process.env.SESSION_SECRET || runtimeFallbackSecret,
  hasExplicitSessionSecret: Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32),
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  publicSiteOrigin: process.env.PUBLIC_SITE_ORIGIN || 'https://vedantinternational.com',
  adminBasePath: '/admin',
  referenceSiteDir: resolveFromRoot(process.env.REFERENCE_SITE_DIR, 'reference-site'),
  uploadsDir: resolveFromRoot(process.env.UPLOADS_DIR, 'backend/uploads'),
  backupsDir: resolveFromRoot(process.env.BACKUPS_DIR, 'backend/backups'),
  integrationBundleDir: resolveFromRoot(process.env.INTEGRATION_BUNDLE_DIR, 'integration/published-bundle'),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  adminInitialName: process.env.ADMIN_INITIAL_NAME || 'Vedanta Administrator',
  adminInitialEmail: (process.env.ADMIN_INITIAL_EMAIL || '').trim(),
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
