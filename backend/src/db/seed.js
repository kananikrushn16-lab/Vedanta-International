import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import * as cheerio from 'cheerio';
import { config } from '../config.js';
import { getDb, logActivity, recordVersion } from './database.js';
import { inspectMediaFile } from '../utils/imageMeta.js';
import { defaultSocialMediaConfig, ensureSocialMediaDefaults } from '../utils/socialConfig.js';

function getMimeType(ext) {
  const map = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.pdf': 'application/pdf',
  };
  return map[ext.toLowerCase()] || 'application/octet-stream';
}

function walkDir(dir, baseDir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDir(fullPath, baseDir));
    } else {
      const rel = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      results.push({ fullPath, rel, name: entry.name });
    }
  }
  return results;
}

function getMediaDimsMap(db) {
  const rows = db.prepare('SELECT file_path, width, height FROM media_files').all();
  const map = new Map();
  for (const r of rows) {
    map.set(r.file_path, { width: r.width, height: r.height });
  }
  return map;
}

function makeImgSlot(dimsMap, slot, label, url, alt = '', title = '') {
  const cleanUrl = url.split('?')[0];
  const dims = dimsMap.get(cleanUrl) || { width: null, height: null };
  return {
    slot,
    label,
    url: cleanUrl,
    alt,
    title,
    width: dims.width,
    height: dims.height,
    customWidth: '',
    customHeight: '',
    position: 'center center',
    fit: 'cover',
    alignment: 'center',
    crop: null,
  };
}

function defaultResponsive() {
  const mk = () => ({
    fontSize: '',
    imageWidth: '',
    imageHeight: '',
    sectionHeight: '',
    sectionWidth: '',
    padding: '',
    margin: '',
    alignment: '',
    columns: '',
    visible: true,
    imagePosition: 'center center',
  });
  return { desktop: mk(), tablet: mk(), mobile: mk() };
}

/** Shared responsive hero sizing (550px desktop, 480px tablet, 600px mobile) with per-page image framing. */
function heroResponsive({
  desktopPos = 'right center',
  tabletPos = '90% center',
  tabletPadding = '20px 0',
  mobilePos = '92% bottom',
  mobileSize = '120% auto',
  mobilePadding = '20px 0',
  mobileOverlay = 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 48%, rgba(221, 243, 255, 0.55) 64%, rgba(221, 243, 255, 0.08) 76%, rgba(221, 243, 255, 0) 86%)',
  smallPos = '95% bottom',
  smallSize = '132% auto',
  smallPadding = '14px 0',
  smallOverlay = 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 65%, rgba(221, 243, 255, 0.55) 74%, rgba(221, 243, 255, 0.08) 85%, rgba(221, 243, 255, 0) 93%)',
} = {}) {
  const base = defaultResponsive();
  return {
    desktop: { ...base.desktop, sectionWidth: '100%', sectionHeight: '550px', imagePosition: desktopPos },
    tablet: { ...base.tablet, sectionWidth: '100%', sectionHeight: '480px', minHeight: '480px', maxHeight: '480px', padding: tabletPadding, imagePosition: tabletPos },
    mobile: { ...base.mobile, sectionWidth: '100%', sectionHeight: '600px', minHeight: '600px', maxHeight: '600px', padding: mobilePadding, alignItems: 'flex-start', imagePosition: mobilePos, imageSize: mobileSize, overlayBackground: mobileOverlay },
    mobileSmall: { ...base.mobile, sectionWidth: '100%', sectionHeight: '600px', minHeight: '600px', maxHeight: '600px', padding: smallPadding, alignItems: 'flex-start', imagePosition: smallPos, imageSize: smallSize, overlayBackground: smallOverlay },
  };
}

function baseDesign(overrides = {}) {
  return {
    fontFamily: '',
    fontSize: '',
    fontWeight: '',
    textColor: '',
    headingColor: '',
    backgroundColor: '',
    backgroundImage: '',
    borderColor: '',
    borderRadius: '',
    shadow: '',
    alignment: '',
    textPosition: '',
    contentPosition: '',
    ...overrides,
  };
}

function baseLayout(overrides = {}) {
  return {
    sectionWidth: '100%',
    sectionHeight: '',
    maxWidth: '1240px',
    minHeight: '',
    paddingTop: '80px',
    paddingBottom: '80px',
    paddingLeft: '',
    paddingRight: '',
    marginTop: '0px',
    marginBottom: '0px',
    gap: '',
    columns: '',
    rows: '',
    alignment: 'center',
    position: 'relative',
    ...overrides,
  };
}

function extractPageSeo($, pageSlug, fileName, defaultOgImage) {
  const title = $('title').text().trim();
  const metaDesc = $('meta[name="description"]').attr('content') || '';
  const canonical = $('link[rel="canonical"]').attr('href') || `https://vedantainternational.com/${fileName}`;
  const h1 = $('h1').first().text().replace(/\s+/g, ' ').trim();
  const h2s = $('h2').map((_, el) => $(el).text().replace(/\s+/g, ' ').trim()).get();
  const h3s = $('h3').map((_, el) => $(el).text().replace(/\s+/g, ' ').trim()).get();

  return {
    seoTitle: title,
    metaDescription: metaDesc,
    urlSlug: fileName,
    focusKeyword: pageSlug === 'home' ? 'Vedanta International' : `${pageSlug} Vedanta International`,
    additionalKeywords: 'Indian spices export, Basmati rice export, pulses export India, agricultural commodities',
    canonicalUrl: canonical,
    robotsIndex: 'index',
    robotsFollow: 'follow',
    ogTitle: title,
    ogDescription: metaDesc,
    ogImage: defaultOgImage,
    twitterCard: 'summary_large_image',
    twitterTitle: title,
    twitterDescription: metaDesc,
    twitterImage: defaultOgImage,
    h1Heading: h1,
    h2Headings: h2s,
    h3Headings: h3s,
  };
}

function loadReferenceHtml(fileName) {
  const full = path.join(config.referenceSiteDir, fileName);
  const html = fs.readFileSync(full, 'utf8');
  return cheerio.load(html);
}

function extractWhyItems($) {
  return $('.why-card').map((_, el) => ({
    number: $(el).find('.why-number').text().trim(),
    title: $(el).find('.why-title').text().trim(),
    description: $(el).find('.why-desc').text().trim(),
    iconSvg: $(el).find('.why-icon-box svg').prop('outerHTML') || '',
  })).get();
}

function extractExportProcessSteps($, dimsMap) {
  return $('.process-panel').map((idx, el) => {
    const stepNum = idx + 1;
    const tabBtn = $(`#process-tab-${stepNum}`);
    const imgEl = $(el).find('img').first();
    const imgUrl = (imgEl.attr('src') || '').split('?')[0];
    const dims = dimsMap.get(imgUrl) || { width: null, height: null };
    return {
      step: stepNum,
      navTitle: tabBtn.find('.process-nav-title').text().trim(),
      badge: $(el).find('.process-badge-pill').text().trim(),
      cardBadge: $(el).find('.process-card-badge').text().trim(),
      title: $(el).find('.process-card-title').text().trim(),
      description: $(el).find('.process-card-desc').text().trim(),
      highlightsTitle: $(el).find('.process-highlights-title').text().trim(),
      deliverables: $(el).find('.process-checklist li span').map((_, s) => $(s).text().trim()).get(),
      image: imgUrl,
      imageAlt: imgEl.attr('alt') || '',
      imageWidth: dims.width,
      imageHeight: dims.height,
    };
  }).get();
}

export const DEFAULT_CATALOGUE_CATEGORIES = [
  {
    id: 'cat_spices',
    slug: 'spices',
    name: 'Spices',
    description: 'Whole spices, aromatic oilseeds, and precision-milled Indian spice powders graded for international wholesalers.',
    intro: 'Directly sourced from India’s premier spice belts across Gujarat, Rajasthan, Andhra Pradesh, and Kerala. Every lot undergoes multi-stage cleaning, Sortex grading, and moisture verification for reliable global container shipments.',
    image: 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
    bannerImage: 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
    imageAlt: 'Vedanta International Indian Spices Export Catalogue',
    sort_order: 1,
    seo: {
      seoTitle: 'Indian Spices Bulk Exporter | Vedanta International',
      metaDescription: 'Explore export-grade whole spices, culinary seeds, and fine spice powders from India. Sortex-cleaned lots shipped globally in FCL containers.',
      urlSlug: 'products/spices',
      h1Heading: 'Indian Spices',
      focusKeyword: 'Indian spices exporter',
      keywords: 'Indian spices exporter, cumin seeds bulk supplier, turmeric finger exporter, whole spices India',
      imageAlt: 'Indian Spices Export Collection — Vedanta International',
      canonicalUrl: 'https://vedantainternational.com/products/spices',
      robotsIndex: 'index',
      robotsFollow: 'follow',
      ogTitle: 'Spices Export Catalogue — Vedanta International',
      ogDescription: 'Bulk Indian spices, whole seeds, and ground spice powders supplied to international importers.',
      ogImage: 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
    },
  },
  {
    id: 'cat_pulses',
    slug: 'pulses',
    name: 'Pulses',
    description: 'Clean, protein-rich Indian pulses, split dals, chickpeas, and specialty export beans for global distribution.',
    intro: 'Export-standard pulses, chickpeas, lentils, and legumes sourced from major Indian agricultural mandis. Machine-cleaned and colour-sorted to deliver uniform size calibration and container-ready export packaging.',
    image: 'assets/images/03_PRODUCT_PAGE/product-pulses.webp',
    bannerImage: 'assets/images/03_PRODUCT_PAGE/product-pulses.webp',
    imageAlt: 'Vedanta International Indian Pulses and Legumes Export Catalogue',
    sort_order: 2,
    seo: {
      seoTitle: 'Indian Pulses & Dal Exporter | Vedanta International',
      metaDescription: 'Source export-quality Kabuli chickpeas, Toor dal, Masoor dal, Urad, Moong, and specialty beans from trusted Indian exporters.',
      urlSlug: 'products/pulses',
      h1Heading: 'Indian Pulses',
      focusKeyword: 'Indian pulses exporter',
      keywords: 'pulses exporter India, Kabuli chickpeas supplier, lentils dal bulk export India',
      imageAlt: 'Indian Pulses Export Collection — Vedanta International',
      canonicalUrl: 'https://vedantainternational.com/products/pulses',
      robotsIndex: 'index',
      robotsFollow: 'follow',
      ogTitle: 'Pulses Export Catalogue — Vedanta International',
      ogDescription: 'Graded Indian pulses, split lentils, chickpeas, and dry beans for wholesale food importers.',
      ogImage: 'assets/images/03_PRODUCT_PAGE/product-pulses.webp',
    },
  },
  {
    id: 'cat_rice',
    slug: 'rice',
    name: 'Rice',
    description: 'Aged long-grain aromatic Basmati and high-volume Non-Basmati rice tailored for retail and bulk buyers worldwide.',
    intro: 'Precision-milled Basmati (1121, 1401, 1509, 1718) and Non-Basmati rice (IR-64, Parmal, PR-11, PR-14) available in Raw, Steam, White Sella, and Golden Sella variants for Middle East, Europe, Africa, and APAC trade lanes.',
    image: 'assets/images/03_PRODUCT_PAGE/product-rice.webp',
    bannerImage: 'assets/images/03_PRODUCT_PAGE/product-rice.webp',
    imageAlt: 'Vedanta International Indian Basmati and Non-Basmati Rice Export Catalogue',
    sort_order: 3,
    seo: {
      seoTitle: 'Basmati & Non-Basmati Rice Exporter | Vedanta International',
      metaDescription: 'Export-grade 1121 Basmati, 1509, 1718, IR-64, and PR-11 rice from India. Raw, Steam, White Sella, and Golden Sella shipped globally.',
      urlSlug: 'products/rice',
      h1Heading: 'Indian Rice',
      focusKeyword: 'Indian Basmati rice exporter',
      keywords: '1121 Basmati rice exporter India, IR-64 non basmati rice supplier, Golden Sella Basmati bulk',
      imageAlt: 'Indian Rice Export Collection — Vedanta International',
      canonicalUrl: 'https://vedantainternational.com/products/rice',
      robotsIndex: 'index',
      robotsFollow: 'follow',
      ogTitle: 'Rice Export Catalogue — Vedanta International',
      ogDescription: 'Aged Basmati and Non-Basmati Indian rice varieties for international food distributors.',
      ogImage: 'assets/images/03_PRODUCT_PAGE/product-rice.webp',
    },
  },
];

