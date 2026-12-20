import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../config.js';
import { getDb, logActivity } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { saveValidatedUpload, uploadMiddleware } from '../middleware/upload.js';
import { inspectMediaFile } from '../utils/imageMeta.js';
import { slugify } from '../utils/security.js';

const router = express.Router();
router.use(requireAuth);

export function findMediaUsages(db, filePath) {
  const usages = [];
  const clean = filePath.split('?')[0];

  // Check Pages
  const pages = db.prepare('SELECT slug, title, draft_sections, draft_seo FROM pages').all();
  for (const p of pages) {
    const secs = JSON.parse(p.draft_sections || '[]');
    for (const s of secs) {
      const imgs = s.images || [];
      if (imgs.some((im) => im.url && im.url.split('?')[0] === clean)) {
        usages.push({ type: 'Page Section', label: `${p.title} → ${s.name}`, slug: p.slug });
      }
      if (s.content?.items) {
        for (const it of s.content.items) {
          if (it.image && it.image.split('?')[0] === clean) {
            usages.push({ type: 'Page Section Item', label: `${p.title} → ${s.name} (${it.title || 'Item'})`, slug: p.slug });
          }
        }
      }
    }
    const seo = JSON.parse(p.draft_seo || '{}');
    if (seo.ogImage === clean || seo.twitterImage === clean) {
      usages.push({ type: 'Page SEO', label: `${p.title} Social/OG Image`, slug: p.slug });
    }
  }

  // Check Products
  const products = db.prepare('SELECT id, draft_data FROM products').all();
  for (const pr of products) {
    const d = JSON.parse(pr.draft_data);
    if (d.image && d.image.split('?')[0] === clean) {
      usages.push({ type: 'Product', label: `Product: ${d.name}`, id: pr.id });
    }
  }

  // Check Blogs
  const blogs = db.prepare('SELECT id, draft_data FROM blogs').all();
  for (const b of blogs) {
    const d = JSON.parse(b.draft_data);
    if ((d.image && d.image.split('?')[0] === clean) || (d.content && d.content.includes(clean))) {
      usages.push({ type: 'Blog Post', label: `Blog: ${d.title}`, id: b.id });
    }
  }

  // Check Site Configs (Header, Footer, Website Settings)
  const cfgs = db.prepare("SELECT key, draft_value FROM site_configs WHERE key IN ('header_config','footer_config','website_settings')").all();
  for (const c of cfgs) {
    if (c.draft_value && c.draft_value.includes(clean)) {
      usages.push({ type: 'Global Config', label: c.key.replace('_', ' ').toUpperCase(), id: c.key });
    }
  }

  return usages;
}

router.get('/', (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const folder = String(req.query.folder || '').trim();
  const format = String(req.query.format || '').trim().toUpperCase();

  let rows = db.prepare('SELECT * FROM media_files WHERE is_archived = 0 ORDER BY created_at DESC').all();

  if (q) {
    rows = rows.filter((r) =>
      `${r.original_name} ${r.alt_text} ${r.title} ${r.folder}`.toLowerCase().includes(q)
    );
  }
  if (folder && folder !== 'all') {
    rows = rows.filter((r) => r.folder === folder);
  }
  if (format && format !== 'ALL') {
    rows = rows.filter((r) => r.format.toUpperCase() === format);
  }

  const folders = [...new Set(db.prepare('SELECT DISTINCT folder FROM media_files WHERE is_archived = 0').all().map((x) => x.folder))];
  const formats = [...new Set(db.prepare('SELECT DISTINCT format FROM media_files WHERE is_archived = 0').all().map((x) => x.format))];

  res.json({
    files: rows,
    folders,
    formats,
  });
});

router.get('/seo-audit', (_req, res) => {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM media_files WHERE is_archived = 0 AND format != 'PDF' ORDER BY file_size DESC").all();

  const missingAlt = rows.filter((r) => !r.alt_text || !r.alt_text.trim());
  const largeImages = rows.filter((r) => r.file_size > 300 * 1024);
  const nonNextGen = rows.filter((r) => ['JPG', 'JPEG', 'PNG'].includes(String(r.format).toUpperCase()));
  const totalBytes = rows.reduce((acc, r) => acc + (r.file_size || 0), 0);

  res.json({
    totalImages: rows.length,
    totalSizeMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    missingAltCount: missingAlt.length,
    largeImagesCount: largeImages.length,
    nonNextGenCount: nonNextGen.length,
    missingAlt: missingAlt.slice(0, 50),
    largeImages: largeImages.slice(0, 50),
    nonNextGen: nonNextGen.slice(0, 50),
  });
});

router.get('/:id/usage', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM media_files WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Media file not found.' });

  const usages = findMediaUsages(db, row.file_path);
  res.json({ file: row, usages });
});

