import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { createBackup } from '../utils/backupService.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';
import { syncNavigationConfigsFromPages } from '../utils/pageNavigationSync.js';
import { slugify } from '../utils/security.js';
import { recordPageChanges } from '../utils/changeHistory.js';

const router = express.Router();
router.use(requireAuth);

const RESERVED_SLUGS = new Set([
  'admin', 'api', 'uploads', 'preview-assets', 'assets', 'css', 'js', 'data',
  'blog', 'index', 'home', 'about', 'product', 'products', 'contact', 'sitemap', 'robots',
]);

function buildStarterSections(layoutTemplate, { title, description }) {
  const defaultResp = () => ({
    desktop: { fontSize: '', imageWidth: '', imageHeight: '', sectionHeight: '', sectionWidth: '', padding: '', margin: '', alignment: '', columns: '', visible: true, imagePosition: 'center center' },
    tablet: { fontSize: '', imageWidth: '', imageHeight: '', sectionHeight: '', sectionWidth: '', padding: '', margin: '', alignment: '', columns: '', visible: true, imagePosition: 'center center' },
    mobile: { fontSize: '', imageWidth: '', imageHeight: '', sectionHeight: '', sectionWidth: '', padding: '', margin: '', alignment: '', columns: '', visible: true, imagePosition: 'center center' },
  });

  const heroSec = {
    id: `hero-${crypto.randomUUID().slice(0, 6)}`,
    type: 'hero',
    selector: '.about-hero-section',
    name: `${title} Hero Section`,
    visible: true,
    order: 1,
    controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: false, imageMode: 'background' },
    content: {
      badge: 'VEDANTA INTERNATIONAL',
      heading: title,
      headingHtml: '',
      subheading: '',
      paragraphs: [description || `Explore ${title} at Vedanta International.`],
      buttons: [{ text: 'Contact Trade Desk', link: 'contact.html', style: 'primary' }],
      items: [],
      stats: [],
    },
    images: [
      {
        slot: 'background',
        label: 'Hero Background Image',
        url: 'assets/images/02_ABOUT_US/Vedant_About_Us_Background_HD.png',
        alt: `${title} Hero Background`,
        title,
        width: 1920,
        height: 768,
        customWidth: '',
        customHeight: '',
        position: 'center center',
        fit: 'cover',
        alignment: 'center',
        crop: null,
      },
    ],
    design: { fontFamily: 'Poppins', alignment: 'left', textPosition: 'left', contentPosition: 'center' },
    layout: { sectionWidth: '100%', sectionHeight: 'auto', maxWidth: '1240px', paddingTop: '90px', paddingBottom: '90px', marginTop: '0px', marginBottom: '0px', alignment: 'center', position: 'relative' },
    responsive: defaultResp(),
  };

  const splitSec = {
    id: `intro-${crypto.randomUUID().slice(0, 6)}`,
    type: 'custom',
    selector: '',
    name: 'Overview & Featured Image',
    visible: true,
    order: 2,
    controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: false },
    content: {
      badge: 'Overview',
      heading: `About ${title}`,
      paragraphs: [description || 'Add detailed information about this page here.'],
      buttons: [{ text: 'Learn More', link: 'contact.html', style: 'primary' }],
      items: [],
      stats: [],
    },
    images: [
      {
        slot: 'featured',
        label: 'Section Featured Image',
        url: 'assets/images/01_HOME_PAGE/Vedanta_International_About_Image_1600x1200.webp',
        alt: title,
        title,
        width: 1600,
        height: 1200,
        customWidth: '',
        customHeight: '',
        position: 'center center',
        fit: 'cover',
        alignment: 'center',
        crop: null,
      },
    ],
    design: { fontFamily: 'Poppins', backgroundColor: '#FFFFFF', alignment: 'left' },
    layout: { sectionWidth: '100%', maxWidth: '1240px', paddingTop: '80px', paddingBottom: '80px', columns: '2', gap: '40px', alignment: 'center' },
    responsive: defaultResp(),
  };

  const gridSec = {
    id: `grid-${crypto.randomUUID().slice(0, 6)}`,
    type: 'custom',
    selector: '',
    name: 'Highlights Grid',
    visible: true,
    order: 3,
    controls: { hasBadge: true, hasHeading: true, hasParagraphs: true, hasButtons: false, hasImages: false, hasItems: true },
    content: {
      badge: 'Key Highlights',
      heading: `${title} Capabilities`,
      paragraphs: ['Structured highlights tailored for international buyers and trade partners.'],
      buttons: [],
      items: [
        { title: 'Quality Assurance', description: 'Multi-stage cleaning and pre-shipment inspection.' },
        { title: 'Global Logistics', description: 'Reliable container shipping from Mundra and JNPT ports.' },
        { title: 'Custom Packaging', description: 'Tailored export bagging and private-label solutions.' },
      ],
      stats: [],
    },
    images: [],
    design: { fontFamily: 'Poppins', backgroundColor: '#F8F8F8', alignment: 'center' },
    layout: { sectionWidth: '100%', maxWidth: '1240px', paddingTop: '80px', paddingBottom: '80px', columns: '3', gap: '28px', alignment: 'center' },
    responsive: defaultResp(),
  };

  if (layoutTemplate === 'blank') {
    return [
      {
        ...splitSec,
        order: 1,
        name: `${title} Content Section`,
        images: [],
      },
    ];
  }
  if (layoutTemplate === 'hero_split') {
    return [heroSec, splitSec];
  }
  if (layoutTemplate === 'hero_grid') {
    return [heroSec, { ...gridSec, order: 2 }];
  }
  return [heroSec, splitSec, gridSec];
}