export function ensureCategoryCatalogueDefaults(db) {
  const now = new Date().toISOString();
  const catCount = db.prepare('SELECT COUNT(*) as c FROM product_categories').get().c;
  const upsertCat = db.prepare(`
    INSERT INTO product_categories (
      id, slug, name, description, sort_order, is_visible,
      image, banner_image, intro, image_alt, seo_json,
      is_published, has_unpublished_changes, draft_data, published_data, updated_at, published_at
    ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, ?)
    ON CONFLICT(slug) DO UPDATE SET
      name = excluded.name,
      description = excluded.description,
      sort_order = excluded.sort_order,
      image = excluded.image,
      banner_image = excluded.banner_image,
      intro = excluded.intro,
      image_alt = excluded.image_alt,
      seo_json = excluded.seo_json,
      is_published = 1,
      has_unpublished_changes = 0,
      draft_data = excluded.draft_data,
      published_data = excluded.published_data,
      updated_at = excluded.updated_at,
      published_at = excluded.published_at
  `);

  for (const c of DEFAULT_CATALOGUE_CATEGORIES) {
    const existing = db.prepare('SELECT * FROM product_categories WHERE slug = ?').get(c.slug);
    const needsUpgrade = !existing || !existing.image || !existing.draft_data || existing.draft_data === '{}' || catCount === 0;
    if (needsUpgrade) {
      const dataObj = {
        id: c.id,
        slug: c.slug,
        name: c.name,
        description: c.description,
        intro: c.intro,
        image: c.image,
        bannerImage: c.bannerImage,
        imageAlt: c.imageAlt,
        sortOrder: c.sort_order,
        isVisible: true,
        seo: c.seo,
      };
      const jsonData = JSON.stringify(dataObj);
      upsertCat.run(
        c.id, c.slug, c.name, c.description, c.sort_order,
        c.image, c.bannerImage, c.intro, c.imageAlt, JSON.stringify(c.seo),
        jsonData, jsonData, now, now
      );
    }
  }

  // Upgrade legacy product SEO urlSlug/canonicalUrl ('product.html?product=...') to '/products/:cat/:slug' without touching custom values
  const prodRows = db.prepare('SELECT id, slug, category, draft_data, published_data FROM products').all();
  const updProd = db.prepare('UPDATE products SET draft_data = ?, published_data = ? WHERE id = ?');
  for (const row of prodRows) {
    let changed = false;
    const patch = (raw) => {
      if (!raw) return raw;
      const d = JSON.parse(raw);
      const seo = d.seo || {};
      if (!seo.urlSlug || seo.urlSlug.startsWith('product.html?')) {
        seo.urlSlug = `products/${row.category}/${row.slug}`;
        changed = true;
      }
      if (!seo.canonicalUrl || seo.canonicalUrl.includes('product.html?product=')) {
        seo.canonicalUrl = `https://vedantainternational.com/products/${row.category}/${row.slug}`;
        changed = true;
      }
      d.seo = seo;
      return JSON.stringify(d);
    };
    const nextDraft = patch(row.draft_data);
    const nextPub = patch(row.published_data);
    if (changed) {
      updProd.run(nextDraft, nextPub, row.id);
    }
  }
}

export function ensureAdvancedSeoSeeds(db) {
  const now = new Date().toISOString();
  const insertCfg = db.prepare(`
    INSERT OR IGNORE INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
    VALUES (?, ?, ?, 0, ?, ?)
  `);

  const intlDefault = {
    defaultHreflang: 'x-default',
    hreflangEnabled: true,
    geographicFocus: 'Global Bulk Importers & Agro-Commodity Distributors',
    markets: [
      { countryCode: 'US', countryName: 'United States', languageCode: 'en', hreflang: 'en-us', enabled: true, landingPageSlug: 'home', canonicalUrl: 'https://vedantainternational.com/index.html', metaTitle: 'Indian Spices, Basmati Rice & Pulses Exporter to USA | Vedanta International', metaDescription: 'FDA-compliant Indian spices, 1121 Basmati rice, and bulk pulses exported from India to US importers and distributors.', keywords: 'Indian spices exporter USA, Basmati rice importer USA, bulk pulses supplier USA' },
      { countryCode: 'GB', countryName: 'United Kingdom', languageCode: 'en', hreflang: 'en-gb', enabled: true, landingPageSlug: 'home', canonicalUrl: 'https://vedantainternational.com/index.html', metaTitle: 'Indian Spices & Basmati Rice Wholesale Exporter UK | Vedanta International', metaDescription: 'Export-grade Indian whole spices, ground turmeric, and long-grain Basmati rice supplied to UK wholesalers.', keywords: 'Indian spices supplier UK, 1121 Basmati rice exporter UK, wholesale Indian lentils UK' },
      { countryCode: 'AE', countryName: 'United Arab Emirates', languageCode: 'en', hreflang: 'en-ae', enabled: true, landingPageSlug: 'home', canonicalUrl: 'https://vedantainternational.com/index.html', metaTitle: 'Indian Spices, Rice & Pulses Exporter to UAE & GCC | Vedanta International', metaDescription: 'Direct container shipments from Mundra and JNPT to Jebel Ali for Basmati rice, cumin seeds, turmeric, and pulses.', keywords: 'Indian rice exporter Dubai, cumin seeds supplier UAE, pulses exporter Jebel Ali' },
      { countryCode: 'AU', countryName: 'Australia', languageCode: 'en', hreflang: 'en-au', enabled: true, landingPageSlug: 'products', canonicalUrl: 'https://vedantainternational.com/product.html', metaTitle: 'Bulk Indian Spices & Basmati Rice Exporter Australia | Vedanta International', metaDescription: 'Sortex-cleaned Indian spices, Basmati rice, and legumes packed for Australian food importers.', keywords: 'Indian spices exporter Australia, Basmati rice wholesale Australia' },
      { countryCode: 'CA', countryName: 'Canada', languageCode: 'en', hreflang: 'en-ca', enabled: true, landingPageSlug: 'products', canonicalUrl: 'https://vedantainternational.com/product.html', metaTitle: 'Indian Agro Commodities & Spices Exporter Canada | Vedanta International', metaDescription: 'Trusted Indian supplier of whole spices, spice powders, chickpeas, and Basmati rice to Canadian buyers.', keywords: 'Indian spice exporter Canada, bulk Basmati rice Canada' },
      { countryCode: 'DE', countryName: 'Germany', languageCode: 'de', hreflang: 'de-de', enabled: true, landingPageSlug: 'home', canonicalUrl: 'https://vedantainternational.com/index.html', metaTitle: 'Indische Gewürze & Basmati-Reis Exporteur Deutschland | Vedanta International', metaDescription: 'EU-MRL-geprüfte indische Gewürze, Kurkuma, Kreuzkümmel und Basmati-Reis direkt aus Indien.', keywords: 'Indische Gewürze Großhandel Deutschland, Basmati Reis Exporteur Indien' },
      { countryCode: 'FR', countryName: 'France', languageCode: 'fr', hreflang: 'fr-fr', enabled: true, landingPageSlug: 'home', canonicalUrl: 'https://vedantainternational.com/index.html', metaTitle: 'Exportateur Épices Indiennes & Riz Basmati France | Vedanta International', metaDescription: 'Fournisseur indien d’épices entières, riz Basmati 1121 et légumineuses pour importateurs européens.', keywords: 'importateur épices indiennes France, riz basmati Inde grossiste' },
      { countryCode: 'NL', countryName: 'Netherlands', languageCode: 'nl', hreflang: 'nl-nl', enabled: true, landingPageSlug: 'home', canonicalUrl: 'https://vedantainternational.com/index.html', metaTitle: 'Indian Spices & Rice Bulk Exporter Netherlands | Vedanta International', metaDescription: 'Rotterdam-bound FCL shipments of EU-compliant Indian cumin, turmeric, black pepper, and Basmati rice.', keywords: 'Indian spices importer Netherlands, bulk turmeric Rotterdam' },
      { countryCode: 'SA', countryName: 'Saudi Arabia', languageCode: 'ar', hreflang: 'ar-sa', enabled: true, landingPageSlug: 'products', canonicalUrl: 'https://vedantainternational.com/product.html', metaTitle: 'مصدّر الأرز البسمتي والتوابل الهندية إلى السعودية | Vedanta International', metaDescription: 'توريد الأرز البسمتي 1121 والتوابل والبقوليات الهندية عالية الجودة للمستوردين في المملكة العربية السعودية.', keywords: 'مورد أرز بسمتي الهند السعودية, توابل هندية بالجملة' },
      { countryCode: 'SG', countryName: 'Singapore', languageCode: 'en', hreflang: 'en-sg', enabled: true, landingPageSlug: 'products', canonicalUrl: 'https://vedantainternational.com/product.html', metaTitle: 'Indian Spices, Pulses & Rice Exporter Singapore | Vedanta International', metaDescription: 'Consistent Sortex-cleaned spices, fennel, cumin, and Basmati rice exported from India to Singapore hubs.', keywords: 'Indian spice supplier Singapore, non basmati rice exporter India Singapore' },
    ],
  };

  const localDefault = {
    businessName: 'Vedanta International',
    businessType: 'Export / International Trade Company',
    address: 'Ahmedabad, Gujarat',
    city: 'Ahmedabad',
    state: 'Gujarat',
    postalCode: '380001',
    country: 'India',
    phone: '+91 63559 25557',
    email: 'info@vedantainternational.com',
    description: 'Vedanta International is an India-based import and export trading company supplying Indian spices, Basmati & Non-Basmati rice, and pulses worldwide.',
    businessHours: 'Mo-Sa 09:00-18:00',
    logo: 'assets/images/vedanta-logo.svg',
    geographicTargeting: 'Gujarat, Maharashtra, Mundra Port, Kandla Port, Nhava Sheva (JNPT) & Global Export Markets',
    priceRange: 'B2B Bulk FOB / CIF / CFR',
    sameAs: [],
    schemaEnabled: true,
  };

  const googleDefault = {
    ga4MeasurementId: '',
    gtmContainerId: '',
    gscVerificationCode: '',
    gscPropertyUrl: 'https://vedantainternational.com/',
    gscAccessToken: '',
    ga4PropertyId: '',
    pagespeedApiKey: '',
    bingVerificationCode: '',
    bingSiteUrl: 'https://vedantainternational.com/',
  };

  insertCfg.run('international_seo', JSON.stringify(intlDefault), JSON.stringify(intlDefault), now, now);
  insertCfg.run('local_seo', JSON.stringify(localDefault), JSON.stringify(localDefault), now, now);
  insertCfg.run('google_integrations', JSON.stringify(googleDefault), JSON.stringify(googleDefault), now, now);

  // Backfill new AI SEO (AEO/GEO) & Sitemap defaults safely into existing global_seo rows if missing
  try {
    const gRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'global_seo'").get();
    if (gRow) {
      const gDraft = JSON.parse(gRow.draft_value || '{}');
      const gPub = JSON.parse(gRow.published_value || '{}');
      const defaultSitemapSettings = {
        includePages: true,
        includeCategories: true,
        includeProducts: true,
        includeBlogs: true,
      };
      const defaultAiSeo = {
        enabled: true,
        entitySummary: 'Vedanta International is an Indian B2B agricultural commodities exporter supplying bulk whole spices, spice powders, Basmati & Non-Basmati rice, and pulses worldwide.',
        keyProductsSummary: 'Indian Spices (Cumin, Turmeric, Cardamom, Black Pepper, Coriander, Red Chilli), Basmati & Non-Basmati Rice, Pulses & Chickpeas',
        faqEnabled: true,
        allowGptBot: true,
        allowClaudeBot: true,
        allowPerplexityBot: true,
        allowGoogleExtended: true,
        allowOaiSearchBot: true,
        applyCrawlerRulesToRobots: false,
        llmsTxt: `# Vedanta International\n> India-based B2B exporter of Indian spices, pulses, and Basmati & Non-Basmati rice.\n\n## Core Pages\n- Home: https://vedantainternational.com/index.html\n- About Us: https://vedantainternational.com/about.html\n- Products Catalogue: https://vedantainternational.com/product.html\n- Blog & Insights: https://vedantainternational.com/blog.html\n- Contact Us: https://vedantainternational.com/contact.html\n`,
      };
      let changed = false;
      if (!gDraft.sitemapSettings) { gDraft.sitemapSettings = defaultSitemapSettings; changed = true; }
      if (!gPub.sitemapSettings) { gPub.sitemapSettings = defaultSitemapSettings; changed = true; }
      if (!gDraft.aiSeo) { gDraft.aiSeo = defaultAiSeo; changed = true; }
      if (!gPub.aiSeo) { gPub.aiSeo = defaultAiSeo; changed = true; }
      if (changed) {
        db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ? WHERE key = 'global_seo'")
          .run(JSON.stringify(gDraft), JSON.stringify(gPub));
      }
    }
  } catch {
    // non-fatal
  }

  const kwCount = db.prepare('SELECT COUNT(*) as c FROM seo_keywords').get().c;
  if (kwCount === 0) {
    const starterKeywords = [
      { keyword: 'Indian spices exporter', group_name: 'Spices', intent: 'Commercial / Buyer', country_code: 'GLOBAL', is_primary: 1 },
      { keyword: 'basmati rice exporter from India', group_name: 'Rice', intent: 'Commercial / Buyer', country_code: 'GLOBAL', is_primary: 1 },
      { keyword: 'pulses supplier India', group_name: 'Pulses', intent: 'Commercial / Buyer', country_code: 'GLOBAL', is_primary: 1 },
      { keyword: 'bulk food exporter India', group_name: 'Global Trade', intent: 'Transactional / Bulk Quote', country_code: 'GLOBAL', is_primary: 1 },
      { keyword: '1121 basmati rice wholesale supplier', group_name: 'Rice', intent: 'Transactional / Bulk Quote', country_code: 'AE', is_primary: 0 },
      { keyword: 'cumin seeds jeera exporter Gujarat India', group_name: 'Spices', intent: 'Transactional / Bulk Quote', country_code: 'US', is_primary: 0 },
      { keyword: 'high curcumin turmeric finger exporter', group_name: 'Spices', intent: 'Commercial / Buyer', country_code: 'DE', is_primary: 0 },
      { keyword: 'kabuli chickpeas exporter India', group_name: 'Pulses', intent: 'Transactional / Bulk Quote', country_code: 'GB', is_primary: 0 },
      { keyword: 'Agricultural products exporter India', group_name: 'Core Export', intent: 'Commercial', country_code: 'GLOBAL', is_primary: 0 },
    ];
    const insKw = db.prepare(`
      INSERT INTO seo_keywords (id, keyword, group_name, intent, country_code, language, is_primary, notes, created_at)
      VALUES (?, ?, ?, ?, ?, 'en', ?, 'Curated B2B export buyer-intent keyword', ?)
    `);
    starterKeywords.forEach((k, idx) => {
      insKw.run(`kw_seed_${idx + 1}`, k.keyword, k.group_name, k.intent, k.country_code, k.is_primary, now);
    });
  }
}

