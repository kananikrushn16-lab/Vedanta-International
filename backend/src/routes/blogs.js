import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { sanitizeRichHtml, slugify } from '../utils/security.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';
import { recordChangeHistory } from '../utils/changeHistory.js';

const router = express.Router();

// Public read-only endpoint for published blog articles (prevents 401 console errors on /blog.html)
router.get('/public', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare("SELECT slug, category, published_data, published_at, created_at FROM blogs WHERE status = 'published' AND published_data IS NOT NULL ORDER BY COALESCE(published_at, created_at) DESC")
    .all();

  const blogs = rows
    .map((r) => {
      try {
        const d = JSON.parse(r.published_data || '{}');
        const rawDate = d.date || d.publishDate || r.published_at || r.created_at || '';
        return {
          slug: r.slug,
          category: d.category || r.category || 'Trade Insights',
          title: d.title || '',
          shortDesc: d.shortDesc || d.excerpt || d.summary || '',
          image: d.image || d.featuredImage || '',
          readTime: d.readTime || computeReadTime(d.content || ''),
          date: rawDate,
          dateFormatted: d.dateFormatted || formatHumanDate(rawDate),
        };
      } catch {
        return null;
      }
    })
    .filter((b) => b && b.slug && b.title);

  res.json({ success: true, blogs });
});

router.use(requireAuth);

function computeReadTime(html) {
  const text = String(html || '').replace(/<[^>]+>/g, ' ').trim();
  const words = text ? text.split(/\s+/).length : 0;
  const mins = Math.max(1, Math.round(words / 200));
  return `${mins} min read`;
}

function formatHumanDate(isoDate) {
  try {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return isoDate;
  }
}

router.get('/', (req, res) => {
  const db = getDb();
  // Auto-publish any scheduled blogs whose scheduled_at has arrived
  const now = new Date().toISOString();
  const dueBlogs = db.prepare("SELECT * FROM blogs WHERE status = 'scheduled' AND scheduled_at IS NOT NULL AND scheduled_at <= ?").all(now);
  for (const b of dueBlogs) {
    const d = JSON.parse(b.draft_data);
    d.status = 'published';
    const str = JSON.stringify(d);
    db.prepare("UPDATE blogs SET status = 'published', draft_data = ?, published_data = ?, has_unpublished_changes = 0, published_at = ?, updated_at = ? WHERE id = ?")
      .run(str, str, now, now, b.id);
  }

  const categories = db.prepare('SELECT * FROM blog_categories ORDER BY sort_order ASC').all();
  const rows = db.prepare('SELECT * FROM blogs ORDER BY created_at DESC').all();

  const blogs = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    category: r.category,
    status: r.status,
    scheduledAt: r.scheduled_at,
    hasUnpublishedChanges: Boolean(r.has_unpublished_changes),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    publishedAt: r.published_at,
    draft: JSON.parse(r.draft_data),
    published: r.published_data ? JSON.parse(r.published_data) : null,
  }));

  res.json({ categories, blogs });
});

router.post('/categories', requireCsrf, (req, res) => {
  const db = getDb();
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Category name is required.' });
  const slug = slugify(req.body?.slug || name);
  const id = `bcat_${slug}`;
  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM blog_categories').get().m;

  db.prepare('INSERT OR REPLACE INTO blog_categories (id, slug, name, description, sort_order) VALUES (?, ?, ?, ?, ?)')
    .run(id, slug, name, String(req.body?.description || ''), maxSort + 1);

  res.json({ success: true, categories: db.prepare('SELECT * FROM blog_categories ORDER BY sort_order ASC').all() });
});

router.delete('/categories/:id', requireCsrf, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM blog_categories WHERE id = ?').run(req.params.id);
  res.json({ success: true, categories: db.prepare('SELECT * FROM blog_categories ORDER BY sort_order ASC').all() });
});