function serializePageSummary(r) {
  return {
    id: r.id,
    slug: r.slug,
    fileName: r.file_name,
    title: r.title,
    description: r.description || '',
    layoutTemplate: r.layout_template || 'standard',
    isCore: Boolean(r.is_core),
    isPublished: Boolean(r.is_published),
    showInNav: Boolean(r.show_in_nav),
    showInFooter: Boolean(r.show_in_footer),
    sortOrder: r.sort_order,
    sectionCount: JSON.parse(r.draft_sections || '[]').length,
    hasUnpublishedChanges: Boolean(r.has_unpublished_changes),
    updatedAt: r.updated_at,
    publishedAt: r.published_at,
  };
}

router.get('/', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM pages ORDER BY sort_order ASC').all();
  res.json({ pages: rows.map(serializePageSummary) });
});

router.post('/', requireCsrf, (req, res) => {
  const db = getDb();
  const body = req.body || {};
  const title = String(body.name || body.title || '').trim();
  const pageTitle = String(body.pageTitle || title).trim();
  const description = String(body.description || '').trim();
  const slug = slugify(String(body.slug || title));
  const layoutTemplate = ['standard', 'hero_grid', 'hero_split', 'blank'].includes(body.layoutTemplate)
    ? body.layoutTemplate
    : 'standard';

  if (!title || title.length < 2) {
    return res.status(400).json({ error: 'Page name must be at least 2 characters.' });
  }
  if (!slug || slug.length < 2) {
    return res.status(400).json({ error: 'Please provide a valid URL slug.' });
  }
  if (RESERVED_SLUGS.has(slug)) {
    return res.status(400).json({ error: `The slug "${slug}" is reserved. Please choose a unique URL slug.` });
  }

  const fileName = `${slug}.html`;
  const existing = db.prepare('SELECT id FROM pages WHERE slug = ? OR file_name = ?').get(slug, fileName);
  if (existing) {
    return res.status(409).json({ error: `A page with URL slug "${slug}" already exists. Please use a unique URL.` });
  }

  const allPages = db.prepare('SELECT slug, sort_order FROM pages ORDER BY sort_order ASC').all();
  const insertAfterSlug = body.insertAfterSlug;
  let newOrder = allPages.length + 1;
  if (insertAfterSlug === '__first__') {
    newOrder = 1;
  } else if (insertAfterSlug) {
    const target = allPages.find((p) => p.slug === insertAfterSlug);
    if (target) newOrder = target.sort_order + 1;
  }

  const now = new Date().toISOString();
  const id = `page_${slug}_${crypto.randomUUID().slice(0, 4)}`;
  const showInNav = Boolean(body.showInNav);
  const showInFooter = Boolean(body.showInFooter);
  const publishNow = Boolean(body.publishNow);

  const starterSections = buildStarterSections(layoutTemplate, { title: pageTitle, description });
  const starterSeo = {
    seoTitle: `${pageTitle} — Vedanta International`,
    metaDescription: description || `${pageTitle} — Vedanta International Global Import & Export.`,
    urlSlug: fileName,
    focusKeyword: title,
    additionalKeywords: `${title}, Vedanta International, global import export`,
    canonicalUrl: `https://vedantainternational.com/${fileName}`,
    robotsIndex: 'index',
    robotsFollow: 'follow',
    ogTitle: `${pageTitle} — Vedanta International`,
    ogDescription: description || `${pageTitle} — Vedanta International.`,
    ogImage: 'assets/images/02_ABOUT_US/Vedant_About_Us_Background_HD.png',
    twitterCard: 'summary_large_image',
    twitterTitle: `${pageTitle} — Vedanta International`,
    twitterDescription: description || `${pageTitle} — Vedanta International.`,
    twitterImage: 'assets/images/02_ABOUT_US/Vedant_About_Us_Background_HD.png',
    h1Heading: pageTitle,
    h2Headings: starterSections.map((s) => s.content?.heading).filter(Boolean),
    h3Headings: [],
  };

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('UPDATE pages SET sort_order = sort_order + 1 WHERE sort_order >= ?').run(newOrder);

    const secStr = JSON.stringify(starterSections);
    const seoStr = JSON.stringify(starterSeo);
    db.prepare(`
      INSERT INTO pages (
        id, slug, file_name, title, description, layout_template,
        is_core, is_published, show_in_nav, show_in_footer, sort_order,
        draft_sections, published_sections, draft_seo, published_seo,
        has_unpublished_changes, updated_at, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      slug,
      fileName,
      title,
      description,
      layoutTemplate,
      publishNow ? 1 : 0,
      showInNav ? 1 : 0,
      showInFooter ? 1 : 0,
      newOrder,
      secStr,
      secStr,
      seoStr,
      seoStr,
      publishNow ? 0 : 1,
      now,
      publishNow ? now : null
    );

    syncNavigationConfigsFromPages(db);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  if (publishNow) {
    exportPublishedIntegrationBundle(db);
  }

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'page',
    entityId: slug,
    entityLabel: title,
    action: publishNow ? 'publish' : 'save_draft',
    snapshot: { sections: starterSections, seo: starterSeo },
    summary: `Created new page "${title}" (${publishNow ? 'Published' : 'Draft'})`,
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PAGE_CREATED',
    targetType: 'page',
    targetId: slug,
    details: `Created new page "${title}" (/${fileName}, position #${newOrder}, ${publishNow ? 'Published' : 'Draft'})`,
    ipAddress: getClientIp(req),
  });

  const created = db.prepare('SELECT * FROM pages WHERE slug = ?').get(slug);
  res.status(201).json({ success: true, page: serializePageSummary(created) });
});