export function seedAll({ force = false } = {}) {
  const db = getDb();
  const now = new Date().toISOString();

  // 1. Seed Media Library from reference-site/assets
  const mediaCount = db.prepare('SELECT COUNT(*) as c FROM media_files').get().c;
  if (mediaCount === 0 || force) {
    if (force) db.exec('DELETE FROM media_files');
    const assetsDir = path.join(config.referenceSiteDir, 'assets');
    const files = walkDir(assetsDir, config.referenceSiteDir);
    const insertMedia = db.prepare(`
      INSERT OR IGNORE INTO media_files (
        id, file_path, original_name, source, folder, mime_type, format,
        file_size, width, height, alt_text, title, description, is_archived, created_at, updated_at
      ) VALUES (?, ?, ?, 'reference', ?, ?, ?, ?, ?, ?, ?, ?, '', 0, ?, ?)
    `);

    for (const f of files) {
      const ext = path.extname(f.name);
      const meta = inspectMediaFile(f.fullPath);
      const parts = f.rel.split('/');
      const folder = parts.length >= 3 ? parts[2] : parts[1] || 'assets';
      const baseTitle = path.basename(f.name, ext).replace(/[-_]+/g, ' ');
      insertMedia.run(
        `med_${crypto.createHash('md5').update(f.rel).digest('hex').slice(0, 10)}`,
        f.rel,
        f.name,
        folder,
        getMimeType(ext),
        meta.format,
        meta.fileSize,
        meta.width,
        meta.height,
        baseTitle,
        baseTitle,
        now,
        now
      );
    }
  }

  const dimsMap = getMediaDimsMap(db);

  // 2. Seed Product Categories & 39 Products from reference-site/js/products-data.js
  const prodCount = db.prepare('SELECT COUNT(*) as c FROM products').get().c;
  if (prodCount === 0 || force) {
    if (force) {
      db.exec('DELETE FROM products');
      db.exec('DELETE FROM product_categories');
    }

    const insertCat = db.prepare(`
      INSERT OR IGNORE INTO product_categories (
        id, slug, name, description, sort_order, is_visible,
        image, banner_image, intro, image_alt, seo_json,
        is_published, has_unpublished_changes, draft_data, published_data, updated_at, published_at
      ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, ?)
    `);
    for (const c of DEFAULT_CATALOGUE_CATEGORIES) {
      const dataObj = {
        id: c.id,
        slug: c.slug,
        name: c.name,
        description: c.description,
        intro: c.intro,
        image: c.image,
        bannerImage: c.bannerImage,
        imageAlt: c.imageAlt,
        sortOrder: c.sort_order,
        isVisible: true,
        seo: c.seo,
      };
      const jsonData = JSON.stringify(dataObj);
      insertCat.run(
        c.id, c.slug, c.name, c.description, c.sort_order,
        c.image, c.bannerImage, c.intro, c.imageAlt, JSON.stringify(c.seo),
        jsonData, jsonData, now, now
      );
    }

    const productsJsPath = path.join(config.referenceSiteDir, 'js', 'products-data.js');
    const code = fs.readFileSync(productsJsPath, 'utf8');
    const sandbox = {};
    vm.runInNewContext(`${code}\nthis.__PRODUCTS__ = PRODUCTS_DATA;`, sandbox);
    const productsList = sandbox.__PRODUCTS__ || [];

    const insertProd = db.prepare(`
      INSERT OR IGNORE INTO products (
        id, slug, category, subcategory, sort_order, published_sort_order, is_visible,
        draft_data, published_data, has_unpublished_changes, created_at, updated_at, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 0, ?, ?, ?)
    `);

    productsList.forEach((p, idx) => {
      const dims = dimsMap.get(p.image) || { width: null, height: null };
      const prodObj = {
        id: p.id,
        slug: p.id,
        name: p.name,
        category: p.category,
        subcategory: p.subcategory || '',
        image: p.image,
        additionalImages: [],
        imageWidth: dims.width,
        imageHeight: dims.height,
        imageAlt: `${p.name} — Vedanta International Export Product`,
        shortDesc: p.shortDesc,
        detailedDesc: '',
        origin: p.origin,
        varieties: '',
        purity: p.purity,
        moisture: p.moisture,
        admixture: p.admixture,
        packaging: p.packaging,
        moq: p.moq,
        hsCode: '',
        certifications: '',
        incoterms: p.incoterms,
        isVisible: true,
        sortOrder: idx + 1,
        seo: {
          seoTitle: `${p.name} | Vedanta International`.slice(0, 60),
          metaDescription: `Source ${p.name} from ${p.origin} with Vedanta International. ${p.shortDesc}`.slice(0, 158),
          urlSlug: `products/${p.category}/${p.id}`,
          focusKeyword: `${p.name} exporter India`,
          keywords: `${p.name}, Indian ${p.category} exporter, ${p.origin}`,
          additionalKeywords: `${p.name} wholesale, ${p.category} supplier India`,
          imageAlt: `${p.name} — ${p.category} exported by Vedanta International`,
          canonicalUrl: `https://vedantainternational.com/products/${p.category}/${p.id}`,
          ogTitle: `${p.name} — Vedanta International`,
          ogDescription: p.shortDesc,
          ogImage: p.image,
          schemaEnabled: true,
        },
      };
      const jsonStr = JSON.stringify(prodObj);
      insertProd.run(p.id, p.id, p.category, p.subcategory || '', idx + 1, idx + 1, jsonStr, jsonStr, now, now, now);
    });
  }

  // 3. Seed Blog Categories & Blogs from reference-site/data/blogs.json
  const blogCount = db.prepare('SELECT COUNT(*) as c FROM blogs').get().c;
  if (blogCount === 0 || force) {
    if (force) {
      db.exec('DELETE FROM blogs');
      db.exec('DELETE FROM blog_categories');
    }

    const blogCats = [
      { id: 'bcat_products', slug: 'products', name: 'Products', description: 'Commodity specifications, grades, and spice/grain export guides.', sort_order: 1 },
      { id: 'bcat_logistics', slug: 'logistics-shipping', name: 'Logistics & Shipping', description: 'Ocean freight, air cargo, and container handling insights.', sort_order: 2 },
      { id: 'bcat_customs', slug: 'customs-compliance', name: 'Customs & Compliance', description: 'Export documentation, IEC, phytosanitary and customs clearance.', sort_order: 3 },
      { id: 'bcat_trade', slug: 'trade-laws', name: 'Trade & Laws', description: 'Foreign trade policy, tariffs, and international trade regulations.', sort_order: 4 },
    ];
    const insertBCat = db.prepare(`
      INSERT OR IGNORE INTO blog_categories (id, slug, name, description, sort_order) VALUES (?, ?, ?, ?, ?)
    `);
    for (const c of blogCats) {
      insertBCat.run(c.id, c.slug, c.name, c.description, c.sort_order);
    }

    const blogsJsonPath = path.join(config.referenceSiteDir, 'data', 'blogs.json');
    const blogsList = JSON.parse(fs.readFileSync(blogsJsonPath, 'utf8'));

    const insertBlog = db.prepare(`
      INSERT OR IGNORE INTO blogs (
        id, slug, category, status, scheduled_at, draft_data, published_data,
        has_unpublished_changes, created_at, updated_at, published_at
      ) VALUES (?, ?, ?, ?, NULL, ?, ?, 0, ?, ?, ?)
    `);

    for (const b of blogsList) {
      const dims = dimsMap.get(b.image) || { width: null, height: null };
      const blogObj = {
        id: b.id,
        title: b.title,
        slug: b.slug,
        category: b.category,
        date: b.date,
        dateFormatted: b.dateFormatted || b.date,
        readTime: b.readTime || '5 min read',
        author: b.author || 'Vedanta International Trade Desk',
        image: b.image,
        imageWidth: dims.width,
        imageHeight: dims.height,
        imageAlt: b.title,
        shortDesc: b.shortDesc,
        content: b.content,
        status: b.status || 'published',
        scheduledAt: null,
        seo: {
          seoTitle: b.seoTitle || `${b.title} | Vedanta International`,
          metaDescription: b.seoDesc || b.shortDesc,
          urlSlug: `blog/${b.slug}.html`,
          focusKeyword: b.title.split(':')[0],
          additionalKeywords: `${b.category}, Vedanta International, Indian export`,
          imageAlt: b.title,
          canonicalUrl: `https://vedantainternational.com/blog/${b.slug}.html`,
          ogTitle: b.title,
          ogDescription: b.shortDesc,
          ogImage: b.image,
          articleSchemaEnabled: true,
        },
      };
      const jsonStr = JSON.stringify(blogObj);
      insertBlog.run(b.id, b.slug, b.category, b.status || 'published', jsonStr, jsonStr, now, now, now);
    }
  }

  // 4. Seed the EXACT 5 Pages with real extracted sections
  const pageCount = db.prepare('SELECT COUNT(*) as c FROM pages').get().c;
  if (pageCount === 0 || force) {
    if (force) db.exec('DELETE FROM pages');

    const $home = loadReferenceHtml('index.html');
    const $about = loadReferenceHtml('about.html');
    const $product = loadReferenceHtml('product.html');
    const $blog = loadReferenceHtml('blog.html');
    const $contact = loadReferenceHtml('contact.html');

    const pagesData = [
      // 1. HOME PAGE
      {
        id: 'page_home',
        slug: 'home',
        file_name: 'index.html',
        title: 'Home Page',
        sort_order: 1,
        seo: extractPageSeo($home, 'home', 'index.html', 'assets/images/01_HOME_PAGE/Vedant_Home_Hero_Background_HD.jpg'),
        sections: [
          {
            id: 'home-hero',
            type: 'hero',
            selector: '.home-hero-section',
            name: 'Hero Section',
            visible: true,
            order: 1,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: false, imageMode: 'background' },
            content: {
              badge: $home('.home-hero-badge').text().trim(),
              heading: $home('.home-hero-heading').text().replace(/\s+/g, ' ').trim(),
              headingHtml: $home('.home-hero-heading').html().trim(),
              subheading: '',
              paragraphs: [$home('.home-hero-desc').text().replace(/\s+/g, ' ').trim()],
              buttons: $home('.home-hero-actions a').map((_, a) => ({
                text: $home(a).text().replace(/\s+/g, ' ').trim(),
                link: $home(a).attr('href') || '',
                style: $home(a).hasClass('btn-primary') ? 'primary' : 'secondary',
              })).get(),
              items: [],
              stats: [],
            },
            images: [
              {
                ...makeImgSlot(dimsMap, 'background', 'Hero Background Image', 'assets/images/01_HOME_PAGE/Vedant_Home_Hero_Background_HD.jpg', 'Vedanta International Global Trade Hero', 'Home Hero Background'),
                position: 'right center',
                fit: 'cover',
              },
            ],
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'left', textPosition: 'left', contentPosition: 'center' }),
            layout: baseLayout({ sectionWidth: '100%', sectionHeight: '550px', minHeight: '500px', maxHeight: '550px', paddingTop: '40px', paddingBottom: '40px' }),
            responsive: heroResponsive({
              desktopPos: 'right center',
              tabletPos: '90% center',
              tabletPadding: '32px 0',
              mobilePos: '92% bottom',
              mobileSize: '115% auto',
              mobilePadding: '20px 0',
              mobileOverlay: 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 46%, rgba(221, 243, 255, 0.55) 58%, rgba(221, 243, 255, 0.08) 72%, rgba(221, 243, 255, 0) 85%)',
              smallPos: '96% bottom',
              smallSize: '122% auto',
              smallPadding: '12px 0',
              smallOverlay: 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 68%, rgba(221, 243, 255, 0.55) 76%, rgba(221, 243, 255, 0.08) 86%, rgba(221, 243, 255, 0) 94%)',
            }),
          },
          {
            id: 'home-trust-strip',
            type: 'trust-strip',
            selector: '.trust-strip',
            name: 'Trust Strip Bar',
            visible: true,
            order: 2,
            controls: { hasBadge: false, hasHeading: false, hasSubheading: false, hasParagraphs: false, hasButtons: false, hasImages: false, hasItems: true, hasStats: false, imageMode: 'none' },
            content: {
              badge: '',
              heading: '',
              subheading: '',
              paragraphs: [],
              buttons: [],
              items: $home('.trust-item span').map((_, s) => ({ title: $home(s).text().trim(), icon: 'check' })).get(),
              stats: [],
            },
            images: [],
            design: baseDesign({ fontFamily: 'Inter', alignment: 'center' }),
            layout: baseLayout({ paddingTop: '18px', paddingBottom: '18px', columns: '3' }),
            responsive: defaultResponsive(),
          },
          {
            id: 'home-intro',
            type: 'intro',
            selector: '.intro-section',
            name: 'Company Overview Section',
            visible: true,
            order: 3,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: true, imageMode: 'foreground' },
            content: {
              badge: $home('.intro-section .section-tag').text().trim(),
              heading: $home('.intro-section .section-title').text().trim(),
              subheading: '',
              paragraphs: $home('.intro-content > p').map((_, p) => $home(p).text().replace(/\s+/g, ' ').trim()).get(),
              buttons: $home('.intro-cta a').map((_, a) => ({
                text: $home(a).text().replace(/\s+/g, ' ').trim(),
                link: $home(a).attr('href') || 'about.html',
                style: 'primary',
              })).get(),
              items: [],
              stats: $home('.intro-stats-row .stat-item').map((_, st) => ({
                number: $home(st).find('.stat-number').text().trim(),
                label: $home(st).find('.stat-label').text().trim(),
              })).get(),
            },
            images: [
              makeImgSlot(
                dimsMap,
                'featured',
                'Company Overview Image',
                $home('.intro-img-frame img').attr('src'),
                $home('.intro-img-frame img').attr('alt') || '',
                'Vedanta International Corporate Operations'
              ),
            ],
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'left' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px', columns: '2', gap: '48px' }),
            responsive: defaultResponsive(),
          },
          {
            id: 'home-products-showcase',
            type: 'products-showcase',
            selector: '.products-showcase-section',
            name: 'Our Main Export Products (3 Categories)',
            visible: true,
            order: 4,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: true, hasStats: false, imageMode: 'cards' },
            content: {
              badge: $home('.products-showcase-section .section-tag').text().trim(),
              heading: $home('.products-showcase-section .section-title').text().trim(),
              subheading: '',
              paragraphs: [$home('.products-showcase-section .section-description').text().replace(/\s+/g, ' ').trim()],
              buttons: [
                {
                  text: $home('.products-showcase-section > .container > .text-center a').text().replace(/\s+/g, ' ').trim(),
                  link: $home('.products-showcase-section > .container > .text-center a').attr('href') || 'product.html',
                  style: 'primary',
                },
              ],
              items: $home('.home-products-grid .product-card').map((_, card) => {
                const imgSrc = ($home(card).find('.product-thumb img').attr('src') || '').split('?')[0];
                const d = dimsMap.get(imgSrc) || { width: null, height: null };
                return {
                  badge: $home(card).find('.product-category-badge').text().trim(),
                  title: $home(card).find('.product-title').text().trim(),
                  description: $home(card).find('.product-desc').text().replace(/\s+/g, ' ').trim(),
                  pills: $home(card).find('.spec-pill').map((__, sp) => $home(sp).text().trim()).get(),
                  buttonText: $home(card).find('.product-actions a').text().trim(),
                  buttonLink: $home(card).find('.product-actions a').attr('href') || 'product.html',
                  image: imgSrc,
                  imageAlt: $home(card).find('.product-thumb img').attr('alt') || '',
                  imageWidth: d.width,
                  imageHeight: d.height,
                };
              }).get(),
              stats: [],
            },
            images: $home('.home-products-grid .product-card').map((idx, card) => {
              const imgSrc = ($home(card).find('.product-thumb img').attr('src') || '').split('?')[0];
              const title = $home(card).find('.product-title').text().trim();
              return makeImgSlot(dimsMap, `category-${idx}`, `${title} Category Image`, imgSrc, $home(card).find('.product-thumb img').attr('alt') || '', title);
            }).get(),
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'center' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px', columns: '3', gap: '28px' }),
            responsive: defaultResponsive(),
          },
          {
            id: 'home-why-choose',
            type: 'why-choose',
            selector: '.why-choose-section',
            name: 'Why Choose Vedanta International (12 Strengths)',
            visible: true,
            order: 5,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: false, hasImages: false, hasItems: true, hasStats: false, imageMode: 'none' },
            content: {
              badge: $home('.why-choose-section .section-tag').text().trim(),
              heading: $home('.why-choose-section .section-title').text().trim(),
              subheading: '',
              paragraphs: [$home('.why-choose-section .section-description').text().replace(/\s+/g, ' ').trim()],
              buttons: [],
              items: extractWhyItems($home),
              stats: [],
            },
            images: [],
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'center' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px', columns: '4', rows: '3', gap: '24px' }),
            responsive: defaultResponsive(),
          },
          {
            id: 'home-export-process',
            type: 'export-process',
            selector: '.export-process-section',
            name: 'Our Export Process (6 Interactive Steps)',
            visible: true,
            order: 6,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: false, hasImages: true, hasItems: true, hasStats: false, imageMode: 'steps' },
            content: {
              badge: $home('.export-process-section .section-tag').text().trim(),
              heading: $home('.export-process-section .section-title').text().trim(),
              subheading: '',
              paragraphs: [$home('.export-process-section .section-description').text().replace(/\s+/g, ' ').trim()],
              buttons: [],
              items: extractExportProcessSteps($home, dimsMap),
              stats: [],
            },
            images: extractExportProcessSteps($home, dimsMap).map((st) =>
              makeImgSlot(dimsMap, `step-${st.step}`, `Step 0${st.step}: ${st.title}`, st.image, st.imageAlt, st.title)
            ),
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'center' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px' }),
            responsive: defaultResponsive(),
          },
        ],
      },

      // 2. ABOUT US PAGE
      {
        id: 'page_about',
        slug: 'about',
        file_name: 'about.html',
        title: 'About Us',
        sort_order: 2,
        seo: extractPageSeo($about, 'about', 'about.html', 'assets/images/02_ABOUT_US/Vedant_About_Us_Background_HD.png'),
        sections: [
          {
            id: 'about-hero',
            type: 'hero',
            selector: '.about-hero-section',
            name: 'About Us Hero Section',
            visible: true,
            order: 1,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: false, imageMode: 'background' },
            content: {
              badge: $about('.about-hero-badge').text().trim(),
              heading: $about('.about-hero-heading').text().replace(/\s+/g, ' ').trim(),
              headingHtml: $about('.about-hero-heading').html().trim(),
              subheading: '',
              paragraphs: [$about('.about-hero-desc').text().replace(/\s+/g, ' ').trim()],
              buttons: $about('.about-hero-actions a').map((_, a) => ({
                text: $about(a).text().replace(/\s+/g, ' ').trim(),
                link: $about(a).attr('href') || '#story',
                style: 'primary',
              })).get(),
              items: [],
              stats: [],
            },
            images: [
              {
                ...makeImgSlot(dimsMap, 'background', 'About Hero Background', 'assets/images/02_ABOUT_US/Vedant_About_Us_Background_HD.png', 'Vedanta International About Us Hero', 'About Us Hero Background'),
                position: 'right center',
                fit: 'cover',
              },
            ],
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'left' }),
            layout: baseLayout({ sectionWidth: '100%', sectionHeight: '550px', minHeight: '500px', maxHeight: '550px', paddingTop: '24px', paddingBottom: '24px' }),
            responsive: heroResponsive({
              desktopPos: 'right center',
              tabletPos: '85% center',
              tabletPadding: '20px 0',
              mobilePos: '92% bottom',
              mobileSize: '118% auto',
              mobilePadding: '20px 0',
              smallPos: '92% bottom',
              smallSize: '132% auto',
              smallPadding: '16px 0',
              smallOverlay: 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 63%, rgba(221, 243, 255, 0.55) 74%, rgba(221, 243, 255, 0.08) 85%, rgba(221, 243, 255, 0) 93%)',
            }),
          },
          {
            id: 'about-overview',
            type: 'intro',
            selector: '.intro-section',
            name: 'Company Overview Section',
            visible: true,
            order: 2,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: false, imageMode: 'foreground' },
            content: {
              badge: $about('.intro-section .section-tag').text().trim(),
              heading: $about('.intro-section .section-title').text().trim(),
              subheading: '',
              paragraphs: $about('.intro-content > p').map((_, p) => $about(p).text().replace(/\s+/g, ' ').trim()).get(),
              buttons: $about('.intro-cta a').map((_, a) => ({
                text: $about(a).text().replace(/\s+/g, ' ').trim(),
                link: $about(a).attr('href') || '#story',
                style: 'primary',
              })).get(),
              items: [],
              stats: [],
            },
            images: [
              makeImgSlot(dimsMap, 'featured', 'Company Overview Image', $about('.intro-img-frame img').attr('src'), $about('.intro-img-frame img').attr('alt') || '', 'Company Overview'),
            ],
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'left' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px', columns: '2', gap: '48px' }),
            responsive: defaultResponsive(),
          },
          {
            id: 'about-story',
            type: 'story',
            selector: '.story-section',
            name: 'Our Journey / Story Section',
            visible: true,
            order: 3,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: false, imageMode: 'foreground' },
            content: {
              badge: $about('.story-section .section-tag').text().trim(),
              heading: $about('.story-section .section-title').text().trim(),
              subheading: '',
              paragraphs: $about('.story-content > p').map((_, p) => $about(p).text().replace(/\s+/g, ' ').trim()).get(),
              buttons: $about('.story-content a').map((_, a) => ({
                text: $about(a).text().replace(/\s+/g, ' ').trim(),
                link: $about(a).attr('href') || 'contact.html',
                style: 'primary',
              })).get(),
              items: [],
              stats: [],
            },
            images: [
              makeImgSlot(dimsMap, 'featured', 'Our Story Image', $about('.story-img-main img').attr('src'), $about('.story-img-main img').attr('alt') || '', 'Our Story'),
            ],
            design: baseDesign({ fontFamily: 'Poppins', backgroundColor: '#F8F8F8', alignment: 'left' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px', columns: '2', gap: '48px' }),
            responsive: defaultResponsive(),
          },
          {
            id: 'about-vision-mission',
            type: 'vision-mission',
            selector: 'section:has(.vision-mission-grid)',
            name: 'Our Vision & Mission',
            visible: true,
            order: 4,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: false, hasImages: false, hasItems: true, hasStats: false, imageMode: 'none' },
            content: {
              badge: $about('.vision-mission-grid').closest('section').find('.section-header .section-tag').text().trim(),
              heading: $about('.vision-mission-grid').closest('section').find('.section-header .section-title').text().trim(),
              subheading: '',
              paragraphs: [$about('.vision-mission-grid').closest('section').find('.section-header .section-description').text().replace(/\s+/g, ' ').trim()],
              buttons: [],
              items: $about('.vm-card').map((_, card) => ({
                tag: $about(card).find('.section-tag').text().trim(),
                title: $about(card).find('.vm-title').text().trim(),
                description: $about(card).find('.vm-text').text().replace(/\s+/g, ' ').trim(),
              })).get(),
              stats: [],
            },
            images: [],
            design: baseDesign({ fontFamily: 'Poppins', backgroundColor: '#FFFFFF', alignment: 'center' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px', columns: '2', gap: '32px' }),
            responsive: defaultResponsive(),
          },
          {
            id: 'about-why-choose',
            type: 'why-choose',
            selector: '.why-choose-section',
            name: 'Why Choose Vedanta International (12 Strengths)',
            visible: true,
            order: 5,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: false, hasImages: false, hasItems: true, hasStats: false, imageMode: 'none' },
            content: {
              badge: $about('.why-choose-section .section-tag').text().trim(),
              heading: $about('.why-choose-section .section-title').text().trim(),
              subheading: '',
              paragraphs: [$about('.why-choose-section .section-description').text().replace(/\s+/g, ' ').trim()],
              buttons: [],
              items: extractWhyItems($about),
              stats: [],
            },
            images: [],
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'center' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px', columns: '4', rows: '3', gap: '24px' }),
            responsive: defaultResponsive(),
          },
          {
            id: 'about-export-process',
            type: 'export-process',
            selector: '.export-process-section',
            name: 'Our Export Process (6 Interactive Steps)',
            visible: true,
            order: 6,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: false, hasImages: true, hasItems: true, hasStats: false, imageMode: 'steps' },
            content: {
              badge: $about('.export-process-section .section-tag').text().trim(),
              heading: $about('.export-process-section .section-title').text().trim(),
              subheading: '',
              paragraphs: [$about('.export-process-section .section-description').text().replace(/\s+/g, ' ').trim()],
              buttons: [],
              items: extractExportProcessSteps($about, dimsMap),
              stats: [],
            },
            images: extractExportProcessSteps($about, dimsMap).map((st) =>
              makeImgSlot(dimsMap, `step-${st.step}`, `Step 0${st.step}: ${st.title}`, st.image, st.imageAlt, st.title)
            ),
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'center' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px' }),
            responsive: defaultResponsive(),
          },
        ],
      },

      // 3. PRODUCTS PAGE
      {
        id: 'page_products',
        slug: 'products',
        file_name: 'product.html',
        title: 'Products',
        sort_order: 3,
        seo: extractPageSeo($product, 'products', 'product.html', 'assets/images/03_PRODUCT_PAGE/MK_Product_Hero_Quality_Books_2048px.png'),
        sections: [
          {
            id: 'products-hero',
            type: 'hero',
            selector: '.product-hero-section',
            name: 'Products Hero Section',
            visible: true,
            order: 1,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: true, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: false, imageMode: 'background' },
            content: {
              badge: $product('.product-hero-badge').text().trim(),
              heading: 'Our Products',
              subheading: $product('.product-hero-subheading').text().trim(),
              paragraphs: [$product('.product-hero-desc').text().replace(/\s+/g, ' ').trim()],
              buttons: $product('.product-hero-actions a').map((_, a) => ({
                text: $product(a).text().replace(/\s+/g, ' ').trim(),
                link: $product(a).attr('href') || '',
                style: $product(a).hasClass('btn-primary') ? 'primary' : 'secondary',
              })).get(),
              items: [],
              stats: [],
            },
            images: [
              {
                ...makeImgSlot(dimsMap, 'background', 'Product Hero Background', 'assets/images/03_PRODUCT_PAGE/MK_Product_Hero_Quality_Books_2048px.png', 'Vedanta International Products Hero', 'Product Hero Background'),
                position: 'right 76%',
                fit: 'cover',
              },
            ],
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'left' }),
            layout: baseLayout({ sectionWidth: '100%', sectionHeight: '550px', minHeight: '500px', maxHeight: '550px', paddingTop: '20px', paddingBottom: '20px' }),
            responsive: heroResponsive({
              desktopPos: 'right 76%',
              tabletPos: 'right center',
              tabletPadding: '12px 0',
              mobilePos: '100% bottom',
              mobileSize: '120% auto',
              mobilePadding: '14px 0',
              smallPos: '100% bottom',
              smallSize: '138% auto',
              smallPadding: '10px 0',
              smallOverlay: 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 66%, rgba(221, 243, 255, 0.55) 74%, rgba(221, 243, 255, 0.08) 85%, rgba(221, 243, 255, 0) 93%)',
            }),
          },
          {
            id: 'products-catalog',
            type: 'product-catalog',
            selector: '#productGridSection',
            name: 'Interactive Products Catalog Grid (39 Commodities)',
            visible: true,
            order: 2,
            controls: { hasBadge: false, hasHeading: false, hasSubheading: false, hasParagraphs: false, hasButtons: false, hasImages: false, hasItems: true, hasStats: false, imageMode: 'none' },
            content: {
              badge: 'Catalog',
              heading: 'Interactive Products Catalog',
              subheading: 'Managed dynamically via Products Management',
              paragraphs: [],
              buttons: [],
              items: $product('.filter-btn').map((_, b) => ({
                filter: $product(b).attr('data-filter'),
                label: $product(b).text().trim(),
              })).get(),
              stats: [],
            },
            images: [],
            design: baseDesign({ fontFamily: 'Inter', backgroundColor: '#F8F8F8' }),
            layout: baseLayout({ paddingTop: '60px', paddingBottom: '80px', columns: '3', gap: '28px' }),
            responsive: defaultResponsive(),
          },
        ],
      },

      // 4. BLOG PAGE
      {
        id: 'page_blog',
        slug: 'blog',
        file_name: 'blog.html',
        title: 'Blog',
        sort_order: 4,
        seo: extractPageSeo($blog, 'blog', 'blog.html', 'assets/images/04_BLOG_PAGE/Vedant_Blog_Hero_Original_2048x768.png'),
        sections: [
          {
            id: 'blog-hero',
            type: 'hero',
            selector: '.blog-hero-section',
            name: 'Blog Hero Section',
            visible: true,
            order: 1,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: false, imageMode: 'background' },
            content: {
              badge: $blog('.blog-hero-badge').text().trim(),
              heading: $blog('.blog-hero-heading').text().replace(/\s+/g, ' ').trim(),
              headingHtml: $blog('.blog-hero-heading').html().trim(),
              subheading: '',
              paragraphs: [$blog('.blog-hero-desc').text().replace(/\s+/g, ' ').trim()],
              buttons: $blog('.blog-hero-actions a').map((_, a) => ({
                text: $blog(a).text().replace(/\s+/g, ' ').trim(),
                link: $blog(a).attr('href') || '',
                style: $blog(a).hasClass('btn-primary') ? 'primary' : 'secondary',
              })).get(),
              items: [],
              stats: [],
            },
            images: [
              {
                ...makeImgSlot(dimsMap, 'background', 'Blog Hero Background', 'assets/images/04_BLOG_PAGE/Vedant_Blog_Hero_Original_2048x768.png', 'Vedanta International Trade Blog Hero', 'Blog Hero Background'),
                position: 'right 72%',
                fit: 'cover',
              },
            ],
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'left' }),
            layout: baseLayout({ sectionWidth: '100%', sectionHeight: '550px', minHeight: '500px', maxHeight: '550px', paddingTop: '24px', paddingBottom: '24px' }),
            responsive: heroResponsive({
              desktopPos: 'right 72%',
              tabletPos: '92% center',
              tabletPadding: '20px 0',
              mobilePos: '95% bottom',
              mobileSize: '125% auto',
              mobilePadding: '20px 0',
              mobileOverlay: 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 46%, rgba(221, 243, 255, 0.55) 64%, rgba(221, 243, 255, 0.08) 76%, rgba(221, 243, 255, 0) 86%)',
              smallPos: '95% bottom',
              smallSize: '124% auto',
              smallPadding: '10px 0',
              smallOverlay: 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 68%, rgba(221, 243, 255, 0.55) 76%, rgba(221, 243, 255, 0.08) 86%, rgba(221, 243, 255, 0) 94%)',
            }),
          },
          {
            id: 'blog-categories',
            type: 'blog-categories',
            selector: '.blog-category-section',
            name: 'Blog Category Navigation Bar',
            visible: true,
            order: 2,
            controls: { hasBadge: false, hasHeading: false, hasSubheading: false, hasParagraphs: false, hasButtons: false, hasImages: false, hasItems: true, hasStats: false, imageMode: 'none' },
            content: {
              badge: '',
              heading: '',
              subheading: '',
              paragraphs: [],
              buttons: [],
              items: $blog('.category-pill-btn').map((_, b) => ({
                filter: $blog(b).attr('data-filter'),
                label: $blog(b).text().trim(),
              })).get(),
              stats: [],
            },
            images: [],
            design: baseDesign({ fontFamily: 'Inter', alignment: 'center' }),
            layout: baseLayout({ paddingTop: '24px', paddingBottom: '24px' }),
            responsive: defaultResponsive(),
          },
          {
            id: 'blog-grid',
            type: 'blog-grid',
            selector: '.blog-entries-section',
            name: 'Blog Articles Grid',
            visible: true,
            order: 3,
            controls: { hasBadge: false, hasHeading: false, hasSubheading: false, hasParagraphs: false, hasButtons: false, hasImages: false, hasItems: false, hasStats: false, imageMode: 'none' },
            content: {
              badge: 'Blog Feed',
              heading: 'Trade Insights & Articles',
              subheading: 'Articles are managed in Blog Management',
              paragraphs: [],
              buttons: [],
              items: [],
              stats: [],
            },
            images: [],
            design: baseDesign({ fontFamily: 'Inter' }),
            layout: baseLayout({ paddingTop: '48px', paddingBottom: '80px', columns: '3', gap: '28px' }),
            responsive: defaultResponsive(),
          },
        ],
      },

      // 5. CONTACT US PAGE
      {
        id: 'page_contact',
        slug: 'contact',
        file_name: 'contact.html',
        title: 'Contact Us',
        sort_order: 5,
        seo: extractPageSeo($contact, 'contact', 'contact.html', 'assets/images/05_CONTACT_US/Vedant_Contact_Clean_Background_FullHD.jpg'),
        sections: [
          {
            id: 'contact-hero',
            type: 'hero',
            selector: '.contact-hero-section',
            name: 'Contact Us Hero Section',
            visible: true,
            order: 1,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: false, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: false, hasStats: false, imageMode: 'background' },
            content: {
              badge: $contact('.contact-hero-badge').text().trim(),
              heading: $contact('.contact-hero-heading').text().replace(/\s+/g, ' ').trim(),
              headingHtml: $contact('.contact-hero-heading').html().trim(),
              subheading: '',
              paragraphs: [$contact('.contact-hero-desc').text().replace(/\s+/g, ' ').trim()],
              buttons: $contact('.contact-hero-actions a').map((_, a) => ({
                text: $contact(a).text().replace(/\s+/g, ' ').trim(),
                link: $contact(a).attr('href') || '#inquiryFormCard',
                style: 'primary',
              })).get(),
              items: [],
              stats: [],
            },
            images: [
              {
                ...makeImgSlot(dimsMap, 'background', 'Contact Hero Background', 'assets/images/05_CONTACT_US/Vedant_Contact_Clean_Background_FullHD.jpg', 'Vedanta International Contact Hero', 'Contact Hero Background'),
                position: 'right center',
                fit: 'cover',
              },
            ],
            design: baseDesign({ fontFamily: 'Poppins', alignment: 'left' }),
            layout: baseLayout({ sectionWidth: '100%', sectionHeight: '550px', minHeight: '500px', maxHeight: '550px', paddingTop: '24px', paddingBottom: '24px' }),
            responsive: heroResponsive({
              desktopPos: 'right center',
              tabletPos: '90% center',
              tabletPadding: '20px 0',
              mobilePos: '95% bottom',
              mobileSize: '125% auto',
              mobilePadding: '20px 0',
              mobileOverlay: 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 46%, rgba(221, 243, 255, 0.55) 64%, rgba(221, 243, 255, 0.08) 76%, rgba(221, 243, 255, 0) 86%)',
              smallPos: '96% bottom',
              smallSize: '145% auto',
              smallPadding: '16px 0',
              smallOverlay: 'linear-gradient(180deg, #DDF3FF 0%, #DDF3FF 63%, rgba(221, 243, 255, 0.55) 74%, rgba(221, 243, 255, 0.08) 85%, rgba(221, 243, 255, 0) 93%)',
            }),
          },
          {
            id: 'contact-main',
            type: 'contact-main',
            selector: '.contact-layout-grid',
            name: 'Trade Office Info & Inquiry Form',
            visible: true,
            order: 2,
            controls: { hasBadge: true, hasHeading: true, hasSubheading: true, hasParagraphs: true, hasButtons: true, hasImages: true, hasItems: true, hasStats: false, imageMode: 'foreground' },
            content: {
              badge: $contact('.contact-info-card .section-tag').text().trim(),
              heading: $contact('.contact-info-card h3').text().trim(),
              subheading: $contact('.contact-form-card h3').text().trim(),
              paragraphs: [
                $contact('.contact-info-card > p').text().replace(/\s+/g, ' ').trim(),
                $contact('.contact-form-card > p').text().replace(/\s+/g, ' ').trim(),
              ],
              buttons: [{ text: 'Submit Inquiry', link: '#inquiryForm', style: 'primary' }],
              items: $contact('.info-item-box').map((_, box) => ({
                title: $contact(box).find('.info-text h5').text().trim(),
                description: $contact(box).find('.info-text p').text().replace(/\s+/g, ' ').trim(),
              })).get(),
              stats: [],
              labels: {
                formTag: $contact('.contact-form-card .section-tag').text().trim(),
                confidentialNote: $contact('.contact-form-card > div:last-child span').text().trim(),
              },
            },
            images: [
              makeImgSlot(
                dimsMap,
                'shipping',
                'Maritime Shipping Operations Image',
                $contact('.contact-info-card img').attr('src'),
                $contact('.contact-info-card img').attr('alt') || '',
                'Maritime Shipping Operations'
              ),
            ],
            design: baseDesign({ fontFamily: 'Inter', backgroundColor: '#F8F8F8' }),
            layout: baseLayout({ paddingTop: '80px', paddingBottom: '80px', columns: '2', gap: '36px' }),
            responsive: defaultResponsive(),
          },
        ],
      },
    ];

    const insertPage = db.prepare(`
      INSERT OR IGNORE INTO pages (
        id, slug, file_name, title, sort_order,
        draft_sections, published_sections, draft_seo, published_seo,
        has_unpublished_changes, updated_at, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `);

    for (const p of pagesData) {
      const secStr = JSON.stringify(p.sections);
      const seoStr = JSON.stringify(p.seo);
      insertPage.run(p.id, p.slug, p.file_name, p.title, p.sort_order, secStr, secStr, seoStr, seoStr, now, now);
    }
  }

  // 5. Seed Site Configs (Colors, Typography, Layout, Header, Footer, Website Settings, Global SEO, Redirects)
  const cfgCount = db.prepare('SELECT COUNT(*) as c FROM site_configs').get().c;
  if (cfgCount === 0 || force) {
    if (force) db.exec('DELETE FROM site_configs');

    const defaultConfigs = {
      design_colors: {
        primaryColor: '#0088C8',
        secondaryColor: '#0B3765',
        headerColor: '#C8E0F0',
        backgroundColor: '#F8F8F8',
        surfaceColor: '#FFFFFF',
        textColor: '#243447',
        headingColor: '#123D64',
        buttonColor: '#0088C8',
        buttonTextColor: '#FFFFFF',
        borderColor: '#C8E0F0',
        hoverPrimaryColor: '#078BC7',
      },
      design_typography: {
        headingFont: 'Poppins',
        bodyFont: 'Inter',
        heroSize: '52px',
        sectionHeadingSize: '36px',
        subheadingSize: '24px',
        cardTitleSize: '20px',
        bodySize: '16px',
        navSize: '15px',
        buttonSize: '15px',
        headingWeight: '700',
        bodyWeight: '400',
        lineHeight: '1.6',
        letterSpacing: '0px',
      },
      design_layout: {
        containerWidth: '1240px',
        sectionPaddingTop: '80px',
        sectionPaddingBottom: '80px',
        sectionGap: '28px',
        borderRadius: '12px',
        defaultColumns: '3',
        alignment: 'left',
        tabletBreakpoint: '1024px',
        mobileBreakpoint: '768px',
      },
      header_config: {
        logoType: 'mark_and_text',
        logoImage: 'assets/images/vedanta-logo.svg',
        logoMarkText: 'V',
        logoMainText: 'VEDANTA',
        logoAccentText: 'INTERNATIONAL',
        logoSubText: 'GLOBAL IMPORT & EXPORT',
        logoSize: '44px',
        headerHeight: '80px',
        backgroundColor: '#C8E0F0',
        textColor: '#123D64',
        activeColor: '#0088C8',
        menuSpacing: '28px',
        ctaText: 'Inquire Now',
        ctaLink: 'contact.html',
        ctaBgColor: '#0088C8',
        ctaTextColor: '#FFFFFF',
        showLanguageSelector: true,
        mobileMenuEnabled: true,
        menuItems: [
          { id: 'nav_home', label: 'Home', link: 'index.html', pageSlug: 'home', visible: true },
          { id: 'nav_about', label: 'About Us', link: 'about.html', pageSlug: 'about', visible: true },
          { id: 'nav_product', label: 'Product', link: 'product.html', pageSlug: 'products', visible: true },
          { id: 'nav_blog', label: 'Blog', link: 'blog.html', pageSlug: 'blog', visible: true },
          { id: 'nav_contact', label: 'Contact Us', link: 'contact.html', pageSlug: 'contact', visible: true },
        ],
      },
      footer_config: {
        logoMainText: 'VEDANTA',
        logoAccentText: 'INTERNATIONAL',
        logoSubText: 'GLOBAL IMPORT & EXPORT',
        logoImage: 'assets/images/vedanta-logo.svg',
        description: 'Vedanta International is an India-based import and export trading company. We connect international buyers with quality Indian products and reliable suppliers.',
        address: 'Ahmedabad, Gujarat',
        email: 'info@vedantainternational.com',
        phone: '+91 63559 25557',
        backgroundColor: '#C8E0F0',
        textColor: '#123D64',
        accentColor: '#0088C8',
        spacing: '64px',
        socialLinks: [
          { platform: 'LinkedIn', url: '', enabled: false },
          { platform: 'Instagram', url: '', enabled: false },
          { platform: 'Facebook', url: '', enabled: false },
          { platform: 'X / Twitter', url: '', enabled: false },
          { platform: 'YouTube', url: '', enabled: false },
        ],
        columns: [
          {
            title: 'Quick Links',
            links: [
              { label: 'Home', url: 'index.html' },
              { label: 'About Us', url: 'about.html' },
              { label: 'Product Catalog', url: 'product.html' },
              { label: 'Trade Insights & Blog', url: 'blog.html' },
              { label: 'Contact & Inquiries', url: 'contact.html' },
            ],
          },
          {
            title: 'Export Categories',
            links: [
              { label: 'Spices', url: 'product.html?category=spices' },
              { label: 'Spice Powders', url: 'product.html?category=spices' },
              { label: 'Basmati Rice', url: 'product.html?category=rice' },
              { label: 'Non-Basmati Rice', url: 'product.html?category=rice' },
              { label: 'Pulses', url: 'product.html?category=pulses' },
            ],
          },
        ],
        newsletterTitle: 'Market Updates',
        newsletterDescription: 'Get the latest updates on product prices, market trends and export information.',
        newsletterButtonText: 'Subscribe',
        copyrightText: '© 2026 Vedanta International. All Rights Reserved.',
        legalLinks: [
          { label: 'Quality Policy', url: 'about.html' },
          { label: 'Export Terms', url: 'about.html' },
          { label: 'Support Desk', url: 'contact.html' },
        ],
      },
      website_settings: {
        websiteName: 'Vedanta International',
        tagline: 'Global Import & Export',
        websiteUrl: 'https://vedantainternational.com',
        logo: 'assets/images/vedanta-logo.svg',
        favicon: 'assets/images/favicon.svg',
        contactEmail: 'info@vedantainternational.com',
        secondaryEmail: 'trade@vedantainternational.com',
        phoneNumber: '+91 63559 25557',
        whatsappNumber: '',
        address: 'Ahmedabad, Gujarat',
        portsOfLoading: 'Mundra Port (INMUN1) • Kandla Port (INIXY1) • Nhava Sheva JNPT (INNSA1)',
        operatingHours: 'Mon – Sat: 09:00 – 18:00 IST',
        timeZone: 'Asia/Kolkata',
        defaultLanguage: 'en',
        multilingualEnabled: true,
        supportedLanguagesCount: 21,
      },
      global_seo: {
        googleSearchConsoleCode: '',
        googleAnalyticsId: '',
        googleTagManagerId: '',
        autoGenerateSitemap: true,
        robotsTxt: `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /admin\nDisallow: /api/\nDisallow: /login\nDisallow: /dashboard\nDisallow: /private/\nSitemap: https://vedantainternational.com/sitemap.xml\n`,
        organizationSchema: {
          enabled: true,
          name: 'Vedanta International',
          url: 'https://vedantainternational.com',
          logo: 'https://vedantainternational.com/assets/images/vedanta-logo.svg',
          email: 'info@vedantainternational.com',
          areaServed: 'Worldwide',
        },
        websiteSchema: {
          enabled: true,
          name: 'Vedanta International',
          url: 'https://vedantainternational.com',
        },
        localBusinessSchemaEnabled: true,
        contactSchemaEnabled: true,
        productSchemaEnabled: true,
        articleSchemaEnabled: true,
        breadcrumbSchemaEnabled: true,
        indexingStatus: [
          { url: '/index.html', status: 'Indexable', lastChecked: now },
          { url: '/about.html', status: 'Indexable', lastChecked: now },
          { url: '/product.html', status: 'Indexable', lastChecked: now },
          { url: '/blog.html', status: 'Indexable', lastChecked: now },
          { url: '/contact.html', status: 'Indexable', lastChecked: now },
        ],
      },
      redirects: [
        { id: 'red_1', fromPath: '/products.html', toPath: '/product.html', statusCode: 301, enabled: true, note: 'Existing static redirect in products.html' },
      ],
      social_media_config: defaultSocialMediaConfig(),
    };

    const insertCfg = db.prepare(`
      INSERT OR IGNORE INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
      VALUES (?, ?, ?, 0, ?, ?)
    `);
    for (const [k, v] of Object.entries(defaultConfigs)) {
      const str = JSON.stringify(v);
      insertCfg.run(k, str, str, now, now);
    }
  }

  ensureCategoryCatalogueDefaults(db);
  ensureAdvancedSeoSeeds(db);
  ensureSocialMediaDefaults(db);
  ensureProductPageSections(db);
  ensureContactPageConfig(db);

  // Record initial seed version if version_history is empty
  const vhCount = db.prepare('SELECT COUNT(*) as c FROM version_history').get().c;
  if (vhCount === 0) {
    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'system',
      entityId: 'initial_seed',
      entityLabel: 'Initial Website Snapshot',
      action: 'publish',
      snapshot: { message: 'Seeded from untouched Vedanta International reference website' },
      summary: 'Baseline state imported from original website files',
      createdBy: 'system',
    });
    logActivity(db, {
      userEmail: 'system',
      action: 'DATABASE_SEEDED',
      targetType: 'system',
      targetId: 'all',
      details: 'Imported 5 pages, 39 products, 6 blog posts, media assets, design, header/footer, and SEO metadata',
    });
  }

  return {
    media: db.prepare('SELECT COUNT(*) as c FROM media_files').get().c,
    pages: db.prepare('SELECT COUNT(*) as c FROM pages').get().c,
    products: db.prepare('SELECT COUNT(*) as c FROM products').get().c,
    blogs: db.prepare('SELECT COUNT(*) as c FROM blogs').get().c,
  };
}

