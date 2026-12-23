import express from 'express';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as cheerio from 'cheerio';
import { config } from '../config.js';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { exportPublishedIntegrationBundle, generateSitemapXml, buildEffectiveRobotsTxt, generateLlmsTxt } from '../utils/bundleExporter.js';
import { recordSiteConfigChange } from '../utils/changeHistory.js';
import { slugify } from '../utils/security.js';
import {
  buildOrganizationSchema,
  buildWebSiteSchema,
  buildLocalBusinessSchema,
  buildContactSchema,
  buildBreadcrumbSchema,
  buildProductSchema,
  validateJsonLdSchema,
} from '../utils/schemaBuilder.js';

import { renderWebsitePage } from '../utils/previewRenderer.js';
import {
  TARGET_COUNTRIES,
  buildProductSeoSuggestion,
  checkProductSeoCompleteness,
  computeCountryKeywordCoverage,
  formatCountryKeywordsString,
} from '../utils/internationalSeoHelper.js';

const router = express.Router();

export function normalizeDomainHost(rawUrlOrDomain) {
  return String(rawUrlOrDomain || 'vedantainternational.com')
    .trim()
    .replace(/^sc-domain:/i, '')
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .split(':')[0]
    .trim()
    .toLowerCase();
}

export async function detectGoogleDnsTxtVerification(domainOrUrl) {
  const domain = normalizeDomainHost(domainOrUrl);
  if (!domain || domain === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(domain)) {
    return { domain, detected: false, txtRecord: null, error: 'Cannot check DNS TXT for local/IP host' };
  }
  try {
    const txtPromise = dns.resolveTxt(domain);
    const timeoutPromise = new Promise((_, rej) => setTimeout(() => rej(new Error('DNS lookup timeout')), 3000));
    const records = await Promise.race([txtPromise, timeoutPromise]);
    const flattened = (records || []).map((chunks) => chunks.join('')).filter(Boolean);
    const match = flattened.find((line) => /^google-site-verification=[A-Za-z0-9_-]{16,128}$/i.test(line.trim()));
    return {
      domain,
      detected: Boolean(match),
      txtRecord: match ? match.trim() : null,
      error: null,
    };
  } catch (err) {
    return { domain, detected: false, txtRecord: null, error: err?.message || 'DNS lookup failed' };
  }
}

function validateVerificationToken(provider, rawToken, { requireNonEmpty = false } = {}) {
  const token = String(rawToken ?? '').trim();
  const label = provider === 'bing' ? 'Bing Webmaster Tools (msvalidate.01)' : 'Google Search Console (google-site-verification)';

  if (!token) {
    if (requireNonEmpty) {
      return { valid: false, error: `${label} token cannot be empty. Paste your real verification code first.` };
    }
    return { valid: true, token: '' };
  }

  if (/<meta|<|>|content\s*=|["'\s]/i.test(token)) {
    return {
      valid: false,
      error: `Invalid ${label} token. Paste only the verification string inside content="...", without spaces, quotes, or <meta> HTML tags.`,
    };
  }

  if (/^(?:placeholder|your[-_]?|example|dummy|fake|test[-_]?|sample|xxxx+|0000+|123456)/i.test(token)) {
    return {
      valid: false,
      error: `Placeholder or test values are not permitted for ${label}. Enter your actual verification token.`,
    };
  }

  if (provider === 'google' && !/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
    return {
      valid: false,
      error: 'Invalid Google Search Console token format. Expected 16?128 characters using letters, numbers, "-" or "_".',
    };
  }

  if (provider === 'bing' && !/^[A-Fa-f0-9]{16,64}$/.test(token)) {
    return {
      valid: false,
      error: 'Invalid Bing Webmaster token format. Expected a 16?64 character hexadecimal string (e.g. 32 hex digits).',
    };
  }

  return { valid: true, token };
}
router.use(requireAuth);

function readCfg(db, key) {
  const row = db.prepare('SELECT * FROM site_configs WHERE key = ?').get(key);
  if (!row) return { draft: {}, published: {}, hasUnpublishedChanges: false, updatedAt: null, publishedAt: null };
  return {
    draft: JSON.parse(row.draft_value),
    published: JSON.parse(row.published_value),
    hasUnpublishedChanges: Boolean(row.has_unpublished_changes),
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
  };
}

router.get('/', (_req, res) => {
  const db = getDb();
  const globalSeo = readCfg(db, 'global_seo');
  const internationalSeo = readCfg(db, 'international_seo');
  const localSeo = readCfg(db, 'local_seo');
  const googleIntegrations = readCfg(db, 'google_integrations');
  const redirects = readCfg(db, 'redirects');
  const pages = db.prepare('SELECT slug, file_name, title, draft_seo, published_seo FROM pages ORDER BY sort_order ASC').all();
  const seoVersions = db.prepare(`
    SELECT id, entity_id, entity_label, action, changed_summary, created_by, created_at
    FROM version_history
    WHERE entity_type = 'seo'
    ORDER BY created_at DESC
    LIMIT 30
  `).all();

  res.json({
    globalSeo,
    internationalSeo,
    localSeo,
    googleIntegrations,
    redirects,
    sitemapPreview: generateSitemapXml(db, 'draft'),
    pagesSeoSummary: pages.map((p) => ({
      slug: p.slug,
      fileName: p.file_name,
      title: p.title,
      seo: JSON.parse(p.draft_seo),
    })),
    seoVersions,
  });
});

router.put('/global/draft', requireCsrf, (req, res) => {
  const db = getDb();
  const b = req.body || {};
  const now = new Date().toISOString();

  if (b.googleIntegrations) {
    const gscCheck = validateVerificationToken('google', b.googleIntegrations.gscVerificationCode, { requireNonEmpty: false });
    if (!gscCheck.valid) return res.status(400).json({ error: gscCheck.error });
    const bingCheck = validateVerificationToken('bing', b.googleIntegrations.bingVerificationCode, { requireNonEmpty: false });
    if (!bingCheck.valid) return res.status(400).json({ error: bingCheck.error });
    b.googleIntegrations.gscVerificationCode = gscCheck.token;
    b.googleIntegrations.bingVerificationCode = bingCheck.token;
  }
  if (b.globalSeo && b.globalSeo.googleSearchConsoleCode !== undefined) {
    const gscLegacyCheck = validateVerificationToken('google', b.globalSeo.googleSearchConsoleCode, { requireNonEmpty: false });
    if (!gscLegacyCheck.valid) return res.status(400).json({ error: gscLegacyCheck.error });
    b.globalSeo.googleSearchConsoleCode = gscLegacyCheck.token;
  }

  const updates = [
    ['global_seo', b.globalSeo],
    ['international_seo', b.internationalSeo],
    ['local_seo', b.localSeo],
    ['google_integrations', b.googleIntegrations],
    ['redirects', b.redirects],
  ];

  let savedAny = false;
  for (const [key, val] of updates) {
    if (val !== undefined && val !== null) {
      db.prepare('UPDATE site_configs SET draft_value = ?, has_unpublished_changes = 1, updated_at = ? WHERE key = ?')
        .run(JSON.stringify(val), now, key);
      savedAny = true;
    }
  }

  if (!savedAny) return res.status(400).json({ error: 'No SEO payload provided.' });

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'seo',
    entityId: 'global_seo',
    entityLabel: 'SEO & Integrations Suite',
    action: 'save_draft',
    snapshot: b,
    summary: 'Saved Global, International, Local SEO, Google Tools & Redirects draft',
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'GLOBAL_SEO_DRAFT_SAVED',
    targetType: 'seo',
    details: 'Saved Global / International / Local SEO draft',
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, sitemapPreview: generateSitemapXml(db, 'draft') });
});

router.post('/global/publish', requireCsrf, (req, res) => {
  const db = getDb();
  const seoKeys = ['global_seo', 'international_seo', 'local_seo', 'google_integrations', 'redirects'];

  // Validate required SEO fields before publishing
  const gSeo = readCfg(db, 'global_seo').draft;
  const lSeo = readCfg(db, 'local_seo').draft;
  const googleDraft = readCfg(db, 'google_integrations').draft;
  const gscPubCheck = validateVerificationToken('google', googleDraft?.gscVerificationCode || gSeo?.googleSearchConsoleCode || '', { requireNonEmpty: false });
  if (!gscPubCheck.valid) return res.status(400).json({ error: gscPubCheck.error });
  const bingPubCheck = validateVerificationToken('bing', googleDraft?.bingVerificationCode || '', { requireNonEmpty: false });
  if (!bingPubCheck.valid) return res.status(400).json({ error: bingPubCheck.error });
  if (gSeo?.organizationSchema?.enabled && !gSeo.organizationSchema.name) {
    return res.status(400).json({ error: 'Validation failed: Organization Schema Name cannot be empty.' });
  }
  if (lSeo?.schemaEnabled && (!lSeo.businessName || !lSeo.email)) {
    return res.status(400).json({ error: 'Validation failed: Local SEO Business Name and Email are required.' });
  }

  const prevSnap = {};
  for (const k of seoKeys) {
    prevSnap[k] = readCfg(db, k).published;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE site_configs
    SET published_value = draft_value, has_unpublished_changes = 0, published_at = ?, updated_at = ?
    WHERE key IN (${seoKeys.map(() => '?').join(',')})
  `).run(now, now, ...seoKeys);

  for (const k of seoKeys) {
    recordSiteConfigChange(db, {
      key: k,
      pageName: 'Global SEO',
      sectionName: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      prevVal: prevSnap[k],
      nextVal: readCfg(db, k).published,
      action: 'publish',
      adminUser: req.user.email,
      isLive: true,
    });
  }

  exportPublishedIntegrationBundle(db);

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'seo',
    entityId: 'global_seo',
    entityLabel: 'SEO & Integrations Suite',
    action: 'publish',
    snapshot: { globalSeo: gSeo, localSeo: lSeo, internationalSeo: readCfg(db, 'international_seo').published },
    summary: 'Published Global, International, Local SEO, Schemas, Sitemap, Robots.txt & Redirects',
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'GLOBAL_SEO_PUBLISHED',
    targetType: 'seo',
    details: 'Published complete SEO suite',
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, publishedAt: now });
});

router.post('/global/discard', requireCsrf, (_req, res) => {
  const db = getDb();
  const seoKeys = ['global_seo', 'international_seo', 'local_seo', 'google_integrations', 'redirects'];
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE site_configs
    SET draft_value = published_value, has_unpublished_changes = 0, updated_at = ?
    WHERE key IN (${seoKeys.map(() => '?').join(',')})
  `).run(now, ...seoKeys);
  res.json({ success: true });
});

router.get('/sitemap.xml', (req, res) => {
  const db = getDb();
  const xml = generateSitemapXml(db, req.query.mode === 'published' ? 'published' : 'draft');
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="sitemap.xml"');
  res.send(xml);
});

router.get('/robots.txt', (req, res) => {
  const db = getDb();
  const row = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'global_seo'").get();
  const raw = row ? (req.query.mode === 'published' ? row.published_value : row.draft_value) : '{}';
  const seo = JSON.parse(raw || '{}');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="robots.txt"');
  res.send(buildEffectiveRobotsTxt(seo));
});

router.get('/llms.txt', (req, res) => {
  const db = getDb();
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(generateLlmsTxt(db, req.query.mode === 'published' ? 'published' : 'draft'));
});