router.put('/reorder', requireCsrf, (req, res) => {
  const db = getDb();
  const orderedSlugs = Array.isArray(req.body?.orderedSlugs) ? req.body.orderedSlugs : [];
  if (orderedSlugs.length === 0) {
    return res.status(400).json({ error: 'orderedSlugs array is required.' });
  }

  const now = new Date().toISOString();
  db.exec('BEGIN TRANSACTION;');
  try {
    const stmt = db.prepare('UPDATE pages SET sort_order = ?, updated_at = ? WHERE slug = ?');
    orderedSlugs.forEach((slug, idx) => {
      stmt.run(idx + 1, now, slug);
    });
    syncNavigationConfigsFromPages(db);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PAGES_REORDERED',
    targetType: 'page',
    details: `Reordered navigation pages: ${orderedSlugs.join(' -> ')}`,
    ipAddress: getClientIp(req),
  });

  const rows = db.prepare('SELECT * FROM pages ORDER BY sort_order ASC').all();
  res.json({ success: true, pages: rows.map(serializePageSummary) });
});

router.patch('/:slug/meta', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM pages WHERE slug = ?').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'Page not found.' });

  const body = req.body || {};
  const nextTitle = body.title !== undefined ? String(body.title).trim() : row.title;
  const nextDesc = body.description !== undefined ? String(body.description).trim() : row.description;
  const nextShowNav = body.showInNav !== undefined ? (body.showInNav ? 1 : 0) : row.show_in_nav;
  const nextShowFooter = body.showInFooter !== undefined ? (body.showInFooter ? 1 : 0) : row.show_in_footer;
  const nextPublished = body.isPublished !== undefined ? (body.isPublished ? 1 : 0) : row.is_published;

  let nextSlug = row.slug;
  let nextFileName = row.file_name;

  if (!row.is_core && body.slug !== undefined) {
    const candidate = slugify(body.slug);
    if (!candidate || RESERVED_SLUGS.has(candidate)) {
      return res.status(400).json({ error: `Invalid or reserved slug "${body.slug}".` });
    }
    if (candidate !== row.slug) {
      const dup = db.prepare('SELECT id FROM pages WHERE slug = ? AND id != ?').get(candidate, row.id);
      if (dup) return res.status(409).json({ error: `Slug "${candidate}" is already in use.` });
      nextSlug = candidate;
      nextFileName = `${candidate}.html`;
    }
  }

  const now = new Date().toISOString();
  const pubAt = nextPublished && !row.published_at ? now : row.published_at;

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE pages
      SET title = ?, slug = ?, file_name = ?, description = ?,
          show_in_nav = ?, show_in_footer = ?, is_published = ?,
          published_sections = CASE WHEN ? = 1 THEN draft_sections ELSE published_sections END,
          published_seo = CASE WHEN ? = 1 THEN draft_seo ELSE published_seo END,
          has_unpublished_changes = CASE WHEN ? = 1 THEN 0 ELSE has_unpublished_changes END,
          updated_at = ?, published_at = ?
      WHERE id = ?
    `).run(
      nextTitle,
      nextSlug,
      nextFileName,
      nextDesc,
      nextShowNav,
      nextShowFooter,
      nextPublished,
      nextPublished,
      nextPublished,
      nextPublished,
      now,
      pubAt,
      row.id
    );

    if (body.insertAfterSlug) {
      const others = db.prepare('SELECT slug FROM pages WHERE id != ? ORDER BY sort_order ASC').all(row.id).map((x) => x.slug);
      let nextOrder = [];
      if (body.insertAfterSlug === '__first__') {
        nextOrder = [nextSlug, ...others];
      } else {
        const idx = others.indexOf(body.insertAfterSlug);
        if (idx >= 0) {
          nextOrder = [...others.slice(0, idx + 1), nextSlug, ...others.slice(idx + 1)];
        } else {
          nextOrder = [...others, nextSlug];
        }
      }
      const upd = db.prepare('UPDATE pages SET sort_order = ? WHERE slug = ?');
      nextOrder.forEach((s, i) => upd.run(i + 1, s));
    }

    syncNavigationConfigsFromPages(db);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PAGE_SETTINGS_UPDATED',
    targetType: 'page',
    targetId: nextSlug,
    details: `Updated page settings for "${nextTitle}" (nav:${nextShowNav}, footer:${nextShowFooter}, published:${nextPublished})`,
    ipAddress: getClientIp(req),
  });

  const updated = db.prepare('SELECT * FROM pages WHERE id = ?').get(row.id);
  res.json({ success: true, page: serializePageSummary(updated) });
});

router.delete('/:slug', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM pages WHERE slug = ?').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'Page not found.' });
  if (row.is_core === 1) {
    return res.status(400).json({ error: 'Core website pages cannot be deleted. You may edit or hide sections instead.' });
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare('DELETE FROM pages WHERE id = ?').run(row.id);
    const remaining = db.prepare('SELECT slug FROM pages ORDER BY sort_order ASC').all();
    const upd = db.prepare('UPDATE pages SET sort_order = ? WHERE slug = ?');
    remaining.forEach((p, idx) => upd.run(idx + 1, p.slug));
    syncNavigationConfigsFromPages(db);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PAGE_DELETED',
    targetType: 'page',
    targetId: row.slug,
    details: `Deleted custom page "${row.title}" (/${row.file_name})`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true });
});

router.get('/:slug', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM pages WHERE slug = ?').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'Page not found.' });

  const versions = db.prepare(`
    SELECT id, action, changed_summary, created_by, created_at
    FROM version_history
    WHERE entity_type = 'page' AND entity_id = ?
    ORDER BY created_at DESC
    LIMIT 25
  `).all(row.slug);

  res.json({
    page: {
      ...serializePageSummary(row),
      draftSections: JSON.parse(row.draft_sections),
      publishedSections: JSON.parse(row.published_sections),
      draftSeo: JSON.parse(row.draft_seo),
      publishedSeo: JSON.parse(row.published_seo),
    },
    versions,
  });
});

router.put('/:slug/draft', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM pages WHERE slug = ?').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'Page not found.' });

  const prevDraftSections = JSON.parse(row.draft_sections || '[]');
  const prevDraftSeo = JSON.parse(row.draft_seo || '{}');
  const sections = Array.isArray(req.body?.sections) ? req.body.sections : prevDraftSections;
  const seo = req.body?.seo && typeof req.body.seo === 'object' ? req.body.seo : prevDraftSeo;
  const summary = String(req.body?.summary || 'Updated page sections/SEO draft');
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE pages
    SET draft_sections = ?, draft_seo = ?, has_unpublished_changes = 1, updated_at = ?
    WHERE slug = ?
  `).run(JSON.stringify(sections), JSON.stringify(seo), now, row.slug);

  recordPageChanges(db, {
    pageRow: row,
    prevSections: prevDraftSections,
    nextSections: sections,
    prevSeo: prevDraftSeo,
    nextSeo: seo,
    action: 'save_draft',
    adminUser: req.user.email,
    isLive: false,
  });

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'page',
    entityId: row.slug,
    entityLabel: row.title,
    action: 'save_draft',
    snapshot: { sections, seo },
    summary,
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PAGE_DRAFT_SAVED',
    targetType: 'page',
    targetId: row.slug,
    details: `${row.title}: ${summary}`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, updatedAt: now, hasUnpublishedChanges: true });
});