export function buildProductExtensionSections(dimsMap) {
  const mkResp = () => defaultResponsive();
  return [
    {
      id: 'products-private-label',
      type: 'private-label',
      selector: '#private-label-branding',
      name: 'Private Label & Custom Branding',
      visible: true,
      order: 4,
      controls: {
        hasBadge: true,
        hasHeading: true,
        hasSubheading: false,
        hasParagraphs: true,
        hasButtons: true,
        hasImages: true,
        hasItems: true,
        hasStats: false,
        imageMode: 'foreground',
      },
      content: {
        badge: 'CUSTOM BRANDING SOLUTIONS',
        heading: 'Private Label & Custom Branding',
        subheading: '',
        paragraphs: [
          'Build your brand with customized labelling and packaging options designed around your business identity and market requirements.',
        ],
        buttons: [
          {
            text: 'Discuss Your Branding Requirements',
            link: 'contact.html',
            style: 'primary',
            bgColor: '#078BC7',
            textColor: '#FFFFFF',
          },
        ],
        items: [
          {
            title: 'Custom Brand Name',
            description: 'Explore packaging options featuring your preferred brand identity.',
            icon: 'tag',
          },
          {
            title: 'Logo Placement',
            description: 'Include your business logo in customized packaging designs.',
            icon: 'badge-check',
          },
          {
            title: 'Custom Label Design',
            description: 'Discuss personalized product labels and branding requirements.',
            icon: 'palette',
          },
          {
            title: 'Retail Packaging Options',
            description: 'Explore packaging formats suitable for your target retail market.',
            icon: 'package',
          },
        ],
        stats: [],
      },
      images: [
        {
          ...makeImgSlot(
            dimsMap,
            'featured',
            'Private Label Packaging Showcase',
            'assets/images/03_PRODUCT_PAGE/private-label-packaging.jpg',
            'Private label food packaging showing custom-branded spice pouches, rice packaging, and pulses packaging',
            'Private Label & Custom Branding'
          ),
          customWidth: '100%',
          customHeight: '450px',
          fit: 'cover',
          position: 'center center',
          borderRadius: '18px',
        },
      ],
      design: baseDesign({
        fontFamily: 'Poppins',
        backgroundColor: '#FFFFFF',
        headingColor: '#0B3765',
        textColor: '#315777',
        badgeBgColor: '#DDF3FF',
        badgeTextColor: '#078BC7',
        iconBgColor: '#DDF3FF',
        iconColor: '#078BC7',
        dividerColor: '#DDF3FF',
        buttonBgColor: '#078BC7',
        buttonTextColor: '#FFFFFF',
        alignment: 'left',
      }),
      layout: baseLayout({
        paddingTop: '80px',
        paddingBottom: '80px',
        columns: '2',
        gap: '20px',
        mediaColumnWidth: '48%',
        imageHeight: '450px',
      }),
      responsive: mkResp(),
    },
  ];
}

