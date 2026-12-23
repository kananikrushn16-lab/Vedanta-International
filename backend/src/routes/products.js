import express from 'express';
import crypto from 'node:crypto';
import { getDb, logActivity, recordVersion } from '../db/database.js';
import { getClientIp, requireAuth, requireCsrf } from '../middleware/auth.js';
import { slugify } from '../utils/security.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';
import { recordChangeHistory, recordSiteConfigChange } from '../utils/changeHistory.js';
import { createOrUpdateQueueEntry } from '../utils/publishingManager.js';
import { defaultCatalogDisplaySettings, ensureCatalogDisplaySettings } from '../db/seed.js';
import {
  compareProductsAlphabetically,
  compareProductsInCategory,
  syncAlphabeticalProductOrders,
} from '../utils/catalogRenderer.js';
import { buildProductSeoSuggestion, formatCountryKeywordsString } from '../utils/internationalSeoHelper.js';

const router = express.Router();
router.use(requireAuth);

function parseCategoryRow(row, countsMap) {
  let draft = {};
  let published = null;
  let seo = {};
  try {
    draft = row.draft_data && row.draft_data !== '{}' ? JSON.parse(row.draft_data) : {};
  } catch {
    draft = {};
  }
  try {
    published = row.published_data && row.published_data !== '{}' ? JSON.parse(row.published_data) : null;
  } catch {
    published = null;
  }
  try {
    seo = row.seo_json && row.seo_json !== '{}' ? JSON.parse(row.seo_json) : {};
  } catch {
    seo = {};
  }

  const normalizedDraft = {
    id: row.id,
    slug: draft.slug || row.slug,
    name: draft.name || row.name,
    description: draft.description ?? row.description ?? '',
    intro: draft.intro ?? row.intro ?? '',
    image: draft.image ?? row.image ?? '',
    bannerImage: draft.bannerImage ?? row.banner_image ?? '',
    imageAlt: draft.imageAlt ?? row.image_alt ?? '',
    sortOrder: row.sort_order,
    isVisible: draft.isVisible !== undefined ? Boolean(draft.isVisible) : Boolean(row.is_visible),
    seo: {
      seoTitle: `${row.name} Exporter | Vedanta International`,
      metaDescription: row.description || '',
      urlSlug: `products/${row.slug}`,
      h1Heading: row.name,
      focusKeyword: `Indian ${row.slug} exporter`,
      keywords: '',
      imageAlt: row.image_alt || row.name,
      canonicalUrl: `https://vedantainternational.com/products/${row.slug}`,
      robotsIndex: 'index',
      robotsFollow: 'follow',
      ogTitle: `${row.name} — Vedanta International`,
      ogDescription: row.description || '',
      ogImage: row.image || '',
      ...seo,
      ...(draft.seo || {}),
    },
  };

  return {
    id: row.id,
    slug: row.slug,
    name: normalizedDraft.name,
    description: normalizedDraft.description,
    intro: normalizedDraft.intro,
    image: normalizedDraft.image,
    bannerImage: normalizedDraft.bannerImage,
    imageAlt: normalizedDraft.imageAlt,
    sort_order: row.sort_order,
    sortOrder: row.sort_order,
    is_visible: row.is_visible,
    isVisible: Boolean(row.is_visible),
    isPublished: Boolean(row.is_published),
    hasUnpublishedChanges: Boolean(row.has_unpublished_changes),
    updatedAt: row.updated_at || null,
    publishedAt: row.published_at || null,
    productCount: countsMap.get(row.slug) || 0,
    seo: normalizedDraft.seo,
    draft: normalizedDraft,
    published,
  };
}

function getAllCategoriesFormatted(db) {
  const catRows = db.prepare('SELECT * FROM product_categories ORDER BY sort_order ASC').all();
  const countRows = db.prepare('SELECT category, COUNT(*) as c FROM products GROUP BY category').all();
  const countsMap = new Map(countRows.map((r) => [r.category, r.c]));
  return catRows.map((r) => parseCategoryRow(r, countsMap));
}

function getCatalogDisplaySettings(db, categories) {
  ensureCatalogDisplaySettings(db);
  const row = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'catalog_display_settings'").get();
  const base = defaultCatalogDisplaySettings();
  let parsed = base;
  try {
    parsed = row?.draft_value ? { ...base, ...JSON.parse(row.draft_value) } : base;
  } catch {
    parsed = base;
  }
  const limits = { ...(parsed.categoryInitialLimits || {}) };
  const fallbackLimit = Math.max(0, parseInt(String(parsed.defaultNewCategoryLimit ?? 3), 10) || 0);
  for (const cat of categories || []) {
    if (limits[cat.slug] === undefined) {
      limits[cat.slug] = fallbackLimit;
    }
  }
  return {
    categoryInitialLimits: limits,
    defaultNewCategoryLimit: fallbackLimit,
  };
}