router.post('/:slug/publish', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM pages WHERE slug = ?').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'Page not found.' });

  createBackup(db, {
    label: `Auto Pre-Publish (${row.title})`,
    backupType: 'automatic',
    createdBy: req.user.email,
  });

  const now = new Date().toISOString();
  const prevPubSections = JSON.parse(row.published_sections || '[]');
  const prevPubSeo = JSON.parse(row.published_seo || '{}');
  const draftSections = req.body?.sections ? JSON.stringify(req.body.sections) : row.draft_sections;
  const draftSeo = req.body?.seo ? JSON.stringify(req.body.seo) : row.draft_seo;
  const nextPubSections = JSON.parse(draftSections);
  const nextPubSeo = JSON.parse(draftSeo);

  // Preserve previous live version snapshot before publishing major changes
  if (row.published_sections !== draftSections || row.published_seo !== draftSeo) {
    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'page',
      entityId: row.slug,
      entityLabel: row.title,
      action: 'pre_publish',
      snapshot: { sections: prevPubSections, seo: prevPubSeo },
      summary: `Pre-publish live snapshot of ${row.title}`,
      createdBy: req.user.email,
    });
  }

  db.prepare(`
    UPDATE pages
    SET draft_sections = ?, published_sections = ?,
        draft_seo = ?, published_seo = ?,
        is_published = 1,
        has_unpublished_changes = 0, updated_at = ?, published_at = ?
    WHERE slug = ?
  `).run(draftSections, draftSections, draftSeo, draftSeo, now, now, row.slug);

  syncNavigationConfigsFromPages(db);

  recordPageChanges(db, {
    pageRow: row,
    prevSections: prevPubSections,
    nextSections: nextPubSections,
    prevSeo: prevPubSeo,
    nextSeo: nextPubSeo,
    action: 'publish',
    adminUser: req.user.email,
    isLive: true,
  });

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'page',
    entityId: row.slug,
    entityLabel: row.title,
    action: 'publish',
    snapshot: { sections: JSON.parse(draftSections), seo: JSON.parse(draftSeo) },
    summary: `Published ${row.title} changes`,
    createdBy: req.user.email,
  });

  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PAGE_PUBLISHED',
    targetType: 'page',
    targetId: row.slug,
    details: `Published ${row.title} and updated integration bundle`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, publishedAt: now, hasUnpublishedChanges: false });
});