export function ensureProductPageSections(db) {
  const now = new Date().toISOString();
  const productExtImages = [
    { rel: 'assets/images/03_PRODUCT_PAGE/bulk-warehouse-sacks.jpg', title: 'Bulk Commodity Export Warehouse Sacks' },
    { rel: 'assets/images/03_PRODUCT_PAGE/bulk-commercial-orders.jpg', title: 'Organized Bulk Agricultural Product Trays' },
    { rel: 'assets/images/03_PRODUCT_PAGE/bulk-international-trade.jpg', title: 'International Trade Globe & Shipping Routes' },
    { rel: 'assets/images/03_PRODUCT_PAGE/bulk-export-port.jpg', title: 'Commercial Cargo Container Export Port' },
    { rel: 'assets/images/03_PRODUCT_PAGE/private-label-packaging.jpg', title: 'Private Label Custom Retail Food Packaging' },
  ];

  const insMedia = db.prepare(`
    INSERT OR IGNORE INTO media_files (
      id, file_path, original_name, source, folder, mime_type, format,
      file_size, width, height, alt_text, title, description, is_archived, created_at, updated_at
    ) VALUES (?, ?, ?, 'reference', '03_PRODUCT_PAGE', ?, ?, ?, ?, ?, ?, ?, '', 0, ?, ?)
  `);

  for (const item of productExtImages) {
    const full = path.join(config.referenceSiteDir, item.rel);
    if (!fs.existsSync(full)) continue;
    const meta = inspectMediaFile(full);
    const ext = path.extname(item.rel);
    insMedia.run(
      `med_${crypto.createHash('md5').update(item.rel).digest('hex').slice(0, 10)}`,
      item.rel,
      path.basename(item.rel),
      getMimeType(ext),
      meta.format,
      meta.fileSize,
      meta.width,
      meta.height,
      item.title,
      item.title,
      now,
      now
    );
  }

  const pageRow = db.prepare('SELECT id, draft_sections, published_sections FROM pages WHERE slug = ?').get('products');
  if (!pageRow) return;

  const dimsMap = getMediaDimsMap(db);
  const extSections = [];
  const extIds = new Set();
  void buildProductExtensionSections;

  const REMOVED_PRODUCT_SECTION_IDS = new Set(['products-bulk-supply', 'products-packaging', 'products-inquiry', 'products-private-label']);

  const syncProductSectionsList = (rawJson) => {
    let arr = [];
    try {
      arr = JSON.parse(rawJson || '[]');
    } catch {
      arr = [];
    }
    let mutated = false;
    const filtered = arr.filter((s) => !REMOVED_PRODUCT_SECTION_IDS.has(s.id));
    if (filtered.length !== arr.length) mutated = true;

    const normalized = filtered.map((s) => {
      if (s.id === 'products-private-label' && Array.isArray(s.content?.buttons)) {
        const nextBtns = s.content.buttons.map((b) => {
          if (b?.link === '#product-inquiry') {
            mutated = true;
            return { ...b, link: 'contact.html' };
          }
          return b;
        });
        return { ...s, content: { ...s.content, buttons: nextBtns } };
      }
      return s;
    });

    const existingIds = new Set(normalized.map((s) => s.id));
    const missing = extSections.filter((s) => !existingIds.has(s.id));
    if (!mutated && missing.length === 0) return { changed: false, sections: arr };

    // Place hero (1), catalog (2), private-label (3)
    const catalogIdx = normalized.findIndex((s) => s.id === 'products-catalog' || s.selector === '#productGridSection');
    const insertAt = catalogIdx >= 0 ? catalogIdx + 1 : normalized.length;
    const merged = [
      ...normalized.slice(0, insertAt),
      ...missing.map((m) => JSON.parse(JSON.stringify(m))),
      ...normalized.slice(insertAt),
    ].map((sec, idx) => ({
      ...sec,
      order: idx + 1,
    }));
    void extIds;
    return { changed: true, sections: merged };
  };

  const draftRes = syncProductSectionsList(pageRow.draft_sections);
  const pubRes = syncProductSectionsList(pageRow.published_sections);

  if (draftRes.changed || pubRes.changed) {
    db.prepare(`
      UPDATE pages
      SET draft_sections = ?, published_sections = ?, updated_at = ?
      WHERE id = ?
    `).run(
      JSON.stringify(draftRes.sections),
      JSON.stringify(pubRes.sections),
      now,
      pageRow.id
    );
  }
}

