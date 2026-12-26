import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { config } from '../config.js';
import {
  buildOrganizationSchema,
  buildWebSiteSchema,
  buildLocalBusinessSchema,
  buildProductSchema,
  buildCategoryCollectionSchema,
  buildCatalogueBreadcrumbSchema,
} from './schemaBuilder.js';

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveCatalogAssetUrl(url, assetPrefix = '/') {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('/')) {
    return url;
  }
  if (url.startsWith('uploads/')) {
    return `/${url}`;
  }
  const cleanPrefix = assetPrefix.endsWith('/') ? assetPrefix : `${assetPrefix}/`;
  return `${cleanPrefix}${url.replace(/^\//, '')}`;
}

/**
 * Classify Spices products into Group 0 (Whole Spices) or Group 1 (Spice Powders).
 */
export function getSpiceSortGroup(product) {
  const cat = String(product?.category ?? product?.draft?.category ?? '').trim().toLowerCase();
  if (cat && cat !== 'spices') return 0;
  const sub = String(product?.subcategory ?? product?.draft?.subcategory ?? '').trim().toLowerCase();
  const name = String(product?.name ?? product?.draft?.name ?? '').trim().toLowerCase();
  if (sub.includes('powder') || sub.includes('blend') || sub.includes('masala') || sub.includes('ground')) return 1;
  if (sub.includes('whole') || sub.includes('raw') || sub.includes('seed')) return 0;
  if (/\b(powder|blend|masala|ground|dust)\b/.test(name)) return 1;
  return 0;
}

/**
 * Universal product comparator:
 * 1) Letter-starting products first (A to Z)
 * 2) Number-starting products second (0 to 9, numeric/alphanumeric)
 */
export function compareProductsAlphabetically(a, b) {
  const nameA = String(a?.name ?? a?.draft?.name ?? '').trim();
  const nameB = String(b?.name ?? b?.draft?.name ?? '').trim();
  const isNumA = /^[0-9]/.test(nameA) ? 1 : 0;
  const isNumB = /^[0-9]/.test(nameB) ? 1 : 0;
  if (isNumA !== isNumB) return isNumA - isNumB;
  const baseCmp = nameA.localeCompare(nameB, 'en', { sensitivity: 'base', numeric: true });
  if (baseCmp !== 0) return baseCmp;
  const exactCmp = nameA.localeCompare(nameB, 'en', { numeric: true });
  if (exactCmp !== 0) return exactCmp;
  return String(a?.id || a?.slug || '').localeCompare(String(b?.id || b?.slug || ''), 'en');
}

/**
 * Category-aware comparator: for Spices, puts all Whole Spices A-Z first,
 * followed by Spice Powders A-Z; other categories remain pure A-Z.
 */
export function compareProductsInCategory(a, b, categorySlug) {
  const cat = String(categorySlug || a?.category || b?.category || '').trim().toLowerCase();
  if (cat === 'spices') {
    const ga = getSpiceSortGroup(a);
    const gb = getSpiceSortGroup(b);
    if (ga !== gb) return ga - gb;
  }
  return compareProductsAlphabetically(a, b);
}

/**
 * Keeps stored sort_order and published_sort_order columns synchronized
 * automatically per category (Whole Spices A-Z then Powders A-Z for Spices; A-Z for others).
 */