router.post('/', requireCsrf, (req, res) => {
  const db = getDb();
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Blog title is required.' });

  const category = String(b.category || 'Products').trim();
  let slug = slugify(b.slug || title) || `blog-${crypto.randomUUID().slice(0, 6)}`;
  const existing = db.prepare('SELECT id FROM blogs WHERE slug = ?').get(slug);
  if (existing) slug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;

  const cleanContent = sanitizeRichHtml(b.content || '');
  const status = ['published', 'draft', 'scheduled'].includes(b.status) ? b.status : 'draft';
  const date = b.date || new Date().toISOString().slice(0, 10);
  const scheduledAt = status === 'scheduled' ? (b.scheduledAt || null) : null;
  const now = new Date().toISOString();
  const id = `blog-${crypto.randomUUID().slice(0, 6)}`;

  const blogData = {
    id,
    title,
    slug,
    category,
    date,
    dateFormatted: formatHumanDate(date),
    readTime: computeReadTime(cleanContent),
    author: String(b.author || 'Vedanta International Trade Desk'),
    image: String(b.image || 'assets/images/blog/indian-cumin-seeds.jpg'),
    imageWidth: b.imageWidth || null,
    imageHeight: b.imageHeight || null,
    imageAlt: String(b.imageAlt || title),
    shortDesc: String(b.shortDesc || ''),
    content: cleanContent,
    status,
    scheduledAt,
    seo: {
      seoTitle: b.seo?.seoTitle || `${title} | Vedanta International`,
      metaDescription: b.seo?.metaDescription || String(b.shortDesc || ''),
      urlSlug: b.seo?.urlSlug || `blog/${slug}.html`,
      focusKeyword: b.seo?.focusKeyword || title.split(':')[0],
      additionalKeywords: b.seo?.additionalKeywords || `${category}, Vedanta International`,
      imageAlt: b.seo?.imageAlt || String(b.imageAlt || title),
      canonicalUrl: b.seo?.canonicalUrl || `https://vedantainternational.com/blog/${slug}.html`,
      ogTitle: b.seo?.ogTitle || title,
      ogDescription: b.seo?.ogDescription || String(b.shortDesc || ''),
      ogImage: b.seo?.ogImage || String(b.image || ''),
      articleSchemaEnabled: b.seo?.articleSchemaEnabled !== false,
    },
  };

  const jsonStr = JSON.stringify(blogData);
  const pubStr = status === 'published' ? jsonStr : null;

  db.prepare(`
    INSERT INTO blogs (id, slug, category, status, scheduled_at, draft_data, published_data, has_unpublished_changes, created_at, updated_at, published_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, slug, category, status, scheduledAt, jsonStr, pubStr, status === 'published' ? 0 : 1, now, now, status === 'published' ? now : null);

  if (status === 'published') exportPublishedIntegrationBundle(db);

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'blog',
    entityId: id,
    entityLabel: title,
    action: status === 'published' ? 'publish' : 'save_draft',
    snapshot: blogData,
    summary: `Created blog post "${title}" (${status})`,
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'BLOG_CREATED',
    targetType: 'blog',
    targetId: id,
    details: `Created blog "${title}" (${status})`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ success: true, id, blog: blogData });
});

router.put('/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM blogs WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Blog post not found.' });

  const existing = JSON.parse(row.draft_data);
  const b = req.body || {};

  const title = b.title !== undefined ? String(b.title).trim() : existing.title;
  let slug = b.slug !== undefined ? slugify(b.slug) : existing.slug;
  if (!slug) slug = existing.slug;

  const cleanContent = b.content !== undefined ? sanitizeRichHtml(b.content) : existing.content;
  const date = b.date !== undefined ? b.date : existing.date;
  const status = b.status && ['published', 'draft', 'scheduled'].includes(b.status) ? b.status : existing.status;
  const scheduledAt = status === 'scheduled' ? (b.scheduledAt ?? existing.scheduledAt) : null;

  const updated = {
    ...existing,
    title,
    slug,
    category: b.category !== undefined ? String(b.category).trim() : existing.category,
    date,
    dateFormatted: formatHumanDate(date),
    readTime: computeReadTime(cleanContent),
    author: b.author !== undefined ? String(b.author) : existing.author,
    image: b.image !== undefined ? String(b.image) : existing.image,
    imageWidth: b.imageWidth !== undefined ? b.imageWidth : existing.imageWidth,
    imageHeight: b.imageHeight !== undefined ? b.imageHeight : existing.imageHeight,
    imageAlt: b.imageAlt !== undefined ? String(b.imageAlt) : existing.imageAlt,
    shortDesc: b.shortDesc !== undefined ? String(b.shortDesc) : existing.shortDesc,
    content: cleanContent,
    status,
    scheduledAt,
    seo: b.seo ? { ...existing.seo, ...b.seo } : existing.seo,
  };

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE blogs
    SET slug = ?, category = ?, status = ?, scheduled_at = ?, draft_data = ?, has_unpublished_changes = 1, updated_at = ?
    WHERE id = ?
  `).run(updated.slug, updated.category, status, scheduledAt, JSON.stringify(updated), now, row.id);

  if (row.status === 'published' && status !== 'published') {
    exportPublishedIntegrationBundle(db);
  }

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'blog',
    entityId: row.id,
    entityLabel: updated.title,
    action: 'save_draft',
    snapshot: updated,
    summary: `Updated draft for "${updated.title}"`,
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'BLOG_DRAFT_UPDATED',
    targetType: 'blog',
    targetId: row.id,
    details: `Saved draft for "${updated.title}"`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, blog: updated });
});