export function defaultContactPageConfig() {
  return {
    form: {
      enabled: true,
      heading: 'Business Inquiry Form',
      subtitle: 'Send us your business requirements and we will get back to you soon.',
      submitButtonText: 'Submit Business Inquiry',
      successMessage: 'Thank you for your business inquiry! Our team has received your requirements and will get back to you soon.',
      notificationEmail: 'info@vedantainternational.com',
      countrySettings: {
        searchable: true,
        autoSelectCallingCode: true,
        allowManualCallingCode: true,
        defaultCountry: '',
        defaultCallingCode: '+91',
        priorityCountries: [
          'India',
          'United Arab Emirates',
          'United States',
          'United Kingdom',
          'Saudi Arabia',
          'Singapore',
          'Germany',
        ],
      },
      fields: {
        fullName: {
          label: 'Full Name',
          placeholder: 'Enter your full name',
          required: true,
          visible: true,
        },
        country: {
          label: 'Country',
          placeholder: 'Search and select your country...',
          required: true,
          visible: true,
        },
        companyName: {
          label: 'Company Name',
          placeholder: 'Enter your company name (optional)',
          required: false,
          visible: true,
        },
        email: {
          label: 'Email Address',
          placeholder: 'name@company.com',
          required: true,
          visible: true,
        },
        phone: {
          label: 'Contact Details',
          codeLabel: 'Code',
          placeholder: 'Enter mobile number',
          required: true,
          visible: true,
        },
        productName: {
          label: 'Product Name',
          placeholder: 'e.g. Cumin Seeds, 1121 Basmati Rice, Kabuli Chickpeas',
          required: true,
          visible: true,
        },
        additionalDetails: {
          label: 'Additional Details',
          placeholder: 'Share required quantity, packaging preferences, destination port, or specific business requirements...',
          required: false,
          visible: true,
        },
      },
    },
    details: {
      enabled: true,
      heading: 'Our Company Details',
      cards: {
        email: {
          visible: true,
          title: 'Email Address',
          value: 'info@vedantainternational.com',
          icon: 'mail',
        },
        phone: {
          visible: true,
          title: 'Phone Number',
          value: '+91 63559 25557',
          icon: 'phone',
        },
        address: {
          visible: true,
          title: 'Office Address',
          value: 'Ahmedabad, Gujarat',
          mapUrl: '',
          icon: 'map-pin',
        },
        hours: {
          visible: true,
          title: 'Business Hours',
          value: 'Mon – Sat: 09:00 AM – 06:00 PM IST',
          icon: 'clock',
        },
      },
    },
  };
}