router.post('/upload', requireCsrf, uploadMiddleware.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file provided.' });
    const saved = saveValidatedUpload(req.file);
    const db = getDb();
    const now = new Date().toISOString();
    const id = `med_${crypto.randomUUID().slice(0, 8)}`;
    const folder = String(req.body?.folder || 'uploads').trim() || 'uploads';
    const altText = String(req.body?.altText || path.parse(req.file.originalname).name);
    const title = String(req.body?.title || path.parse(req.file.originalname).name);
    const description = String(req.body?.description || '');

    db.prepare(`
      INSERT INTO media_files (
        id, file_path, original_name, source, folder, mime_type, format,
        file_size, width, height, alt_text, title, description, is_archived, created_at, updated_at
      ) VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      id,
      saved.filePath,
      saved.originalName,
      folder,
      saved.mimeType,
      saved.format,
      saved.fileSize,
      saved.width,
      saved.height,
      altText,
      title,
      description,
      now,
      now
    );

    const record = db.prepare('SELECT * FROM media_files WHERE id = ?').get(id);

    logActivity(db, {
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'MEDIA_UPLOADED',
      targetType: 'media',
      targetId: id,
      details: `Uploaded ${saved.originalName} (${saved.dimensionsLabel})`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ success: true, file: record });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Upload failed.' });
  }
});

router.post('/:id/replace', requireCsrf, uploadMiddleware.single('file'), (req, res) => {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM media_files WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Media file not found.' });
    if (!req.file) return res.status(400).json({ error: 'No replacement file provided.' });

    const saved = saveValidatedUpload(req.file);
    const now = new Date().toISOString();

    // Note: if existing is from 'reference', we NEVER overwrite reference-site disk file;
    // instead we update the media record to point to the new uploaded path OR keep original untouched and update references!
    const oldPath = existing.file_path;
    const newPath = saved.filePath;

    db.prepare(`
      UPDATE media_files
      SET file_path = ?, original_name = ?, source = 'uploaded', mime_type = ?, format = ?,
          file_size = ?, width = ?, height = ?, updated_at = ?
      WHERE id = ?
    `).run(
      newPath,
      saved.originalName,
      saved.mimeType,
      saved.format,
      saved.fileSize,
      saved.width,
      saved.height,
      now,
      existing.id
    );

    // Propagate replaced URL across drafts (pages, products, blogs)
    const pages = db.prepare('SELECT slug, draft_sections, draft_seo FROM pages').all();
    for (const p of pages) {
      let changed = false;
      const secs = JSON.parse(p.draft_sections);
      for (const s of secs) {
        for (const im of s.images || []) {
          if (im.url && im.url.split('?')[0] === oldPath) {
            im.url = newPath;
            im.width = saved.width;
            im.height = saved.height;
            changed = true;
          }
        }
        for (const it of s.content?.items || []) {
          if (it.image && it.image.split('?')[0] === oldPath) {
            it.image = newPath;
            it.imageWidth = saved.width;
            it.imageHeight = saved.height;
            changed = true;
          }
        }
      }
      if (changed) {
        db.prepare('UPDATE pages SET draft_sections = ?, has_unpublished_changes = 1, updated_at = ? WHERE slug = ?')
          .run(JSON.stringify(secs), now, p.slug);
      }
    }

    const updated = db.prepare('SELECT * FROM media_files WHERE id = ?').get(existing.id);

    logActivity(db, {
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'MEDIA_REPLACED',
      targetType: 'media',
      targetId: existing.id,
      details: `Replaced ${existing.original_name} with ${saved.originalName} (${saved.dimensionsLabel})`,
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, file: updated });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Replace failed.' });
  }
});

router.put('/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM media_files WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Media file not found.' });

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE media_files
    SET alt_text = ?, title = ?, description = ?, folder = ?, seo_filename = ?, updated_at = ?
    WHERE id = ?
  `).run(
    req.body?.alt_text ?? existing.alt_text,
    req.body?.title ?? existing.title,
    req.body?.description ?? existing.description,
    req.body?.folder ?? existing.folder,
    req.body?.seo_filename ?? existing.seo_filename ?? '',
    now,
    existing.id
  );

  const updated = db.prepare('SELECT * FROM media_files WHERE id = ?').get(existing.id);
  res.json({ success: true, file: updated });
});