router.post('/:slug/discard', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM pages WHERE slug = ?').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'Page not found.' });

  const now = new Date().toISOString();
  const prevDraftSections = JSON.parse(row.draft_sections || '[]');
  const pubSections = JSON.parse(row.published_sections || '[]');
  const prevDraftSeo = JSON.parse(row.draft_seo || '{}');
  const pubSeo = JSON.parse(row.published_seo || '{}');

  db.prepare(`
    UPDATE pages
    SET draft_sections = published_sections,
        draft_seo = published_seo,
        has_unpublished_changes = 0,
        updated_at = ?
    WHERE slug = ?
  `).run(now, row.slug);

  recordPageChanges(db, {
    pageRow: row,
    prevSections: prevDraftSections,
    nextSections: pubSections,
    prevSeo: prevDraftSeo,
    nextSeo: pubSeo,
    action: 'discard_draft',
    status: 'discarded',
    adminUser: req.user.email,
    isLive: false,
    isFinalApproved: false,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PAGE_DRAFT_DISCARDED',
    targetType: 'page',
    targetId: row.slug,
    details: `Reverted ${row.title} draft to last published version`,
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    sections: JSON.parse(row.published_sections),
    seo: JSON.parse(row.published_seo),
  });
});

router.post('/:slug/reset-version/:versionId', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM pages WHERE slug = ?').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'Page not found.' });

  const vh = db.prepare(`
    SELECT * FROM version_history
    WHERE id = ? AND entity_type = 'page' AND entity_id = ?
  `).get(req.params.versionId, row.slug);

  if (!vh) return res.status(404).json({ error: 'Version not found.' });

  const snap = JSON.parse(vh.snapshot_json);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE pages
    SET draft_sections = ?, draft_seo = ?, has_unpublished_changes = 1, updated_at = ?
    WHERE slug = ?
  `).run(JSON.stringify(snap.sections), JSON.stringify(snap.seo), now, row.slug);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PAGE_VERSION_RESTORED_TO_DRAFT',
    targetType: 'page',
    targetId: row.slug,
    details: `Loaded version ${vh.id} (${vh.created_at}) into draft`,
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    sections: snap.sections,
    seo: snap.seo,
  });
});

export default router;
