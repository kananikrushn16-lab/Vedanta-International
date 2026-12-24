import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

let dbInstance = null;

export function getDb() {
  if (dbInstance) return dbInstance;
  dbInstance = new DatabaseSync(config.dbPath);
  dbInstance.exec('PRAGMA journal_mode = WAL;');
  dbInstance.exec('PRAGMA busy_timeout = 5000;');
  dbInstance.exec('PRAGMA foreign_keys = ON;');
  initSchema(dbInstance);
  return dbInstance;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      csrf_token TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip_address TEXT NOT NULL,
      email TEXT NOT NULL,
      success INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pages (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      file_name TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      layout_template TEXT DEFAULT 'standard',
      is_core INTEGER NOT NULL DEFAULT 1,
      is_published INTEGER NOT NULL DEFAULT 1,
      show_in_nav INTEGER NOT NULL DEFAULT 1,
      show_in_footer INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      draft_sections TEXT NOT NULL,
      published_sections TEXT NOT NULL,
      draft_seo TEXT NOT NULL,
      published_seo TEXT NOT NULL,
      has_unpublished_changes INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      published_at TEXT
    );

    CREATE TABLE IF NOT EXISTS product_categories (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_visible INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      subcategory TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      published_sort_order INTEGER,
      is_visible INTEGER NOT NULL DEFAULT 1,
      draft_data TEXT NOT NULL,
      published_data TEXT,
      has_unpublished_changes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      published_at TEXT
    );

    CREATE TABLE IF NOT EXISTS blog_categories (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS blogs (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      scheduled_at TEXT,
      draft_data TEXT NOT NULL,
      published_data TEXT,
      has_unpublished_changes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      published_at TEXT
    );

    CREATE TABLE IF NOT EXISTS media_files (
      id TEXT PRIMARY KEY,
      file_path TEXT NOT NULL UNIQUE,
      original_name TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'reference',
      folder TEXT NOT NULL DEFAULT 'general',
      mime_type TEXT NOT NULL,
      format TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      width INTEGER,
      height INTEGER,
      alt_text TEXT DEFAULT '',
      title TEXT DEFAULT '',
      description TEXT DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_configs (
      key TEXT PRIMARY KEY,
      draft_value TEXT NOT NULL,
      published_value TEXT NOT NULL,
      has_unpublished_changes INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      published_at TEXT
    );

    CREATE TABLE IF NOT EXISTS version_history (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      entity_label TEXT NOT NULL,
      action TEXT NOT NULL,
      snapshot_json TEXT NOT NULL,
      changed_summary TEXT DEFAULT '',
      created_by TEXT DEFAULT 'system',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS backups (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      backup_type TEXT NOT NULL DEFAULT 'manual',
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      created_by TEXT DEFAULT 'system',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      user_email TEXT,
      action TEXT NOT NULL,
      target_type TEXT DEFAULT '',
      target_id TEXT DEFAULT '',
      details TEXT DEFAULT '',
      ip_address TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seo_404_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT NOT NULL UNIQUE,
      referer TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      hit_count INTEGER NOT NULL DEFAULT 1,
      resolved INTEGER NOT NULL DEFAULT 0,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seo_backlinks (
      id TEXT PRIMARY KEY,
      source_url TEXT NOT NULL,
      referring_domain TEXT NOT NULL,
      target_url TEXT NOT NULL,
      anchor_text TEXT DEFAULT '',
      rel_type TEXT NOT NULL DEFAULT 'dofollow',
      status TEXT NOT NULL DEFAULT 'unchecked',
      http_status INTEGER,
      last_checked_at TEXT,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS seo_keywords (
      id TEXT PRIMARY KEY,
      keyword TEXT NOT NULL,
      group_name TEXT NOT NULL DEFAULT 'General Export',
      intent TEXT NOT NULL DEFAULT 'Commercial / Buyer',
      country_code TEXT NOT NULL DEFAULT 'GLOBAL',
      language TEXT NOT NULL DEFAULT 'en',
      is_primary INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS export_inquiries (
      id TEXT PRIMARY KEY,
      product_id TEXT DEFAULT '',
      product_name TEXT NOT NULL,
      category_slug TEXT DEFAULT '',
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      company_name TEXT NOT NULL,
      country TEXT NOT NULL,
      quantity TEXT DEFAULT '',
      incoterm TEXT DEFAULT 'FOB',
      message TEXT NOT NULL,
      source_url TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS change_history (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      page_slug TEXT DEFAULT '',
      page_name TEXT DEFAULT '',
      section_id TEXT DEFAULT '',
      section_name TEXT DEFAULT '',
      change_summary TEXT NOT NULL,
      action TEXT NOT NULL,
      previous_value TEXT NOT NULL,
      new_value TEXT NOT NULL,
      diff_json TEXT DEFAULT '[]',
      admin_user TEXT NOT NULL,
      is_live INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    DROP TABLE IF EXISTS website_updates;

    CREATE TABLE IF NOT EXISTS publishing_queue (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      page_slug TEXT DEFAULT '',
      page_name TEXT NOT NULL,
      section_id TEXT DEFAULT '',
      section_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'approval',
      status TEXT NOT NULL DEFAULT 'pending_approval',
      origin TEXT NOT NULL DEFAULT 'submitted',
      previous_snapshot_json TEXT NOT NULL DEFAULT '{}',
      payload_json TEXT NOT NULL DEFAULT '{}',
      diff_json TEXT NOT NULL DEFAULT '[]',
      preview_slug TEXT DEFAULT 'home',
      scheduled_at TEXT DEFAULT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      submitted_by TEXT DEFAULT '',
      submitted_at TEXT DEFAULT NULL,
      approved_by TEXT DEFAULT '',
      approved_at TEXT DEFAULT NULL,
      reject_reason TEXT DEFAULT '',
      failure_error TEXT DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      published_at TEXT DEFAULT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_time ON login_attempts(ip_address, created_at);
    CREATE INDEX IF NOT EXISTS idx_version_history_entity ON version_history(entity_type, entity_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_time ON activity_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_change_history_time ON change_history(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_change_history_page ON change_history(page_slug, section_id);
    CREATE INDEX IF NOT EXISTS idx_publishing_queue_cat_status ON publishing_queue(category, status, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_publishing_queue_sched ON publishing_queue(status, scheduled_at ASC);
  `);

  // Safe migrations for change_history detailed tracking & final approval workflow
  const chCols = db.prepare('PRAGMA table_info(change_history)').all().map((c) => c.name);
  const chMigrations = [
    ['element_name', "ALTER TABLE change_history ADD COLUMN element_name TEXT DEFAULT ''"],
    ['changed_field', "ALTER TABLE change_history ADD COLUMN changed_field TEXT DEFAULT ''"],
    ['status', "ALTER TABLE change_history ADD COLUMN status TEXT DEFAULT ''"],
    ['approved_by', "ALTER TABLE change_history ADD COLUMN approved_by TEXT DEFAULT ''"],
    ['approved_at', 'ALTER TABLE change_history ADD COLUMN approved_at TEXT DEFAULT NULL'],
    ['published_at', 'ALTER TABLE change_history ADD COLUMN published_at TEXT DEFAULT NULL'],
    ['queue_id', "ALTER TABLE change_history ADD COLUMN queue_id TEXT DEFAULT ''"],
    ['is_final_approved', 'ALTER TABLE change_history ADD COLUMN is_final_approved INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [col, sql] of chMigrations) {
    if (!chCols.includes(col)) db.exec(sql);
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_change_history_final ON change_history(is_final_approved, status, is_live, created_at DESC)');

  // Idempotent backfill for existing change_history rows without deleting or modifying stored values
  db.exec(`
    UPDATE change_history
    SET status = CASE
          WHEN action IN ('approve_publish', 'scheduled_publish') AND is_live = 1 THEN 'published'
          WHEN action IN ('draft_publish_now', 'publish', 'create', 'update') AND is_live = 1 THEN 'published'
          WHEN action = 'restore' THEN 'restored'
          WHEN action IN ('save_draft', 'edit_draft') THEN 'draft'
          WHEN action IN ('submit_approval', 'edit_update', 'cancel_schedule') THEN 'pending_approval'
          WHEN action IN ('approve_schedule', 'draft_schedule_publish', 'reschedule') THEN 'scheduled'
          WHEN action = 'reject_update' THEN 'rejected'
          WHEN action IN ('discard_unsaved', 'discard_draft') THEN 'discarded'
          WHEN action = 'publish_failed' THEN 'failed'
          WHEN action = 'delete_draft' THEN 'deleted'
          WHEN action = 'delete' AND is_live = 1 THEN 'published'
          ELSE 'draft'
        END,
        is_final_approved = CASE
          WHEN action IN ('approve_publish', 'scheduled_publish') AND is_live = 1 THEN 1
          ELSE is_final_approved
        END,
        approved_by = CASE
          WHEN action IN ('approve_publish', 'scheduled_publish', 'approve_schedule', 'reject_update') AND approved_by = '' THEN admin_user
          ELSE approved_by
        END,
        approved_at = CASE
          WHEN action IN ('approve_publish', 'scheduled_publish', 'approve_schedule', 'reject_update') AND approved_at IS NULL THEN created_at
          ELSE approved_at
        END,
        published_at = CASE
          WHEN is_live = 1 AND published_at IS NULL THEN created_at
          ELSE published_at
        END
    WHERE status = '' OR status IS NULL;
  `);

  // Safe migrations for existing databases
  const pageCols = db.prepare('PRAGMA table_info(pages)').all().map((c) => c.name);
  const migrations = [
    ['description', "ALTER TABLE pages ADD COLUMN description TEXT DEFAULT ''"],
    ['layout_template', "ALTER TABLE pages ADD COLUMN layout_template TEXT DEFAULT 'standard'"],
    ['is_core', 'ALTER TABLE pages ADD COLUMN is_core INTEGER NOT NULL DEFAULT 1'],
    ['is_published', 'ALTER TABLE pages ADD COLUMN is_published INTEGER NOT NULL DEFAULT 1'],
    ['show_in_nav', 'ALTER TABLE pages ADD COLUMN show_in_nav INTEGER NOT NULL DEFAULT 1'],
    ['show_in_footer', 'ALTER TABLE pages ADD COLUMN show_in_footer INTEGER NOT NULL DEFAULT 1'],
  ];
  for (const [col, sql] of migrations) {
    if (!pageCols.includes(col)) db.exec(sql);
  }

  const catCols = db.prepare('PRAGMA table_info(product_categories)').all().map((c) => c.name);
  const catMigrations = [
    ['image', "ALTER TABLE product_categories ADD COLUMN image TEXT DEFAULT ''"],
    ['banner_image', "ALTER TABLE product_categories ADD COLUMN banner_image TEXT DEFAULT ''"],
    ['intro', "ALTER TABLE product_categories ADD COLUMN intro TEXT DEFAULT ''"],
    ['image_alt', "ALTER TABLE product_categories ADD COLUMN image_alt TEXT DEFAULT ''"],
    ['seo_json', "ALTER TABLE product_categories ADD COLUMN seo_json TEXT DEFAULT '{}'"],
    ['is_published', 'ALTER TABLE product_categories ADD COLUMN is_published INTEGER NOT NULL DEFAULT 1'],
    ['has_unpublished_changes', 'ALTER TABLE product_categories ADD COLUMN has_unpublished_changes INTEGER NOT NULL DEFAULT 0'],
    ['draft_data', "ALTER TABLE product_categories ADD COLUMN draft_data TEXT DEFAULT '{}'"],
    ['published_data', "ALTER TABLE product_categories ADD COLUMN published_data TEXT DEFAULT '{}'"],
    ['updated_at', "ALTER TABLE product_categories ADD COLUMN updated_at TEXT DEFAULT ''"],
    ['published_at', "ALTER TABLE product_categories ADD COLUMN published_at TEXT DEFAULT ''"],
  ];
  for (const [col, sql] of catMigrations) {
    if (!catCols.includes(col)) db.exec(sql);
  }

  const mediaCols = db.prepare('PRAGMA table_info(media_files)').all().map((c) => c.name);
  if (!mediaCols.includes('seo_filename')) {
    db.exec("ALTER TABLE media_files ADD COLUMN seo_filename TEXT DEFAULT ''");
  }

  const prodCols = db.prepare('PRAGMA table_info(products)').all().map((c) => c.name);
  if (!prodCols.includes('published_sort_order')) {
    db.exec('ALTER TABLE products ADD COLUMN published_sort_order INTEGER');
  }
  db.exec('UPDATE products SET published_sort_order = sort_order WHERE published_sort_order IS NULL');

  const inqCols = db.prepare('PRAGMA table_info(export_inquiries)').all().map((c) => c.name);
  const inqMigrations = [
    ['quantity_unit', "ALTER TABLE export_inquiries ADD COLUMN quantity_unit TEXT DEFAULT ''"],
    ['packaging_preference', "ALTER TABLE export_inquiries ADD COLUMN packaging_preference TEXT DEFAULT ''"],
    ['destination_port', "ALTER TABLE export_inquiries ADD COLUMN destination_port TEXT DEFAULT ''"],
    ['source_type', "ALTER TABLE export_inquiries ADD COLUMN source_type TEXT DEFAULT 'export-quote'"],
    ['phone_code', "ALTER TABLE export_inquiries ADD COLUMN phone_code TEXT DEFAULT ''"],
    ['phone_number', "ALTER TABLE export_inquiries ADD COLUMN phone_number TEXT DEFAULT ''"],
  ];
  for (const [col, sql] of inqMigrations) {
    if (!inqCols.includes(col)) db.exec(sql);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS email_notifications (
      id TEXT PRIMARY KEY,
      inquiry_id TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued_local',
      error_message TEXT DEFAULT '',
      sent_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_notif_created ON email_notifications(created_at DESC);

    CREATE TABLE IF NOT EXISTS mobile_notifications (
      id TEXT PRIMARY KEY,
      inquiry_id TEXT NOT NULL,
      recipient_mobile TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'sms_whatsapp',
      message_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued_local',
      error_message TEXT DEFAULT '',
      sent_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mobile_notif_created ON mobile_notifications(created_at DESC);

    CREATE TABLE IF NOT EXISTS admin_security_settings (
      user_id TEXT PRIMARY KEY,
      otp_enabled INTEGER NOT NULL DEFAULT 0,
      whatsapp_number TEXT NOT NULL DEFAULT '+91 6355925557',
      whatsapp_provider TEXT NOT NULL DEFAULT 'meta_cloud_api',
      whatsapp_phone_number_id TEXT DEFAULT '',
      whatsapp_api_token_enc TEXT DEFAULT '',
      whatsapp_template_name TEXT DEFAULT 'admin_login_otp',
      whatsapp_webhook_url TEXT DEFAULT '',
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_otp_challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      whatsapp_number TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      verified_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_admin_otp_user_time ON admin_otp_challenges(user_id, created_at DESC);
  `);

  // Safe migration for editable Admin Login ID and Secondary Admin Email on users table
  const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!userCols.includes('login_id')) {
    db.exec("ALTER TABLE users ADD COLUMN login_id TEXT DEFAULT ''");
  }
  if (!userCols.includes('secondary_email')) {
    db.exec("ALTER TABLE users ADD COLUMN secondary_email TEXT DEFAULT ''");
  }
  db.exec("UPDATE users SET login_id = name WHERE login_id = '' OR login_id IS NULL");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_secondary_email ON users(LOWER(secondary_email)) WHERE secondary_email != ''");

  // Safe migrations for inquiry email & WhatsApp delivery tracking + retries
  for (const tbl of ['email_notifications', 'mobile_notifications']) {
    const cols = db.prepare(`PRAGMA table_info(${tbl})`).all().map((c) => c.name);
    if (!cols.includes('attempt_count')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 1`);
    }
    if (!cols.includes('last_attempt_at')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN last_attempt_at TEXT DEFAULT NULL`);
    }
    if (!cols.includes('provider')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN provider TEXT DEFAULT ''`);
    }
    if (!cols.includes('external_message_id')) {
      db.exec(`ALTER TABLE ${tbl} ADD COLUMN external_message_id TEXT DEFAULT ''`);
    }
  }
}

export function logActivity(db, { userId = null, userEmail = 'system', action, targetType = '', targetId = '', details = '', ipAddress = '' }) {
  db.prepare(`
    INSERT INTO activity_logs (user_id, user_email, action, target_type, target_id, details, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(userId, userEmail, action, targetType, targetId, details, ipAddress, new Date().toISOString());
}

export function recordVersion(db, { id, entityType, entityId, entityLabel, action, snapshot, summary = '', createdBy = 'admin' }) {
  db.prepare(`
    INSERT INTO version_history (id, entity_type, entity_id, entity_label, action, snapshot_json, changed_summary, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, entityType, entityId, entityLabel, action, JSON.stringify(snapshot), summary, createdBy, new Date().toISOString());
}