function scoreEntitySeo(seo = {}, imageAlt = '') {
  const missing = [];
  const t = String(seo.seoTitle || '').trim();
  const d = String(seo.metaDescription || '').trim();
  const kw = String(seo.focusKeyword || seo.keywords || '').trim();
  const can = String(seo.canonicalUrl || '').trim();
  const og = String(seo.ogImage || '').trim();
  const alt = String(imageAlt || seo.imageAlt || '').trim();
  if (!t) missing.push('SEO Title');
  if (!d) missing.push('Meta Description');
  if (!kw) missing.push('Focus Keyword');
  if (!can) missing.push('Canonical URL');
  if (!og) missing.push('OG Image');
  if (!alt && imageAlt !== '__skip_alt__') missing.push('Image ALT');
  const total = imageAlt === '__skip_alt__' ? 5 : 6;
  const passedCount = total - missing.length;
  return { score: Math.round((passedCount / total) * 100), missingFields: missing };
}

// Single Source of Truth: Unified Entity SEO Inspector & Bidirectional Editor
router.get('/entities', (_req, res) => {
  const db = getDb();
  const pageRows = db.prepare('SELECT id, slug, file_name, title, is_published, has_unpublished_changes, draft_seo, published_seo, draft_sections, updated_at, published_at FROM pages ORDER BY sort_order ASC').all();
  const catRows = db.prepare('SELECT * FROM product_categories ORDER BY sort_order ASC').all();
  const prodRows = db.prepare('SELECT id, slug, category, is_visible, is_visible as vis, draft_data, published_data, has_unpublished_changes, updated_at, published_at FROM products ORDER BY sort_order ASC').all();
  const blogRows = db.prepare('SELECT id, slug, category, status, draft_data, published_data, has_unpublished_changes, updated_at, published_at FROM blogs ORDER BY created_at DESC').all();
  const mediaRows = db.prepare("SELECT id, file_path, original_name, folder, format, file_size, width, height, alt_text, title FROM media_files WHERE is_archived = 0 AND format != 'PDF' ORDER BY original_name ASC").all();

  const pages = pageRows.map((p) => {
    const draftSeo = JSON.parse(p.draft_seo || '{}');
    const publishedSeo = JSON.parse(p.published_seo || '{}');
    const sections = JSON.parse(p.draft_sections || '[]');
    let secImgs = 0;
    let secMissingAlt = 0;
    for (const s of sections) {
      for (const im of s.images || []) {
        secImgs++;
        if (!String(im.alt || '').trim()) secMissingAlt++;
      }
    }
    const check = scoreEntitySeo(draftSeo, '__skip_alt__');
    return {
      id: p.id,
      slug: p.slug,
      fileName: p.file_name,
      title: p.title,
      isPublished: Boolean(p.is_published),
      hasUnpublishedChanges: Boolean(p.has_unpublished_changes),
      draftSeo,
      publishedSeo,
      sectionImageCount: secImgs,
      missingSectionAltCount: secMissingAlt,
      score: check.score,
      missingFields: [...check.missingFields, ...(secMissingAlt > 0 ? [`${secMissingAlt} Image ALT(s)`] : [])],
      updatedAt: p.updated_at,
      publishedAt: p.published_at,
    };
  });

  const categories = catRows.map((c) => {
    const dd = c.draft_data && c.draft_data !== '{}' ? JSON.parse(c.draft_data) : {};
    const sj = c.seo_json && c.seo_json !== '{}' ? JSON.parse(c.seo_json) : {};
    const seo = {
      seoTitle: '',
      metaDescription: '',
      urlSlug: `products/${c.slug}`,
      h1Heading: dd.name || c.name,
      focusKeyword: '',
      additionalKeywords: '',
      keywords: '',
      imageAlt: dd.imageAlt ?? c.image_alt ?? '',
      canonicalUrl: `https://vedantainternational.com/products/${c.slug}`,
      robotsIndex: 'index',
      robotsFollow: 'follow',
      ogTitle: '',
      ogDescription: '',
      ogImage: dd.image || c.image || '',
      schemaEnabled: true,
      ...sj,
      ...(dd.seo || {}),
    };
    const imgAlt = dd.imageAlt ?? c.image_alt ?? seo.imageAlt ?? '';
    const check = scoreEntitySeo(seo, imgAlt);
    return {
      id: c.id,
      slug: c.slug,
      name: dd.name || c.name,
      image: dd.image || c.image || '',
      imageAlt: imgAlt,
      isPublished: Boolean(c.is_published),
      hasUnpublishedChanges: Boolean(c.has_unpublished_changes),
      seo,
      score: check.score,
      missingFields: check.missingFields,
      updatedAt: c.updated_at,
      publishedAt: c.published_at,
    };
  });

  const products = prodRows.map((r) => {
    const dd = JSON.parse(r.draft_data || '{}');
    const seo = {
      seoTitle: '',
      metaDescription: '',
      urlSlug: `products/${r.category}/${r.slug}`,
      h1Heading: dd.name || r.slug,
      focusKeyword: '',
      additionalKeywords: '',
      keywords: '',
      countryTargets: { malaysia: '', thailand: '', vietnam: '', indonesia: '' },
      countryKeywords: '',
      imageAlt: dd.imageAlt || '',
      imageTitle: '',
      canonicalUrl: `https://vedantainternational.com/products/${r.category}/${r.slug}`,
      robotsIndex: 'index',
      robotsFollow: 'follow',
      ogTitle: '',
      ogDescription: '',
      ogImage: dd.image || '',
      schemaEnabled: true,
      ...(dd.seo || {}),
    };
    const check = scoreEntitySeo(seo, dd.imageAlt || seo.imageAlt || '');
    const completeness = checkProductSeoCompleteness(dd, seo);
    return {
      id: r.id,
      slug: dd.slug || r.slug,
      name: dd.name || r.slug,
      category: dd.category || r.category,
      subcategory: dd.subcategory || '',
      origin: dd.origin || 'India',
      shortDesc: dd.shortDesc || '',
      detailedDesc: dd.detailedDesc || '',
      image: dd.image || '',
      imageAlt: dd.imageAlt || '',
      isPublished: Boolean(r.published_data),
      hasUnpublishedChanges: Boolean(r.has_unpublished_changes),
      seo,
      score: check.score,
      missingFields: completeness.missingFields.length > 0 ? completeness.missingFields : check.missingFields,
      intlComplete: completeness.complete,
      countryCoverage: completeness.countryCoverage,
      updatedAt: r.updated_at,
      publishedAt: r.published_at,
    };
  });

  const blogs = blogRows.map((r) => {
    const dd = JSON.parse(r.draft_data || '{}');
    const plain = String(dd.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const wordCount = plain ? plain.split(' ').length : 0;
    const seo = {
      seoTitle: '',
      metaDescription: '',
      urlSlug: `blog/${r.slug}.html`,
      focusKeyword: '',
      additionalKeywords: '',
      imageAlt: dd.imageAlt || dd.featuredImageAlt || '',
      canonicalUrl: `https://vedantainternational.com/blog/${r.slug}.html`,
      robotsIndex: 'index',
      robotsFollow: 'follow',
      ogTitle: '',
      ogDescription: '',
      ogImage: dd.image || '',
      articleSchemaEnabled: true,
      ...(dd.seo || {}),
    };
    const imgAlt = dd.imageAlt || dd.featuredImageAlt || seo.imageAlt || '';
    const check = scoreEntitySeo(seo, imgAlt);
    return {
      id: r.id,
      slug: dd.slug || r.slug,
      title: dd.title || r.slug,
      category: dd.category || r.category,
      status: dd.status || r.status,
      featuredImage: dd.image || '',
      imageAlt: imgAlt,
      wordCount,
      isPublished: Boolean(r.published_data),
      hasUnpublishedChanges: Boolean(r.has_unpublished_changes),
      seo,
      score: check.score,
      missingFields: check.missingFields,
      updatedAt: r.updated_at,
      publishedAt: r.published_at,
    };
  });

  const images = [];
  for (const p of pageRows) {
    const secs = JSON.parse(p.draft_sections || '[]');
    for (const s of secs) {
      (s.images || []).forEach((im, idx) => {
        if (!im.url) return;
        images.push({
          key: `page-section::${p.slug}::${s.id}::${idx}`,
          sourceType: 'page-section',
          sourceLabel: `Page: ${p.title} (${s.name})`,
          entityId: p.slug,
          sectionId: s.id,
          imageIndex: idx,
          url: im.url,
          alt: im.alt || '',
          title: im.title || '',
        });
      });
    }
  }
  for (const c of categories) {
    if (c.image) {
      images.push({
        key: `category::${c.id}::main`,
        sourceType: 'category',
        sourceLabel: `Category: ${c.name}`,
        entityId: c.id,
        url: c.image,
        alt: c.imageAlt || '',
        title: c.name,
      });
    }
  }
  for (const pr of products) {
    if (pr.image) {
      images.push({
        key: `product::${pr.id}::main`,
        sourceType: 'product',
        sourceLabel: `Product: ${pr.name}`,
        entityId: pr.id,
        url: pr.image,
        alt: pr.imageAlt || '',
        title: pr.seo?.imageTitle || pr.name,
      });
    }
  }
  for (const bl of blogs) {
    if (bl.featuredImage) {
      images.push({
        key: `blog::${bl.id}::main`,
        sourceType: 'blog',
        sourceLabel: `Blog: ${bl.title}`,
        entityId: bl.id,
        url: bl.featuredImage,
        alt: bl.imageAlt || '',
        title: bl.title,
      });
    }
  }
  for (const m of mediaRows) {
    images.push({
      key: `media::${m.id}::file`,
      sourceType: 'media',
      sourceLabel: `Media (${m.folder}): ${m.original_name}`,
      entityId: m.id,
      url: m.file_path,
      alt: m.alt_text || '',
      title: m.title || m.original_name,
      fileSize: m.file_size,
    });
  }

  res.json({ pages, categories, products, blogs, images });
});

function saveEntitySeo(db, { entityType, id, seoPayload, imageAlt, detailedDesc, userEmail, publishNow }) {
  const now = new Date().toISOString();

  if (entityType === 'page') {
    const row = db.prepare('SELECT * FROM pages WHERE id = ? OR slug = ?').get(id, id);
    if (!row) return { error: 'Page not found.', status: 404 };
    const prevSeo = JSON.parse(row.draft_seo || '{}');
    const nextSeo = { ...prevSeo, ...(seoPayload || {}) };
    if (nextSeo.countryTargets && !seoPayload?.countryKeywords) {
      nextSeo.countryKeywords = formatCountryKeywordsString(nextSeo.countryTargets);
    }
    const nextStr = JSON.stringify(nextSeo);
    db.prepare(`
      UPDATE pages
      SET draft_seo = ?,
          published_seo = CASE WHEN ? = 1 THEN ? ELSE published_seo END,
          published_sections = CASE WHEN ? = 1 THEN draft_sections ELSE published_sections END,
          has_unpublished_changes = CASE WHEN ? = 1 THEN 0 ELSE 1 END,
          updated_at = ?,
          published_at = CASE WHEN ? = 1 THEN ? ELSE published_at END
      WHERE id = ?
    `).run(nextStr, publishNow ? 1 : 0, nextStr, publishNow ? 1 : 0, publishNow ? 1 : 0, now, publishNow ? 1 : 0, now, row.id);

    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'page',
      entityId: row.slug,
      entityLabel: `${row.title} SEO`,
      action: publishNow ? 'publish' : 'save_draft',
      snapshot: { seo: nextSeo },
      summary: `${publishNow ? 'Published' : 'Saved draft'} SEO for Page "${row.title}"`,
      createdBy: userEmail,
    });
    if (publishNow) exportPublishedIntegrationBundle(db);
    return { status: 200, seo: nextSeo, label: row.title };
  }

  if (entityType === 'category') {
    const row = db.prepare('SELECT * FROM product_categories WHERE id = ? OR slug = ?').get(id, id);
    if (!row) return { error: 'Product category not found.', status: 404 };
    const dd = row.draft_data && row.draft_data !== '{}' ? JSON.parse(row.draft_data) : { id: row.id, slug: row.slug, name: row.name };
    const sj = row.seo_json && row.seo_json !== '{}' ? JSON.parse(row.seo_json) : {};
    const nextSeo = { ...sj, ...(dd.seo || {}), ...(seoPayload || {}) };
    const nextAlt = imageAlt !== undefined ? String(imageAlt) : (nextSeo.imageAlt !== undefined ? String(nextSeo.imageAlt) : (dd.imageAlt ?? row.image_alt ?? ''));
    nextSeo.imageAlt = nextAlt;
    const nextData = { ...dd, imageAlt: nextAlt, seo: nextSeo };
    const nextStr = JSON.stringify(nextData);
    db.prepare(`
      UPDATE product_categories
      SET seo_json = ?, image_alt = ?, draft_data = ?,
          published_data = CASE WHEN ? = 1 THEN ? ELSE published_data END,
          is_published = CASE WHEN ? = 1 THEN 1 ELSE is_published END,
          has_unpublished_changes = CASE WHEN ? = 1 THEN 0 ELSE 1 END,
          updated_at = ?,
          published_at = CASE WHEN ? = 1 THEN ? ELSE published_at END
      WHERE id = ?
    `).run(JSON.stringify(nextSeo), nextAlt, nextStr, publishNow ? 1 : 0, nextStr, publishNow ? 1 : 0, publishNow ? 1 : 0, now, publishNow ? 1 : 0, now, row.id);

    if (publishNow) exportPublishedIntegrationBundle(db);
    return { status: 200, seo: nextSeo, label: dd.name || row.name };
  }

  if (entityType === 'product') {
    const row = db.prepare('SELECT * FROM products WHERE id = ? OR slug = ?').get(id, id);
    if (!row) return { error: 'Product not found.', status: 404 };
    const dd = JSON.parse(row.draft_data || '{}');
    const nextSeo = { ...(dd.seo || {}), ...(seoPayload || {}) };
    if (nextSeo.countryTargets && (!seoPayload?.countryKeywords || seoPayload?.countryTargets)) {
      const mergedCt = { ...(dd.seo?.countryTargets || {}), ...(seoPayload?.countryTargets || {}) };
      nextSeo.countryTargets = mergedCt;
      if (!seoPayload?.countryKeywords) {
        nextSeo.countryKeywords = formatCountryKeywordsString(mergedCt);
      }
    }
    const nextAlt = imageAlt !== undefined ? String(imageAlt) : (nextSeo.imageAlt !== undefined ? String(nextSeo.imageAlt) : (dd.imageAlt || ''));
    nextSeo.imageAlt = nextAlt;

    let nextSlug = row.slug;
    if (seoPayload?.urlSlug) {
      const cleanLast = slugify(String(seoPayload.urlSlug).split('/').pop() || '');
      if (cleanLast && cleanLast !== row.slug) {
        const conflict = db.prepare('SELECT id FROM products WHERE slug = ? AND id != ?').get(cleanLast, row.id);
        if (!conflict) nextSlug = cleanLast;
      }
    }

    const nextData = {
      ...dd,
      slug: nextSlug,
      imageAlt: nextAlt,
      ...(detailedDesc !== undefined ? { detailedDesc: String(detailedDesc) } : {}),
      seo: nextSeo,
    };
    const nextStr = JSON.stringify(nextData);
    db.prepare(`
      UPDATE products
      SET slug = ?, draft_data = ?,
          published_data = CASE WHEN ? = 1 THEN ? ELSE published_data END,
          has_unpublished_changes = CASE WHEN ? = 1 THEN 0 ELSE 1 END,
          updated_at = ?,
          published_at = CASE WHEN ? = 1 THEN ? ELSE published_at END
      WHERE id = ?
    `).run(nextSlug, nextStr, publishNow ? 1 : 0, nextStr, publishNow ? 1 : 0, now, publishNow ? 1 : 0, now, row.id);

    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'product',
      entityId: row.id,
      entityLabel: `${dd.name || row.slug} SEO`,
      action: publishNow ? 'publish' : 'save_draft',
      snapshot: nextData,
      summary: `${publishNow ? 'Published' : 'Saved draft'} SEO for Product "${dd.name}"`,
      createdBy: userEmail,
    });
    if (publishNow) exportPublishedIntegrationBundle(db);
    return { status: 200, seo: nextSeo, label: dd.name || row.slug };
  }

  if (entityType === 'blog') {
    const row = db.prepare('SELECT * FROM blogs WHERE id = ? OR slug = ?').get(id, id);
    if (!row) return { error: 'Blog post not found.', status: 404 };
    const dd = JSON.parse(row.draft_data || '{}');
    const nextSeo = { ...(dd.seo || {}), ...(seoPayload || {}) };
    const nextAlt = imageAlt !== undefined ? String(imageAlt) : (nextSeo.imageAlt !== undefined ? String(nextSeo.imageAlt) : (dd.imageAlt || ''));
    nextSeo.imageAlt = nextAlt;
    const nextData = { ...dd, imageAlt: nextAlt, seo: nextSeo };
    const nextStr = JSON.stringify(nextData);
    db.prepare(`
      UPDATE blogs
      SET draft_data = ?,
          published_data = CASE WHEN ? = 1 THEN ? ELSE published_data END,
          has_unpublished_changes = CASE WHEN ? = 1 THEN 0 ELSE 1 END,
          updated_at = ?,
          published_at = CASE WHEN ? = 1 THEN ? ELSE published_at END
      WHERE id = ?
    `).run(nextStr, publishNow ? 1 : 0, nextStr, publishNow ? 1 : 0, now, publishNow ? 1 : 0, now, row.id);

    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'blog',
      entityId: row.id,
      entityLabel: `${dd.title || row.slug} SEO`,
      action: publishNow ? 'publish' : 'save_draft',
      snapshot: nextData,
      summary: `${publishNow ? 'Published' : 'Saved draft'} SEO for Blog "${dd.title}"`,
      createdBy: userEmail,
    });
    if (publishNow) exportPublishedIntegrationBundle(db);
    return { status: 200, seo: nextSeo, label: dd.title || row.slug };
  }

  return { error: `Unsupported entity type "${entityType}".`, status: 400 };
}

