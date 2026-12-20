import express from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const db = getDb();

  const pages = db.prepare('SELECT id, slug, file_name, title, has_unpublished_changes, draft_seo, updated_at, published_at FROM pages ORDER BY sort_order ASC').all();
  const products = db.prepare('SELECT id, slug, category, is_visible, has_unpublished_changes, published_data, draft_data FROM products').all();
  const blogs = db.prepare('SELECT id, slug, category, status, has_unpublished_changes, draft_data, published_data FROM blogs').all();
  const mediaCount = db.prepare('SELECT COUNT(*) as c FROM media_files WHERE is_archived = 0').get().c;
  const configsPending = db.prepare('SELECT COUNT(*) as c FROM site_configs WHERE has_unpublished_changes = 1').get().c;

  const draftContentCount =
    pages.filter((p) => p.has_unpublished_changes === 1).length +
    products.filter((p) => p.has_unpublished_changes === 1 || !p.published_data).length +
    blogs.filter((b) => b.has_unpublished_changes === 1 || b.status !== 'published').length +
    configsPending;

  const publishedContentCount =
    pages.length +
    products.filter((p) => p.published_data && p.is_visible === 1).length +
    blogs.filter((b) => b.status === 'published' && b.published_data).length;

  // SEO Overview across the 5 pages
  let seoCompletePages = 0;
  const seoMissingItems = [];
  for (const p of pages) {
    const seo = JSON.parse(p.draft_seo || '{}');
    const missing = [];
    if (!seo.seoTitle || seo.seoTitle.length < 20) missing.push('SEO Title');
    if (!seo.metaDescription || seo.metaDescription.length < 50) missing.push('Meta Description');
    if (!seo.focusKeyword) missing.push('Focus Keyword');
    if (!seo.ogImage) missing.push('OG Image');
    if (missing.length === 0) seoCompletePages++;
    else seoMissingItems.push({ page: p.title, slug: p.slug, missing });
  }

  const lastBackup = db.prepare('SELECT * FROM backups ORDER BY created_at DESC LIMIT 1').get();
  const backupCount = db.prepare('SELECT COUNT(*) as c FROM backups').get().c;
  const recentVersions = db.prepare('SELECT id, entity_type, entity_id, entity_label, action, changed_summary, created_by, created_at FROM version_history ORDER BY created_at DESC LIMIT 8').all();
  const recentActivities = db.prepare('SELECT id, user_email, action, target_type, target_id, details, created_at FROM activity_logs ORDER BY created_at DESC LIMIT 12').all();
  const newInquiriesCount = db.prepare("SELECT COUNT(*) as c FROM export_inquiries WHERE status = 'new'").get().c;
  const totalInquiriesCount = db.prepare('SELECT COUNT(*) as c FROM export_inquiries').get().c;
  const recentInquiries = db.prepare(`
    SELECT id, full_name, company_name, country, email, phone_code, phone_number, product_name, message, status, created_at
    FROM export_inquiries
    ORDER BY created_at DESC LIMIT 6
  `).all();

  res.json({
    stats: {
      totalPages: pages.length, // strictly 5
      totalProducts: products.length,
      totalBlogPosts: blogs.length,
      totalMediaFiles: mediaCount,
      draftContent: draftContentCount,
      publishedContent: publishedContentCount,
      newInquiries: newInquiriesCount,
      totalInquiries: totalInquiriesCount,
    },
    recentInquiries,
    pages: pages.map((p) => ({
      id: p.id,
      slug: p.slug,
      fileName: p.file_name,
      title: p.title,
      hasUnpublishedChanges: Boolean(p.has_unpublished_changes),
      updatedAt: p.updated_at,
      publishedAt: p.published_at,
    })),
    seoOverview: {
      pagesConfigured: seoCompletePages,
      totalPages: pages.length,
      missingItems: seoMissingItems,
    },
    backupStatus: {
      totalBackups: backupCount,
      lastBackup: lastBackup || null,
    },
    recentChanges: recentVersions,
    recentActivities,
  });
});

router.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ results: [] });

  const db = getDb();
  const results = [];

  // Search pages & sections
  const pages = db.prepare('SELECT slug, title, draft_sections FROM pages').all();
  for (const p of pages) {
    if (p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q)) {
      results.push({ type: 'page', id: p.slug, title: p.title, subtitle: 'Website Page Editor', route: `/pages/${p.slug}` });
    }
    const secs = JSON.parse(p.draft_sections || '[]');
    for (const s of secs) {
      const hay = `${s.name} ${s.content?.heading || ''} ${s.content?.badge || ''}`.toLowerCase();
      if (hay.includes(q)) {
        results.push({ type: 'section', id: `${p.slug}:${s.id}`, title: s.name, subtitle: `${p.title} Section`, route: `/pages/${p.slug}?section=${s.id}` });
      }
    }
  }

  // Search products
  const products = db.prepare('SELECT id, category, draft_data FROM products').all();
  for (const pr of products) {
    const d = JSON.parse(pr.draft_data);
    if (`${d.name} ${d.shortDesc} ${d.origin}`.toLowerCase().includes(q)) {
      results.push({ type: 'product', id: pr.id, title: d.name, subtitle: `Product (${pr.category})`, route: `/products?edit=${pr.id}` });
    }
  }

  // Search blogs
  const blogs = db.prepare('SELECT id, category, draft_data FROM blogs').all();
  for (const b of blogs) {
    const d = JSON.parse(b.draft_data);
    if (`${d.title} ${d.shortDesc} ${b.category}`.toLowerCase().includes(q)) {
      results.push({ type: 'blog', id: b.id, title: d.title, subtitle: `Blog (${b.category})`, route: `/blog?edit=${b.id}` });
    }
  }

  // Search media
  const media = db.prepare('SELECT id, original_name, folder, format FROM media_files WHERE is_archived = 0 AND (LOWER(original_name) LIKE ? OR LOWER(alt_text) LIKE ?) LIMIT 10').all(`%${q}%`, `%${q}%`);
  for (const m of media) {
    results.push({ type: 'media', id: m.id, title: m.original_name, subtitle: `Media (${m.format} • ${m.folder})`, route: `/media?q=${encodeURIComponent(m.original_name)}` });
  }

  res.json({ results: results.slice(0, 25) });
});

export default router;