export function syncAlphabeticalProductOrders(db) {
  const rows = db.prepare('SELECT id, slug, category, subcategory, sort_order, published_sort_order, draft_data, published_data FROM products').all();
  const parseSafe = (str) => {
    if (!str) return null;
    try { return JSON.parse(str); } catch { return null; }
  };

  const draftByCat = new Map();
  const pubByCat = new Map();
  for (const r of rows) {
    const dd = parseSafe(r.draft_data) || {};
    const pd = parseSafe(r.published_data) || dd;
    if (!draftByCat.has(r.category)) draftByCat.set(r.category, []);
    draftByCat.get(r.category).push({ row: r, data: { ...dd, category: dd.category || r.category, subcategory: dd.subcategory ?? r.subcategory, id: r.id } });
    if (!pubByCat.has(r.category)) pubByCat.set(r.category, []);
    pubByCat.get(r.category).push({ row: r, data: { ...pd, category: pd.category || r.category, subcategory: pd.subcategory ?? r.subcategory, id: r.id } });
  }

  const draftPosMap = new Map();
  for (const [cat, list] of draftByCat.entries()) {
    list.sort((a, b) => compareProductsInCategory(a.data, b.data, cat));
    list.forEach((entry, idx) => draftPosMap.set(entry.row.id, idx + 1));
  }

  const pubPosMap = new Map();
  for (const [cat, list] of pubByCat.entries()) {
    list.sort((a, b) => compareProductsInCategory(a.data, b.data, cat));
    list.forEach((entry, idx) => pubPosMap.set(entry.row.id, idx + 1));
  }

  const upd = db.prepare('UPDATE products SET sort_order = ?, published_sort_order = ?, draft_data = ?, published_data = ? WHERE id = ?');
  db.exec('BEGIN');
  try {
    for (const r of rows) {
      const nextSort = draftPosMap.get(r.id) || 1;
      const nextPubSort = pubPosMap.get(r.id) || nextSort;
      const dd = parseSafe(r.draft_data);
      const pd = parseSafe(r.published_data);
      const ddChanged = dd && dd.sortOrder !== nextSort;
      const pdChanged = pd && pd.sortOrder !== nextPubSort;
      if (r.sort_order !== nextSort || r.published_sort_order !== nextPubSort || ddChanged || pdChanged) {
        if (dd) dd.sortOrder = nextSort;
        if (pd) pd.sortOrder = nextPubSort;
        upd.run(nextSort, nextPubSort, dd ? JSON.stringify(dd) : r.draft_data, pd ? JSON.stringify(pd) : r.published_data, r.id);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function normalizeCategoryRecord(row) {
  let draft = {};
  let published = {};
  let seoJson = {};
  try {
    draft = row.draft_data && row.draft_data !== '{}' ? JSON.parse(row.draft_data) : {};
  } catch {
    draft = {};
  }
  try {
    published = row.published_data && row.published_data !== '{}' ? JSON.parse(row.published_data) : {};
  } catch {
    published = {};
  }
  try {
    seoJson = row.seo_json && row.seo_json !== '{}' ? JSON.parse(row.seo_json) : {};
  } catch {
    seoJson = {};
  }

  return (mode = 'published') => {
    const src = mode === 'published' && Object.keys(published).length > 0 ? published : draft;
    return {
      id: row.id,
      slug: src.slug || row.slug,
      name: src.name || row.name,
      description: src.description ?? row.description ?? '',
      intro: src.intro ?? row.intro ?? row.description ?? '',
      image: src.image ?? row.image ?? 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
      bannerImage: src.bannerImage ?? row.banner_image ?? src.image ?? row.image ?? 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
      imageAlt: src.imageAlt ?? row.image_alt ?? `${row.name} — Vedanta International Export Category`,
      sortOrder: row.sort_order,
      isVisible: src.isVisible !== undefined ? Boolean(src.isVisible) : Boolean(row.is_visible),
      isPublished: Boolean(row.is_published),
      seo: {
        seoTitle: `${src.name || row.name} Exporter from India | Vedanta International`,
        metaDescription: src.description || row.description || '',
        urlSlug: `products/${row.slug}`,
        h1Heading: src.name || row.name,
        canonicalUrl: `https://vedantainternational.com/products/${row.slug}`,
        robotsIndex: 'index',
        robotsFollow: 'follow',
        ...seoJson,
        ...(src.seo || {}),
      },
    };
  };
}

export function getPublishedCategoriesWithCounts(db, mode = 'published') {
  const catRows = db.prepare('SELECT * FROM product_categories ORDER BY sort_order ASC').all();
  const prodRows = db.prepare('SELECT * FROM products').all();

  const parsedProducts = prodRows
    .filter((r) => mode === 'draft' || Boolean(r.published_data))
    .map((r) => {
      const data = JSON.parse(mode === 'published' && r.published_data ? r.published_data : r.draft_data);
      return { ...data, id: data.id || r.id, slug: data.slug || r.slug, category: r.category };
    })
    .filter((p) => p.isVisible !== false)
    .sort(compareProductsAlphabetically);

  const categories = catRows
    .map((r) => normalizeCategoryRecord(r)(mode))
    .filter((c) => c.isVisible && (mode === 'draft' || c.isPublished));

  return categories.map((c) => {
    const items = parsedProducts
      .filter((p) => p.category === c.slug)
      .sort((a, b) => compareProductsInCategory(a, b, c.slug))
      .map((p, idx) => ({ ...p, sortOrder: idx + 1 }));
    return { ...c, productCount: items.length, products: items };
  });
}

export function getCatalogDisplaySettingsFromDb(db, mode = 'published') {
  const defaults = { categoryInitialLimits: { spices: 6, pulses: 3, rice: 3 }, defaultNewCategoryLimit: 3 };
  try {
    const row = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'catalog_display_settings'").get();
    const raw = row ? (mode === 'published' ? row.published_value : row.draft_value) : '';
    const parsed = raw ? JSON.parse(raw) : {};
    const defLim = Math.max(0, parseInt(String(parsed.defaultNewCategoryLimit ?? 3), 10) || 0);
    return {
      categoryInitialLimits: { ...defaults.categoryInitialLimits, ...(parsed.categoryInitialLimits || {}) },
      defaultNewCategoryLimit: defLim,
    };
  } catch {
    return defaults;
  }
}

export const CATALOGUE_CSS = `
  <style id="vedanta-catalogue-system-css">
    :root {
      --vi-cat-bg: #DDF3FF;
      --vi-cat-surface: #FFFFFF;
      --vi-cat-primary: #078BC7;
      --vi-cat-heading: #0B3765;
      --vi-cat-accent: #65C9F2;
      --vi-cat-body: #315777;
    }

    /* Main Products Page Category Showcase */
    .vi-cat-showcase-section {
      background: linear-gradient(180deg, var(--vi-cat-bg) 0%, #EFF9FF 100%);
      padding: 72px 0 84px;
    }
    .vi-cat-section-head {
      text-align: center;
      max-width: 720px;
      margin: 0 auto 48px;
    }
    .vi-cat-pill {
      display: inline-block;
      background: var(--vi-cat-surface);
      color: var(--vi-cat-primary);
      border: 1px solid var(--vi-cat-accent);
      border-radius: 999px;
      padding: 6px 16px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      margin-bottom: 14px;
    }
    .vi-cat-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: clamp(28px, 3.2vw, 38px);
      font-weight: 700;
      color: var(--vi-cat-heading);
      margin-bottom: 12px;
    }
    .vi-cat-subtitle {
      font-size: 16px;
      color: var(--vi-cat-body);
      line-height: 1.65;
      margin: 0;
    }
    .vi-categories-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 30px;
    }
    @media (max-width: 1024px) {
      .vi-categories-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 24px;
      }
    }
    @media (max-width: 640px) {
      .vi-categories-grid {
        grid-template-columns: 1fr;
        gap: 20px;
      }
    }
    .vi-category-card {
      background: var(--vi-cat-surface);
      border: 1.5px solid var(--vi-cat-accent);
      border-radius: 18px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: 0 10px 30px rgba(11, 55, 101, 0.08);
      transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.32s ease, border-color 0.25s ease;
    }
    .vi-category-card:hover {
      transform: translateY(-8px);
      box-shadow: 0 22px 44px rgba(11, 55, 101, 0.15);
      border-color: var(--vi-cat-primary);
    }
    .vi-category-media {
      position: relative;
      aspect-ratio: 16 / 10;
      overflow: hidden;
      background: #0B3765;
    }
    .vi-category-media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .vi-category-card:hover .vi-category-media img {
      transform: scale(1.07);
    }
    .vi-category-media-overlay {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(11, 55, 101, 0.05) 30%, rgba(11, 55, 101, 0.62) 100%);
      pointer-events: none;
    }
    .vi-category-count-badge {
      position: absolute;
      bottom: 14px;
      left: 16px;
      background: rgba(255, 255, 255, 0.96);
      color: var(--vi-cat-heading);
      border: 1px solid var(--vi-cat-accent);
      border-radius: 999px;
      padding: 5px 14px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.3px;
      box-shadow: 0 4px 12px rgba(11, 55, 101, 0.14);
    }
    .vi-category-body {
      padding: 28px 26px 26px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .vi-category-name {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: 24px;
      font-weight: 700;
      color: var(--vi-cat-heading);
      margin-bottom: 10px;
      line-height: 1.25;
    }
    .vi-category-desc {
      font-size: 14.5px;
      line-height: 1.65;
      color: var(--vi-cat-body);
      margin-bottom: 24px;
      flex: 1;
    }
    .vi-category-cta {
      display: inline-flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 13px 18px;
      border-radius: 12px;
      background: var(--vi-cat-primary);
      color: #FFFFFF;
      font-weight: 600;
      font-size: 14.5px;
      transition: background-color 0.22s ease, transform 0.22s ease;
    }
    .vi-category-cta:hover {
      background: var(--vi-cat-heading);
      color: #FFFFFF;
    }
    .vi-category-cta svg {
      transition: transform 0.25s ease;
    }
    .vi-category-card:hover .vi-category-cta svg {
      transform: translateX(4px);
    }

    /* Dedicated Category Hero */
    .vi-cat-hero {
      position: relative;
      background-color: var(--vi-cat-heading);
      background-size: cover;
      background-position: center;
      padding: 84px 0 72px;
      color: #FFFFFF;
      overflow: hidden;
    }
    .vi-cat-hero-overlay {
      position: absolute;
      inset: 0;
      background: linear-gradient(105deg, rgba(11, 55, 101, 0.92) 0%, rgba(11, 55, 101, 0.78) 55%, rgba(7, 139, 199, 0.60) 100%);
    }
    .vi-cat-hero-inner {
      position: relative;
      z-index: 2;
      max-width: 780px;
    }
    .vi-breadcrumb {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 13.5px;
      font-weight: 500;
      color: rgba(255, 255, 255, 0.85);
      margin-bottom: 18px;
    }
    .vi-breadcrumb a {
      color: var(--vi-cat-accent);
      text-decoration: none;
    }
    .vi-breadcrumb a:hover {
      text-decoration: underline;
      color: #FFFFFF;
    }
    .vi-breadcrumb-sep {
      opacity: 0.65;
    }
    .vi-cat-hero-tag {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(101, 201, 242, 0.18);
      border: 1px solid rgba(101, 201, 242, 0.45);
      color: #DDF3FF;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      margin-bottom: 16px;
    }
    .vi-cat-hero-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: clamp(32px, 4.4vw, 48px);
      font-weight: 700;
      color: #FFFFFF;
      margin-bottom: 16px;
      line-height: 1.18;
    }
    .vi-cat-hero-intro {
      font-size: 16.5px;
      line-height: 1.7;
      color: rgba(255, 255, 255, 0.92);
      margin-bottom: 26px;
    }
    .vi-cat-hero-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
    }

    /* Category Catalogue Toolbar & Grid */
    .vi-cat-catalog-band {
      background: var(--vi-cat-bg);
      padding: 56px 0 80px;
      min-height: 480px;
    }
    .vi-cat-toolbar {
      background: var(--vi-cat-surface);
      border: 1.5px solid var(--vi-cat-accent);
      border-radius: 16px;
      padding: 18px 22px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 32px;
      box-shadow: 0 6px 20px rgba(11, 55, 101, 0.05);
    }
    .vi-cat-toolbar-left {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .vi-back-cats-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 14px;
      border-radius: 10px;
      background: var(--vi-cat-bg);
      color: var(--vi-cat-heading);
      font-size: 13px;
      font-weight: 600;
      border: 1px solid var(--vi-cat-accent);
      transition: all 0.2s ease;
    }
    .vi-back-cats-btn:hover {
      background: var(--vi-cat-heading);
      color: #FFFFFF;
      border-color: var(--vi-cat-heading);
    }
    .vi-subcat-pill {
      padding: 8px 14px;
      border-radius: 10px;
      border: 1px solid #C8E0F0;
      background: #FFFFFF;
      color: var(--vi-cat-body);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .vi-subcat-pill:hover {
      border-color: var(--vi-cat-primary);
      color: var(--vi-cat-heading);
    }
    .vi-subcat-pill.active {
      background: var(--vi-cat-primary);
      border-color: var(--vi-cat-primary);
      color: #FFFFFF;
    }
    .vi-cat-toolbar-right {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
    .vi-cat-search-box {
      position: relative;
      min-width: 220px;
    }
    .vi-cat-search-box svg {
      position: absolute;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      width: 16px;
      height: 16px;
      stroke: var(--vi-cat-primary);
      pointer-events: none;
    }
    .vi-cat-search-box input {
      width: 100%;
      padding: 9px 14px 9px 36px;
      border: 1.5px solid #C8E0F0;
      border-radius: 10px;
      font-size: 13.5px;
      color: var(--vi-cat-heading);
      background: #FFFFFF;
    }
    .vi-cat-search-box input:focus {
      outline: none;
      border-color: var(--vi-cat-primary);
    }
    .vi-cat-sort-select {
      padding: 9px 14px;
      border: 1.5px solid #C8E0F0;
      border-radius: 10px;
      font-size: 13.5px;
      color: var(--vi-cat-heading);
      background: #FFFFFF;
      font-weight: 500;
      cursor: pointer;
    }

    /* Corporate Horizontal Category Navigation Bar (No Sidebar, No Category Images, No Pagination) */
    .vi-horiz-cat-bar-wrap {
      background: var(--vi-cat-surface);
      border: 1.5px solid #C8E0F0;
      border-radius: 16px;
      padding: 14px 18px;
      margin-bottom: 24px;
      scroll-margin-top: 92px;
      box-shadow: 0 6px 20px rgba(11, 55, 101, 0.05);
    }
    .vi-horiz-cat-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .vi-horiz-cat-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 10px 18px;
      border-radius: 10px;
      border: 1.5px solid #65C9F2;
      background: #FFFFFF;
      color: #0B3765;
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.15s ease, box-shadow 0.2s ease;
    }
    .vi-horiz-cat-btn:hover {
      background: #EFF9FF;
      border-color: #078BC7;
      color: #0B3765;
      transform: translateY(-1px);
    }
    .vi-horiz-cat-btn.active {
      background: #078BC7;
      border-color: #078BC7;
      color: #FFFFFF;
      box-shadow: 0 6px 16px rgba(7, 139, 199, 0.24);
    }
    .vi-horiz-cat-count {
      font-weight: 700;
      opacity: 0.9;
    }
    .vi-cat-list-header-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      margin-bottom: 22px;
      padding: 16px 20px;
      background: var(--vi-cat-surface);
      border: 1.5px solid #C8E0F0;
      border-radius: 16px;
      box-shadow: 0 4px 16px rgba(11, 55, 101, 0.04);
    }
    .vi-cat-panel-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: 21px;
      font-weight: 700;
      color: var(--vi-cat-heading);
      margin: 0;
    }
    .vi-cat-panel-sub {
      font-size: 13.5px;
      color: var(--vi-cat-body);
      margin: 3px 0 0;
    }
    .vi-view-all-bar {
      margin-top: 34px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      text-align: center;
    }
    .vi-view-all-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 13px 28px;
      border-radius: 12px;
      background: var(--vi-cat-primary);
      color: #FFFFFF;
      border: 1.5px solid var(--vi-cat-primary);
      font-family: inherit;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 10px 24px rgba(7, 139, 199, 0.24);
      transition: background-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
    }
    .vi-view-all-btn:hover {
      background: var(--vi-cat-heading);
      border-color: var(--vi-cat-heading);
      transform: translateY(-2px);
    }
    .vi-view-all-btn.is-secondary {
      background: #FFFFFF;
      color: var(--vi-cat-heading);
      border-color: #C8E0F0;
      box-shadow: 0 4px 12px rgba(11, 55, 101, 0.06);
    }
    .vi-view-all-btn.is-secondary:hover {
      background: #EFF9FF;
      border-color: var(--vi-cat-primary);
    }
    .vi-view-all-hint {
      font-size: 13px;
      color: var(--vi-cat-body);
      margin: 0;
    }
    @media (max-width: 900px) {
      .vi-horiz-cat-bar-wrap {
        padding: 10px 12px;
      }
      .vi-horiz-cat-bar {
        flex-wrap: nowrap;
        overflow-x: auto;
        -webkit-overflow-scrolling: touch;
        padding-bottom: 4px;
        scrollbar-width: thin;
      }
      .vi-horiz-cat-btn {
        padding: 9px 14px;
        font-size: 13px;
      }
    }
    .vi-cat-products-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 26px;
    }
    @media (max-width: 1024px) {
      .vi-cat-products-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 640px) {
      .vi-cat-products-grid {
        grid-template-columns: 1fr;
      }
    }
    .vi-cat-grouped-container {
      display: block;
    }
    .vi-spice-group-wrap + .vi-spice-group-wrap {
      margin-top: 44px;
      padding-top: 34px;
      border-top: 1.5px solid #C8E0F0;
    }
    .vi-spice-group-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 22px;
    }
    .vi-spice-group-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: 22px;
      font-weight: 700;
      color: var(--vi-cat-heading);
      margin: 0;
    }
    .vi-spice-group-count {
      display: inline-block;
      background: var(--vi-cat-surface);
      color: var(--vi-cat-primary);
      border: 1px solid var(--vi-cat-accent);
      border-radius: 999px;
      padding: 4px 13px;
      font-size: 12px;
      font-weight: 700;
    }
    .vi-prod-card {
      background: var(--vi-cat-surface);
      border: 1.5px solid #C8E0F0;
      border-radius: 16px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: 0 6px 22px rgba(11, 55, 101, 0.06);
      transition: transform 0.28s ease, box-shadow 0.28s ease, border-color 0.25s ease;
    }
    .vi-prod-card:hover {
      transform: translateY(-6px);
      box-shadow: 0 16px 34px rgba(11, 55, 101, 0.12);
      border-color: var(--vi-cat-primary);
    }
    .vi-prod-thumb {
      position: relative;
      aspect-ratio: 4 / 3;
      overflow: hidden;
      background: #EFF9FF;
    }
    .vi-prod-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.45s ease;
    }
    .vi-prod-card:hover .vi-prod-thumb img {
      transform: scale(1.06);
    }
    .vi-prod-badge {
      position: absolute;
      top: 12px;
      left: 12px;
      background: rgba(255, 255, 255, 0.95);
      color: var(--vi-cat-heading);
      border: 1px solid var(--vi-cat-accent);
      font-size: 11px;
      font-weight: 700;
      padding: 4px 11px;
      border-radius: 999px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .vi-prod-body {
      padding: 22px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .vi-prod-name {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: 19px;
      font-weight: 700;
      color: var(--vi-cat-heading);
      margin-bottom: 8px;
      line-height: 1.3;
    }
    .vi-prod-name a:hover {
      color: var(--vi-cat-primary);
    }
    .vi-prod-desc {
      font-size: 13.5px;
      line-height: 1.6;
      color: var(--vi-cat-body);
      margin-bottom: 16px;
      flex: 1;
    }
    .vi-prod-meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-bottom: 18px;
      padding-bottom: 14px;
      border-bottom: 1px solid #E2F1FA;
    }
    .vi-prod-chip {
      font-size: 11.5px;
      font-weight: 600;
      color: var(--vi-cat-heading);
      background: var(--vi-cat-bg);
      padding: 4px 10px;
      border-radius: 6px;
    }
    .vi-prod-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .vi-btn-outline {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1.5px solid var(--vi-cat-primary);
      background: #FFFFFF;
      color: var(--vi-cat-primary);
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .vi-btn-outline:hover {
      background: var(--vi-cat-bg);
      color: var(--vi-cat-heading);
    }
    .vi-btn-solid {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1.5px solid var(--vi-cat-primary);
      background: var(--vi-cat-primary);
      color: #FFFFFF;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;
    }
    .vi-btn-solid:hover {
      background: var(--vi-cat-heading);
      border-color: var(--vi-cat-heading);
      color: #FFFFFF;
    }

    /* Product Detail Page */
    .vi-pd-crumb-bar {
      background: var(--vi-cat-heading);
      padding: 16px 0;
      border-bottom: 1px solid rgba(101, 201, 242, 0.25);
    }
    .vi-pd-crumb-bar .vi-breadcrumb {
      margin-bottom: 0;
    }
    .vi-pd-main-band {
      background: var(--vi-cat-bg);
      padding: 48px 0 72px;
    }
    .vi-pd-showcase-card {
      background: var(--vi-cat-surface);
      border: 1.5px solid var(--vi-cat-accent);
      border-radius: 20px;
      padding: 36px;
      box-shadow: 0 12px 34px rgba(11, 55, 101, 0.08);
      display: grid;
      grid-template-columns: 1.05fr 1fr;
      gap: 40px;
      margin-bottom: 36px;
    }
    @media (max-width: 960px) {
      .vi-pd-showcase-card {
        grid-template-columns: 1fr;
        padding: 24px;
        gap: 28px;
      }
    }
    .vi-pd-gallery-main {
      aspect-ratio: 4 / 3;
      border-radius: 14px;
      overflow: hidden;
      border: 1.5px solid #C8E0F0;
      background: #EFF9FF;
    }
    .vi-pd-gallery-main img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .vi-pd-thumbs {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;
    }
    .vi-pd-thumb-btn {
      width: 76px;
      height: 58px;
      border-radius: 8px;
      overflow: hidden;
      border: 2px solid #C8E0F0;
      padding: 0;
      cursor: pointer;
      background: #FFFFFF;
    }
    .vi-pd-thumb-btn.active {
      border-color: var(--vi-cat-primary);
    }
    .vi-pd-thumb-btn img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .vi-pd-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 14px;
    }
    .vi-pd-badge {
      padding: 5px 13px;
      border-radius: 999px;
      background: var(--vi-cat-bg);
      color: var(--vi-cat-heading);
      border: 1px solid var(--vi-cat-accent);
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .vi-pd-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: clamp(26px, 3vw, 36px);
      font-weight: 700;
      color: var(--vi-cat-heading);
      margin-bottom: 14px;
      line-height: 1.2;
    }
    .vi-pd-desc {
      font-size: 15.5px;
      line-height: 1.72;
      color: var(--vi-cat-body);
      margin-bottom: 22px;
    }
    .vi-pd-cta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 26px;
    }
    .vi-pd-quote-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 14px 28px;
      border-radius: 12px;
      background: var(--vi-cat-primary);
      color: #FFFFFF;
      font-size: 15px;
      font-weight: 700;
      border: none;
      cursor: pointer;
      transition: background-color 0.2s ease;
    }
    .vi-pd-quote-btn:hover {
      background: var(--vi-cat-heading);
      color: #FFFFFF;
    }
    .vi-pd-specs-card, .vi-pd-inquiry-card {
      background: var(--vi-cat-surface);
      border: 1.5px solid var(--vi-cat-accent);
      border-radius: 20px;
      padding: 34px;
      box-shadow: 0 8px 28px rgba(11, 55, 101, 0.06);
      margin-bottom: 36px;
    }
    @media (max-width: 640px) {
      .vi-pd-specs-card, .vi-pd-inquiry-card {
        padding: 22px;
      }
    }
    .vi-pd-section-heading {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: 22px;
      font-weight: 700;
      color: var(--vi-cat-heading);
      margin-bottom: 18px;
    }
    .vi-specs-table {
      width: 100%;
      border-collapse: collapse;
    }
    .vi-specs-table th, .vi-specs-table td {
      padding: 13px 16px;
      text-align: left;
      border-bottom: 1px solid #E2F1FA;
      font-size: 14.5px;
    }
    .vi-specs-table th {
      width: 34%;
      color: var(--vi-cat-heading);
      font-weight: 600;
      background: #F4FAFF;
    }
    .vi-specs-table td {
      color: var(--vi-cat-body);
    }
    .vi-inquiry-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }
    @media (max-width: 640px) {
      .vi-inquiry-grid {
        grid-template-columns: 1fr;
      }
    }
    .vi-field-label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      color: var(--vi-cat-heading);
      margin-bottom: 6px;
    }
    .vi-field-input {
      width: 100%;
      padding: 11px 14px;
      border: 1.5px solid #C8E0F0;
      border-radius: 10px;
      font-size: 14px;
      color: var(--vi-cat-heading);
      background: #FFFFFF;
    }
    .vi-field-input:focus {
      outline: none;
      border-color: var(--vi-cat-primary);
    }
    .vi-field-input[readonly] {
      background: #EFF9FF;
      font-weight: 600;
    }
    .vi-form-status {
      display: none;
      padding: 13px 16px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 500;
      margin-bottom: 18px;
    }
    .vi-form-status.success {
      display: block;
      background: #ECFDF5;
      color: #065F46;
      border: 1px solid #6EE7B7;
    }
    .vi-form-status.error {
      display: block;
      background: #FEF2F2;
      color: #991B1B;
      border: 1px solid #FCA5A5;
    }
    .vi-pd-nav-bar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 36px;
    }
  </style>
`;

function renderQuoteModalHtml() {
  return `
    <div id="viQuoteModal" class="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="viQuoteModalTitle">
      <div class="modal-content" style="max-width: 640px; padding: 30px; border: 1.5px solid var(--vi-cat-accent);">
        <button type="button" class="modal-close-btn" id="viQuoteModalClose" aria-label="Close Quote Form">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
        <div style="margin-bottom: 18px;">
          <span class="vi-cat-pill" style="margin-bottom: 8px;">Export Quotation Desk</span>
          <h3 id="viQuoteModalTitle" style="font-size: 22px; color: var(--vi-cat-heading); margin-bottom: 6px;">Request an Export Quote</h3>
          <p style="font-size: 13.5px; color: var(--vi-cat-body); margin: 0;">Complete the form below and our international trade team will respond with pricing and vessel schedules.</p>
        </div>
        <div id="viModalAlert" class="vi-form-status"></div>
        <form id="viModalQuoteForm">
          <input type="hidden" name="productId" id="viModalProductId" value="">
          <input type="hidden" name="categorySlug" id="viModalCategorySlug" value="">
          <div class="vi-inquiry-grid">
            <div>
              <label class="vi-field-label" for="viModalProductName">Selected Product *</label>
              <input type="text" id="viModalProductName" name="productName" class="vi-field-input" readonly required>
            </div>
            <div>
              <label class="vi-field-label" for="viModalCategoryName">Category *</label>
              <input type="text" id="viModalCategoryName" name="categoryName" class="vi-field-input" readonly required>
            </div>
            <div>
              <label class="vi-field-label" for="viModalFullName">Full Name *</label>
              <input type="text" id="viModalFullName" name="fullName" class="vi-field-input" placeholder="Your full name" required>
            </div>
            <div>
              <label class="vi-field-label" for="viModalEmail">Business Email *</label>
              <input type="email" id="viModalEmail" name="email" class="vi-field-input" placeholder="buyer@company.com" required>
            </div>
            <div>
              <label class="vi-field-label" for="viModalCompany">Company Name *</label>
              <input type="text" id="viModalCompany" name="companyName" class="vi-field-input" placeholder="Company / Importer Name" required>
            </div>
            <div>
              <label class="vi-field-label" for="viModalCountry">Destination Country / Port *</label>
              <input type="text" id="viModalCountry" name="country" class="vi-field-input" placeholder="e.g. UAE (Jebel Ali)" required>
            </div>
            <div>
              <label class="vi-field-label" for="viModalQuantity">Estimated Quantity</label>
              <input type="text" id="viModalQuantity" name="quantity" class="vi-field-input" placeholder="e.g. 1 x 20ft FCL">
            </div>
            <div>
              <label class="vi-field-label" for="viModalIncoterm">Preferred Incoterm</label>
              <select id="viModalIncoterm" name="incoterm" class="vi-field-input">
                <option value="FOB">FOB (Indian Port)</option>
                <option value="CIF">CIF (Cost, Insurance & Freight)</option>
                <option value="CFR">CFR (Cost & Freight)</option>
                <option value="EXW">EXW (Ex Works)</option>
              </select>
            </div>
          </div>
          <div style="margin-top: 14px;">
            <label class="vi-field-label" for="viModalMessage">Specifications &amp; Shipping Notes *</label>
            <textarea id="viModalMessage" name="message" rows="3" class="vi-field-input" placeholder="Required grade, packaging size (25kg / 50kg / BoPP), and delivery schedule..." required></textarea>
          </div>
          <button type="submit" class="vi-pd-quote-btn" style="width: 100%; margin-top: 18px;">Submit Export Inquiry</button>
        </form>
      </div>
    </div>
    <script>
      (function() {
        const modal = document.getElementById('viQuoteModal');
        const closeBtn = document.getElementById('viQuoteModalClose');
        const form = document.getElementById('viModalQuoteForm');
        const alertBox = document.getElementById('viModalAlert');

        window.openExportQuoteModal = function(productId, productName, categorySlug, categoryName) {
          document.getElementById('viModalProductId').value = productId || '';
          document.getElementById('viModalCategorySlug').value = categorySlug || '';
          document.getElementById('viModalProductName').value = productName || '';
          document.getElementById('viModalCategoryName').value = categoryName || categorySlug || '';
          if (alertBox) { alertBox.className = 'vi-form-status'; alertBox.textContent = ''; }
          modal.classList.add('active');
          document.body.style.overflow = 'hidden';
        };

        function closeQuoteModal() {
          modal.classList.remove('active');
          document.body.style.overflow = '';
        }

        if (closeBtn) closeBtn.addEventListener('click', closeQuoteModal);
        if (modal) modal.addEventListener('click', function(e) { if (e.target === modal) closeQuoteModal(); });
        document.addEventListener('keydown', function(e) { if (e.key === 'Escape' && modal.classList.contains('active')) closeQuoteModal(); });

        if (form) {
          form.addEventListener('submit', async function(e) {
            e.preventDefault();
            const btn = form.querySelector('button[type="submit"]');
            const origText = btn.textContent;
            btn.disabled = true;
            btn.textContent = 'Submitting Inquiry...';
            try {
              const payload = Object.fromEntries(new FormData(form).entries());
              payload.sourceUrl = window.location.pathname;
              const resp = await fetch('/api/inquiries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              });
              const data = await resp.json();
              if (!resp.ok) {
                alertBox.className = 'vi-form-status error';
                alertBox.textContent = data.error || 'Could not submit inquiry.';
              } else {
                alertBox.className = 'vi-form-status success';
                alertBox.textContent = data.message;
                if (typeof window.__viTrackConversion === 'function') {
                  window.__viTrackConversion('generate_lead', data.referenceId || '', {
                    form_type: 'catalogue-modal-inquiry',
                    product_name: payload.productName || '',
                    country: payload.country || '',
                  });
                }
                form.reset();
                document.getElementById('viModalProductName').value = payload.productName;
                document.getElementById('viModalCategoryName').value = payload.categoryName;
              }
            } catch (err) {
              alertBox.className = 'vi-form-status error';
              alertBox.textContent = 'Network error sending inquiry. Please try again.';
            } finally {
              btn.disabled = false;
              btn.textContent = origText;
            }
          });
        }
      })();
    </script>
  `;
}

function buildProductCardPayload(p, { categorySlug, categoryName, assetPrefix, isAdminPreview, mode = 'published' }) {
  const prodHref = isAdminPreview
    ? `/api/preview/product/${encodeURIComponent(p.slug || p.id)}?mode=${mode === 'draft' ? 'draft' : 'published'}`
    : `/products/${encodeURIComponent(categorySlug)}/${encodeURIComponent(p.slug || p.id)}`;
  return {
    id: p.id,
    slug: p.slug || p.id,
    name: p.name,
    category: categorySlug,
    categoryName,
    subcategory: (p.subcategory || '').trim(),
    image: resolveCatalogAssetUrl(p.image, assetPrefix),
    imageAlt: p.imageAlt || `${p.name} — ${categoryName} Export Product by Vedanta International`,
    shortDesc: p.shortDesc || '',
    origin: p.origin || '',
    varieties: p.varieties || '',
    purity: p.purity || '',
    packaging: p.packaging || '',
    hsCode: p.hsCode || '',
    href: prodHref,
  };
}

function renderCatalogProductCardHtml(item, filterAttr = 'subcat', opts = {}) {
  const badgeLabel = item.subcategory ? item.subcategory.replace(/-/g, ' ') : item.categoryName;
  const chips = [
    item.origin ? `Origin: ${item.origin.split(',')[0]}` : '',
    item.varieties || item.purity ? (item.varieties || item.purity.split('/')[0]).trim() : '',
    item.hsCode ? `HS: ${item.hsCode}` : '',
  ].filter(Boolean);
  const filterVal = filterAttr === 'category' ? item.category : item.subcategory;

  return `
    <article class="vi-prod-card" data-filter-val="${escapeHtml(String(filterVal || '').toLowerCase())}">
      <a href="${escapeHtml(item.href)}" class="vi-prod-thumb">
        <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.imageAlt)}" loading="lazy" width="400" height="260">
        <span class="vi-prod-badge">${escapeHtml(badgeLabel)}</span>
      </a>
      <div class="vi-prod-body">
        <h3 class="vi-prod-name"><a href="${escapeHtml(item.href)}">${escapeHtml(item.name)}</a></h3>
        <p class="vi-prod-desc">${escapeHtml(item.shortDesc)}</p>
        ${chips.length > 0 ? `<div class="vi-prod-meta-row">${chips.map((c) => `<span class="vi-prod-chip">${escapeHtml(c)}</span>`).join('')}</div>` : ''}
        <div class="vi-prod-actions">
          <a href="${escapeHtml(item.href)}" class="vi-btn-outline">View Details</a>
          ${opts.directContactLink
        ? `<a href="/contact.html?product=${encodeURIComponent(item.name || '')}#business-inquiry-form" class="vi-btn-solid" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">Send Inquiry</a>`
        : `<button type="button" class="vi-btn-solid" onclick="openExportQuoteModal('${escapeHtml(item.id)}', '${escapeHtml(item.name)}', '${escapeHtml(item.category)}', '${escapeHtml(item.categoryName)}')">Send Inquiry</button>`}
        </div>
      </div>
    </article>
  `;
}

function renderSpicesGroupedCardsHtml(cardPayloads, filterAttr = 'subcat') {
  const whole = cardPayloads.filter((p) => getSpiceSortGroup(p) === 0).sort(compareProductsAlphabetically);
  const powders = cardPayloads.filter((p) => getSpiceSortGroup(p) === 1).sort(compareProductsAlphabetically);
  const groups = [
    { key: 'whole', title: 'Whole Spices', items: whole },
    { key: 'powder', title: 'Spice Powders', items: powders },
  ].filter((g) => g.items.length > 0);

  return groups
    .map(
      (g) => `
        <div class="vi-spice-group-wrap" data-spice-group="${g.key}">
          <div class="vi-spice-group-head">
            <h3 class="vi-spice-group-title">${g.title}</h3>
            <span class="vi-spice-group-count">${g.items.length} ${g.items.length === 1 ? 'Product' : 'Products'} (A &ndash; Z)</span>
          </div>
          <div class="vi-cat-products-grid">
            ${g.items.map((item) => renderCatalogProductCardHtml(item, filterAttr)).join('')}
          </div>
        </div>
      `
    )
    .join('');
}

function buildInteractiveProductsGridScript({
  items,
  gridId,
  emptyId,
  searchId,
  sortId,
  resetBtnId,
  pillSelector,
  filterField,
  defaultSort = 'az',
  categorySlug = '',
}) {
  return `
    <script>
      (function() {
        const ITEMS = ${JSON.stringify(items)};
        const FIXED_CAT = ${JSON.stringify(String(categorySlug || '').toLowerCase())};
        const grid = document.getElementById('${gridId}');
        const emptyEl = document.getElementById('${emptyId}');
        const searchEl = document.getElementById('${searchId}');
        const sortEl = ${sortId ? `document.getElementById('${sortId}')` : 'null'};
        const pills = document.querySelectorAll('${pillSelector}');
        let activeFilter = 'all';
        let query = '';
        let sortMode = '${defaultSort}';

        function esc(s) {
          return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
        }

        function spiceGroup(p) {
          const cat = String(p.category || '').toLowerCase();
          if (cat && cat !== 'spices') return 0;
          const sub = String(p.subcategory || '').toLowerCase();
          const name = String(p.name || '').toLowerCase();
          if (sub.includes('powder') || sub.includes('blend') || sub.includes('masala') || sub.includes('ground')) return 1;
          if (sub.includes('whole') || sub.includes('raw') || sub.includes('seed')) return 0;
          if (/\\b(powder|blend|masala|ground|dust)\\b/.test(name)) return 1;
          return 0;
        }

        const cmpAZ = ${compareProductsAlphabetically.toString()};

        function cardHtml(p) {
          const badge = p.subcategory ? p.subcategory.replace(/-/g, ' ') : p.categoryName;
          const chips = [
            p.origin ? 'Origin: ' + p.origin.split(',')[0] : '',
            (p.varieties || p.purity) ? (p.varieties || p.purity.split('/')[0]).trim() : '',
            p.hsCode ? 'HS: ' + p.hsCode : ''
          ].filter(Boolean);
          return '<article class="vi-prod-card">' +
            '<a href="' + esc(p.href) + '" class="vi-prod-thumb">' +
              '<img src="' + esc(p.image) + '" alt="' + esc(p.imageAlt) + '" loading="lazy" width="400" height="260">' +
              '<span class="vi-prod-badge">' + esc(badge) + '</span>' +
            '</a>' +
            '<div class="vi-prod-body">' +
              '<h3 class="vi-prod-name"><a href="' + esc(p.href) + '">' + esc(p.name) + '</a></h3>' +
              '<p class="vi-prod-desc">' + esc(p.shortDesc) + '</p>' +
              (chips.length ? '<div class="vi-prod-meta-row">' + chips.map(function(c){ return '<span class="vi-prod-chip">' + esc(c) + '</span>'; }).join('') + '</div>' : '') +
              '<div class="vi-prod-actions">' +
                '<a href="' + esc(p.href) + '" class="vi-btn-outline">View Details</a>' +
                '<button type="button" class="vi-btn-solid" onclick="openExportQuoteModal(\\'' + esc(p.id) + '\\', \\'' + esc(p.name) + '\\', \\'' + esc(p.category) + '\\', \\'' + esc(p.categoryName) + '\\')">Send Inquiry</button>' +
              '</div>' +
            '</div>' +
          '</article>';
        }

        function render() {
          if (!grid) return;
          const list = ITEMS.filter(function(p) {
            const val = String(p['${filterField}'] || '').toLowerCase();
            const okF = activeFilter === 'all' || val === activeFilter;
            const hay = (p.name + ' ' + p.shortDesc + ' ' + p.origin + ' ' + p.varieties + ' ' + p.categoryName).toLowerCase();
            const okQ = !query || hay.includes(query);
            return okF && okQ;
          });

          if (list.length === 0) {
            grid.className = 'vi-cat-products-grid';
            grid.innerHTML = '';
            if (emptyEl) emptyEl.style.display = 'block';
            return;
          }
          if (emptyEl) emptyEl.style.display = 'none';

          const isSpicesGrouped = FIXED_CAT === 'spices' || activeFilter === 'spices';
          const sortFn = sortMode === 'za' ? function(a, b) { return cmpAZ(b, a); } : cmpAZ;

          if (isSpicesGrouped) {
            grid.className = 'vi-cat-grouped-container';
            const whole = list.filter(function(p) { return spiceGroup(p) === 0; }).sort(sortFn);
            const powders = list.filter(function(p) { return spiceGroup(p) === 1; }).sort(sortFn);
            const dirLabel = sortMode === 'za' ? 'Z &ndash; A' : 'A &ndash; Z';
            const groups = [
              { key: 'whole', title: 'Whole Spices', items: whole },
              { key: 'powder', title: 'Spice Powders', items: powders }
            ].filter(function(g) { return g.items.length > 0; });

            grid.innerHTML = groups.map(function(g) {
              return '<div class="vi-spice-group-wrap" data-spice-group="' + g.key + '">' +
                '<div class="vi-spice-group-head">' +
                  '<h3 class="vi-spice-group-title">' + g.title + '</h3>' +
                  '<span class="vi-spice-group-count">' + g.items.length + ' ' + (g.items.length === 1 ? 'Product' : 'Products') + ' (' + dirLabel + ')</span>' +
                '</div>' +
                '<div class="vi-cat-products-grid">' +
                  g.items.map(cardHtml).join('') +
                '</div>' +
              '</div>';
            }).join('');
            return;
          }

          grid.className = 'vi-cat-products-grid';
          list.sort(sortFn);
          grid.innerHTML = list.map(cardHtml).join('');
        }

        pills.forEach(function(btn) {
          btn.addEventListener('click', function() {
            pills.forEach(function(b) { b.classList.remove('active'); });
            btn.classList.add('active');
            activeFilter = (btn.getAttribute('data-filter') || 'all').toLowerCase();
            render();
          });
        });
        if (searchEl) searchEl.addEventListener('input', function(e) { query = e.target.value.trim().toLowerCase(); render(); });
        if (sortEl) sortEl.addEventListener('change', function(e) { sortMode = e.target.value; render(); });
        const resetBtn = document.getElementById('${resetBtnId}');
        if (resetBtn) {
          resetBtn.addEventListener('click', function() {
            activeFilter = 'all'; query = ''; sortMode = '${defaultSort}';
            if (searchEl) searchEl.value = '';
            if (sortEl) sortEl.value = '${defaultSort}';
            pills.forEach(function(b) { b.classList.toggle('active', b.getAttribute('data-filter') === 'all'); });
            render();
          });
        }
      })();
    </script>
  `;
}

export function buildMainProductsCategoriesSectionHtml(db, { mode = 'published', assetPrefix = '/' } = {}) {
  const categories = getPublishedCategoriesWithCounts(db, mode);
  const displaySettings = getCatalogDisplaySettingsFromDb(db, mode);
  const isAdminPreview = assetPrefix === '/preview-assets/';

  const cardsHtml = categories.map((cat) => {
    const imgUrl = resolveCatalogAssetUrl(cat.image, assetPrefix);
    const catHref = isAdminPreview
      ? `/api/preview/category/${encodeURIComponent(cat.slug)}?mode=${mode}`
      : `/products/${encodeURIComponent(cat.slug)}`;

    return `
      <article class="vi-category-card" data-category-slug="${escapeHtml(cat.slug)}">
        <a href="${catHref}" class="vi-category-media" aria-label="Explore ${escapeHtml(cat.name)} Export Products">
          <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(cat.imageAlt || `${cat.name} Export Collection — Vedanta International`)}" loading="lazy" width="600" height="375">
          <div class="vi-category-media-overlay"></div>
          <span class="vi-category-count-badge">${cat.productCount} Export ${cat.productCount === 1 ? 'Product' : 'Products'}</span>
        </a>
        <div class="vi-category-body">
          <h2 class="vi-category-name">${escapeHtml(cat.name)}</h2>
          <p class="vi-category-desc">${escapeHtml(cat.description)}</p>
          <a href="${catHref}" class="vi-category-cta">
            <span>Explore Products</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="5" y1="12" x2="19" y2="12"></line>
              <polyline points="12 5 19 12 12 19"></polyline>
            </svg>
          </a>
        </div>
      </article>
    `;
  }).join('');

  const allProductPayloads = categories
    .flatMap((cat) =>
      cat.products.map((p) =>
        buildProductCardPayload(p, {
          categorySlug: cat.slug,
          categoryName: cat.name,
          assetPrefix,
          isAdminPreview,
          mode,
        })
      )
    )
    .sort(compareProductsAlphabetically);

  const initialLimitedPayloads = categories
    .flatMap((cat) => {
      const rawLim = displaySettings.categoryInitialLimits?.[cat.slug];
      const limit = rawLim !== undefined ? Math.max(0, Number(rawLim) || 0) : displaySettings.defaultNewCategoryLimit;
      return cat.products.slice(0, limit).map((p) =>
        buildProductCardPayload(p, {
          categorySlug: cat.slug,
          categoryName: cat.name,
          assetPrefix,
          isAdminPreview,
          mode,
        })
      );
    })
    .sort(compareProductsAlphabetically);

  const initialCardsHtml = initialLimitedPayloads.map((item) => renderCatalogProductCardHtml(item, 'category', { directContactLink: true })).join('');
  const hasMoreThanInitial = allProductPayloads.length > initialLimitedPayloads.length;

  const horizCatButtonsHtml = [
    `<button type="button" class="vi-horiz-cat-btn vi-allcat-pill active" data-filter="all">
      <span>All Products</span>
      <span class="vi-horiz-cat-count">(${allProductPayloads.length})</span>
    </button>`,
    ...categories.map(
      (c) =>
        `<button type="button" class="vi-horiz-cat-btn vi-allcat-pill" data-filter="${escapeHtml(c.slug)}">
          <span>${escapeHtml(c.name)}</span>
          <span class="vi-horiz-cat-count">(${c.productCount})</span>
        </button>`
    ),
  ].join('');

  const categoryMetaMap = categories.reduce((acc, c) => {
    acc[c.slug] = {
      name: c.name,
      count: c.productCount,
      href: isAdminPreview ? `/api/preview/category/${encodeURIComponent(c.slug)}?mode=${mode}` : `/products/${encodeURIComponent(c.slug)}`,
    };
    return acc;
  }, {});

  return `
    <section id="categoryCatalogSection" class="vi-cat-showcase-section" data-cms-section="products-catalog">
      <div class="container">
        <div class="vi-cat-section-head">
          <span class="vi-cat-pill">International B2B Export Catalogue</span>
          <h2 class="vi-cat-title">Explore Our Product Categories</h2>
          <p class="vi-cat-subtitle">
            Browse our structured Indian agricultural export portfolio. Select a category below to open its dedicated product listing page, inspect verified grading details, and request commercial quotations.
          </p>
        </div>
        <div class="vi-categories-grid">
          ${cardsHtml}
        </div>

        <div id="allProductsAlphabeticalDirectory" style="margin-top: 64px; padding-top: 52px; border-top: 1.5px solid #C8E0F0; scroll-margin-top: 90px;">
          <div class="vi-cat-section-head" style="margin-bottom: 34px;">
            <span class="vi-cat-pill">Complete Product Directory (A &ndash; Z)</span>
            <h2 class="vi-cat-title">All Export Commodities</h2>
            <p class="vi-cat-subtitle">
              All verified export products arranged cleanly in horizontal category order and alphabetical sorting.
            </p>
          </div>

          <!-- Horizontal Category Navigation ABOVE Product Listing -->
          <nav id="viMainHorizCatNav" class="vi-horiz-cat-bar-wrap" aria-label="Product Categories Navigation">
            <div class="vi-horiz-cat-bar">
              ${horizCatButtonsHtml}
            </div>
          </nav>

          <div class="vi-cat-list-header-bar">
            <div>
              <h3 id="viActiveCategoryHeading" class="vi-cat-panel-title">All Products</h3>
              <p id="viActiveCategorySummary" class="vi-cat-panel-sub">
                Showing ${initialLimitedPayloads.length} of ${allProductPayloads.length} verified export products
              </p>
            </div>

            <div class="vi-cat-toolbar-right">
              <div class="vi-cat-search-box">
                <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
                <input type="text" id="viAllProdSearchInput" placeholder="Search commodities..." aria-label="Search all commodities">
              </div>
              <select id="viAllProdSortSelect" class="vi-cat-sort-select" aria-label="Sort products">
                <option value="az" selected>Sort: Name (A &ndash; Z)</option>
                <option value="za">Sort: Name (Z &ndash; A)</option>
                <option value="order">Sort: Default Order</option>
              </select>
            </div>
          </div>

          <div id="productGridContainer" class="vi-cat-products-grid">
            ${initialCardsHtml}
          </div>

          <div id="viViewAllProductsBar" class="vi-view-all-bar" style="${hasMoreThanInitial ? '' : 'display: none;'}">
            <button type="button" id="viViewAllProductsBtn" class="vi-view-all-btn">
              View All Products (${allProductPayloads.length}) &rarr;
            </button>
            <p id="viViewAllProductsHint" class="vi-view-all-hint">
              Displaying an initial selection across categories. Click above to view all ${allProductPayloads.length} commodities.
            </p>
          </div>

          <div id="viAllProdNoResults" style="display: none; text-align: center; padding: 48px 20px; background: #fff; border-radius: 16px; border: 1.5px solid var(--vi-cat-accent);">
            <p style="font-size: 20px; font-weight: 700; color: var(--vi-cat-heading); margin-bottom: 8px;">No Matching Products Found</p>
            <p style="color: var(--vi-cat-body); margin-bottom: 18px;">Try clearing your search term or selecting "All Products" above.</p>
            <button type="button" id="viAllProdResetBtn" class="vi-btn-solid" style="padding: 10px 20px;">Reset Filters</button>
          </div>
        </div>
      </div>
    </section>

    <script>
      (function() {
        const ALL_ITEMS = ${JSON.stringify(allProductPayloads)};
        const INITIAL_ITEMS = ${JSON.stringify(initialLimitedPayloads)};
        const CAT_META = ${JSON.stringify(categoryMetaMap)};
        const grid = document.getElementById('productGridContainer');
        const emptyEl = document.getElementById('viAllProdNoResults');
        const searchEl = document.getElementById('viAllProdSearchInput');
        const sortEl = document.getElementById('viAllProdSortSelect');
        const headingEl = document.getElementById('viActiveCategoryHeading');
        const summaryEl = document.getElementById('viActiveCategorySummary');
        const viewAllBar = document.getElementById('viViewAllProductsBar');
        const viewAllBtn = document.getElementById('viViewAllProductsBtn');
        const viewAllHint = document.getElementById('viViewAllProductsHint');
        const navButtons = document.querySelectorAll('.vi-allcat-pill');

        let activeCategory = 'all';
        let query = '';
        let sortMode = 'az';
        let showAllMode = false;

        function esc(s) {
          return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
        }

        function spiceGroup(p) {
          const cat = String(p.category || '').toLowerCase();
          if (cat && cat !== 'spices') return 0;
          const sub = String(p.subcategory || '').toLowerCase();
          const name = String(p.name || '').toLowerCase();
          if (sub.includes('powder') || sub.includes('blend') || sub.includes('masala') || sub.includes('ground')) return 1;
          if (sub.includes('whole') || sub.includes('raw') || sub.includes('seed')) return 0;
          if (/\\b(powder|blend|masala|ground|dust)\\b/.test(name)) return 1;
          return 0;
        }

        const cmpAZ = ${compareProductsAlphabetically.toString()};

        function cardHtml(p) {
          const badge = p.subcategory ? p.subcategory.replace(/-/g, ' ') : p.categoryName;
          const chips = [
            p.origin ? 'Origin: ' + p.origin.split(',')[0] : '',
            (p.varieties || p.purity) ? (p.varieties || p.purity.split('/')[0]).trim() : '',
            p.hsCode ? 'HS: ' + p.hsCode : ''
          ].filter(Boolean);
          return '<article class="vi-prod-card" data-filter-val="' + esc(p.category) + '">' +
            '<a href="' + esc(p.href) + '" class="vi-prod-thumb">' +
              '<img src="' + esc(p.image) + '" alt="' + esc(p.imageAlt) + '" loading="lazy" width="400" height="260">' +
              '<span class="vi-prod-badge">' + esc(badge) + '</span>' +
            '</a>' +
            '<div class="vi-prod-body">' +
              '<h3 class="vi-prod-name"><a href="' + esc(p.href) + '">' + esc(p.name) + '</a></h3>' +
              '<p class="vi-prod-desc">' + esc(p.shortDesc) + '</p>' +
              (chips.length ? '<div class="vi-prod-meta-row">' + chips.map(function(c){ return '<span class="vi-prod-chip">' + esc(c) + '</span>'; }).join('') + '</div>' : '') +
              '<div class="vi-prod-actions">' +
                '<a href="' + esc(p.href) + '" class="vi-btn-outline">View Details</a>' +
                '<a href="/contact.html?product=' + encodeURIComponent(p.name || '') + '#business-inquiry-form" class="vi-btn-solid" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;">Send Inquiry</a>' +
              '</div>' +
            '</div>' +
          '</article>';
        }

        function syncActivePills() {
          navButtons.forEach(function(btn) {
            const f = (btn.getAttribute('data-filter') || 'all').toLowerCase();
            btn.classList.toggle('active', f === activeCategory);
          });
        }

        function render() {
          if (!grid) return;
          const isLimitedAllView = activeCategory === 'all' && !showAllMode && !query;
          const sourceList = isLimitedAllView ? INITIAL_ITEMS : ALL_ITEMS;

          const list = sourceList.filter(function(p) {
            const catSlug = String(p.category || '').toLowerCase();
            const okCat = activeCategory === 'all' || catSlug === activeCategory;
            const hay = (p.name + ' ' + p.shortDesc + ' ' + p.origin + ' ' + p.varieties + ' ' + p.categoryName).toLowerCase();
            const okQ = !query || hay.includes(query);
            return okCat && okQ;
          });

          const catInfo = activeCategory !== 'all' ? CAT_META[activeCategory] : null;
          if (headingEl) {
            headingEl.textContent = catInfo ? catInfo.name : 'All Products';
          }

          if (viewAllBar) {
            if (activeCategory === 'all' && !query && ALL_ITEMS.length > INITIAL_ITEMS.length) {
              viewAllBar.style.display = 'flex';
              if (viewAllBtn) {
                viewAllBtn.textContent = showAllMode
                  ? 'Show Featured Selection (' + INITIAL_ITEMS.length + ')'
                  : 'View All Products (' + ALL_ITEMS.length + ') \u2192';
                viewAllBtn.classList.toggle('is-secondary', showAllMode);
              }
              if (viewAllHint) viewAllHint.style.display = showAllMode ? 'none' : 'block';
            } else {
              viewAllBar.style.display = 'none';
            }
          }

          if (list.length === 0) {
            grid.className = 'vi-cat-products-grid';
            grid.innerHTML = '';
            if (emptyEl) emptyEl.style.display = 'block';
            if (summaryEl) summaryEl.textContent = '0 matching products';
            return;
          }
          if (emptyEl) emptyEl.style.display = 'none';

          const sortFn = sortMode === 'za'
            ? function(a, b) { return cmpAZ(b, a); }
            : sortMode === 'order'
            ? function(a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); }
            : cmpAZ;

          if (activeCategory === 'spices') {
            list.sort(function(a, b) {
              const ga = spiceGroup(a);
              const gb = spiceGroup(b);
              if (ga !== gb) return ga - gb;
              return sortFn(a, b);
            });
          } else {
            list.sort(sortFn);
          }

          if (summaryEl) {
            if (isLimitedAllView && ALL_ITEMS.length > INITIAL_ITEMS.length) {
              summaryEl.textContent = 'Showing ' + list.length + ' of ' + ALL_ITEMS.length + ' verified export products';
            } else if (catInfo) {
              summaryEl.textContent = 'Showing ' + list.length + ' export ' + (list.length === 1 ? 'product' : 'products') + ' in ' + catInfo.name;
            } else {
              summaryEl.textContent = 'Showing ' + list.length + ' export ' + (list.length === 1 ? 'product' : 'products');
            }
          }

          if (activeCategory === 'spices') {
            grid.className = 'vi-cat-grouped-container';
            const whole = list.filter(function(p) { return spiceGroup(p) === 0; });
            const powders = list.filter(function(p) { return spiceGroup(p) === 1; });
            const dirLabel = sortMode === 'za' ? 'Z &ndash; A' : 'A &ndash; Z';
            const groups = [
              { key: 'whole', title: 'Whole Spices', items: whole },
              { key: 'powder', title: 'Spice Powders', items: powders }
            ].filter(function(g) { return g.items.length > 0; });

            grid.innerHTML = groups.map(function(g) {
              return '<div class="vi-spice-group-wrap" data-spice-group="' + g.key + '">' +
                '<div class="vi-spice-group-head">' +
                  '<h3 class="vi-spice-group-title">' + g.title + '</h3>' +
                  '<span class="vi-spice-group-count">' + g.items.length + ' ' + (g.items.length === 1 ? 'Product' : 'Products') + ' (' + dirLabel + ')</span>' +
                '</div>' +
                '<div class="vi-cat-products-grid">' +
                  g.items.map(cardHtml).join('') +
                '</div>' +
              '</div>';
            }).join('');
            return;
          }

          grid.className = 'vi-cat-products-grid';
          grid.innerHTML = list.map(cardHtml).join('');
        }

        window.viSelectCatalogCategory = function(slug) {
          const clean = String(slug || 'all').toLowerCase();
          activeCategory = (clean === 'all' || CAT_META[clean]) ? clean : 'all';
          syncActivePills();
          render();
        };

        navButtons.forEach(function(btn) {
          btn.addEventListener('click', function() {
            window.viSelectCatalogCategory((btn.getAttribute('data-filter') || 'all').toLowerCase());
          });
        });

        if (viewAllBtn) {
          viewAllBtn.addEventListener('click', function() {
            showAllMode = !showAllMode;
            render();
          });
        }
        if (searchEl) searchEl.addEventListener('input', function(e) { query = e.target.value.trim().toLowerCase(); render(); });
        if (sortEl) sortEl.addEventListener('change', function(e) { sortMode = e.target.value; render(); });

        const resetBtn = document.getElementById('viAllProdResetBtn');
        if (resetBtn) {
          resetBtn.addEventListener('click', function() {
            activeCategory = 'all';
            query = '';
            sortMode = 'az';
            showAllMode = false;
            if (searchEl) searchEl.value = '';
            if (sortEl) sortEl.value = 'az';
            syncActivePills();
            render();
          });
        }
      })();
    </script>
  `;
}

export function buildCategoryPageHtmlContent(category, { assetPrefix = '/', isAdminPreview = false, allCategories = [] } = {}) {
  const dynamicCats = Array.isArray(allCategories) && allCategories.length > 0 ? allCategories : [category];
  const allCombinedItems = dynamicCats
    .flatMap((c) =>
      (c.products || []).map((p) =>
        buildProductCardPayload(p, {
          categorySlug: c.slug,
          categoryName: c.name,
          assetPrefix,
          isAdminPreview,
          mode: isAdminPreview ? 'draft' : 'published',
        })
      )
    )
    .sort(compareProductsAlphabetically);

  const totalAllCount = allCombinedItems.length || (category.products || []).length;
  const activeCatSlug = String(category.slug || 'all').toLowerCase();
  const isAllSelected = activeCatSlug === 'all';
  const bannerUrl = resolveCatalogAssetUrl(category.bannerImage || category.image, assetPrefix);
  const sortedProducts = isAllSelected
    ? allCombinedItems
    : [...(category.products || [])].sort((a, b) => compareProductsInCategory(a, b, category.slug));
  const subcats = isAllSelected ? [] : Array.from(new Set(sortedProducts.map((p) => (p.subcategory || '').trim()).filter(Boolean)));
  const mainProductsHref = isAdminPreview ? `/api/preview/render/products?mode=draft` : `/product.html`;
  const homeHref = isAdminPreview ? `/api/preview/render/home?mode=draft` : `/index.html`;
  const catPageHref = (slug) => (isAdminPreview ? `/api/preview/category/${encodeURIComponent(slug)}?mode=draft` : `/products/${encodeURIComponent(slug)}`);

  // Enforce strict horizontal navigation order: 1. All Products, 2..N categories by configured sort_order
  const orderedCats = [...dynamicCats];
  const horizCatLinksHtml = [
    `<a href="${catPageHref('all')}" class="vi-horiz-cat-btn vi-catpage-cat-btn ${isAllSelected ? 'active' : ''}" data-cat-slug="all">
      <span>All Products</span>
      <span class="vi-horiz-cat-count">(${totalAllCount})</span>
    </a>`,
    ...orderedCats.map((c) => `
      <a href="${catPageHref(c.slug)}" class="vi-horiz-cat-btn vi-catpage-cat-btn ${c.slug === category.slug ? 'active' : ''}" data-cat-slug="${escapeHtml(c.slug)}">
        <span>${escapeHtml(c.name)}</span>
        <span class="vi-horiz-cat-count">(${c.productCount ?? (c.products || []).length})</span>
      </a>
    `),
  ].join('');

  const subcatButtons = [
    `<button type="button" class="vi-subcat-pill active vi-catpage-pill" data-filter="all">All (${sortedProducts.length})</button>`,
    ...subcats.map((sub) => {
      const cnt = sortedProducts.filter((p) => (p.subcategory || '').trim() === sub).length;
      const label = sub.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
      return `<button type="button" class="vi-subcat-pill vi-catpage-pill" data-filter="${escapeHtml(sub.toLowerCase())}">${escapeHtml(label)} (${cnt})</button>`;
    }),
  ].join('');

  const cardPayloads = isAllSelected
    ? allCombinedItems
    : sortedProducts.map((p) =>
        buildProductCardPayload(p, {
          categorySlug: category.slug,
          categoryName: category.name,
          assetPrefix,
          isAdminPreview,
          mode: isAdminPreview ? 'draft' : 'published',
        })
      );

  const isSpicesCat = activeCatSlug === 'spices';
  const initialCardsHtml = isSpicesCat
    ? renderSpicesGroupedCardsHtml(cardPayloads, 'subcat')
    : cardPayloads.map((item) => renderCatalogProductCardHtml(item, 'subcat')).join('');

  const categoriesPayloadMap = {
    all: {
      slug: 'all',
      name: 'All Products',
      heading: 'All Products',
      intro: 'Browse our complete export-grade agricultural portfolio across every category, sorted cleanly and ready for global bulk inquiry.',
      seoTitle: 'All Export Products Catalogue | Vedanta International',
      bannerUrl: resolveCatalogAssetUrl(orderedCats[0]?.bannerImage || orderedCats[0]?.image || category.bannerImage || category.image, assetPrefix),
      href: catPageHref('all'),
      count: totalAllCount,
    },
  };
  for (const c of orderedCats) {
    categoriesPayloadMap[c.slug] = {
      slug: c.slug,
      name: c.name,
      heading: c.seo?.h1Heading || c.name,
      intro: c.intro || c.description || '',
      seoTitle: c.seo?.seoTitle || `${c.name} Exporter from India | Vedanta International`,
      bannerUrl: resolveCatalogAssetUrl(c.bannerImage || c.image, assetPrefix),
      href: catPageHref(c.slug),
      count: c.productCount ?? (c.products || []).length,
    };
  }

  return `
    <section id="viCatHero" class="vi-cat-hero" style="background-image: url('${escapeHtml(bannerUrl)}');">
      <div class="vi-cat-hero-overlay"></div>
      <div class="container">
        <div class="vi-cat-hero-inner">
          <nav class="vi-breadcrumb" aria-label="Breadcrumb">
            <a href="${homeHref}">Home</a>
            <span class="vi-breadcrumb-sep">&rarr;</span>
            <a href="${mainProductsHref}">Products</a>
            <span class="vi-breadcrumb-sep">&rarr;</span>
            <span id="viCatBreadcrumbCurrent">${escapeHtml(category.name)}</span>
          </nav>
          <div id="viCatHeroTag" class="vi-cat-hero-tag">${sortedProducts.length} Verified Export Commodities</div>
          <h1 id="viCatHeroTitle" class="vi-cat-hero-title">${escapeHtml(category.seo?.h1Heading || category.name)}</h1>
          <p id="viCatHeroIntro" class="vi-cat-hero-intro">${escapeHtml(category.intro || category.description)}</p>
          <div class="vi-cat-hero-actions">
            <a href="#categoryProductsGrid" class="btn btn-primary" id="viCatHeroBrowseBtn">Browse ${escapeHtml(category.name)} &rarr;</a>
            <button type="button" class="btn btn-secondary" id="viCatHeroQuoteBtn">Request Category Quote</button>
          </div>
        </div>
      </div>
    </section>

    <section class="vi-cat-catalog-band">
      <div class="container">
        <!-- HORIZONTAL CATEGORY NAVIGATION ABOVE PRODUCT LISTING (No Sidebar, No Images) -->
        <nav id="viHorizCategoryNav" class="vi-horiz-cat-bar-wrap" aria-label="Product Categories Navigation">
          <div class="vi-horiz-cat-bar">
            ${horizCatLinksHtml}
          </div>
        </nav>

        <div class="vi-cat-list-header-bar">
          <div>
            <h2 id="viCatListHeading" class="vi-cat-panel-title">${escapeHtml(category.name)}</h2>
            <p id="viCatListCount" class="vi-cat-panel-sub">Showing ${cardPayloads.length} export ${cardPayloads.length === 1 ? 'product' : 'products'}</p>
          </div>

          <div class="vi-cat-toolbar-right">
            <div id="viCatSubcatBar" class="vi-cat-toolbar-left" style="${subcats.length > 0 ? '' : 'display:none;'}">
              ${subcatButtons}
            </div>
            <div class="vi-cat-search-box">
              <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input type="text" id="viCatSearchInput" placeholder="Search products..." aria-label="Search products">
            </div>
            <select id="viCatSortSelect" class="vi-cat-sort-select" aria-label="Sort products">
              <option value="az" selected>Sort: Name (A &ndash; Z)</option>
              <option value="za">Sort: Name (Z &ndash; A)</option>
              <option value="order">Sort: Default Order</option>
            </select>
          </div>
        </div>

        <div id="categoryProductsGrid" class="${isSpicesCat ? 'vi-cat-grouped-container' : 'vi-cat-products-grid'}">
          ${initialCardsHtml}
        </div>

        <div id="viCatNoResults" style="display: none; text-align: center; padding: 48px 20px; background: #fff; border-radius: 16px; border: 1.5px solid var(--vi-cat-accent);">
          <h3 style="color: var(--vi-cat-heading); margin-bottom: 8px;">No Matching Products Found</h3>
          <p style="color: var(--vi-cat-body); margin-bottom: 18px;">Try clearing your search term or selecting "All Products" above.</p>
          <button type="button" id="viCatResetBtn" class="vi-btn-solid" style="padding: 10px 20px;">Reset Filters</button>
        </div>
      </div>
    </section>

    ${renderQuoteModalHtml()}

    <script>
      (function() {
        const ALL_ITEMS = ${JSON.stringify(allCombinedItems)};
        const CAT_MAP = ${JSON.stringify(categoriesPayloadMap)};

        let activeCat = ${JSON.stringify(activeCatSlug)};
        let activeSubcat = 'all';
        let query = '';
        let sortMode = 'az';

        const heroEl = document.getElementById('viCatHero');
        const breadcrumbEl = document.getElementById('viCatBreadcrumbCurrent');
        const heroTagEl = document.getElementById('viCatHeroTag');
        const heroTitleEl = document.getElementById('viCatHeroTitle');
        const heroIntroEl = document.getElementById('viCatHeroIntro');
        const heroBrowseBtn = document.getElementById('viCatHeroBrowseBtn');
        const heroQuoteBtn = document.getElementById('viCatHeroQuoteBtn');
        const listHeadingEl = document.getElementById('viCatListHeading');
        const listCountEl = document.getElementById('viCatListCount');
        const subcatBar = document.getElementById('viCatSubcatBar');
        const grid = document.getElementById('categoryProductsGrid');
        const emptyEl = document.getElementById('viCatNoResults');
        const searchEl = document.getElementById('viCatSearchInput');
        const sortEl = document.getElementById('viCatSortSelect');
        const catBtns = document.querySelectorAll('.vi-catpage-cat-btn');

        function esc(s) {
          return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
        }

        function spiceGroup(p) {
          const cat = String(p.category || '').toLowerCase();
          if (cat && cat !== 'spices') return 0;
          const sub = String(p.subcategory || '').toLowerCase();
          const name = String(p.name || '').toLowerCase();
          if (sub.includes('powder') || sub.includes('blend') || sub.includes('masala') || sub.includes('ground')) return 1;
          if (sub.includes('whole') || sub.includes('raw') || sub.includes('seed')) return 0;
          if (/\\b(powder|blend|masala|ground|dust)\\b/.test(name)) return 1;
          return 0;
        }

        const cmpAZ = ${compareProductsAlphabetically.toString()};

        function cardHtml(p) {
          const badge = p.subcategory ? p.subcategory.replace(/-/g, ' ') : p.categoryName;
          const chips = [
            p.origin ? 'Origin: ' + p.origin.split(',')[0] : '',
            (p.varieties || p.purity) ? (p.varieties || p.purity.split('/')[0]).trim() : '',
            p.hsCode ? 'HS: ' + p.hsCode : ''
          ].filter(Boolean);
          return '<article class="vi-prod-card">' +
            '<a href="' + esc(p.href) + '" class="vi-prod-thumb">' +
              '<img src="' + esc(p.image) + '" alt="' + esc(p.imageAlt) + '" loading="lazy" width="400" height="260">' +
              '<span class="vi-prod-badge">' + esc(badge) + '</span>' +
            '</a>' +
            '<div class="vi-prod-body">' +
              '<h3 class="vi-prod-name"><a href="' + esc(p.href) + '">' + esc(p.name) + '</a></h3>' +
              '<p class="vi-prod-desc">' + esc(p.shortDesc) + '</p>' +
              (chips.length ? '<div class="vi-prod-meta-row">' + chips.map(function(c){ return '<span class="vi-prod-chip">' + esc(c) + '</span>'; }).join('') + '</div>' : '') +
              '<div class="vi-prod-actions">' +
                '<a href="' + esc(p.href) + '" class="vi-btn-outline">View Details</a>' +
                '<button type="button" class="vi-btn-solid" onclick="openExportQuoteModal(\\'' + esc(p.id) + '\\', \\'' + esc(p.name) + '\\', \\'' + esc(p.category) + '\\', \\'' + esc(p.categoryName) + '\\')">Send Inquiry</button>' +
              '</div>' +
            '</div>' +
          '</article>';
        }

        function syncHeaderAndSubcats() {
          const info = CAT_MAP[activeCat] || CAT_MAP.all;
          if (heroEl && info.bannerUrl) heroEl.style.backgroundImage = "url('" + info.bannerUrl.replace(/'/g, "\\'") + "')";
          if (breadcrumbEl) breadcrumbEl.textContent = info.name;
          if (heroTagEl) heroTagEl.textContent = info.count + ' Verified Export Commodities';
          if (heroTitleEl) heroTitleEl.textContent = info.heading;
          if (heroIntroEl) heroIntroEl.textContent = info.intro;
          if (heroBrowseBtn) heroBrowseBtn.textContent = 'Browse ' + info.name + ' \u2192';
          if (listHeadingEl) listHeadingEl.textContent = info.name;
          if (info.seoTitle) document.title = info.seoTitle;

          catBtns.forEach(function(b) {
            const s = (b.getAttribute('data-cat-slug') || 'all').toLowerCase();
            b.classList.toggle('active', s === activeCat);
          });

          if (subcatBar) {
            if (activeCat === 'all') {
              subcatBar.style.display = 'none';
              subcatBar.innerHTML = '';
            } else {
              const catItems = ALL_ITEMS.filter(function(p) { return String(p.category || '').toLowerCase() === activeCat; });
              const subs = Array.from(new Set(catItems.map(function(p) { return String(p.subcategory || '').trim(); }).filter(Boolean)));
              if (subs.length === 0) {
                subcatBar.style.display = 'none';
                subcatBar.innerHTML = '';
              } else {
                let html = '<button type="button" class="vi-subcat-pill active vi-catpage-pill" data-filter="all">All (' + catItems.length + ')</button>';
                subs.forEach(function(sub) {
                  const cnt = catItems.filter(function(p) { return String(p.subcategory || '').trim() === sub; }).length;
                  const lbl = sub.replace(/-/g, ' ').replace(/\\b\\w/g, function(m) { return m.toUpperCase(); });
                  html += '<button type="button" class="vi-subcat-pill vi-catpage-pill" data-filter="' + esc(sub.toLowerCase()) + '">' + esc(lbl) + ' (' + cnt + ')</button>';
                });
                subcatBar.innerHTML = html;
                subcatBar.style.display = 'flex';
                subcatBar.querySelectorAll('.vi-catpage-pill').forEach(function(pBtn) {
                  pBtn.addEventListener('click', function() {
                    activeSubcat = (pBtn.getAttribute('data-filter') || 'all').toLowerCase();
                    subcatBar.querySelectorAll('.vi-catpage-pill').forEach(function(x) { x.classList.toggle('active', x === pBtn); });
                    render();
                  });
                });
              }
            }
          }
        }

        function render() {
          if (!grid) return;
          const list = ALL_ITEMS.filter(function(p) {
            const catOk = activeCat === 'all' || String(p.category || '').toLowerCase() === activeCat;
            const subOk = activeSubcat === 'all' || String(p.subcategory || '').toLowerCase() === activeSubcat;
            const hay = (p.name + ' ' + p.shortDesc + ' ' + p.origin + ' ' + p.varieties + ' ' + p.categoryName).toLowerCase();
            const qOk = !query || hay.includes(query);
            return catOk && subOk && qOk;
          });

          if (list.length === 0) {
            grid.className = 'vi-cat-products-grid';
            grid.innerHTML = '';
            if (emptyEl) emptyEl.style.display = 'block';
            if (listCountEl) listCountEl.textContent = '0 matching products';
            return;
          }
          if (emptyEl) emptyEl.style.display = 'none';

          const sortFn = sortMode === 'za'
            ? function(a, b) { return cmpAZ(b, a); }
            : sortMode === 'order'
            ? function(a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); }
            : cmpAZ;

          if (activeCat === 'spices') {
            list.sort(function(a, b) {
              const ga = spiceGroup(a);
              const gb = spiceGroup(b);
              if (ga !== gb) return ga - gb;
              return sortFn(a, b);
            });
          } else {
            list.sort(sortFn);
          }

          if (listCountEl) {
            listCountEl.textContent = 'Showing ' + list.length + ' export ' + (list.length === 1 ? 'product' : 'products');
          }

          if (activeCat === 'spices') {
            grid.className = 'vi-cat-grouped-container';
            const whole = list.filter(function(p) { return spiceGroup(p) === 0; });
            const powders = list.filter(function(p) { return spiceGroup(p) === 1; });
            const dirLabel = sortMode === 'za' ? 'Z &ndash; A' : 'A &ndash; Z';
            const groups = [
              { key: 'whole', title: 'Whole Spices', items: whole },
              { key: 'powder', title: 'Spice Powders', items: powders }
            ].filter(function(g) { return g.items.length > 0; });

            grid.innerHTML = groups.map(function(g) {
              return '<div class="vi-spice-group-wrap" data-spice-group="' + g.key + '">' +
                '<div class="vi-spice-group-head">' +
                  '<h3 class="vi-spice-group-title">' + g.title + '</h3>' +
                  '<span class="vi-spice-group-count">' + g.items.length + ' ' + (g.items.length === 1 ? 'Product' : 'Products') + ' (' + dirLabel + ')</span>' +
                '</div>' +
                '<div class="vi-cat-products-grid">' +
                  g.items.map(cardHtml).join('') +
                '</div>' +
              '</div>';
            }).join('');
            return;
          }

          grid.className = 'vi-cat-products-grid';
          grid.innerHTML = list.map(cardHtml).join('');
        }

        function switchCategory(slug, pushState) {
          const clean = String(slug || 'all').toLowerCase();
          if (!CAT_MAP[clean]) return;
          activeCat = clean;
          activeSubcat = 'all';
          query = '';
          if (searchEl) searchEl.value = '';
          syncHeaderAndSubcats();
          render();
          if (pushState && window.history && window.history.pushState) {
            try {
              window.history.pushState({ catSlug: clean }, '', CAT_MAP[clean].href);
            } catch {}
          }
        }

        if (heroQuoteBtn) {
          heroQuoteBtn.addEventListener('click', function() {
            const info = CAT_MAP[activeCat] || CAT_MAP.all;
            if (window.openExportQuoteModal) {
              window.openExportQuoteModal('', 'Bulk ' + info.name + ' Inquiry', info.slug, info.name);
            }
          });
        }

        catBtns.forEach(function(btn) {
          btn.addEventListener('click', function(e) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            switchCategory(btn.getAttribute('data-cat-slug') || 'all', true);
          });
        });

        window.addEventListener('popstate', function(ev) {
          const pathMatch = window.location.pathname.match(/\\/products\\/([^\\/]+)/i);
          const slugFromUrl = (ev.state && ev.state.catSlug) || (pathMatch ? decodeURIComponent(pathMatch[1]).toLowerCase() : 'all');
          if (CAT_MAP[slugFromUrl]) switchCategory(slugFromUrl, false);
        });

        if (searchEl) searchEl.addEventListener('input', function(e) { query = e.target.value.trim().toLowerCase(); render(); });
        if (sortEl) sortEl.addEventListener('change', function(e) { sortMode = e.target.value; render(); });

        const resetBtn = document.getElementById('viCatResetBtn');
        if (resetBtn) {
          resetBtn.addEventListener('click', function() {
            activeSubcat = 'all'; query = ''; sortMode = 'az';
            if (searchEl) searchEl.value = '';
            if (sortEl) sortEl.value = 'az';
            syncHeaderAndSubcats();
            render();
          });
        }

        syncHeaderAndSubcats();
        render();
      })();
    </script>
  `;
}

export function buildProductDetailHtmlContent(product, category, relatedProducts = [], { prevProduct = null, nextProduct = null, assetPrefix = '/', isAdminPreview = false } = {}) {
  const homeHref = isAdminPreview ? '/api/preview/render/home?mode=draft' : '/index.html';
  const mainProductsHref = isAdminPreview ? '/api/preview/render/products?mode=draft' : '/product.html';
  const catHref = isAdminPreview
    ? `/api/preview/category/${encodeURIComponent(category.slug)}?mode=draft`
    : `/products/${encodeURIComponent(category.slug)}`;

  const productUrl = (p) =>
    isAdminPreview
      ? `/api/preview/product/${encodeURIComponent(p.slug || p.id)}?mode=draft`
      : `/products/${encodeURIComponent(category.slug)}/${encodeURIComponent(p.slug || p.id)}`;

  const allImages = [product.image, ...(Array.isArray(product.additionalImages) ? product.additionalImages : [])]
    .filter(Boolean)
    .map((u) => resolveCatalogAssetUrl(u, assetPrefix));

  // Only verified, non-empty specifications are displayed
  const specRows = [
    ['Origin', product.origin],
    ['Available Varieties / Grades', product.varieties || product.purity],
    ['Purity / Grade', product.varieties && product.purity && product.varieties !== product.purity ? product.purity : ''],
    ['Moisture Limit', product.moisture],
    ['Admixture / Mesh / Broken', product.admixture],
    ['Packaging Options', product.packaging],
    ['Minimum Order Quantity (MOQ)', product.moq],
    ['HS Code', product.hsCode],
    ['Quality Certifications', product.certifications],
    ['Incoterms', product.incoterms],
    ...((Array.isArray(product.specs) ? product.specs : []).map((s) => [s.label, s.value])),
  ].filter(([k, v]) => Boolean(k && v && String(v).trim()));

  const thumbsHtml = allImages.length > 1
    ? `<div class="vi-pd-thumbs">${allImages.map((src, i) => `
        <button type="button" class="vi-pd-thumb-btn ${i === 0 ? 'active' : ''}" data-img="${escapeHtml(src)}">
          <img src="${escapeHtml(src)}" alt="${escapeHtml(product.name)} image ${i + 1}">
        </button>
      `).join('')}</div>`
    : '';

  const relatedHtml = relatedProducts.length > 0
    ? `
      <div style="margin-top: 12px;">
        <h2 class="vi-pd-section-heading">More ${escapeHtml(category.name)} Export Commodities</h2>
        <div class="vi-cat-products-grid">
          ${relatedProducts.map((rp) => {
            const href = productUrl(rp);
            return `
              <article class="vi-prod-card">
                <a href="${href}" class="vi-prod-thumb">
                  <img src="${escapeHtml(resolveCatalogAssetUrl(rp.image, assetPrefix))}" alt="${escapeHtml(rp.imageAlt || `${rp.name} — ${category.name} Export Product`)}" loading="lazy" width="400" height="260">
                  <span class="vi-prod-badge">${escapeHtml(rp.subcategory || category.name)}</span>
                </a>
                <div class="vi-prod-body">
                  <h3 class="vi-prod-name"><a href="${href}">${escapeHtml(rp.name)}</a></h3>
                  <p class="vi-prod-desc">${escapeHtml(rp.shortDesc || '')}</p>
                  <div class="vi-prod-actions">
                    <a href="${href}" class="vi-btn-outline">View Details</a>
                    <button type="button" class="vi-btn-solid" onclick="window.location.href='${href}#productQuoteSection'">Quote</button>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </div>
    `
    : '';

  return `
    <div class="vi-pd-crumb-bar">
      <div class="container">
        <nav class="vi-breadcrumb" aria-label="Breadcrumb">
          <a href="${homeHref}">Home</a>
          <span class="vi-breadcrumb-sep">&rarr;</span>
          <a href="${mainProductsHref}">Products</a>
          <span class="vi-breadcrumb-sep">&rarr;</span>
          <a href="${catHref}">${escapeHtml(category.name)}</a>
          <span class="vi-breadcrumb-sep">&rarr;</span>
          <span>${escapeHtml(product.name)}</span>
        </nav>
      </div>
    </div>

    <section class="vi-pd-main-band">
      <div class="container">
        <div class="vi-pd-showcase-card">
          <div>
            <div class="vi-pd-gallery-main">
              <img id="viPdMainImg" src="${escapeHtml(allImages[0] || '')}" alt="${escapeHtml(product.imageAlt || `${product.name} — ${category.name} Exported by Vedanta International`)}" width="600" height="450">
            </div>
            ${thumbsHtml}
          </div>

          <div style="display: flex; flex-direction: column; justify-content: center;">
            <div class="vi-pd-badges">
              <span class="vi-pd-badge">${escapeHtml(category.name)}</span>
              ${product.subcategory ? `<span class="vi-pd-badge">${escapeHtml(product.subcategory.replace(/-/g, ' '))}</span>` : ''}
              ${product.origin ? `<span class="vi-pd-badge">Origin: ${escapeHtml(product.origin)}</span>` : ''}
            </div>

            <h1 class="vi-pd-title">${escapeHtml(product.seo?.h1Heading || product.name)}</h1>
            <p class="vi-pd-desc">${escapeHtml(product.shortDesc || '')}</p>
            ${product.detailedDesc ? `<p class="vi-pd-desc" style="font-size: 14.5px;">${escapeHtml(product.detailedDesc)}</p>` : ''}

            <div class="vi-pd-cta-row">
              <a href="#productQuoteSection" class="vi-pd-quote-btn" id="viPdRequestQuoteBtn">Request a Quote &rarr;</a>
              <a href="${catHref}" class="vi-btn-outline" style="padding: 13px 20px;">&larr; Back to ${escapeHtml(category.name)}</a>
            </div>

            ${product.hsCode || product.packaging ? `
              <div style="display: flex; flex-wrap: wrap; gap: 10px; border-top: 1px solid #E2F1FA; padding-top: 16px;">
                ${product.hsCode ? `<span class="vi-prod-chip">Verified HS Code: ${escapeHtml(product.hsCode)}</span>` : ''}
                ${product.packaging ? `<span class="vi-prod-chip">Packaging: ${escapeHtml(product.packaging)}</span>` : ''}
              </div>
            ` : ''}
          </div>
        </div>

        ${specRows.length > 0 ? `
          <div class="vi-pd-specs-card">
            <h2 class="vi-pd-section-heading">Verified Export Specifications</h2>
            <table class="vi-specs-table">
              <tbody>
                ${specRows.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}

        <div id="productQuoteSection" class="vi-pd-inquiry-card">
          <span class="vi-cat-pill" style="margin-bottom: 10px;">Export &amp; Shipping Quotation</span>
          <h2 class="vi-pd-section-heading" style="margin-bottom: 6px;">Request a Quote for ${escapeHtml(product.name)}</h2>
          <p style="font-size: 14.5px; color: var(--vi-cat-body); margin-bottom: 22px;">
            Submit your destination port, packaging preference, and container tonnage to receive an accurate commercial offer from our trade desk.
          </p>
          <div id="viDetailFormAlert" class="vi-form-status"></div>
          <form id="viDetailQuoteForm">
            <input type="hidden" name="productId" value="${escapeHtml(product.id)}">
            <input type="hidden" name="categorySlug" value="${escapeHtml(category.slug)}">
            <div class="vi-inquiry-grid">
              <div>
                <label class="vi-field-label" for="pdFormProduct">Product *</label>
                <input type="text" id="pdFormProduct" name="productName" class="vi-field-input" value="${escapeHtml(product.name)}" readonly required>
              </div>
              <div>
                <label class="vi-field-label" for="pdFormCategory">Category *</label>
                <input type="text" id="pdFormCategory" name="categoryName" class="vi-field-input" value="${escapeHtml(category.name)}" readonly required>
              </div>
              <div>
                <label class="vi-field-label" for="pdFormName">Full Name *</label>
                <input type="text" id="pdFormName" name="fullName" class="vi-field-input" placeholder="e.g. Procurement Manager" required>
              </div>
              <div>
                <label class="vi-field-label" for="pdFormEmail">Business Email *</label>
                <input type="email" id="pdFormEmail" name="email" class="vi-field-input" placeholder="e.g. imports@company.com" required>
              </div>
              <div>
                <label class="vi-field-label" for="pdFormCompany">Company Name *</label>
                <input type="text" id="pdFormCompany" name="companyName" class="vi-field-input" placeholder="Your company name" required>
              </div>
              <div>
                <label class="vi-field-label" for="pdFormCountry">Country / Destination Port *</label>
                <input type="text" id="pdFormCountry" name="country" class="vi-field-input" placeholder="e.g. Germany (Hamburg) / UAE (Jebel Ali)" required>
              </div>
              <div>
                <label class="vi-field-label" for="pdFormQty">Estimated Container Quantity</label>
                <input type="text" id="pdFormQty" name="quantity" class="vi-field-input" placeholder="${escapeHtml(product.moq || 'e.g. 1 x 20ft FCL')}">
              </div>
              <div>
                <label class="vi-field-label" for="pdFormIncoterm">Preferred Incoterm</label>
                <select id="pdFormIncoterm" name="incoterm" class="vi-field-input">
                  <option value="FOB">FOB (Free On Board - Indian Port)</option>
                  <option value="CIF">CIF (Cost, Insurance & Freight)</option>
                  <option value="CFR">CFR (Cost & Freight)</option>
                  <option value="EXW">EXW (Ex Works)</option>
                </select>
              </div>
            </div>
            <div style="margin-top: 16px;">
              <label class="vi-field-label" for="pdFormMsg">Packaging, Grade &amp; Delivery Requirements *</label>
              <textarea id="pdFormMsg" name="message" rows="4" class="vi-field-input" placeholder="Specify grade/variety, packaging weight (25kg / 50kg / custom BoPP), and expected shipment timeline..." required></textarea>
            </div>
            <button type="submit" class="vi-pd-quote-btn" style="margin-top: 18px;">Send Export Inquiry &rarr;</button>
          </form>
        </div>

        <div class="vi-pd-nav-bar">
          ${prevProduct ? `<a href="${productUrl(prevProduct)}" class="vi-back-cats-btn">&larr; Previous: ${escapeHtml(prevProduct.name)}</a>` : `<a href="${catHref}" class="vi-back-cats-btn">&larr; All ${escapeHtml(category.name)}</a>`}
          ${nextProduct ? `<a href="${productUrl(nextProduct)}" class="vi-back-cats-btn">Next: ${escapeHtml(nextProduct.name)} &rarr;</a>` : ''}
        </div>

        ${relatedHtml}
      </div>
    </section>

    <script>
      (function() {
        const mainImg = document.getElementById('viPdMainImg');
        document.querySelectorAll('.vi-pd-thumb-btn').forEach(function(btn) {
          btn.addEventListener('click', function() {
            document.querySelectorAll('.vi-pd-thumb-btn').forEach(function(b) { b.classList.remove('active'); });
            btn.classList.add('active');
            if (mainImg && btn.getAttribute('data-img')) mainImg.src = btn.getAttribute('data-img');
          });
        });

        const quoteBtn = document.getElementById('viPdRequestQuoteBtn');
        if (quoteBtn) {
          quoteBtn.addEventListener('click', function() {
            setTimeout(function() {
              const nameInput = document.getElementById('pdFormName');
              if (nameInput) nameInput.focus();
            }, 350);
          });
        }

        const form = document.getElementById('viDetailQuoteForm');
        const alertBox = document.getElementById('viDetailFormAlert');
        if (form) {
          form.addEventListener('submit', async function(e) {
            e.preventDefault();
            const btn = form.querySelector('button[type="submit"]');
            const origText = btn.textContent;
            btn.disabled = true;
            btn.textContent = 'Sending Export Inquiry...';
            try {
              const payload = Object.fromEntries(new FormData(form).entries());
              payload.sourceUrl = window.location.pathname;
              const resp = await fetch('/api/inquiries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
              });
              const data = await resp.json();
              if (!resp.ok) {
                alertBox.className = 'vi-form-status error';
                alertBox.textContent = data.error || 'Could not submit export inquiry.';
              } else {
                alertBox.className = 'vi-form-status success';
                alertBox.textContent = data.message;
                if (typeof window.__viTrackConversion === 'function') {
                  window.__viTrackConversion('generate_lead', data.referenceId || '', {
                    form_type: 'product-detail-quote',
                    product_name: payload.productName || '',
                    country: payload.country || '',
                  });
                }
                form.reset();
                document.getElementById('pdFormProduct').value = payload.productName;
                document.getElementById('pdFormCategory').value = payload.categoryName;
              }
            } catch (err) {
              alertBox.className = 'vi-form-status error';
              alertBox.textContent = 'Network error sending inquiry. Please try again.';
            } finally {
              btn.disabled = false;
              btn.textContent = origText;
            }
          });
        }
      })();
    </script>
  `;
}

export function injectCatalogueSchemasAndMeta($, {
  pageTitle,
  metaDescription,
  canonicalUrl,
  keywords,
  ogTitle,
  ogDescription,
  ogImage,
  robotsContent = 'index, follow',
  extraSchemas = [],
  ga4Snippet = '',
  baseUrl = 'https://vedantainternational.com',
  assetPrefix = '/',
}) {
  if (pageTitle) $('title').text(pageTitle);
  $('meta[name="description"]').remove();
  if (metaDescription) {
    $('head').append(`<meta name="description" content="${escapeHtml(metaDescription)}">`);
  }
  $('meta[name="keywords"]').remove();
  if (keywords) {
    $('head').append(`<meta name="keywords" content="${escapeHtml(keywords)}">`);
  }
  $('meta[name="robots"]').remove();
  $('head').append(`<meta name="robots" content="${escapeHtml(robotsContent)}">`);
  $('link[rel="canonical"]').remove();
  $('html').attr('lang', 'en');
  $('link[rel="alternate"][hreflang]').remove();
  if (canonicalUrl) {
    $('head').append(`<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`);
    $('head').append(`<link rel="alternate" hreflang="en" href="${escapeHtml(canonicalUrl)}">`);
    $('head').append(`<link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl)}">`);
  }

  $('meta[property^="og:"], meta[name^="twitter:"]').remove();
  const absImg = ogImage
    ? (/^https?:\/\//i.test(ogImage) ? ogImage : `${baseUrl}/${ogImage.replace(/^\//, '')}`)
    : `${baseUrl}/assets/images/03_PRODUCT_PAGE/product-spices.webp`;

  $('head').append(`
    <meta property="og:type" content="website">
    <meta property="og:title" content="${escapeHtml(ogTitle || pageTitle || 'Vedanta International')}">
    <meta property="og:description" content="${escapeHtml(ogDescription || metaDescription || '')}">
    ${canonicalUrl ? `<meta property="og:url" content="${escapeHtml(canonicalUrl)}">` : ''}
    <meta property="og:image" content="${escapeHtml(absImg)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(ogTitle || pageTitle || 'Vedanta International')}">
    <meta name="twitter:description" content="${escapeHtml(ogDescription || metaDescription || '')}">
    <meta name="twitter:image" content="${escapeHtml(absImg)}">
  `);

  for (const s of extraSchemas) {
    if (s) $('head').append(`<script type="application/ld+json">${JSON.stringify(s)}</script>`);
  }
  if (ga4Snippet) {
    $('head').append(ga4Snippet);
  }
}

export function rewriteNestedAssetUrls($, assetPrefix = '/') {
  const cleanPrefix = assetPrefix.endsWith('/') ? assetPrefix : `${assetPrefix}/`;
  $('link[href], script[src], img[src]').each((_, el) => {
    const attr = el.tagName === 'link' ? 'href' : 'src';
    const val = $(el).attr(attr) || '';
    if (!val || val.startsWith('http://') || val.startsWith('https://') || val.startsWith('data:') || val.startsWith('/')) return;
    if (val.startsWith('uploads/')) $(el).attr(attr, `/${val}`);
    else $(el).attr(attr, `${cleanPrefix}${val.replace(/^\//, '')}`);
  });
  $('header a[href], footer a[href]').each((_, a) => {
    const href = $(a).attr('href') || '';
    if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('/')) return;
    $(a).attr('href', `/${href}`);
  });
}