router.get('/', (_req, res) => {
  const db = getDb();
  const categories = getAllCategoriesFormatted(db);
  const rawRows = db.prepare('SELECT * FROM products').all();

  const parsedRows = rawRows.map((r) => {
    const draft = JSON.parse(r.draft_data);
    const published = r.published_data ? JSON.parse(r.published_data) : null;
    return { row: r, draft, published };
  });

  // Sort strictly A to Z by complete product name across all products
  parsedRows.sort((a, b) =>
    compareProductsAlphabetically({ ...a.draft, id: a.row.id }, { ...b.draft, id: b.row.id })
  );

  // Compute 1-based category-scoped positions (Spices: Whole A-Z then Powders A-Z; others A-Z)
  const draftByCat = new Map();
  const pubByCat = new Map();
  for (const item of parsedRows) {
    const cat = item.row.category;
    if (!draftByCat.has(cat)) draftByCat.set(cat, []);
    draftByCat.get(cat).push(item);
    if (!pubByCat.has(cat)) pubByCat.set(cat, []);
    pubByCat.get(cat).push(item);
  }

  const draftPosMap = new Map();
  for (const [cat, list] of draftByCat.entries()) {
    list.sort((a, b) =>
      compareProductsInCategory(
        { ...a.draft, category: cat, subcategory: a.draft.subcategory ?? a.row.subcategory, id: a.row.id },
        { ...b.draft, category: cat, subcategory: b.draft.subcategory ?? b.row.subcategory, id: b.row.id },
        cat
      )
    );
    list.forEach((it, idx) => draftPosMap.set(it.row.id, idx + 1));
  }

  const pubPosMap = new Map();
  for (const [cat, list] of pubByCat.entries()) {
    list.sort((a, b) => {
      const pa = a.published || a.draft;
      const pb = b.published || b.draft;
      return compareProductsInCategory(
        { ...pa, category: cat, subcategory: pa.subcategory ?? a.row.subcategory, id: a.row.id },
        { ...pb, category: cat, subcategory: pb.subcategory ?? b.row.subcategory, id: b.row.id },
        cat
      );
    });
    list.forEach((it, idx) => pubPosMap.set(it.row.id, idx + 1));
  }

  const products = parsedRows.map(({ row: r, draft, published }) => {
    const position = draftPosMap.get(r.id) || 1;
    const publishedPosition = pubPosMap.get(r.id) || position;
    return {
      id: r.id,
      slug: r.slug,
      category: r.category,
      subcategory: r.subcategory,
      sortOrder: position,
      publishedSortOrder: publishedPosition,
      position,
      publishedPosition,
      hasPendingOrderChange: position !== publishedPosition,
      isVisible: Boolean(r.is_visible),
      hasUnpublishedChanges: Boolean(r.has_unpublished_changes),
      isPublished: Boolean(published),
      updatedAt: r.updated_at,
      publishedAt: r.published_at,
      draft,
      published,
    };
  });

  const displaySettings = getCatalogDisplaySettings(db, categories);
  res.json({ categories, products, displaySettings });
});

router.put('/display-settings', requireCsrf, (req, res) => {
  const db = getDb();
  const categories = getAllCategoriesFormatted(db);
  const prev = getCatalogDisplaySettings(db, categories);
  const body = req.body || {};

  const nextDefault = Math.min(200, Math.max(0, parseInt(String(body.defaultNewCategoryLimit ?? prev.defaultNewCategoryLimit ?? 3), 10) || 0));
  const incomingLimits = body.categoryInitialLimits && typeof body.categoryInitialLimits === 'object' ? body.categoryInitialLimits : {};
  const nextLimits = { ...prev.categoryInitialLimits };
  for (const [slug, val] of Object.entries(incomingLimits)) {
    const cleanSlug = slugify(slug);
    if (!cleanSlug) continue;
    const num = parseInt(String(val), 10);
    nextLimits[cleanSlug] = Number.isFinite(num) ? Math.min(200, Math.max(0, num)) : nextDefault;
  }
  for (const c of categories) {
    if (nextLimits[c.slug] === undefined) nextLimits[c.slug] = nextDefault;
  }

  const nextSettings = {
    categoryInitialLimits: nextLimits,
    defaultNewCategoryLimit: nextDefault,
  };
  const now = new Date().toISOString();
  const jsonStr = JSON.stringify(nextSettings);

  db.prepare(`
    UPDATE site_configs
    SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
    WHERE key = 'catalog_display_settings'
  `).run(jsonStr, jsonStr, now, now);

  exportPublishedIntegrationBundle(db);

  recordSiteConfigChange(db, {
    key: 'catalog_display_settings',
    pageSlug: 'products',
    pageName: 'Product Page',
    sectionName: 'All Export Commodities Display Limits',
    prevVal: prev,
    nextVal: nextSettings,
    action: 'approve_publish',
    adminUser: req.user.email,
    isLive: true,
    isFinalApproved: true,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'CATALOG_DISPLAY_LIMITS_UPDATED',
    targetType: 'settings',
    details: `Updated All Export Commodities initial display limits`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, displaySettings: nextSettings });
});