router.put('/entities/:entityType/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const { entityType, id } = req.params;
  const result = saveEntitySeo(db, {
    entityType,
    id,
    seoPayload: req.body?.seo || req.body,
    imageAlt: req.body?.imageAlt,
    detailedDesc: req.body?.detailedDesc,
    userEmail: req.user.email,
    publishNow: false,
  });
  if (result.error) return res.status(result.status).json({ error: result.error });
  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'SEO_ENTITY_DRAFT_SAVED',
    targetType: entityType,
    targetId: id,
    details: `Saved SEO draft for ${entityType} "${result.label}"`,
    ipAddress: getClientIp(req),
  });
  res.json({ success: true, seo: result.seo });
});

router.post('/entities/:entityType/:id/publish', requireCsrf, (req, res) => {
  const db = getDb();
  const { entityType, id } = req.params;
  const result = saveEntitySeo(db, {
    entityType,
    id,
    seoPayload: req.body?.seo || req.body,
    imageAlt: req.body?.imageAlt,
    detailedDesc: req.body?.detailedDesc,
    userEmail: req.user.email,
    publishNow: true,
  });
  if (result.error) return res.status(result.status).json({ error: result.error });
  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'SEO_ENTITY_PUBLISHED',
    targetType: entityType,
    targetId: id,
    details: `Published live SEO for ${entityType} "${result.label}"`,
    ipAddress: getClientIp(req),
  });
  res.json({ success: true, seo: result.seo });
});