router.post('/:id/publish', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM blogs WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Blog post not found.' });

  const prevPub = row.published_data ? JSON.parse(row.published_data) : JSON.parse(row.draft_data);
  const draftObj = req.body?.blog ? req.body.blog : JSON.parse(row.draft_data);
  draftObj.status = 'published';
  draftObj.scheduledAt = null;
  if (draftObj.content) draftObj.content = sanitizeRichHtml(draftObj.content);
  draftObj.readTime = computeReadTime(draftObj.content);
  draftObj.dateFormatted = formatHumanDate(draftObj.date);

  const jsonStr = JSON.stringify(draftObj);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE blogs
    SET slug = ?, category = ?, status = 'published', scheduled_at = NULL,
        draft_data = ?, published_data = ?, has_unpublished_changes = 0,
        updated_at = ?, published_at = ?
    WHERE id = ?
  `).run(draftObj.slug, draftObj.category, jsonStr, jsonStr, now, now, row.id);

  exportPublishedIntegrationBundle(db);

  recordChangeHistory(db, {
    entityType: 'blog',
    entityId: row.id,
    pageSlug: 'blog',
    pageName: 'Blog',
    sectionId: row.id,
    sectionName: draftObj.title || row.slug,
    changeSummary: `Published blog "${draftObj.title}"`,
    action: 'publish',
    previousValue: prevPub,
    newValue: draftObj,
    adminUser: req.user.email,
    isLive: true,
  });

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'blog',
    entityId: row.id,
    entityLabel: draftObj.title,
    action: 'publish',
    snapshot: draftObj,
    summary: `Published blog "${draftObj.title}"`,
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'BLOG_PUBLISHED',
    targetType: 'blog',
    targetId: row.id,
    details: `Published blog "${draftObj.title}"`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, blog: draftObj, publishedAt: now });
});

router.post('/:id/discard', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM blogs WHERE id = ?').get(req.params.id);
  if (!row || !row.published_data) {
    return res.status(400).json({ error: 'No previously published version to restore.' });
  }
  const pub = JSON.parse(row.published_data);
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE blogs
    SET slug = ?, category = ?, status = ?, scheduled_at = NULL,
        draft_data = published_data, has_unpublished_changes = 0, updated_at = ?
    WHERE id = ?
  `).run(pub.slug, pub.category, pub.status || 'published', now, row.id);

  res.json({ success: true, blog: pub });
});

router.post('/:id/duplicate', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM blogs WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Blog post not found.' });

  const orig = JSON.parse(row.draft_data);
  const newId = `blog-${crypto.randomUUID().slice(0, 6)}`;
  const newSlug = `${orig.slug}-copy-${crypto.randomUUID().slice(0, 4)}`;
  const now = new Date().toISOString();

  const copy = {
    ...orig,
    id: newId,
    slug: newSlug,
    title: `${orig.title} (Copy)`,
    status: 'draft',
    scheduledAt: null,
    seo: {
      ...(orig.seo || {}),
      urlSlug: `blog/${newSlug}.html`,
      canonicalUrl: `https://vedantainternational.com/blog/${newSlug}.html`,
    },
  };

  db.prepare(`
    INSERT INTO blogs (id, slug, category, status, scheduled_at, draft_data, published_data, has_unpublished_changes, created_at, updated_at, published_at)
    VALUES (?, ?, ?, 'draft', NULL, ?, NULL, 1, ?, ?, NULL)
  `).run(newId, newSlug, copy.category, JSON.stringify(copy), now, now);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'BLOG_DUPLICATED',
    targetType: 'blog',
    targetId: newId,
    details: `Duplicated "${orig.title}" as draft`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ success: true, id: newId, blog: copy });
});

router.delete('/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM blogs WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Blog post not found.' });

  const data = JSON.parse(row.draft_data);
  db.prepare('DELETE FROM blogs WHERE id = ?').run(req.params.id);
  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'BLOG_DELETED',
    targetType: 'blog',
    targetId: req.params.id,
    details: `Deleted blog "${data.title}"`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true });
});

export default router;