// ==================== CATEGORY MANAGEMENT ====================

router.post('/categories', requireCsrf, (req, res) => {
  const db = getDb();
  const b = req.body || {};
  const name = String(b.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Category name is required.' });

  const slug = slugify(b.slug || name);
  if (!slug) return res.status(400).json({ error: 'A valid category slug is required.' });

  const exists = db.prepare('SELECT id FROM product_categories WHERE slug = ?').get(slug);
  if (exists) {
    return res.status(409).json({ error: `A category with URL slug "${slug}" already exists.` });
  }

  const id = `cat_${slug}`;
  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM product_categories').get().m;
  const now = new Date().toISOString();
  const publishNow = b.publishNow !== false;
  const isVisible = b.isVisible !== false;
  const image = String(b.image || 'assets/images/03_PRODUCT_PAGE/product-spices.webp');
  const bannerImage = String(b.bannerImage || image);
  const description = String(b.description || '');
  const intro = String(b.intro || description);
  const imageAlt = String(b.imageAlt || `${name} — Vedanta International`);

  const seo = {
    seoTitle: `${name} Exporter | Vedanta International`,
    metaDescription: description || `Explore bulk export ${name} commodities from Vedanta International, India.`,
    urlSlug: `products/${slug}`,
    h1Heading: name,
    focusKeyword: `${name} exporter India`,
    keywords: `${name}, Indian ${name} exporter, bulk ${name}`,
    imageAlt,
    canonicalUrl: `https://vedantainternational.com/products/${slug}`,
    robotsIndex: 'index',
    robotsFollow: 'follow',
    ogTitle: `${name} — Vedanta International`,
    ogDescription: description,
    ogImage: image,
    ...(b.seo || {}),
  };

  const draftObj = {
    id,
    slug,
    name,
    description,
    intro,
    image,
    bannerImage,
    imageAlt,
    sortOrder: maxSort + 1,
    isVisible,
    seo,
  };
  const jsonStr = JSON.stringify(draftObj);

  db.prepare(`
    INSERT INTO product_categories (
      id, slug, name, description, sort_order, is_visible,
      image, banner_image, intro, image_alt, seo_json,
      is_published, has_unpublished_changes, draft_data, published_data, updated_at, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    slug,
    name,
    description,
    maxSort + 1,
    isVisible ? 1 : 0,
    image,
    bannerImage,
    intro,
    imageAlt,
    JSON.stringify(seo),
    publishNow ? 1 : 0,
    publishNow ? 0 : 1,
    jsonStr,
    publishNow ? jsonStr : '{}',
    now,
    publishNow ? now : ''
  );

  // Initialize default initial display limit for newly created category in catalog_display_settings
  try {
    ensureCatalogDisplaySettings(db);
    const cfgRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'catalog_display_settings'").get();
    if (cfgRow) {
      const base = defaultCatalogDisplaySettings();
      const draftCfg = { ...base, ...(cfgRow.draft_value ? JSON.parse(cfgRow.draft_value) : {}) };
      const pubCfg = { ...base, ...(cfgRow.published_value ? JSON.parse(cfgRow.published_value) : {}) };
      const defLim = Math.max(0, parseInt(String(draftCfg.defaultNewCategoryLimit ?? 3), 10) || 3);
      draftCfg.categoryInitialLimits = { ...(draftCfg.categoryInitialLimits || {}), [slug]: draftCfg.categoryInitialLimits?.[slug] ?? defLim };
      pubCfg.categoryInitialLimits = { ...(pubCfg.categoryInitialLimits || {}), [slug]: pubCfg.categoryInitialLimits?.[slug] ?? defLim };
      db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = 'catalog_display_settings'")
        .run(JSON.stringify(draftCfg), JSON.stringify(pubCfg), now);
    }
  } catch {
    // non-fatal
  }

  if (publishNow) exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PRODUCT_CATEGORY_CREATED',
    targetType: 'category',
    targetId: slug,
    details: `Created category "${name}" (/products/${slug})`,
    ipAddress: getClientIp(req),
  });

  const formattedCats = getAllCategoriesFormatted(db);
  const createdCat = formattedCats.find((c) => c.id === id) || null;
  res.status(201).json({ success: true, id, slug, category: createdCat, categories: formattedCats });
});

router.put('/categories/reorder', requireCsrf, (req, res) => {
  const db = getDb();
  const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
  const stmt = db.prepare('UPDATE product_categories SET sort_order = ?, updated_at = ? WHERE id = ?');
  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION;');
  try {
    orderedIds.forEach((id, idx) => stmt.run(idx + 1, now, id));
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  exportPublishedIntegrationBundle(db);
  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'CATEGORIES_REORDERED',
    targetType: 'category',
    details: `Updated display order for ${orderedIds.length} categories`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, categories: getAllCategoriesFormatted(db) });
});

router.put('/categories/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Category not found.' });

  const existing = parseCategoryRow(row, new Map()).draft;
  const b = req.body || {};
  const nextName = b.name !== undefined ? String(b.name).trim() : existing.name;
  if (!nextName) return res.status(400).json({ error: 'Category name cannot be empty.' });

  const nextSlug = b.slug !== undefined ? slugify(b.slug) : existing.slug;
  if (!nextSlug) return res.status(400).json({ error: 'Invalid category slug.' });

  if (nextSlug !== row.slug) {
    const conflict = db.prepare('SELECT id FROM product_categories WHERE slug = ? AND id != ?').get(nextSlug, row.id);
    if (conflict) return res.status(409).json({ error: `Slug "${nextSlug}" is already used by another category.` });
  }

  const nextSeo = b.seo ? { ...existing.seo, ...b.seo } : { ...existing.seo };
  if (nextSlug !== row.slug && (!nextSeo.canonicalUrl || nextSeo.canonicalUrl.endsWith(`/products/${row.slug}`))) {
    nextSeo.canonicalUrl = `https://vedantainternational.com/products/${nextSlug}`;
    nextSeo.urlSlug = `products/${nextSlug}`;
  }

  const updated = {
    ...existing,
    slug: nextSlug,
    name: nextName,
    description: b.description !== undefined ? String(b.description) : existing.description,
    intro: b.intro !== undefined ? String(b.intro) : existing.intro,
    image: b.image !== undefined ? String(b.image) : existing.image,
    bannerImage: b.bannerImage !== undefined ? String(b.bannerImage) : existing.bannerImage,
    imageAlt: b.imageAlt !== undefined ? String(b.imageAlt) : existing.imageAlt,
    isVisible: b.isVisible !== undefined ? Boolean(b.isVisible) : existing.isVisible,
    seo: nextSeo,
  };

  const now = new Date().toISOString();
  const publishNow = b.publishNow === true;

  db.exec('BEGIN TRANSACTION;');
  try {
    if (nextSlug !== row.slug) {
      const affectedProducts = db.prepare('SELECT id, draft_data, published_data FROM products WHERE category = ?').all(row.slug);
      const updP = db.prepare('UPDATE products SET category = ?, draft_data = ?, published_data = ?, updated_at = ? WHERE id = ?');
      for (const p of affectedProducts) {
        const dDraft = JSON.parse(p.draft_data);
        dDraft.category = nextSlug;
        const dPub = p.published_data ? JSON.parse(p.published_data) : null;
        if (dPub) dPub.category = nextSlug;
        updP.run(nextSlug, JSON.stringify(dDraft), dPub ? JSON.stringify(dPub) : null, now, p.id);
      }
      // Migrate catalog_display_settings limit key for renamed category slug
      try {
        const cfgRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'catalog_display_settings'").get();
        if (cfgRow) {
          const dCfg = JSON.parse(cfgRow.draft_value || '{}');
          const pCfg = JSON.parse(cfgRow.published_value || '{}');
          if (dCfg.categoryInitialLimits && row.slug in dCfg.categoryInitialLimits) {
            dCfg.categoryInitialLimits[nextSlug] = dCfg.categoryInitialLimits[row.slug];
            delete dCfg.categoryInitialLimits[row.slug];
          }
          if (pCfg.categoryInitialLimits && row.slug in pCfg.categoryInitialLimits) {
            pCfg.categoryInitialLimits[nextSlug] = pCfg.categoryInitialLimits[row.slug];
            delete pCfg.categoryInitialLimits[row.slug];
          }
          db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = 'catalog_display_settings'")
            .run(JSON.stringify(dCfg), JSON.stringify(pCfg), now);
        }
      } catch {
        // non-fatal
      }
    }

    const jsonStr = JSON.stringify(updated);
    db.prepare(`
      UPDATE product_categories
      SET slug = ?, name = ?, description = ?, is_visible = ?, image = ?, banner_image = ?, intro = ?, image_alt = ?, seo_json = ?,
          draft_data = ?,
          published_data = CASE WHEN ? = 1 THEN ? ELSE published_data END,
          is_published = CASE WHEN ? = 1 THEN 1 ELSE is_published END,
          has_unpublished_changes = CASE WHEN ? = 1 THEN 0 ELSE 1 END,
          updated_at = ?,
          published_at = CASE WHEN ? = 1 THEN ? ELSE published_at END
      WHERE id = ?
    `).run(
      nextSlug,
      updated.name,
      updated.description,
      updated.isVisible ? 1 : 0,
      updated.image,
      updated.bannerImage,
      updated.intro,
      updated.imageAlt,
      JSON.stringify(updated.seo),
      jsonStr,
      publishNow ? 1 : 0,
      jsonStr,
      publishNow ? 1 : 0,
      publishNow ? 1 : 0,
      now,
      publishNow ? 1 : 0,
      now,
      row.id
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  if (publishNow) exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: publishNow ? 'PRODUCT_CATEGORY_PUBLISHED' : 'PRODUCT_CATEGORY_UPDATED',
    targetType: 'category',
    targetId: row.id,
    details: `${publishNow ? 'Published' : 'Saved draft for'} category "${updated.name}"`,
    ipAddress: getClientIp(req),
  });

  const formattedCats = getAllCategoriesFormatted(db);
  res.json({ success: true, category: formattedCats.find((c) => c.id === row.id) || null, categories: formattedCats });
});

router.post('/categories/:id/publish', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Category not found.' });

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE product_categories
    SET published_data = draft_data, is_published = 1, has_unpublished_changes = 0, updated_at = ?, published_at = ?
    WHERE id = ?
  `).run(now, now, row.id);

  exportPublishedIntegrationBundle(db);
  const formattedCats = getAllCategoriesFormatted(db);
  res.json({ success: true, category: formattedCats.find((c) => c.id === row.id) || null, categories: formattedCats });
});

router.post('/categories/:id/discard', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Category not found.' });
  if (!row.published_data || row.published_data === '{}') {
    return res.status(400).json({ error: 'Category has no published version yet.' });
  }

  const pub = JSON.parse(row.published_data);
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE product_categories
    SET slug = ?, name = ?, description = ?, is_visible = ?, image = ?, banner_image = ?, intro = ?, image_alt = ?, seo_json = ?,
        draft_data = published_data, has_unpublished_changes = 0, updated_at = ?
    WHERE id = ?
  `).run(
    pub.slug || row.slug,
    pub.name || row.name,
    pub.description || '',
    pub.isVisible !== false ? 1 : 0,
    pub.image || '',
    pub.bannerImage || '',
    pub.intro || '',
    pub.imageAlt || '',
    JSON.stringify(pub.seo || {}),
    now,
    row.id
  );

  const formattedCats = getAllCategoriesFormatted(db);
  res.json({ success: true, category: formattedCats.find((c) => c.id === row.id) || null, categories: formattedCats });
});