router.put('/images', requireCsrf, (req, res) => {
  const db = getDb();
  const { sourceType, entityId, sectionId, imageIndex, alt = '', title = '', publishNow = true } = req.body || {};
  const now = new Date().toISOString();

  if (sourceType === 'page-section') {
    const row = db.prepare('SELECT * FROM pages WHERE slug = ? OR id = ?').get(entityId, entityId);
    if (!row) return res.status(404).json({ error: 'Page not found.' });
    const draftSecs = JSON.parse(row.draft_sections || '[]');
    const sec = draftSecs.find((s) => s.id === sectionId);
    if (!sec || !Array.isArray(sec.images) || !sec.images[imageIndex]) {
      return res.status(404).json({ error: 'Section image not found.' });
    }
    sec.images[imageIndex].alt = String(alt);
    if (title !== undefined) sec.images[imageIndex].title = String(title);

    let pubSecs = JSON.parse(row.published_sections || '[]');
    if (publishNow) {
      const pSec = pubSecs.find((s) => s.id === sectionId);
      if (pSec && Array.isArray(pSec.images) && pSec.images[imageIndex]) {
        pSec.images[imageIndex].alt = String(alt);
        if (title !== undefined) pSec.images[imageIndex].title = String(title);
      }
    }
    db.prepare('UPDATE pages SET draft_sections = ?, published_sections = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(draftSecs), JSON.stringify(pubSecs), now, row.id);
    if (publishNow) exportPublishedIntegrationBundle(db);
    return res.json({ success: true });
  }

  if (sourceType === 'product') {
    return res.json(saveEntitySeo(db, { entityType: 'product', id: entityId, seoPayload: { imageTitle: title }, imageAlt: alt, userEmail: req.user.email, publishNow: Boolean(publishNow) }));
  }
  if (sourceType === 'category') {
    return res.json(saveEntitySeo(db, { entityType: 'category', id: entityId, seoPayload: {}, imageAlt: alt, userEmail: req.user.email, publishNow: Boolean(publishNow) }));
  }
  if (sourceType === 'blog') {
    return res.json(saveEntitySeo(db, { entityType: 'blog', id: entityId, seoPayload: {}, imageAlt: alt, userEmail: req.user.email, publishNow: Boolean(publishNow) }));
  }
  if (sourceType === 'media') {
    db.prepare('UPDATE media_files SET alt_text = ?, title = ?, updated_at = ? WHERE id = ?')
      .run(String(alt), String(title), now, entityId);
    return res.json({ success: true });
  }
  return res.status(400).json({ error: 'Invalid image sourceType.' });
});

// Comprehensive Real SEO Audit + Scoring + Duplicate Detection + Schema Validation
router.get('/audit', async (_req, res) => {
  const db = getDb();
  const pages = db.prepare('SELECT * FROM pages ORDER BY sort_order ASC').all();
  const products = db.prepare('SELECT id, draft_data FROM products').all();
  const blogs = db.prepare('SELECT id, draft_data FROM blogs').all();
  const mediaImages = db.prepare("SELECT * FROM media_files WHERE is_archived = 0 AND format != 'PDF'").all();
  const siteSettings = readCfg(db, 'website_settings').draft;
  const globalSeo = readCfg(db, 'global_seo').draft;
  const intlSeo = readCfg(db, 'international_seo').draft;
  const localSeo = readCfg(db, 'local_seo').draft;

  const pageAudits = [];
  const brokenLinks = [];
  const mobileChecks = [];
  const speedChecks = [];
  const recommendations = [];

  const titleRegistry = new Map();
  const descRegistry = new Map();

  const registerTitleDesc = (label, route, title, desc) => {
    const t = String(title || '').trim().toLowerCase();
    const d = String(desc || '').trim().toLowerCase();
    if (t) {
      if (!titleRegistry.has(t)) titleRegistry.set(t, []);
      titleRegistry.get(t).push({ label, route, value: title });
    }
    if (d) {
      if (!descRegistry.has(d)) descRegistry.set(d, []);
      descRegistry.get(d).push({ label, route, value: desc });
    }
  };

  let onPageChecksTotal = 0;
  let onPageChecksPassed = 0;

  for (const p of pages) {
    const htmlPath = path.join(config.referenceSiteDir, p.is_core ? p.file_name : 'about.html');
    const rawHtml = fs.readFileSync(htmlPath, 'utf8');
    const $ = cheerio.load(rawHtml);
    const seo = JSON.parse(p.draft_seo);
    const sections = JSON.parse(p.draft_sections);
    const route = `/pages/${p.slug}`;

    registerTitleDesc(`Page: ${p.title}`, route, seo.seoTitle, seo.metaDescription);

    if (p.is_core) {
      $('a[href], img[src], link[href], script[src]').each((_, el) => {
        const attr = el.tagName === 'a' || el.tagName === 'link' ? 'href' : 'src';
        const rawRef = $(el).attr(attr) || '';
        if (!rawRef || rawRef.startsWith('#') || rawRef.startsWith('http') || rawRef.startsWith('mailto:') || rawRef.startsWith('tel:') || rawRef.startsWith('javascript:') || rawRef.startsWith('data:')) {
          return;
        }
        const cleanRef = rawRef.split('?')[0].split('#')[0];
        if (cleanRef === '/' || cleanRef.startsWith('/products')) {
          return;
        }
        const diskTarget = path.join(config.referenceSiteDir, cleanRef.replace(/^\//, ''));
        if (!fs.existsSync(diskTarget)) {
          brokenLinks.push({ sourcePage: p.title, file: p.file_name, tag: el.tagName, target: rawRef, status: 'Missing File' });
        }
      });
    }

    const issues = [];
    const passed = [];
    const check = (cond, passMsg, failMsg, priority = 'medium') => {
      onPageChecksTotal++;
      if (cond) {
        onPageChecksPassed++;
        passed.push(passMsg);
      } else {
        issues.push(failMsg);
        recommendations.push({
          category: 'On-Page SEO',
          priority,
          targetLabel: p.title,
          targetRoute: route,
          title: failMsg,
          explanation: `Review "${p.title}" SEO settings to fix: ${failMsg}.`,
        });
      }
    };

    check(Boolean(seo.seoTitle && seo.seoTitle.length >= 25 && seo.seoTitle.length <= 65),
      `SEO Title length optimal (${(seo.seoTitle || '').length} chars)`,
      !seo.seoTitle ? 'Missing Meta Title' : `Meta Title length (${seo.seoTitle.length} chars; recommended 30–60)`, 'high');
    check(Boolean(seo.metaDescription && seo.metaDescription.length >= 70 && seo.metaDescription.length <= 165),
      `Meta Description length optimal (${(seo.metaDescription || '').length} chars)`,
      !seo.metaDescription ? 'Missing Meta Description' : `Meta Description length (${seo.metaDescription.length} chars; recommended 120–160)`, 'high');
    check(Boolean(seo.focusKeyword), `Focus keyword set ("${seo.focusKeyword}")`, 'Missing Focus Keyword', 'medium');
    check(Boolean(seo.h1Heading), 'H1 heading present', 'Missing H1 heading', 'high');
    check(Boolean(seo.canonicalUrl), 'Canonical URL configured', 'Missing Canonical URL', 'medium');
    check(Boolean(seo.ogImage), 'Open Graph image configured', 'Missing Social Sharing / OG image', 'low');
    const pageKwText = [seo.countryKeywords, seo.countryTargets && Object.values(seo.countryTargets).join(' '), seo.additionalKeywords].filter(Boolean).join(' ').toLowerCase();
    const hasIntlCoverage = ['malaysia', 'thailand', 'vietnam', 'indonesia'].every((c) => pageKwText.includes(c));
    check(hasIntlCoverage, 'Target country keywords configured (MY, TH, VN, ID)', 'Missing target country keywords (Malaysia, Thailand, Vietnam, Indonesia)', 'medium');

    let missingAlts = 0;
    for (const s of sections) {
      for (const im of s.images || []) {
        if (!im.alt || !im.alt.trim()) missingAlts++;
      }
    }
    check(missingAlts === 0, 'All section images have alt text', `${missingAlts} section image(s) missing alt text`, 'medium');

    pageAudits.push({ slug: p.slug, title: p.title, fileName: p.file_name, issues, passed });

    mobileChecks.push({
      page: p.title,
      hasViewport: $('meta[name="viewport"]').length > 0,
      hasResponsiveNav: $('.mobile-toggle').length > 0,
      langDeclared: Boolean($('html').attr('lang')),
    });

    let totalAssetBytes = Buffer.byteLength(rawHtml, 'utf8');
    const largeImages = [];
    $('img[src]').each((_, im) => {
      const src = ($(im).attr('src') || '').split('?')[0];
      const full = path.join(config.referenceSiteDir, src);
      if (fs.existsSync(full)) {
        const sz = fs.statSync(full).size;
        totalAssetBytes += sz;
        if (sz > 500 * 1024) largeImages.push({ file: src, sizeKB: Math.round(sz / 1024) });
      }
    });
    const cssFull = path.join(config.referenceSiteDir, 'css', 'style.css');
    if (fs.existsSync(cssFull)) totalAssetBytes += fs.statSync(cssFull).size;

    const weightKB = Math.round(totalAssetBytes / 1024);
    if (largeImages.length > 0) {
      recommendations.push({
        category: 'Speed & Images',
        priority: 'medium',
        targetLabel: p.title,
        targetRoute: '/media',
        title: `${largeImages.length} large image(s) (>500 KB) on ${p.title}`,
        explanation: 'Compress or convert large hero/product images to WebP/AVIF in Image SEO Manager.',
      });
    }

    speedChecks.push({
      page: p.title,
      htmlBytes: Buffer.byteLength(rawHtml, 'utf8'),
      estimatedPageWeightKB: weightKB,
      lazyLoadedImages: $('img[loading="lazy"]').length,
      totalImages: $('img').length,
      largeImagesOver500KB: largeImages,
    });
  }

  // Categories, Products & Blogs SEO check + duplicate detection
  const categories = db.prepare('SELECT slug, name, seo_json, draft_data FROM product_categories ORDER BY sort_order ASC').all();
  for (const cat of categories) {
    let seoObj = {};
    try {
      const dd = cat.draft_data && cat.draft_data !== '{}' ? JSON.parse(cat.draft_data) : {};
      const sj = cat.seo_json && cat.seo_json !== '{}' ? JSON.parse(cat.seo_json) : {};
      seoObj = { ...sj, ...(dd.seo || {}) };
    } catch {
      seoObj = {};
    }
    registerTitleDesc(`Category: ${cat.name}`, '/products', seoObj.seoTitle, seoObj.metaDescription);
  }

  let productsMissingSeo = 0;
  let productsCompletedSeo = 0;
  let productsMissingAlt = 0;
  const productsMissingList = [];
  for (const pr of products) {
    const d = JSON.parse(pr.draft_data);
    registerTitleDesc(`Product: ${d.name}`, '/products', d.seo?.seoTitle, d.seo?.metaDescription);
    const comp = checkProductSeoCompleteness(d, d.seo || {});
    if (!String(d.imageAlt || d.seo?.imageAlt || '').trim()) productsMissingAlt++;
    if (comp.complete) {
      productsCompletedSeo++;
    } else {
      productsMissingSeo++;
      productsMissingList.push({
        id: pr.id,
        name: d.name || pr.slug,
        category: d.category || pr.category,
        missingFields: comp.missingFields,
      });
    }
  }
  let blogsMissingSeo = 0;
  let blogsThinContent = 0;
  for (const b of blogs) {
    const d = JSON.parse(b.draft_data);
    registerTitleDesc(`Blog: ${d.title}`, '/blog', d.seo?.seoTitle, d.seo?.metaDescription);
    if (!d.seo?.seoTitle || !d.seo?.metaDescription) blogsMissingSeo++;
    const wordCount = String(d.content || '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
    if (wordCount < 300) blogsThinContent++;
  }

  const duplicateTitles = [...titleRegistry.values()].filter((arr) => arr.length > 1);
  const duplicateDescriptions = [...descRegistry.values()].filter((arr) => arr.length > 1);

  if (duplicateTitles.length > 0) {
    recommendations.push({
      category: 'Duplicate Content',
      priority: 'high',
      targetLabel: 'Titles',
      targetRoute: '/seo',
      title: `${duplicateTitles.length} duplicate SEO Title group(s) detected`,
      explanation: 'Ensure every page, product, and blog post has a unique Meta Title.',
    });
  }
  if (duplicateDescriptions.length > 0) {
    recommendations.push({
      category: 'Duplicate Content',
      priority: 'high',
      targetLabel: 'Meta Descriptions',
      targetRoute: '/seo',
      title: `${duplicateDescriptions.length} duplicate Meta Description group(s) detected`,
      explanation: 'Write unique Meta Descriptions to avoid search snippet duplication.',
    });
  }

  // Structured Data Validation
  const sampleProduct = products[0] ? JSON.parse(products[0].draft_data) : null;
  const schemaValidations = [
    validateJsonLdSchema(buildOrganizationSchema(globalSeo, siteSettings)),
    validateJsonLdSchema(buildWebSiteSchema(globalSeo, siteSettings)),
    validateJsonLdSchema(buildLocalBusinessSchema(localSeo, siteSettings)),
    validateJsonLdSchema(buildContactSchema(localSeo, siteSettings)),
    validateJsonLdSchema(buildBreadcrumbSchema({ slug: 'products', title: 'Products', file_name: 'product.html' }, {}, siteSettings)),
    ...(sampleProduct ? [validateJsonLdSchema(buildProductSchema(sampleProduct, siteSettings))] : []),
  ];

  // HTTPS Status Check
  const configuredUrl = siteSettings.websiteUrl || 'https://vedantainternational.com';
  const httpsConfigured = configuredUrl.startsWith('https://');
  const unresolved404s = db.prepare('SELECT COUNT(*) as c FROM seo_404_logs WHERE resolved = 0').get().c;

  // Image SEO Score
  const imgMissingAlt = mediaImages.filter((m) => !m.alt_text || !m.alt_text.trim()).length;
  const imgLarge = mediaImages.filter((m) => m.file_size > 500 * 1024).length;
  const imageScore = mediaImages.length > 0
    ? Math.max(0, Math.round(100 - (imgMissingAlt / mediaImages.length) * 50 - (imgLarge / mediaImages.length) * 35))
    : 100;

  if (imgMissingAlt > 0) {
    recommendations.push({
      category: 'Image SEO',
      priority: 'medium',
      targetLabel: `${imgMissingAlt} Images`,
      targetRoute: '/media',
      title: `${imgMissingAlt} media asset(s) missing Alt Text`,
      explanation: 'Add descriptive Alt Text in the Media Library / Image SEO Manager.',
    });
  }

  // International SEO Score
  const markets = Array.isArray(intlSeo?.markets) ? intlSeo.markets : [];
  const enabledMarkets = markets.filter((m) => m.enabled);
  const completeMarkets = enabledMarkets.filter((m) => m.hreflang && m.metaTitle && m.metaDescription && m.keywords);
  const internationalScore = enabledMarkets.length > 0
    ? Math.round((completeMarkets.length / enabledMarkets.length) * 100)
    : 0;

  // Technical SEO Score
  const techChecks = [
    brokenLinks.length === 0,
    Boolean(globalSeo.robotsTxt && globalSeo.robotsTxt.trim()),
    globalSeo.autoGenerateSitemap !== false,
    httpsConfigured,
    mobileChecks.every((m) => m.hasViewport && m.hasResponsiveNav),
    schemaValidations.every((s) => s.valid),
    unresolved404s === 0,
  ];
  const technicalScore = Math.round((techChecks.filter(Boolean).length / techChecks.length) * 100);

  // On-Page & Content Scores
  const onPageScore = onPageChecksTotal > 0 ? Math.round((onPageChecksPassed / onPageChecksTotal) * 100) : 100;
  const contentItemsTotal = products.length + blogs.length;
  const contentIssues = productsMissingSeo + blogsMissingSeo + blogsThinContent;
  const contentScore = contentItemsTotal > 0
    ? Math.max(0, Math.round(((contentItemsTotal - contentIssues) / contentItemsTotal) * 100))
    : 100;

  const overallScore = Math.round((onPageScore + technicalScore + internationalScore + imageScore + contentScore) / 5);

  const criticalErrors = [
    ...brokenLinks.map((b) => `Broken asset/link on ${b.sourcePage}: ${b.target}`),
    ...(httpsConfigured ? [] : ['Configured Website URL is not using HTTPS']),
    ...schemaValidations.filter((s) => !s.valid).map((s) => `${s.type} Schema error: ${s.errors.join(', ')}`),
    ...(unresolved404s > 0 ? [`${unresolved404s} unresolved 404 URL(s) captured`] : []),
  ];

  const categoriesMissingSeo = categories.filter((cat) => {
    try {
      const dd = cat.draft_data && cat.draft_data !== '{}' ? JSON.parse(cat.draft_data) : {};
      const sj = cat.seo_json && cat.seo_json !== '{}' ? JSON.parse(cat.seo_json) : {};
      const s = { ...sj, ...(dd.seo || {}) };
      return !s.seoTitle || !s.metaDescription;
    } catch { return true; }
  }).length;

  const googleCfg = readCfg(db, 'google_integrations').draft;
  const pagePerformance = pages.map((p) => {
    const seo = JSON.parse(p.draft_seo || '{}');
    const secs = JSON.parse(p.draft_sections || '[]');
    let secMissingAlt = 0;
    for (const s of secs) {
      for (const im of s.images || []) {
        if (!String(im.alt || '').trim()) secMissingAlt++;
      }
    }
    const matchingAudit = pageAudits.find((a) => a.slug === p.slug) || { issues: [], passed: [] };
    const totalChecks = matchingAudit.issues.length + matchingAudit.passed.length;
    const score = totalChecks > 0 ? Math.round((matchingAudit.passed.length / totalChecks) * 100) : 100;
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      fileName: p.file_name,
      score,
      titleLen: String(seo.seoTitle || '').length,
      descLen: String(seo.metaDescription || '').length,
      hasFocusKeyword: Boolean(seo.focusKeyword),
      hasCanonical: Boolean(seo.canonicalUrl),
      hasOgImage: Boolean(seo.ogImage),
      robotsIndex: seo.robotsIndex || 'index',
      missingAlts: secMissingAlt,
      issues: matchingAudit.issues,
    };
  });

  const thinContentItems = [];
  for (const b of blogs) {
    const d = JSON.parse(b.draft_data || '{}');
    const wc = String(d.content || '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
    if (wc < 300) thinContentItems.push({ type: 'Blog', id: b.id, title: d.title || b.id, wordCount: wc });
  }

  res.json({
    auditedAt: new Date().toISOString(),
    disclaimer: 'All scores are calculated strictly from real on-page metadata, assets, schemas, and link checks. Technical scores do not guarantee search rankings.',
    scores: {
      overall: overallScore,
      onPage: onPageScore,
      technical: technicalScore,
      international: internationalScore,
      image: imageScore,
      content: contentScore,
    },
    summary: {
      brokenLinksCount: brokenLinks.length,
      missingMetaPagesCount: pageAudits.filter((p) => p.issues.some((i) => i.includes('Meta') || i.includes('Title'))).length,
      missingAltCount: imgMissingAlt,
      unresolved404Count: unresolved404s,
      duplicateTitlesCount: duplicateTitles.length,
      duplicateDescriptionsCount: duplicateDescriptions.length,
      httpsConfigured,
      configuredUrl,
      bingConfigured: Boolean(googleCfg?.bingVerificationCode || googleCfg?.bingOwnershipVerified),
      gscConfigured: Boolean(googleCfg?.gscVerificationCode || googleCfg?.gscOwnershipVerified || googleCfg?.gscVerificationMethod === 'dns_txt'),
      ga4Configured: Boolean(googleCfg?.ga4MeasurementId),
      gtmConfigured: Boolean(googleCfg?.gtmContainerId),
    },
    criticalErrors,
    recommendations,
    pageAudits,
    pagePerformance,
    brokenLinks,
    duplicateTitles,
    duplicateDescriptions,
    mobileChecks,
    speedChecks,
    schemaValidations,
    ecommerceSeo: {
      totalCategories: categories.length,
      categoriesMissingSeo,
      totalProducts: products.length,
      productsMissingSeo,
      productSchemaEnabled: globalSeo.productSchemaEnabled !== false,
    },
    contentSeo: {
      totalPages: pages.length,
      totalBlogs: blogs.length,
      blogsMissingSeo,
      blogsThinContent,
      thinContentItems,
    },
    aiSeoStatus: {
      enabled: globalSeo?.aiSeo?.enabled !== false,
      hasLlmsTxt: Boolean(globalSeo?.aiSeo?.llmsTxt && globalSeo.aiSeo.llmsTxt.trim()),
      applyCrawlerRulesToRobots: Boolean(globalSeo?.aiSeo?.applyCrawlerRulesToRobots),
    },
    catalogSeo: {
      totalCategories: categories.length,
      categoriesMissingSeo,
      totalProducts: products.length,
      productsCompletedSeo,
      productsMissingSeo,
      totalBlogs: blogs.length,
      blogsMissingSeo,
      blogsThinContent,
    },
    internationalAudit: (() => {
      const pagesMissingDetails = pageAudits
        .filter((pa) => pa.issues.length > 0)
        .map((pa) => ({ slug: pa.slug, title: pa.title, issues: pa.issues }));
      const countryKeywordCoverage = computeCountryKeywordCoverage(db);
      const sitemapXml = generateSitemapXml(db, 'published');
      const sitemapUrlCount = (sitemapXml.match(/<loc>/g) || []).length;
      const sitemapValid = /<urlset/i.test(sitemapXml) && sitemapUrlCount > 0;
      const gscVerified = Boolean(googleCfg?.gscOwnershipVerified || googleCfg?.gscVerificationMethod === 'dns_txt' || googleCfg?.gscVerificationCode);
      const bingVerified = Boolean(googleCfg?.bingOwnershipVerified || googleCfg?.bingVerificationCode);
      return {
        totalPublicPages: pages.length,
        totalProductCategories: categories.length,
        totalIndividualProducts: products.length,
        productsCompletedSeo,
        productsMissingSeo,
        productsMissingList,
        pagesWithMissingSeo: pagesMissingDetails.length,
        pagesMissingDetails,
        missingImageAltCount: imgMissingAlt + productsMissingAlt + pagePerformance.reduce((sum, pp) => sum + (pp.missingAlts || 0), 0),
        duplicateMetaTitlesCount: duplicateTitles.length,
        duplicateMetaDescriptionsCount: duplicateDescriptions.length,
        countryKeywordCoverage,
        targetCountries: TARGET_COUNTRIES,
        sitemapStatus: {
          status: sitemapValid && googleCfg?.sitemapSubmitted ? 'Completed' : (sitemapValid ? 'Pending' : 'Error'),
          validXml: sitemapValid,
          urlCount: sitemapUrlCount,
          submitted: Boolean(googleCfg?.sitemapSubmitted),
        },
        robotsStatus: {
          status: globalSeo.robotsTxt && /sitemap:/i.test(buildEffectiveRobotsTxt(globalSeo, configuredUrl)) ? 'Completed' : 'Missing',
          hasSitemapDirective: /sitemap:/i.test(buildEffectiveRobotsTxt(globalSeo, configuredUrl)),
        },
        gscStatus: {
          status: gscVerified ? 'Completed' : 'Missing',
          verified: gscVerified,
          method: googleCfg?.gscVerificationMethod || 'none',
        },
        bingStatus: {
          status: bingVerified ? 'Completed' : 'Missing',
          verified: bingVerified,
          method: googleCfg?.bingVerificationMethod || 'none',
        },
      };
    })(),
  });
});

router.post('/suggest-product', requireCsrf, (req, res) => {
  const db = getDb();
  const b = req.body || {};
  const existingRow = b.id ? db.prepare('SELECT draft_data, category FROM products WHERE id = ? OR slug = ?').get(b.id, b.id) : null;
  const existing = existingRow ? JSON.parse(existingRow.draft_data || '{}') : {};
  const prod = { ...existing, ...b };
  if (!String(prod.name || '').trim()) {
    return res.status(400).json({ error: 'Product name is required to generate SEO suggestions.' });
  }
  const catRow = prod.category ? db.prepare('SELECT name FROM product_categories WHERE slug = ?').get(prod.category) : null;
  const suggestions = buildProductSeoSuggestion(prod, catRow?.name || prod.category);
  const comp = checkProductSeoCompleteness(prod, suggestions);
  res.json({ success: true, suggestions, completeness: comp });
});

// 404 Error Monitoring
router.get('/404-logs', (_req, res) => {
  const db = getDb();
  const logs = db.prepare('SELECT * FROM seo_404_logs ORDER BY last_seen_at DESC LIMIT 100').all();
  res.json({ logs });
});

router.post('/404-logs/:id/redirect', requireCsrf, (req, res) => {
  const db = getDb();
  const logRow = db.prepare('SELECT * FROM seo_404_logs WHERE id = ?').get(req.params.id);
  if (!logRow) return res.status(404).json({ error: '404 log not found.' });

  const toPath = String(req.body?.toPath || '/index.html').trim();
  const cfg = readCfg(db, 'redirects');
  const nextList = Array.isArray(cfg.draft) ? [...cfg.draft] : [];
  nextList.push({
    id: `red_${crypto.randomUUID().slice(0, 6)}`,
    fromPath: logRow.path,
    toPath,
    statusCode: 301,
    enabled: true,
    note: 'Created from 404 Error Monitor',
  });

  const now = new Date().toISOString();
  const json = JSON.stringify(nextList);
  db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ? WHERE key = 'redirects'")
    .run(json, json, now, now);
  db.prepare('UPDATE seo_404_logs SET resolved = 1 WHERE id = ?').run(logRow.id);

  res.json({ success: true, redirects: nextList });
});

router.delete('/404-logs/:id', requireCsrf, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM seo_404_logs WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// Keyword Research & Real Site Usage + Google Autocomplete Suggest
router.get('/keywords', (_req, res) => {
  const db = getDb();
  const keywords = db.prepare('SELECT * FROM seo_keywords ORDER BY is_primary DESC, created_at DESC').all();
  const pages = db.prepare('SELECT slug, title, draft_sections, draft_seo FROM pages').all();
  const products = db.prepare('SELECT id, draft_data FROM products').all();
  const blogs = db.prepare('SELECT id, draft_data FROM blogs').all();

  const corpus = [
    ...pages.map((p) => ({ type: 'Page', label: p.title, text: `${p.draft_seo} ${p.draft_sections}`.toLowerCase() })),
    ...products.map((pr) => {
      const d = JSON.parse(pr.draft_data);
      return { type: 'Product', label: d.name, text: JSON.stringify(d).toLowerCase() };
    }),
    ...blogs.map((b) => {
      const d = JSON.parse(b.draft_data);
      return { type: 'Blog', label: d.title, text: `${d.title} ${d.shortDesc} ${d.content} ${JSON.stringify(d.seo || {})}`.toLowerCase() };
    }),
  ];

  const enriched = keywords.map((kw) => {
    const term = kw.keyword.toLowerCase();
    const matches = corpus.filter((c) => c.text.includes(term)).map((c) => `${c.type}: ${c.label}`);
    return {
      ...kw,
      isPrimary: Boolean(kw.is_primary),
      siteMatchesCount: matches.length,
      siteMatches: matches.slice(0, 6),
    };
  });

  res.json({ keywords: enriched });
});

router.post('/keywords', requireCsrf, (req, res) => {
  const db = getDb();
  const keyword = String(req.body?.keyword || '').trim();
  if (!keyword) return res.status(400).json({ error: 'Keyword is required.' });

  const id = `kw_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO seo_keywords (id, keyword, group_name, intent, country_code, language, is_primary, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    keyword,
    String(req.body?.group_name || 'General Export'),
    String(req.body?.intent || 'Commercial / Buyer'),
    String(req.body?.country_code || 'GLOBAL'),
    String(req.body?.language || 'en'),
    req.body?.isPrimary ? 1 : 0,
    String(req.body?.notes || ''),
    new Date().toISOString()
  );

  res.status(201).json({ success: true, id });
});

router.delete('/keywords/:id', requireCsrf, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM seo_keywords WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.get('/keywords/suggest', async (req, res) => {
  const seed = String(req.query.q || 'Indian spices exporter').trim();
  const country = String(req.query.country || 'us').toLowerCase();

  // Long-tail buyer-intent combinations (explicitly labeled as buyer-intent templates, no fake metrics)
  const longTailTemplates = [
    `${seed} wholesale`,
    `${seed} bulk supplier`,
    `${seed} from India`,
    `${seed} container export`,
    `best ${seed} FOB price`,
    `certified ${seed} manufacturer`,
  ];

  let googleSuggestions = [];
  let source = 'Google Autocomplete Suggest API';
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&gl=${encodeURIComponent(country)}&q=${encodeURIComponent(seed)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (r.ok) {
      const json = await r.json();
      if (Array.isArray(json) && Array.isArray(json[1])) {
        googleSuggestions = json[1].slice(0, 10);
      }
    }
  } catch {
    source = 'Offline B2B Buyer-Intent Generator (Google Suggest unreachable from this host)';
  }

  res.json({
    seed,
    country: country.toUpperCase(),
    source,
    note: 'Live query suggestions do not fabricate search volume or keyword difficulty. Connect Google Keyword Planner / Ads API for exact monthly search volumes.',
    googleSuggestions,
    longTailTemplates,
  });
});

// Backlink Management & Real HTTP Checker
router.get('/backlinks', (_req, res) => {
  const db = getDb();
  const backlinks = db.prepare('SELECT * FROM seo_backlinks ORDER BY created_at DESC').all();
  res.json({ backlinks });
});

router.post('/backlinks', requireCsrf, (req, res) => {
  const db = getDb();
  const sourceUrl = String(req.body?.source_url || '').trim();
  const targetUrl = String(req.body?.target_url || 'https://vedantainternational.com').trim();
  if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) {
    return res.status(400).json({ error: 'Valid referring Source URL (https://...) is required.' });
  }
  let referringDomain = '';
  try {
    referringDomain = new URL(sourceUrl).hostname;
  } catch {
    return res.status(400).json({ error: 'Invalid Source URL format.' });
  }

  const id = `bl_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO seo_backlinks (id, source_url, referring_domain, target_url, anchor_text, rel_type, status, http_status, last_checked_at, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'unchecked', NULL, NULL, ?, ?)
  `).run(
    id,
    sourceUrl,
    referringDomain,
    targetUrl,
    String(req.body?.anchor_text || ''),
    req.body?.rel_type === 'nofollow' ? 'nofollow' : 'dofollow',
    String(req.body?.notes || ''),
    new Date().toISOString()
  );

  res.status(201).json({ success: true, id });
});

router.post('/backlinks/:id/check', requireCsrf, async (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM seo_backlinks WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Backlink not found.' });

  const now = new Date().toISOString();
  let status = 'broken';
  let httpStatus = null;
  let detectedRel = row.rel_type;
  let linkFound = false;

  try {
    const resp = await fetch(row.source_url, { signal: AbortSignal.timeout(7000) });
    httpStatus = resp.status;
    if (resp.ok) {
      const html = await resp.text();
      const $ = cheerio.load(html);
      const targetHost = new URL(row.target_url).hostname.replace(/^www\./, '');
      $('a[href]').each((_, a) => {
        const href = $(a).attr('href') || '';
        if (href.includes(targetHost)) {
          linkFound = true;
          const rel = ($(a).attr('rel') || '').toLowerCase();
          detectedRel = rel.includes('nofollow') ? 'nofollow' : 'dofollow';
        }
      });
      status = linkFound ? 'active' : 'missing_link';
    } else {
      status = 'broken';
    }
  } catch {
    status = 'unreachable';
  }

  db.prepare('UPDATE seo_backlinks SET status = ?, http_status = ?, rel_type = ?, last_checked_at = ? WHERE id = ?')
    .run(status, httpStatus, detectedRel, now, row.id);

  res.json({ success: true, status, httpStatus, detectedRel, linkFound, checkedAt: now });
});

router.delete('/backlinks/:id', requireCsrf, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM seo_backlinks WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// Real Google PageSpeed Insights v5 Integration
router.post('/google/pagespeed', requireCsrf, async (req, res) => {
  const db = getDb();
  const googleCfg = readCfg(db, 'google_integrations').draft;
  const siteSettings = readCfg(db, 'website_settings').draft;
  const targetUrl = String(req.body?.url || siteSettings.websiteUrl || '').trim();
  const strategy = req.body?.strategy === 'desktop' ? 'desktop' : 'mobile';

  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    return res.status(400).json({ error: 'Please provide a valid public http(s):// URL.' });
  }
  if (targetUrl.includes('localhost') || targetUrl.includes('127.0.0.1')) {
    return res.status(400).json({
      error: 'Google PageSpeed Insights cannot test localhost URLs. Deploy to a public domain (e.g. https://vedantinternational.com) to run remote Google Lighthouse audits.',
    });
  }

  const apiKey = googleCfg.pagespeedApiKey ? `&key=${encodeURIComponent(googleCfg.pagespeedApiKey)}` : '';
  const apiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(targetUrl)}&strategy=${strategy}&category=performance&category=seo&category=accessibility&category=best-practices${apiKey}`;

  try {
    const resp = await fetch(apiUrl, { signal: AbortSignal.timeout(25000) });
    const data = await resp.json();
    if (!resp.ok) {
      return res.status(resp.status).json({ error: data.error?.message || 'PageSpeed API request failed.' });
    }
    const cats = data.lighthouseResult?.categories || {};
    const audits = data.lighthouseResult?.audits || {};
    res.json({
      url: targetUrl,
      strategy,
      scores: {
        performance: Math.round((cats.performance?.score || 0) * 100),
        seo: Math.round((cats.seo?.score || 0) * 100),
        accessibility: Math.round((cats.accessibility?.score || 0) * 100),
        bestPractices: Math.round((cats['best-practices']?.score || 0) * 100),
      },
      vitals: {
        fcp: audits['first-contentful-paint']?.displayValue || 'N/A',
        lcp: audits['largest-contentful-paint']?.displayValue || 'N/A',
        cls: audits['cumulative-layout-shift']?.displayValue || 'N/A',
        tbt: audits['total-blocking-time']?.displayValue || 'N/A',
        speedIndex: audits['speed-index']?.displayValue || 'N/A',
      },
    });
  } catch (err) {
    res.status(502).json({ error: `Unable to reach Google PageSpeed API: ${err.message}` });
  }
});

// Real Google Search Console API Query (Requires user's OAuth Access Token — never fakes data!)
router.post('/google/search-console/query', requireCsrf, async (req, res) => {
  const db = getDb();
  const googleCfg = readCfg(db, 'google_integrations').draft;
  const token = String(req.body?.accessToken || googleCfg.gscAccessToken || '').trim();
  const siteUrl = String(req.body?.siteUrl || googleCfg.gscPropertyUrl || '').trim();

  if (!token) {
    return res.status(400).json({
      error: 'Google Search Console OAuth Access Token is not configured. Paste a valid Google OAuth2 Access Token (scope: webmasters.readonly) to fetch real Search Console metrics.',
    });
  }
  if (!siteUrl) {
    return res.status(400).json({ error: 'Search Console Property URL is required (e.g. https://vedantinternational.com/).' });
  }

  const end = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const encodedSite = encodeURIComponent(siteUrl);

  try {
    const [queriesResp, pagesResp] = await Promise.all([
      fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/searchAnalytics/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate: start, endDate: end, dimensions: ['query'], rowLimit: 10 }),
      }),
      fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/searchAnalytics/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate: start, endDate: end, dimensions: ['page'], rowLimit: 10 }),
      }),
    ]);

    const qData = await queriesResp.json();
    const pData = await pagesResp.json();
    if (!queriesResp.ok) {
      return res.status(queriesResp.status).json({ error: qData.error?.message || 'Google Search Console authentication failed.' });
    }

    const rowsQ = qData.rows || [];
    const totals = rowsQ.reduce(
      (acc, r) => ({
        clicks: acc.clicks + (r.clicks || 0),
        impressions: acc.impressions + (r.impressions || 0),
        posSum: acc.posSum + (r.position || 0),
      }),
      { clicks: 0, impressions: 0, posSum: 0 }
    );

    res.json({
      dateRange: { start, end },
      totals: {
        clicks: totals.clicks,
        impressions: totals.impressions,
        avgPosition: rowsQ.length > 0 ? Number((totals.posSum / rowsQ.length).toFixed(1)) : 0,
      },
      topQueries: rowsQ,
      topPages: pData.rows || [],
    });
  } catch (err) {
    res.status(502).json({ error: `Failed to reach Google Search Console API: ${err.message}` });
  }
});