router.post('/:id/optimize', requireCsrf, async (req, res) => {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM media_files WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Media file not found.' });

    const fmt = String(existing.format || '').toUpperCase();
    if (!['JPG', 'JPEG', 'PNG', 'WEBP', 'AVIF', 'GIF'].includes(fmt)) {
      return res.status(400).json({ error: `Optimization supports raster images (JPG, PNG, WEBP, AVIF). File is ${fmt}.` });
    }

    const srcDisk = existing.source === 'uploaded'
      ? path.join(config.uploadsDir, existing.file_path.replace(/^uploads\//, ''))
      : path.join(config.referenceSiteDir, existing.file_path);

    if (!fs.existsSync(srcDisk)) {
      return res.status(404).json({ error: 'Source image file not found on disk.' });
    }

    const targetFormat = ['webp', 'avif', 'jpeg', 'png'].includes(String(req.body?.targetFormat).toLowerCase())
      ? String(req.body.targetFormat).toLowerCase()
      : 'webp';
    const quality = Math.min(95, Math.max(30, parseInt(req.body?.quality || '80', 10)));
    const baseSeoName = slugify(req.body?.seoFilename || existing.seo_filename || path.parse(existing.original_name).name) || 'optimized-image';
    const ext = targetFormat === 'jpeg' ? 'jpg' : targetFormat;
    const outFileName = `${baseSeoName}-${crypto.randomUUID().slice(0, 6)}.${ext}`;
    const outDisk = path.join(config.uploadsDir, outFileName);
    fs.mkdirSync(config.uploadsDir, { recursive: true });

    let pipeline = sharp(srcDisk);
    if (targetFormat === 'webp') pipeline = pipeline.webp({ quality });
    else if (targetFormat === 'avif') pipeline = pipeline.avif({ quality });
    else if (targetFormat === 'jpeg') pipeline = pipeline.jpeg({ quality, mozjpeg: true });
    else if (targetFormat === 'png') pipeline = pipeline.png({ compressionLevel: 9, palette: true });

    await pipeline.toFile(outDisk);

    const meta = inspectMediaFile(outDisk);
    const now = new Date().toISOString();
    const newId = `med_${crypto.randomUUID().slice(0, 8)}`;
    const newRel = `uploads/${outFileName}`;

    db.prepare(`
      INSERT INTO media_files (
        id, file_path, original_name, source, folder, mime_type, format,
        file_size, width, height, alt_text, title, description, seo_filename, is_archived, created_at, updated_at
      ) VALUES (?, ?, ?, 'uploaded', 'optimized', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      newId,
      newRel,
      outFileName,
      `image/${ext === 'jpg' ? 'jpeg' : ext}`,
      targetFormat.toUpperCase(),
      meta.fileSize,
      meta.width,
      meta.height,
      existing.alt_text || baseSeoName.replace(/-/g, ' '),
      existing.title || baseSeoName.replace(/-/g, ' '),
      existing.description || '',
      `${baseSeoName}.${ext}`,
      now,
      now
    );

    const newFile = db.prepare('SELECT * FROM media_files WHERE id = ?').get(newId);
    const savingsPercent = existing.file_size > 0
      ? Math.round(((existing.file_size - meta.fileSize) / existing.file_size) * 100)
      : 0;

    logActivity(db, {
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'MEDIA_OPTIMIZED',
      targetType: 'media',
      targetId: newId,
      details: `Converted ${existing.original_name} (${Math.round(existing.file_size / 1024)} KB) -> ${outFileName} (${Math.round(meta.fileSize / 1024)} KB, ${savingsPercent}% smaller)`,
      ipAddress: getClientIp(req),
    });

    res.json({
      success: true,
      file: newFile,
      originalBytes: existing.file_size,
      newBytes: meta.fileSize,
      savingsPercent,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Image optimization failed.' });
  }
});

router.delete('/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM media_files WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Media file not found.' });

  const usages = findMediaUsages(db, existing.file_path);
  const confirmed = req.query.confirm === 'true' || req.body?.confirm === true;

  if (usages.length > 0 && !confirmed) {
    return res.status(409).json({
      requiresConfirmation: true,
      usages,
      error: `This file is currently used in ${usages.length} location(s). Confirm deletion to proceed.`,
    });
  }

  // Protect original reference assets on disk: archive in DB instead of deleting reference-site file
  if (existing.source === 'reference') {
    db.prepare('UPDATE media_files SET is_archived = 1, updated_at = ? WHERE id = ?').run(new Date().toISOString(), existing.id);
  } else {
    if (existing.file_path.startsWith('uploads/')) {
      const diskPath = path.join(config.uploadsDir, existing.file_path.replace(/^uploads\//, ''));
      if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    }
    db.prepare('DELETE FROM media_files WHERE id = ?').run(existing.id);
  }

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'MEDIA_DELETED',
    targetType: 'media',
    targetId: existing.id,
    details: `${existing.source === 'reference' ? 'Archived reference asset' : 'Deleted uploaded file'} ${existing.original_name}`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true });
});

export default router;