router.delete('/categories/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Category not found.' });

  const count = db.prepare('SELECT COUNT(*) as c FROM products WHERE category = ?').get(row.slug).c;
  const reassignTo = String(req.query.reassignTo || req.body?.reassignTo || '').trim();

  if (count > 0 && !reassignTo) {
    return res.status(409).json({
      requiresReassign: true,
      productCount: count,
      error: `Category "${row.name}" still contains ${count} product(s). Reassign or move those products before deleting.`,
    });
  }

  if (count > 0 && reassignTo) {
    const targetCat = db.prepare('SELECT slug FROM product_categories WHERE slug = ? AND id != ?').get(reassignTo, row.id);
    if (!targetCat) return res.status(400).json({ error: 'Valid target category is required for reassignment.' });

    const now = new Date().toISOString();
    const prods = db.prepare('SELECT id, draft_data, published_data FROM products WHERE category = ?').all(row.slug);
    const updP = db.prepare('UPDATE products SET category = ?, draft_data = ?, published_data = ?, updated_at = ? WHERE id = ?');
    for (const p of prods) {
      const dd = JSON.parse(p.draft_data);
      dd.category = targetCat.slug;
      const pd = p.published_data ? JSON.parse(p.published_data) : null;
      if (pd) pd.category = targetCat.slug;
      updP.run(targetCat.slug, JSON.stringify(dd), pd ? JSON.stringify(pd) : null, now, p.id);
    }
  }

  db.prepare('DELETE FROM product_categories WHERE id = ?').run(row.id);
  syncAlphabeticalProductOrders(db);

  try {
    const nowDel = new Date().toISOString();
    const cfgRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'catalog_display_settings'").get();
    if (cfgRow) {
      const dCfg = JSON.parse(cfgRow.draft_value || '{}');
      const pCfg = JSON.parse(cfgRow.published_value || '{}');
      if (dCfg.categoryInitialLimits) delete dCfg.categoryInitialLimits[row.slug];
      if (pCfg.categoryInitialLimits) delete pCfg.categoryInitialLimits[row.slug];
      db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = 'catalog_display_settings'")
        .run(JSON.stringify(dCfg), JSON.stringify(pCfg), nowDel);
    }
  } catch {
    // non-fatal
  }

  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PRODUCT_CATEGORY_DELETED',
    targetType: 'category',
    targetId: row.id,
    details: `Deleted category "${row.name}"`,
    ipAddress: getClientIp(req),
  });

  const formattedCats = getAllCategoriesFormatted(db);
  res.json({ success: true, category: formattedCats.find((c) => c.id === row.id) || null, categories: formattedCats });
});

