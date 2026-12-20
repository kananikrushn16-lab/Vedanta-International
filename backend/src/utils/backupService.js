import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { logActivity, recordVersion } from '../db/database.js';

export function exportDatabaseSnapshot(db) {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    pages: db.prepare('SELECT * FROM pages ORDER BY sort_order ASC').all(),
    productCategories: db.prepare('SELECT * FROM product_categories ORDER BY sort_order ASC').all(),
    products: db.prepare('SELECT * FROM products ORDER BY sort_order ASC').all(),
    blogCategories: db.prepare('SELECT * FROM blog_categories ORDER BY sort_order ASC').all(),
    blogs: db.prepare('SELECT * FROM blogs ORDER BY created_at DESC').all(),
    mediaFiles: db.prepare('SELECT * FROM media_files ORDER BY created_at DESC').all(),
    siteConfigs: db.prepare('SELECT * FROM site_configs').all(),
  };
}

export function createBackup(db, { label = 'Manual Backup', backupType = 'manual', createdBy = 'admin' } = {}) {
  fs.mkdirSync(config.backupsDir, { recursive: true });
  const id = `bkp_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `vedanta-backup-${timestamp}-${backupType}.json`;
  const filePath = path.join(config.backupsDir, fileName);

  const snapshot = exportDatabaseSnapshot(db);
  const content = JSON.stringify(snapshot, null, 2);
  fs.writeFileSync(filePath, content, 'utf8');
  const stat = fs.statSync(filePath);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO backups (id, label, backup_type, file_path, file_size, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, label, backupType, fileName, stat.size, createdBy, now);

  logActivity(db, {
    userEmail: createdBy,
    action: 'BACKUP_CREATED',
    targetType: 'backup',
    targetId: id,
    details: `${backupType.toUpperCase()} backup "${label}" (${Math.round(stat.size / 1024)} KB)`,
  });

  return {
    id,
    label,
    backupType,
    fileName,
    fileSize: stat.size,
    createdBy,
    createdAt: now,
  };
}

export function restoreBackupFromSnapshot(db, snapshot, { sourceLabel = 'Backup', actorEmail = 'admin' } = {}) {
  if (!snapshot || !Array.isArray(snapshot.pages) || !Array.isArray(snapshot.siteConfigs)) {
    throw new Error('Invalid backup archive format.');
  }

  // Create automatic safety backup before restoring
  createBackup(db, {
    label: `Auto Pre-Restore Safety Backup (before ${sourceLabel})`,
    backupType: 'automatic',
    createdBy: actorEmail,
  });

  db.exec('BEGIN TRANSACTION;');
  try {
    db.exec('DELETE FROM pages;');
    const insPage = db.prepare(`
      INSERT INTO pages (
        id, slug, file_name, title, description, layout_template, is_core, is_published,
        show_in_nav, show_in_footer, sort_order, draft_sections, published_sections,
        draft_seo, published_seo, has_unpublished_changes, updated_at, published_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of snapshot.pages) {
      insPage.run(
        p.id, p.slug, p.file_name, p.title,
        p.description ?? '', p.layout_template ?? 'standard',
        p.is_core ?? 1, p.is_published ?? 1,
        p.show_in_nav ?? 1, p.show_in_footer ?? 1,
        p.sort_order, p.draft_sections, p.published_sections,
        p.draft_seo, p.published_seo, p.has_unpublished_changes, p.updated_at, p.published_at
      );
    }

    if (Array.isArray(snapshot.productCategories)) {
      db.exec('DELETE FROM product_categories;');
      const insCat = db.prepare(`
        INSERT INTO product_categories (
          id, slug, name, description, sort_order, is_visible,
          image, banner_image, intro, image_alt, seo_json,
          is_published, has_unpublished_changes, draft_data, published_data,
          updated_at, published_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const c of snapshot.productCategories) {
        insCat.run(
          c.id, c.slug, c.name, c.description ?? '', c.sort_order ?? 0, c.is_visible ?? 1,
          c.image ?? '', c.banner_image ?? '', c.intro ?? '', c.image_alt ?? '', c.seo_json ?? '{}',
          c.is_published ?? 1, c.has_unpublished_changes ?? 0, c.draft_data ?? '{}', c.published_data ?? '{}',
          c.updated_at ?? '', c.published_at ?? ''
        );
      }
    }

    if (Array.isArray(snapshot.products)) {
      db.exec('DELETE FROM products;');
      const insProd = db.prepare(`
        INSERT INTO products (
          id, slug, category, subcategory, sort_order, published_sort_order,
          is_visible, draft_data, published_data, has_unpublished_changes,
          created_at, updated_at, published_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const pr of snapshot.products) {
        insProd.run(
          pr.id, pr.slug, pr.category, pr.subcategory ?? '', pr.sort_order ?? 0,
          pr.published_sort_order ?? pr.sort_order ?? 0,
          pr.is_visible ?? 1, pr.draft_data, pr.published_data, pr.has_unpublished_changes ?? 0,
          pr.created_at, pr.updated_at, pr.published_at
        );
      }
    }

    if (Array.isArray(snapshot.blogCategories)) {
      db.exec('DELETE FROM blog_categories;');
      const insBCat = db.prepare('INSERT INTO blog_categories (id, slug, name, description, sort_order) VALUES (?, ?, ?, ?, ?)');
      for (const bc of snapshot.blogCategories) {
        insBCat.run(bc.id, bc.slug, bc.name, bc.description, bc.sort_order);
      }
    }

    if (Array.isArray(snapshot.blogs)) {
      db.exec('DELETE FROM blogs;');
      const insBlog = db.prepare(`
        INSERT INTO blogs (id, slug, category, status, scheduled_at, draft_data, published_data, has_unpublished_changes, created_at, updated_at, published_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const b of snapshot.blogs) {
        insBlog.run(b.id, b.slug, b.category, b.status, b.scheduled_at, b.draft_data, b.published_data, b.has_unpublished_changes, b.created_at, b.updated_at, b.published_at);
      }
    }

    if (Array.isArray(snapshot.mediaFiles)) {
      db.exec('DELETE FROM media_files;');
      const insMed = db.prepare(`
        INSERT INTO media_files (
          id, file_path, original_name, seo_filename, source, folder, mime_type, format,
          file_size, width, height, alt_text, title, description, is_archived, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of snapshot.mediaFiles) {
        insMed.run(
          m.id, m.file_path, m.original_name, m.seo_filename ?? '', m.source, m.folder,
          m.mime_type, m.format, m.file_size, m.width, m.height,
          m.alt_text, m.title, m.description, m.is_archived, m.created_at, m.updated_at
        );
      }
    }

    db.exec('DELETE FROM site_configs;');
    const insCfg = db.prepare(`
      INSERT INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const sc of snapshot.siteConfigs) {
      insCfg.run(sc.key, sc.draft_value, sc.published_value, sc.has_unpublished_changes, sc.updated_at, sc.published_at);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'system',
    entityId: 'restore',
    entityLabel: `Restored ${sourceLabel}`,
    action: 'restore',
    snapshot: { restoredAt: new Date().toISOString(), sourceLabel },
    summary: `Restored website state from ${sourceLabel}`,
    createdBy: actorEmail,
  });

  logActivity(db, {
    userEmail: actorEmail,
    action: 'BACKUP_RESTORED',
    targetType: 'backup',
    details: `Restored from ${sourceLabel}`,
  });
}