export function defaultCatalogDisplaySettings() {
  return {
    categoryInitialLimits: {
      spices: 6,
      pulses: 3,
      rice: 3,
    },
    defaultNewCategoryLimit: 3,
  };
}

export function defaultInquirySettings() {
  return {
    receivingEmail: 'info@vedantainternational.com',
    receivingMobile: '+91 6355925557',
    emailNotificationsEnabled: true,
    mobileNotificationsEnabled: true,
  };
}

export function ensureInquirySettings(db) {
  const existing = db.prepare("SELECT key FROM site_configs WHERE key = 'inquiry_settings'").get();
  if (existing) return;

  const base = defaultInquirySettings();
  try {
    const cRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'contact_page_config'").get();
    if (cRow?.published_value) {
      const cCfg = JSON.parse(cRow.published_value);
      if (cCfg?.form?.notificationEmail) {
        base.receivingEmail = String(cCfg.form.notificationEmail).trim();
      } else if (cCfg?.details?.cards?.email?.value) {
        base.receivingEmail = String(cCfg.details.cards.email.value).trim();
      }
    }
  } catch {}

  try {
    const wsRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'website_settings'").get();
    if (wsRow?.published_value) {
      const ws = JSON.parse(wsRow.published_value);
      if (ws.contactEmail && (base.receivingEmail === 'export@vedantainternational.com' || base.receivingEmail === 'info@vedantainternational.com')) {
        base.receivingEmail = String(ws.contactEmail).trim();
      }
    }
  } catch {}

  const now = new Date().toISOString();
  const str = JSON.stringify(base);
  db.prepare(`
    INSERT OR IGNORE INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
    VALUES ('inquiry_settings', ?, ?, 0, ?, ?)
  `).run(str, str, now, now);
}

export function ensureCatalogDisplaySettings(db) {
  const existing = db.prepare("SELECT key FROM site_configs WHERE key = 'catalog_display_settings'").get();
  if (existing) return;
  const now = new Date().toISOString();
  const str = JSON.stringify(defaultCatalogDisplaySettings());
  db.prepare(`
    INSERT OR IGNORE INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
    VALUES ('catalog_display_settings', ?, ?, 0, ?, ?)
  `).run(str, str, now, now);
}

export function ensureContactPageConfig(db) {
  const existing = db.prepare("SELECT key FROM site_configs WHERE key = 'contact_page_config'").get();
  if (existing) return;

  const base = defaultContactPageConfig();
  try {
    const wsRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'website_settings'").get();
    if (wsRow) {
      const ws = JSON.parse(wsRow.published_value || '{}');
      if (ws.contactEmail) {
        base.form.notificationEmail = ws.contactEmail;
        base.details.cards.email.value = ws.contactEmail;
      }
      if (ws.phoneNumber) base.details.cards.phone.value = ws.phoneNumber;
      if (ws.address) base.details.cards.address.value = ws.address;
      if (ws.operatingHours) base.details.cards.hours.value = ws.operatingHours;
    }
  } catch {
    // fallback to defaults
  }

  const now = new Date().toISOString();
  const str = JSON.stringify(base);
  db.prepare(`
    INSERT OR IGNORE INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
    VALUES ('contact_page_config', ?, ?, 0, ?, ?)
  `).run(str, str, now, now);
}

export function ensureFooterMatchesHeaderColor(db) {
  try {
    const headerRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'header_config'").get();
    const footerRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'footer_config'").get();
    if (!footerRow) return;

    const headerPub = headerRow ? JSON.parse(headerRow.published_value || '{}') : {};
    const targetBg = String(headerPub.backgroundColor || '#C8E0F0').trim();
    const targetText = String(headerPub.textColor || '#123D64').trim();

    const draft = JSON.parse(footerRow.draft_value || '{}');
    const pub = JSON.parse(footerRow.published_value || '{}');
    let changed = false;

    if (!draft.backgroundColor || draft.backgroundColor.toLowerCase() === '#0b3765') {
      draft.backgroundColor = targetBg;
      if (!draft.textColor || draft.textColor.toLowerCase() === '#ffffff') {
        draft.textColor = targetText;
      }
      changed = true;
    }
    if (!pub.backgroundColor || pub.backgroundColor.toLowerCase() === '#0b3765') {
      pub.backgroundColor = targetBg;
      if (!pub.textColor || pub.textColor.toLowerCase() === '#ffffff') {
        pub.textColor = targetText;
      }
      changed = true;
    }

    if (changed) {
      db.prepare(`
        UPDATE site_configs
        SET draft_value = ?, published_value = ?, updated_at = ?
        WHERE key = 'footer_config'
      `).run(JSON.stringify(draft), JSON.stringify(pub), new Date().toISOString());
    }
  } catch (err) {
    console.warn('[Footer Color Sync Warning]', err?.message || err);
  }
}

export function ensureContactDetailsUpdated(db) {
  const NEW_EMAIL = 'info@vedantainternational.com';
  const NEW_LOCATION = 'Ahmedabad, Gujarat';
  const OLD_EMAILS = ['export@vedantainternational.com'];
  const OLD_LOCATIONS = [
    'Corporate Trade Desk, Gujarat & Maharashtra, India',
    'Commercial Export Zone, Gujarat & Maharashtra, India',
    'Gujarat & Maharashtra, India',
    'Gujarat & Maharashtra',
  ];

  const replaceInValue = (val) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (OLD_EMAILS.some((e) => trimmed.toLowerCase() === e)) return NEW_EMAIL;
      if (OLD_LOCATIONS.some((loc) => trimmed === loc)) return NEW_LOCATION;
      let next = val;
      for (const e of OLD_EMAILS) {
        next = next.replaceAll(e, NEW_EMAIL);
      }
      for (const loc of OLD_LOCATIONS) {
        next = next.replaceAll(loc, NEW_LOCATION);
      }
      if (trimmed === 'Ahmedabad / Mumbai') return 'Ahmedabad';
      return next;
    }
    if (Array.isArray(val)) return val.map(replaceInValue);
    if (val && typeof val === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        if (k === 'state' && typeof v === 'string' && v.trim() === 'Gujarat & Maharashtra') {
          out[k] = 'Gujarat';
        } else {
          out[k] = replaceInValue(v);
        }
      }
      return out;
    }
    return val;
  };

  try {
    const now = new Date().toISOString();
    const keys = ['footer_config', 'website_settings', 'local_seo', 'global_seo', 'contact_page_config', 'inquiry_settings'];
    const updCfg = db.prepare('UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = ?');
    for (const key of keys) {
      const row = db.prepare('SELECT draft_value, published_value FROM site_configs WHERE key = ?').get(key);
      if (!row) continue;
      const nextDraft = JSON.stringify(replaceInValue(JSON.parse(row.draft_value || '{}')));
      const nextPub = JSON.stringify(replaceInValue(JSON.parse(row.published_value || '{}')));
      if (nextDraft !== row.draft_value || nextPub !== row.published_value) {
        updCfg.run(nextDraft, nextPub, now, key);
      }
    }

    const pages = db.prepare('SELECT id, draft_sections, published_sections FROM pages').all();
    const updPage = db.prepare('UPDATE pages SET draft_sections = ?, published_sections = ?, updated_at = ? WHERE id = ?');
    for (const p of pages) {
      const nextDraft = JSON.stringify(replaceInValue(JSON.parse(p.draft_sections || '[]')));
      const nextPub = JSON.stringify(replaceInValue(JSON.parse(p.published_sections || '[]')));
      if (nextDraft !== p.draft_sections || nextPub !== p.published_sections) {
        updPage.run(nextDraft, nextPub, now, p.id);
      }
    }
  } catch (err) {
    console.warn('[Contact Details Sync Warning]', err?.message || err);
  }
}