// ==================== PRODUCT MANAGEMENT ====================

router.post('/', requireCsrf, (req, res) => {
  const db = getDb();
  const body = req.body || {};
  const name = String(body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Product name is required.' });

  const category = slugify(body.category || 'spices') || 'spices';
  let slug = slugify(body.slug || name) || `product-${crypto.randomUUID().slice(0, 6)}`;
  const exists = db.prepare('SELECT id FROM products WHERE slug = ?').get(slug);
  if (exists) slug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;

  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM products WHERE category = ?').get(category).m;
  const now = new Date().toISOString();
  const publishNow = Boolean(body.publishNow);

  const catRow = db.prepare('SELECT name FROM product_categories WHERE slug = ?').get(category);
  const autoSug = buildProductSeoSuggestion(
    {
      id: slug,
      slug,
      name,
      category,
      subcategory: String(body.subcategory || '').trim(),
      image: String(body.image || 'assets/images/03_PRODUCT_PAGE/product-spices.webp'),
      imageAlt: String(body.imageAlt || ''),
      shortDesc: String(body.shortDesc || ''),
      origin: String(body.origin || 'India'),
      varieties: String(body.varieties || ''),
      purity: String(body.purity || ''),
      moisture: String(body.moisture || ''),
      admixture: String(body.admixture || ''),
      packaging: String(body.packaging || ''),
      moq: String(body.moq || ''),
      incoterms: String(body.incoterms || 'FOB, CIF, CFR'),
    },
    catRow?.name || category
  );
  const { detailedDescSuggestion, ...autoSeoFields } = autoSug;
  const mergedCountryTargets = body.seo?.countryTargets
    ? { ...autoSeoFields.countryTargets, ...body.seo.countryTargets }
    : autoSeoFields.countryTargets;
  const resolvedCountryKeywords = body.seo?.countryKeywords || formatCountryKeywordsString(mergedCountryTargets);

  const productData = {
    id: slug,
    slug,
    name,
    category,
    subcategory: String(body.subcategory || '').trim(),
    image: String(body.image || 'assets/images/03_PRODUCT_PAGE/product-spices.webp'),
    additionalImages: Array.isArray(body.additionalImages) ? body.additionalImages.filter(Boolean) : [],
    imageWidth: body.imageWidth || null,
    imageHeight: body.imageHeight || null,
    imageAlt: String(body.imageAlt || body.seo?.imageAlt || autoSeoFields.imageAlt),
    shortDesc: String(body.shortDesc || ''),
    detailedDesc: String(body.detailedDesc || detailedDescSuggestion || ''),
    origin: String(body.origin || 'India'),
    varieties: String(body.varieties || ''),
    purity: String(body.purity || ''),
    moisture: String(body.moisture || ''),
    admixture: String(body.admixture || ''),
    packaging: String(body.packaging || ''),
    moq: String(body.moq || ''),
    hsCode: String(body.hsCode || ''),
    certifications: String(body.certifications || ''),
    incoterms: String(body.incoterms || 'FOB, CIF, CFR'),
    specs: Array.isArray(body.specs) ? body.specs : [],
    isVisible: body.isVisible !== false,
    sortOrder: maxSort + 1,
    seo: {
      ...autoSeoFields,
      ...(body.seo || {}),
      countryTargets: mergedCountryTargets,
      countryKeywords: resolvedCountryKeywords,
      imageAlt: body.seo?.imageAlt || String(body.imageAlt || autoSeoFields.imageAlt),
    },
  };

  const jsonStr = JSON.stringify(productData);
  db.prepare(`
    INSERT INTO products (id, slug, category, subcategory, sort_order, published_sort_order, is_visible, draft_data, published_data, has_unpublished_changes, created_at, updated_at, published_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    slug,
    slug,
    category,
    productData.subcategory,
    maxSort + 1,
    maxSort + 1,
    productData.isVisible ? 1 : 0,
    jsonStr,
    publishNow ? jsonStr : null,
    publishNow ? 0 : 1,
    now,
    now,
    publishNow ? now : null
  );

  syncAlphabeticalProductOrders(db);
  if (publishNow) exportPublishedIntegrationBundle(db);

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'product',
    entityId: slug,
    entityLabel: name,
    action: publishNow ? 'publish' : 'save_draft',
    snapshot: productData,
    summary: `Created product "${name}"`,
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PRODUCT_CREATED',
    targetType: 'product',
    targetId: slug,
    details: `Created product "${name}" (${publishNow ? 'Published' : 'Draft'})`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ success: true, id: slug, product: productData, seoSuggestions: autoSug });
});

router.put('/reorder', requireCsrf, (_req, res) => {
  const db = getDb();
  syncAlphabeticalProductOrders(db);
  return res.status(400).json({
    error: 'Manual product reordering is disabled. Products are automatically sorted alphabetically (A to Z) by product name.',
  });
});

router.post('/order/:category/discard', requireCsrf, (req, res) => {
  const db = getDb();
  syncAlphabeticalProductOrders(db);
  const catSlug = String(req.params.category || '').trim().toLowerCase();
  const rows = db.prepare('SELECT id, draft_data FROM products WHERE category = ?').all(catSlug);
  const orderedIds = rows
    .map((r) => ({ id: r.id, name: JSON.parse(r.draft_data).name || '' }))
    .sort(compareProductsAlphabetically)
    .map((r) => r.id);
  res.json({ success: true, orderedIds });
});

router.post('/publish-all', requireCsrf, (req, res) => {
  const db = getDb();
  const now = new Date().toISOString();
  const pending = db.prepare('SELECT id, draft_data FROM products WHERE has_unpublished_changes = 1 OR published_data IS NULL').all();
  const upd = db.prepare('UPDATE products SET published_data = draft_data, published_sort_order = sort_order, has_unpublished_changes = 0, published_at = ?, updated_at = ? WHERE id = ?');

  for (const r of pending) {
    upd.run(now, now, r.id);
  }
  syncAlphabeticalProductOrders(db);
  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PRODUCTS_PUBLISHED_ALL',
    targetType: 'product',
    details: `Published ${pending.length} pending product updates`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, count: pending.length });
});

router.put('/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Product not found.' });

  const existing = JSON.parse(row.draft_data);
  const b = req.body || {};
  const nextCat = b.category !== undefined ? slugify(b.category) || existing.category : existing.category;
  const nextSeo = b.seo ? { ...existing.seo, ...b.seo } : { ...existing.seo };

  if (nextCat !== existing.category) {
    if (!nextSeo.canonicalUrl || nextSeo.canonicalUrl.includes(`/products/${existing.category}/`)) {
      nextSeo.canonicalUrl = `https://vedantainternational.com/products/${nextCat}/${row.slug}`;
    }
    if (!nextSeo.urlSlug || nextSeo.urlSlug.startsWith(`products/${existing.category}/`)) {
      nextSeo.urlSlug = `products/${nextCat}/${row.slug}`;
    }
  }

  const updated = {
    ...existing,
    name: b.name !== undefined ? String(b.name).trim() : existing.name,
    category: nextCat,
    subcategory: b.subcategory !== undefined ? String(b.subcategory).trim() : existing.subcategory,
    image: b.image !== undefined ? String(b.image) : existing.image,
    additionalImages: b.additionalImages !== undefined ? (Array.isArray(b.additionalImages) ? b.additionalImages.filter(Boolean) : []) : (existing.additionalImages || []),
    imageWidth: b.imageWidth !== undefined ? b.imageWidth : existing.imageWidth,
    imageHeight: b.imageHeight !== undefined ? b.imageHeight : existing.imageHeight,
    imageAlt: b.imageAlt !== undefined ? String(b.imageAlt) : existing.imageAlt,
    shortDesc: b.shortDesc !== undefined ? String(b.shortDesc) : existing.shortDesc,
    detailedDesc: b.detailedDesc !== undefined ? String(b.detailedDesc) : (existing.detailedDesc || ''),
    origin: b.origin !== undefined ? String(b.origin) : existing.origin,
    varieties: b.varieties !== undefined ? String(b.varieties) : (existing.varieties || ''),
    purity: b.purity !== undefined ? String(b.purity) : existing.purity,
    moisture: b.moisture !== undefined ? String(b.moisture) : existing.moisture,
    admixture: b.admixture !== undefined ? String(b.admixture) : existing.admixture,
    packaging: b.packaging !== undefined ? String(b.packaging) : existing.packaging,
    moq: b.moq !== undefined ? String(b.moq) : existing.moq,
    hsCode: b.hsCode !== undefined ? String(b.hsCode) : (existing.hsCode || ''),
    certifications: b.certifications !== undefined ? String(b.certifications) : (existing.certifications || ''),
    incoterms: b.incoterms !== undefined ? String(b.incoterms) : existing.incoterms,
    specs: b.specs !== undefined ? (Array.isArray(b.specs) ? b.specs : []) : (existing.specs || []),
    isVisible: b.isVisible !== undefined ? Boolean(b.isVisible) : existing.isVisible,
    seo: nextSeo,
  };

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE products
    SET category = ?, subcategory = ?, is_visible = ?, draft_data = ?, has_unpublished_changes = 1, updated_at = ?
    WHERE id = ?
  `).run(updated.category, updated.subcategory, updated.isVisible ? 1 : 0, JSON.stringify(updated), now, row.id);

  syncAlphabeticalProductOrders(db);

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'product',
    entityId: row.id,
    entityLabel: updated.name,
    action: 'save_draft',
    snapshot: updated,
    summary: `Saved draft edits for "${updated.name}"`,
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PRODUCT_DRAFT_UPDATED',
    targetType: 'product',
    targetId: row.id,
    details: `Updated draft for "${updated.name}"`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, product: updated });
});

router.post('/:id/publish', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Product not found.' });

  const prevPub = row.published_data ? JSON.parse(row.published_data) : JSON.parse(row.draft_data);
  const now = new Date().toISOString();
  const draftData = req.body?.product ? JSON.stringify(req.body.product) : row.draft_data;
  const parsed = JSON.parse(draftData);

  db.prepare(`
    UPDATE products
    SET category = ?, subcategory = ?, is_visible = ?, draft_data = ?, published_data = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
    WHERE id = ?
  `).run(parsed.category, parsed.subcategory || '', parsed.isVisible !== false ? 1 : 0, draftData, draftData, now, now, row.id);

  syncAlphabeticalProductOrders(db);
  exportPublishedIntegrationBundle(db);

  recordChangeHistory(db, {
    entityType: 'product',
    entityId: row.id,
    pageSlug: 'products',
    pageName: 'Product',
    sectionId: row.id,
    sectionName: parsed.name || row.slug,
    changeSummary: `Published product "${parsed.name}"`,
    action: 'publish',
    previousValue: prevPub,
    newValue: parsed,
    adminUser: req.user.email,
    isLive: true,
  });

  recordVersion(db, {
    id: `vh_${crypto.randomUUID().slice(0, 8)}`,
    entityType: 'product',
    entityId: row.id,
    entityLabel: parsed.name,
    action: 'publish',
    snapshot: parsed,
    summary: `Published "${parsed.name}"`,
    createdBy: req.user.email,
  });

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PRODUCT_PUBLISHED',
    targetType: 'product',
    targetId: row.id,
    details: `Published product "${parsed.name}"`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, publishedAt: now });
});

router.post('/:id/discard', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Product not found.' });
  if (!row.published_data) return res.status(400).json({ error: 'Product has no previously published version.' });

  const pub = JSON.parse(row.published_data);
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE products
    SET category = ?, subcategory = ?, is_visible = ?, draft_data = published_data, has_unpublished_changes = 0, updated_at = ?
    WHERE id = ?
  `).run(pub.category, pub.subcategory || '', pub.isVisible !== false ? 1 : 0, now, row.id);

  syncAlphabeticalProductOrders(db);

  res.json({ success: true, product: pub });
});