// Real Blog Content SEO Analyzer + Internal Link & Related Blog Suggestions
router.post('/analyze-blog', (req, res) => {
  const db = getDb();
  const b = req.body || {};
  const title = String(b.title || '');
  const contentHtml = String(b.content || '');
  const plain = contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const words = plain ? plain.split(' ') : [];
  const wordCount = words.length;
  const focusKw = String(b.focusKeyword || '').trim().toLowerCase();

  const kwCount = focusKw ? (plain.toLowerCase().match(new RegExp(focusKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length : 0;
  const kwDensity = wordCount > 0 ? Number(((kwCount / wordCount) * 100).toFixed(2)) : 0;
  const h2Count = (contentHtml.match(/<h2/gi) || []).length;
  const h3Count = (contentHtml.match(/<h3/gi) || []).length;
  const internalLinkCount = (contentHtml.match(/<a\s+[^>]*href=/gi) || []).length;

  // Suggest internal links to matching products & pages
  const products = db.prepare('SELECT id, draft_data FROM products').all().map((r) => JSON.parse(r.draft_data));
  const internalLinkSuggestions = products
    .filter((pr) => {
      const nameWords = pr.name.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
      return nameWords.some((w) => plain.toLowerCase().includes(w) || title.toLowerCase().includes(w));
    })
    .slice(0, 6)
    .map((pr) => ({
      label: pr.name,
      url: `product.html?product=${pr.id}`,
      category: pr.category,
    }));

  // Related blogs
  const allBlogs = db.prepare('SELECT id, draft_data FROM blogs').all().map((r) => JSON.parse(r.draft_data));
  const relatedBlogSuggestions = allBlogs
    .filter((other) => other.id !== b.id && (other.category === b.category || (focusKw && other.title.toLowerCase().includes(focusKw))))
    .slice(0, 4)
    .map((other) => ({ id: other.id, title: other.title, url: `blog/${other.slug}.html`, category: other.category }));

  res.json({
    wordCount,
    readTimeMinutes: Math.max(1, Math.round(wordCount / 200)),
    h2Count,
    h3Count,
    internalLinkCount,
    focusKeywordOccurrences: kwCount,
    keywordDensityPercent: kwDensity,
    keywordInTitle: Boolean(focusKw && title.toLowerCase().includes(focusKw)),
    internalLinkSuggestions,
    relatedBlogSuggestions,
  });
});

// Dedicated Search Engine Verification endpoints (DNS TXT, HTML Meta Tag, Bing GSC Import)
router.get('/verification/status', async (_req, res) => {
  const db = getDb();
  const googleCfg = readCfg(db, 'google_integrations');
  const globalSeo = readCfg(db, 'global_seo');
  const settings = readCfg(db, 'website_settings').published;
  const baseUrl = String(settings?.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');

  const pubCfg = googleCfg.published || {};
  const draftCfg = googleCfg.draft || {};
  const pubGsc = String(pubCfg.gscVerificationCode || globalSeo.published?.googleSearchConsoleCode || '').trim();
  const draftGsc = String(draftCfg.gscVerificationCode || globalSeo.draft?.googleSearchConsoleCode || '').trim();
  const pubBing = String(pubCfg.bingVerificationCode || '').trim();
  const draftBing = String(draftCfg.bingVerificationCode || '').trim();

  // Inspect locally rendered published Home HTML, sitemap.xml, and robots.txt
  let localHomeHtml = '';
  try {
    localHomeHtml = renderWebsitePage(db, { pageSlug: 'home', mode: 'published', visual: false, assetPrefix: '/' });
  } catch {}
  const sitemapXml = generateSitemapXml(db, 'published');
  const sitemapUrls = (sitemapXml.match(/<loc>/g) || []).length;
  const robotsTxt = buildEffectiveRobotsTxt(globalSeo.published || {}, baseUrl);

  const gscTagInLocalHtml = Boolean(pubGsc && localHomeHtml.includes('name="google-site-verification"') && localHomeHtml.includes(pubGsc));
  const bingTagInLocalHtml = Boolean(pubBing && localHomeHtml.includes('name="msvalidate.01"') && localHomeHtml.includes(pubBing));

  const targetDomain = normalizeDomainHost(pubCfg.gscDomainProperty || draftCfg.gscDomainProperty || baseUrl);

  // Run live DNS TXT lookup + live HTTPS site/sitemap/robots probes in parallel
  const [dnsCheck, liveCheck] = await Promise.all([
    detectGoogleDnsTxtVerification(targetDomain),
    (async () => {
      if (!/^https?:\/\//i.test(baseUrl)) return null;
      try {
        const [homeR, smR, robR] = await Promise.all([
          fetch(`${baseUrl}/`, { headers: { 'User-Agent': 'Mozilla/5.0 VedantaSEO-VerifyCheck/1.0' } }),
          fetch(`${baseUrl}/sitemap.xml`),
          fetch(`${baseUrl}/robots.txt`),
        ]);
        const [liveHomeTxt, liveSmTxt, liveRobTxt] = await Promise.all([homeR.text(), smR.text(), robR.text()]);
        return {
          checkedUrl: baseUrl,
          homeStatus: homeR.status,
          gscMetaLive: Boolean(pubGsc && liveHomeTxt.includes('google-site-verification') && liveHomeTxt.includes(pubGsc)),
          bingMetaLive: Boolean(pubBing && liveHomeTxt.includes('msvalidate.01') && liveHomeTxt.includes(pubBing)),
          sitemapStatus: smR.status,
          sitemapUrlCount: (liveSmTxt.match(/<loc>/g) || []).length,
          sitemapValidXml: liveSmTxt.includes('<urlset') && liveSmTxt.includes('<loc>'),
          robotsStatus: robR.status,
          robotsHasSitemap: new RegExp(`Sitemap:\\s*${baseUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/sitemap\\.xml`, 'i').test(liveRobTxt),
        };
      } catch (err) {
        return { checkedUrl: baseUrl, error: err.message };
      }
    })(),
  ]);

  // Separate HTML meta tag presence from actual external ownership verification
  const gscMethod = draftCfg.gscVerificationMethod || pubCfg.gscVerificationMethod || (dnsCheck.detected ? (pubGsc ? 'both' : 'dns_txt') : (pubGsc ? 'html_meta' : 'none'));
  const gscHtmlVerified = Boolean(pubGsc && (gscTagInLocalHtml || liveCheck?.gscMetaLive));
  const gscDnsVerified = Boolean(dnsCheck.detected);
  const gscOwnershipVerified = gscDnsVerified || Boolean(pubCfg.gscOwnershipVerified && gscHtmlVerified);

  const bingMethod = draftCfg.bingVerificationMethod || pubCfg.bingVerificationMethod || (pubBing ? 'html_meta' : 'none');
  const bingHtmlVerified = Boolean(pubBing && (bingTagInLocalHtml || liveCheck?.bingMetaLive));
  const bingGscImportVerified = Boolean((bingMethod === 'gsc_import' || bingMethod === 'both') && pubCfg.bingOwnershipVerified && gscOwnershipVerified);
  const bingOwnershipVerified = bingGscImportVerified || Boolean(pubCfg.bingOwnershipVerified && bingHtmlVerified);

  const sitemapValid = sitemapXml.startsWith('<?xml') && sitemapXml.includes('<urlset');
  const sitemapSubmitted = Boolean(pubCfg.sitemapSubmitted);
  const robotsAccessible = /Sitemap:\s*https?:\/\//i.test(robotsTxt) && (!liveCheck || liveCheck.error || (liveCheck.robotsStatus === 200 && liveCheck.robotsHasSitemap));

  res.json({
    google: {
      method: gscMethod,
      ownershipVerified: gscOwnershipVerified,
      dnsTxtDetected: dnsCheck.detected,
      dnsTxtRecord: dnsCheck.txtRecord,
      dnsDomain: dnsCheck.domain,
      dnsLookupError: dnsCheck.error,
      htmlMetaConfigured: Boolean(pubGsc),
      configuredPublished: Boolean(pubGsc),
      configuredDraft: Boolean(draftGsc),
      hasUnpublishedChanges: pubGsc !== draftGsc,
      token: draftGsc,
      publishedToken: pubGsc,
      propertyUrl: draftCfg.gscPropertyUrl || `${baseUrl}/`,
      domainProperty: draftCfg.gscDomainProperty || targetDomain,
      metaTagRenderedLocally: gscTagInLocalHtml,
      htmlMetaLive: Boolean(liveCheck?.gscMetaLive),
      ownershipNote: gscDnsVerified
        ? `Domain Property ownership verified via live DNS TXT record (${dnsCheck.domain}). No HTML meta tag required.`
        : gscOwnershipVerified
        ? 'URL Prefix ownership verified via HTML meta tag.'
        : pubGsc
        ? 'HTML meta tag saved & active. Click Verify in Google Search Console, then record verification status.'
        : 'Not verified yet. Add DNS TXT at your domain host or enter an HTML meta tag token.',
    },
    bing: {
      method: bingMethod,
      ownershipVerified: bingOwnershipVerified,
      verifiedViaGscImport: bingGscImportVerified,
      htmlMetaConfigured: Boolean(pubBing),
      configuredPublished: Boolean(pubBing),
      configuredDraft: Boolean(draftBing),
      hasUnpublishedChanges: pubBing !== draftBing,
      token: draftBing,
      publishedToken: pubBing,
      siteUrl: draftCfg.bingSiteUrl || baseUrl,
      metaTagRenderedLocally: bingTagInLocalHtml,
      htmlMetaLive: Boolean(liveCheck?.bingMetaLive),
      ownershipNote: bingGscImportVerified
        ? 'Ownership verified via Google Search Console import. No msvalidate.01 HTML meta tag required.'
        : bingOwnershipVerified
        ? 'Ownership verified via msvalidate.01 HTML meta tag.'
        : pubBing
        ? 'Bing msvalidate.01 meta tag active. Click Verify in Bing Webmaster Tools.'
        : 'Not verified yet. Record Google Search Console import or enter a Bing msvalidate.01 token.',
    },
    sitemap: {
      url: `${baseUrl}/sitemap.xml`,
      localUrlCount: sitemapUrls,
      validXml: sitemapValid,
      submitted: sitemapSubmitted,
    },
    robots: {
      url: `${baseUrl}/robots.txt`,
      accessible: robotsAccessible,
      hasSitemapDirective: /Sitemap:\s*https?:\/\//i.test(robotsTxt),
      content: robotsTxt,
    },
    statusLabels: {
      googleOwnershipVerified: {
        label: 'Google Ownership Verified',
        verified: gscOwnershipVerified,
        method: gscDnsVerified ? 'DNS TXT (Domain Property)' : (gscOwnershipVerified ? 'HTML Meta Tag (URL Prefix)' : 'Not Verified'),
      },
      bingOwnershipVerified: {
        label: 'Bing Ownership Verified',
        verified: bingOwnershipVerified,
        method: bingGscImportVerified ? 'Google Search Console Import' : (bingOwnershipVerified ? 'HTML Meta Tag (msvalidate.01)' : 'Not Verified'),
      },
      sitemapSubmitted: {
        label: 'Sitemap Submitted',
        verified: sitemapSubmitted && sitemapValid,
        urlCount: liveCheck?.sitemapUrlCount || sitemapUrls,
      },
      robotsAccessible: {
        label: 'Robots.txt Accessible',
        verified: robotsAccessible,
        httpStatus: liveCheck?.robotsStatus || 200,
      },
    },
    liveCheck,
  });
});

// Record external verification method & status (DNS TXT, GSC Import, HTML Meta, Sitemap Submitted) backed by real checks
router.post('/verification/record-status', requireCsrf, async (req, res) => {
  const db = getDb();
  const body = req.body || {};
  const gRow = readCfg(db, 'google_integrations');
  const globalSeo = readCfg(db, 'global_seo');
  const settings = readCfg(db, 'website_settings').published;
  const baseUrl = String(settings?.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');

  const nextDraft = { ...(gRow.draft || {}) };
  const nextPub = { ...(gRow.published || {}) };
  const now = new Date().toISOString();

  if (body.gscVerificationMethod !== undefined) {
    const m = String(body.gscVerificationMethod);
    if (!['dns_txt', 'html_meta', 'both', 'none'].includes(m)) {
      return res.status(400).json({ error: 'Invalid Google verification method.' });
    }
    nextDraft.gscVerificationMethod = m;
    nextPub.gscVerificationMethod = m;
  }
  if (body.gscDomainProperty !== undefined) {
    const dom = normalizeDomainHost(body.gscDomainProperty) || normalizeDomainHost(baseUrl);
    nextDraft.gscDomainProperty = dom;
    nextPub.gscDomainProperty = dom;
  }
  if (body.gscOwnershipVerified !== undefined) {
    const wantGsc = Boolean(body.gscOwnershipVerified);
    const activeMethod = nextDraft.gscVerificationMethod || 'dns_txt';
    if (wantGsc) {
      if (activeMethod === 'dns_txt' || activeMethod === 'both') {
        const dnsRes = await detectGoogleDnsTxtVerification(nextDraft.gscDomainProperty || baseUrl);
        if (!dnsRes.detected) {
          return res.status(400).json({
            error: `No live google-site-verification DNS TXT record found for ${dnsRes.domain}. Ownership cannot be marked verified without DNS TXT evidence or a published HTML meta tag.`,
          });
        }
        nextDraft.gscDnsTxtEvidence = dnsRes.txtRecord;
        nextPub.gscDnsTxtEvidence = dnsRes.txtRecord;
      } else if (activeMethod === 'html_meta') {
        const tok = String(nextPub.gscVerificationCode || globalSeo.published?.googleSearchConsoleCode || '').trim();
        if (!tok) {
          return res.status(400).json({
            error: 'No HTML google-site-verification token is published. Paste and publish your HTML token first, or switch to DNS TXT verification.',
          });
        }
      } else {
        return res.status(400).json({ error: 'Select a valid verification method (DNS TXT or HTML Meta Tag) before recording ownership.' });
      }
    }
    nextDraft.gscOwnershipVerified = wantGsc;
    nextPub.gscOwnershipVerified = wantGsc;
  }

  if (body.bingVerificationMethod !== undefined) {
    const bm = String(body.bingVerificationMethod);
    if (!['gsc_import', 'html_meta', 'both', 'none'].includes(bm)) {
      return res.status(400).json({ error: 'Invalid Bing verification method.' });
    }
    nextDraft.bingVerificationMethod = bm;
    nextPub.bingVerificationMethod = bm;
  }
  if (body.bingOwnershipVerified !== undefined) {
    const wantBing = Boolean(body.bingOwnershipVerified);
    const bMethod = nextDraft.bingVerificationMethod || 'gsc_import';
    if (wantBing) {
      if (bMethod === 'gsc_import' || bMethod === 'both') {
        const dnsRes = await detectGoogleDnsTxtVerification(nextDraft.gscDomainProperty || baseUrl);
        const hasGscMeta = Boolean(String(nextPub.gscVerificationCode || globalSeo.published?.googleSearchConsoleCode || '').trim());
        const gscOk = dnsRes.detected || (Boolean(nextPub.gscOwnershipVerified) && hasGscMeta);
        if (!gscOk) {
          return res.status(400).json({
            error: 'Cannot record Bing verification via Google Search Console import because Google ownership is not currently verified.',
          });
        }
      } else if (bMethod === 'html_meta') {
        if (!String(nextPub.bingVerificationCode || '').trim()) {
          return res.status(400).json({ error: 'No Bing msvalidate.01 token is published yet.' });
        }
      } else {
        return res.status(400).json({ error: 'Select a Bing verification method first.' });
      }
    }
    nextDraft.bingOwnershipVerified = wantBing;
    nextPub.bingOwnershipVerified = wantBing;
  }

  if (body.sitemapSubmitted !== undefined) {
    const wantSub = Boolean(body.sitemapSubmitted);
    if (wantSub) {
      const xml = generateSitemapXml(db, 'published');
      if (!xml.includes('<urlset') || !xml.includes('<loc>')) {
        return res.status(400).json({ error: 'Cannot mark sitemap submitted because generated sitemap.xml contains no URLs.' });
      }
    }
    nextDraft.sitemapSubmitted = wantSub;
    nextPub.sitemapSubmitted = wantSub;
  }

  db.prepare('UPDATE site_configs SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ? WHERE key = ?')
    .run(JSON.stringify(nextDraft), JSON.stringify(nextPub), now, now, 'google_integrations');

  exportPublishedIntegrationBundle(db);
  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'VERIFICATION_STATUS_UPDATED',
    targetType: 'seo',
    details: 'Updated Search Engine Ownership Verification status',
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, googleIntegrations: nextPub });
});

router.post('/verification/save', requireCsrf, (req, res) => {
  const db = getDb();
  const provider = String(req.body?.provider || '').toLowerCase();
  if (provider !== 'google' && provider !== 'bing') {
    return res.status(400).json({ error: 'Provider must be "google" or "bing".' });
  }

  const check = validateVerificationToken(provider, req.body?.token, { requireNonEmpty: true });
  if (!check.valid) return res.status(400).json({ error: check.error });

  const publishNow = req.body?.publishNow !== false;
  const now = new Date().toISOString();
  const gRow = readCfg(db, 'google_integrations');
  const nextDraft = { ...(gRow.draft || {}) };
  const nextPub = { ...(gRow.published || {}) };

  if (provider === 'google') {
    nextDraft.gscVerificationCode = check.token;
    nextDraft.gscVerificationMethod = nextDraft.gscVerificationMethod === 'dns_txt' ? 'both' : 'html_meta';
    if (req.body?.propertyUrl !== undefined) nextDraft.gscPropertyUrl = String(req.body.propertyUrl).trim();
    if (publishNow) {
      nextPub.gscVerificationCode = check.token;
      nextPub.gscVerificationMethod = nextPub.gscVerificationMethod === 'dns_txt' ? 'both' : 'html_meta';
      if (req.body?.propertyUrl !== undefined) nextPub.gscPropertyUrl = String(req.body.propertyUrl).trim();
    }
    // Keep global_seo.googleSearchConsoleCode synced too
    const gsRow = readCfg(db, 'global_seo');
    const gsDraft = { ...(gsRow.draft || {}), googleSearchConsoleCode: check.token };
    const gsPub = publishNow ? { ...(gsRow.published || {}), googleSearchConsoleCode: check.token } : gsRow.published;
    db.prepare('UPDATE site_configs SET draft_value = ?, published_value = ?, has_unpublished_changes = ?, updated_at = ?, published_at = CASE WHEN ? = 1 THEN ? ELSE published_at END WHERE key = ?')
      .run(JSON.stringify(gsDraft), JSON.stringify(gsPub), publishNow ? 0 : 1, now, publishNow ? 1 : 0, now, 'global_seo');
  } else {
    nextDraft.bingVerificationCode = check.token;
    nextDraft.bingVerificationMethod = nextDraft.bingVerificationMethod === 'gsc_import' ? 'both' : 'html_meta';
    if (req.body?.propertyUrl !== undefined) nextDraft.bingSiteUrl = String(req.body.propertyUrl).trim();
    if (publishNow) {
      nextPub.bingVerificationCode = check.token;
      nextPub.bingVerificationMethod = nextPub.bingVerificationMethod === 'gsc_import' ? 'both' : 'html_meta';
      if (req.body?.propertyUrl !== undefined) nextPub.bingSiteUrl = String(req.body.propertyUrl).trim();
    }
  }

  db.prepare('UPDATE site_configs SET draft_value = ?, published_value = ?, has_unpublished_changes = ?, updated_at = ?, published_at = CASE WHEN ? = 1 THEN ? ELSE published_at END WHERE key = ?')
    .run(JSON.stringify(nextDraft), JSON.stringify(nextPub), publishNow ? 0 : 1, now, publishNow ? 1 : 0, now, 'google_integrations');

  recordSiteConfigChange(db, {
    key: 'google_integrations',
    pageName: 'SEO Management',
    sectionName: provider === 'google' ? 'Google Search Console Verification' : 'Bing Webmaster Tools Verification',
    prevVal: gRow.published,
    nextVal: publishNow ? nextPub : nextDraft,
    action: publishNow ? 'publish' : 'save_draft',
    adminUser: req.user.email,
    isLive: publishNow,
  });

  if (publishNow) exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: provider === 'google' ? 'GSC_VERIFICATION_SAVED' : 'BING_VERIFICATION_SAVED',
    targetType: 'seo',
    details: `${publishNow ? 'Published' : 'Saved draft'} ${provider} verification token`,
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    provider,
    token: check.token,
    published: publishNow,
    googleIntegrations: publishNow ? nextPub : nextDraft,
  });
});

router.post('/verification/clear', requireCsrf, (req, res) => {
  const db = getDb();
  const provider = String(req.body?.provider || '').toLowerCase();
  if (provider !== 'google' && provider !== 'bing') {
    return res.status(400).json({ error: 'Provider must be "google" or "bing".' });
  }
  const now = new Date().toISOString();
  const gRow = readCfg(db, 'google_integrations');
  const nextDraft = { ...(gRow.draft || {}) };
  const nextPub = { ...(gRow.published || {}) };

  if (provider === 'google') {
    nextDraft.gscVerificationCode = '';
    nextPub.gscVerificationCode = '';
    const gsRow = readCfg(db, 'global_seo');
    const gsDraft = { ...(gsRow.draft || {}), googleSearchConsoleCode: '' };
    const gsPub = { ...(gsRow.published || {}), googleSearchConsoleCode: '' };
    db.prepare('UPDATE site_configs SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ? WHERE key = ?')
      .run(JSON.stringify(gsDraft), JSON.stringify(gsPub), now, now, 'global_seo');
  } else {
    nextDraft.bingVerificationCode = '';
    nextPub.bingVerificationCode = '';
  }

  db.prepare('UPDATE site_configs SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ? WHERE key = ?')
    .run(JSON.stringify(nextDraft), JSON.stringify(nextPub), now, now, 'google_integrations');

  exportPublishedIntegrationBundle(db);
  res.json({ success: true, provider, cleared: true });
});

export default router;