export function ensureSeoAuditOptimizations(db) {
  const fixBrandInString = (s) => {
    if (typeof s !== 'string') return s;
    if (/\.(?:png|jpg|jpeg|webp|svg|gif|css|js|pdf|zip)$/i.test(s.trim())) return s;
    if (s.includes('/assets/') || s.includes('assets/')) return s;
    return s.replace(/\bVedant International\b/gi, 'Vedanta International');
  };

  const walkFix = (v) => {
    if (typeof v === 'string') return fixBrandInString(v);
    if (Array.isArray(v)) return v.map(walkFix);
    if (v && typeof v === 'object') {
      const out = {};
      for (const [k, val] of Object.entries(v)) out[k] = walkFix(val);
      return out;
    }
    return v;
  };

  try {
    const marker = db.prepare("SELECT published_value FROM site_configs WHERE key = 'seo_audit_v2_applied'").get();
    if (marker?.published_value === '1') return;

    const now = new Date().toISOString();

    // 1. Sync Home FAQ/Export-Process removal, About cleanup, Product Private-Label removal, H1/H2/stats/phone & keyword updates
    const pageRows = db.prepare('SELECT id, slug, title, description, draft_sections, published_sections, draft_seo, published_seo FROM pages').all();
    const updPage = db.prepare('UPDATE pages SET title = ?, description = ?, draft_sections = ?, published_sections = ?, draft_seo = ?, published_seo = ?, updated_at = ? WHERE id = ?');

    for (const p of pageRows) {
      let dSecs = JSON.parse(p.draft_sections || '[]');
      let pSecs = JSON.parse(p.published_sections || '[]');
      let dSeo = JSON.parse(p.draft_seo || '{}');
      let pSeo = JSON.parse(p.published_seo || '{}');
      let title = fixBrandInString(p.title || '');
      let desc = fixBrandInString(p.description || '');

      const transformSections = (secs) => {
        if (!Array.isArray(secs)) return secs;
        let next = walkFix(secs);
        if (p.slug === 'home') {
          next = next.filter((s) => s.id !== 'home-faq' && s.type !== 'faq' && s.type !== 'export-process' && s.id !== 'home-export-process');
          next = next.map((s) => {
            if (s.type === 'intro' && Array.isArray(s.content?.stats)) {
              const rawNums = s.content.stats.map((st) => st.number).join('|');
              if (/40\+|25\+|100%|24\/7/.test(rawNums)) {
                return {
                  ...s,
                  content: {
                    ...s.content,
                    stats: [
                      { number: '39', label: 'Export Commodities' },
                      { number: '3', label: 'Commodity Categories' },
                      { number: '3', label: 'Indian Loading Ports' },
                      { number: 'Mon?Sat', label: 'Trade Desk Hours' },
                    ],
                  },
                };
              }
            }
            if (s.type === 'products-showcase' && Array.isArray(s.content?.buttons)) {
              return {
                ...s,
                content: {
                  ...s.content,
                  buttons: s.content.buttons.map((b) =>
                    typeof b.text === 'string' && b.text.includes('39+ Commodities')
                      ? { ...b, text: 'View All Products (39 Commodities)' }
                      : b
                  ),
                },
              };
            }
            if (s.type === 'why-choose' && Array.isArray(s.content?.items) && s.content.items.length > 6) {
              return {
                ...s,
                content: {
                  ...s.content,
                  items: [
                    { number: '01', title: 'Export-Grade Sourcing', description: 'Whole and ground Indian spices, rice, and pulses sourced directly from established regional production belts.' },
                    { number: '02', title: 'Spices, Rice & Pulses Focus', description: 'Dedicated commodity coverage across 19 spice items, 12 pulses, and 8 Basmati and Non-Basmati rice varieties.' },
                    { number: '03', title: 'Transparent Bulk Pricing', description: 'Competitive B2B quotations structured under FOB, CIF, CFR, and EXW terms tailored to buyer volume.' },
                    { number: '04', title: 'Major Indian Port Dispatch', description: 'Coordinated container shipments departing via Mundra Port, Kandla Port, and Nhava Sheva (JNPT).' },
                    { number: '05', title: 'Direct Trade Communication', description: 'Clear specification sharing, sample coordination, and responsive updates from our Gujarat trade desk.' },
                    { number: '06', title: 'Long-Term Partnerships', description: 'Consistent supply planning and commercial documentation built for repeat global importers and wholesalers.' },
                  ],
                },
              };
            }
            return s;
          });
        }
        if (p.slug === 'about') {
          next = next.filter((s) => s.type !== 'why-choose' && s.id !== 'about-why-choose' && s.type !== 'export-process' && s.id !== 'about-export-process');
        }
        if (p.slug === 'products') {
          next = next.filter((s) => s.type !== 'private-label' && s.id !== 'products-private-label');
          next = next.map((s) => {
            if (s.type === 'hero' && (s.content?.heading === 'Our Products' || s.content?.heading === 'Export-Grade Indian Agro Products')) {
              return { ...s, content: { ...s.content, heading: 'Indian Spices, Rice & Pulses Exporter' } };
            }
            if (s.content?.heading === 'Select a Commodity Category') {
              return { ...s, content: { ...s.content, heading: 'Explore Our Product Categories' } };
            }
            return s;
          });
        }
        if (p.slug === 'blog') {
          next = next.map((s) => {
            if ((s.id === 'blog-grid' || s.type === 'blog-grid') && s.content?.heading === 'Trade Insights & Articles') {
              return { ...s, content: { ...s.content, heading: 'Latest Articles' } };
            }
            return s;
          });
        }
        return next;
      };

      dSecs = transformSections(dSecs);
      pSecs = transformSections(pSecs);
      dSeo = walkFix(dSeo);
      pSeo = walkFix(pSeo);

      const TARGET_PAGE_META = {
        home: {
          seoTitle: 'Indian Import Export Company | Vedanta International',
          metaDescription: 'Vedanta International is an Indian import export company and agricultural products exporter India supplying Indian spices, Basmati rice, and pulses worldwide.',
          focusKeyword: 'Indian Import Export Company',
          additionalKeywords: 'Agricultural Products Exporter India, Indian Spices Exporter, Indian Rice Exporter, Indian Pulses Exporter',
          canonicalUrl: 'https://vedantainternational.com/',
        },
        about: {
          seoTitle: 'About Vedanta International | Indian Export Company',
          metaDescription: 'Learn about Vedanta International, a spices supplier from India and bulk Indian food products supplier focused on transparent B2B sourcing and export.',
          focusKeyword: 'Spices Supplier from India',
          additionalKeywords: 'Bulk Indian Food Products Supplier, Indian Export Company, Vedanta International',
          canonicalUrl: 'https://vedantainternational.com/about.html',
        },
        products: {
          seoTitle: 'Indian Spices, Rice & Pulses Exporter | Vedanta International',
          metaDescription: 'Explore Indian spices exporter, Basmati rice exporter, and Indian pulses exporter lines from Vedanta International for wholesale international buyers.',
          focusKeyword: 'Indian Spices Exporter',
          additionalKeywords: 'Basmati Rice Exporter, Indian Rice Exporter, Indian Pulses Exporter, Bulk Indian Food Products Supplier',
          canonicalUrl: 'https://vedantainternational.com/product.html',
        },
        blog: {
          seoTitle: 'Import Export Knowledge & Trade Insights | Vedanta International',
          metaDescription: 'Explore trade insights from Vedanta International on Indian agro exports, international shipping logistics, customs compliance, and export laws.',
          focusKeyword: 'Indian Import Export Trade Insights',
          additionalKeywords: 'International Trade Insights, Export Documentation India, Indian Spices Export',
          canonicalUrl: 'https://vedantainternational.com/blog.html',
        },
        contact: {
          seoTitle: 'Contact Vedanta International | Indian Export Company',
          metaDescription: 'Contact Vedanta International for bulk Indian food products, Indian spices, rice, and pulses export inquiries, sourcing details, and trade support.',
          focusKeyword: 'Contact Vedanta International',
          additionalKeywords: 'Bulk Indian Food Products Supplier Inquiry, Indian Export Company Contact',
          canonicalUrl: 'https://vedantainternational.com/contact.html',
        },
      };
      if (TARGET_PAGE_META[p.slug]) {
        const tm = TARGET_PAGE_META[p.slug];
        title = tm.seoTitle;
        desc = tm.metaDescription;
        dSeo = { ...dSeo, seoTitle: tm.seoTitle, metaDescription: tm.metaDescription, focusKeyword: tm.focusKeyword, additionalKeywords: tm.additionalKeywords, canonicalUrl: tm.canonicalUrl };
        pSeo = { ...pSeo, seoTitle: tm.seoTitle, metaDescription: tm.metaDescription, focusKeyword: tm.focusKeyword, additionalKeywords: tm.additionalKeywords, canonicalUrl: tm.canonicalUrl };
      }

      const dSecsStr = JSON.stringify(dSecs);
      const pSecsStr = JSON.stringify(pSecs);
      const dSeoStr = JSON.stringify(dSeo);
      const pSeoStr = JSON.stringify(pSeo);
      if (
        title !== p.title || desc !== p.description ||
        dSecsStr !== p.draft_sections || pSecsStr !== p.published_sections ||
        dSeoStr !== p.draft_seo || pSeoStr !== p.published_seo
      ) {
        updPage.run(title, desc, dSecsStr, pSecsStr, dSeoStr, pSeoStr, now, p.id);
      }
    }

    // 2. Fix brand spelling, placeholder phone, and unsupported product claims in site_configs, blogs, products, and product_categories
    const fixPhoneAndClaims = (v) => {
      const base = walkFix(v);
      const deepClean = (x) => {
        if (typeof x === 'string') {
          if (/\.(?:png|jpg|jpeg|webp|svg|gif|css|js|pdf|zip)$/i.test(x.trim()) || x.includes('/assets/')) return x;
          return x
            .replaceAll('+91 (Trade Desk Support Line)', '+91 63559 25557')
            .replaceAll('tel:+91(TradeDeskSupportLine)', 'tel:+916355925557')
            .replace('100% Single Origin, Double Polished', 'Single Origin, Double Polished')
            .replace('100% Pure, No Artificial Coloring', 'Pure Ground Grade, Natural Color')
            .replace('with guaranteed 3% to 5% curcumin, zero adulteration, and brilliant golden color', 'with natural 3% to 5% curcumin range and rich golden color')
            .replace('100% Natural, Pesticide Compliant', 'Pure Mill Grade, High Color Value')
            .replace('100% Pure ground coriander', 'Freshly Milled Coriander Powder')
            .replace('100% Natural Piperine', 'Decorticated White Peppercorn Powder')
            .replace('100% Pure Amchur', 'Raw Green Mango Milled Powder')
            .replace('100% Pure Dehydrated Garlic', 'Dehydrated Garlic Clove Powder')
            .replace('100% Pure Jaiphal', 'Sound Kernel Ground Nutmeg')
            .replace('100% Sortex Cleaned', 'Sortex Cleaned Export Grade')
            .replace('100% Machine Cleaned & Sorted', 'Machine Cleaned & Graded')
            .replace('APEDA & FSSAI Compliant', 'Spices, Pulses & Rice');
        }
        if (Array.isArray(x)) return x.map(deepClean);
        if (x && typeof x === 'object') {
          const out = {};
          for (const [k, val] of Object.entries(x)) out[k] = deepClean(val);
          return out;
        }
        return x;
      };
      return deepClean(base);
    };

    for (const row of db.prepare('SELECT key, draft_value, published_value FROM site_configs').all()) {
      let nextD = fixPhoneAndClaims(JSON.parse(row.draft_value || '{}'));
      let nextP = fixPhoneAndClaims(JSON.parse(row.published_value || '{}'));
      if (row.key === 'global_seo') {
        const defaultRobots = 'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /admin\nDisallow: /api/\nDisallow: /login\nDisallow: /dashboard\nDisallow: /private/\nSitemap: https://vedantainternational.com/sitemap.xml\n';
        if (!String(nextD.robotsTxt || '').includes('/login')) nextD.robotsTxt = defaultRobots;
        if (!String(nextP.robotsTxt || '').includes('/login')) nextP.robotsTxt = defaultRobots;
      }
      const ds = JSON.stringify(nextD);
      const ps = JSON.stringify(nextP);
      if (ds !== row.draft_value || ps !== row.published_value) {
        db.prepare('UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = ?').run(ds, ps, now, row.key);
      }
    }

    for (const row of db.prepare('SELECT id, draft_data, published_data FROM blogs').all()) {
      const ds = row.draft_data ? JSON.stringify(walkFix(JSON.parse(row.draft_data))) : null;
      const ps = row.published_data ? JSON.stringify(walkFix(JSON.parse(row.published_data))) : null;
      if (ds !== row.draft_data || ps !== row.published_data) {
        db.prepare('UPDATE blogs SET draft_data = ?, published_data = ?, updated_at = ? WHERE id = ?').run(ds, ps, now, row.id);
      }
    }

    for (const row of db.prepare('SELECT id, draft_data, published_data FROM products').all()) {
      const ds = row.draft_data ? JSON.stringify(fixPhoneAndClaims(JSON.parse(row.draft_data))) : null;
      const ps = row.published_data ? JSON.stringify(fixPhoneAndClaims(JSON.parse(row.published_data))) : null;
      if (ds !== row.draft_data || ps !== row.published_data) {
        db.prepare('UPDATE products SET draft_data = ?, published_data = ?, updated_at = ? WHERE id = ?').run(ds, ps, now, row.id);
      }
    }

    for (const row of db.prepare('SELECT id, seo_json, draft_data, published_data FROM product_categories').all()) {
      const sj = row.seo_json ? JSON.stringify(walkFix(JSON.parse(row.seo_json))) : '{}';
      const ds = row.draft_data ? JSON.stringify(walkFix(JSON.parse(row.draft_data))) : null;
      const ps = row.published_data ? JSON.stringify(walkFix(JSON.parse(row.published_data))) : null;
      if (sj !== row.seo_json || ds !== row.draft_data || ps !== row.published_data) {
        db.prepare('UPDATE product_categories SET seo_json = ?, draft_data = ?, published_data = ?, updated_at = ? WHERE id = ?').run(sj, ds, ps, now, row.id);
      }
    }
    db.prepare(`
      INSERT INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
      VALUES ('seo_audit_v2_applied', '1', '1', 0, ?, ?)
      ON CONFLICT(key) DO UPDATE SET draft_value = '1', published_value = '1', updated_at = excluded.updated_at
    `).run(now, now);
  } catch (err) {
    console.warn('[SEO Audit Sync Warning]', err?.message || err);
  }
}

const isDirect = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirect) {
  const force = process.argv.includes('--force');
  const counts = seedAll({ force });
  console.log('Seed completed:', counts);
}