router.post('/:id/duplicate', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Product not found.' });

  const orig = JSON.parse(row.draft_data);
  const prodCat = orig.category || row.category || 'spices';
  const newSlug = `${row.slug}-copy-${crypto.randomUUID().slice(0, 4)}`;
  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM products WHERE category = ?').get(prodCat).m;
  const now = new Date().toISOString();

  const copy = {
    ...orig,
    id: newSlug,
    slug: newSlug,
    name: `${orig.name} (Copy)`,
    sortOrder: maxSort + 1,
    seo: {
      ...(orig.seo || {}),
      urlSlug: `products/${prodCat}/${newSlug}`,
      canonicalUrl: `https://vedantainternational.com/products/${prodCat}/${newSlug}`,
    },
  };

  db.prepare(`
    INSERT INTO products (id, slug, category, subcategory, sort_order, is_visible, draft_data, published_data, has_unpublished_changes, created_at, updated_at, published_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?, NULL)
  `).run(newSlug, newSlug, prodCat, copy.subcategory || '', maxSort + 1, copy.isVisible ? 1 : 0, JSON.stringify(copy), now, now);

  syncAlphabeticalProductOrders(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PRODUCT_DUPLICATED',
    targetType: 'product',
    targetId: newSlug,
    details: `Duplicated "${orig.name}" into "${copy.name}"`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ success: true, id: newSlug, product: copy });
});

router.delete('/:id', requireCsrf, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Product not found.' });

  const data = JSON.parse(row.draft_data);
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  syncAlphabeticalProductOrders(db);
  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userId: req.user.id,
    userEmail: req.user.email,
    action: 'PRODUCT_DELETED',
    targetType: 'product',
    targetId: req.params.id,
    details: `Deleted product "${data.name}"`,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true });
});

export default router;
