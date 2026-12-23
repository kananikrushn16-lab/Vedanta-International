export const TARGET_COUNTRIES = [
  { key: 'malaysia', name: 'Malaysia', code: 'MY' },
  { key: 'thailand', name: 'Thailand', code: 'TH' },
  { key: 'vietnam', name: 'Vietnam', code: 'VN' },
  { key: 'indonesia', name: 'Indonesia', code: 'ID' },
];

export const INTERNATIONAL_MARKETS_DEFAULT = {
  defaultHreflang: 'x-default',
  hreflangEnabled: true,
  geographicFocus: 'Malaysia, Thailand, Vietnam, Indonesia & Global B2B Agro-Commodity Importers',
  markets: [
    {
      countryCode: 'MY',
      countryName: 'Malaysia',
      languageCode: 'en',
      hreflang: 'en',
      enabled: true,
      priority: 'primary',
      landingPageSlug: 'products',
      canonicalUrl: 'https://vedantainternational.com/product.html',
      metaTitle: 'Indian Spices, Rice & Pulses Exporter to Malaysia | Vedanta International',
      metaDescription: 'Vedanta International supplies bulk Indian spices, Basmati rice, non-Basmati rice, and Indian pulses for B2B importers and wholesalers in Malaysia.',
      keywords: 'Indian Spices Exporter to Malaysia, Indian Rice Exporter Malaysia, Indian Pulses Supplier Malaysia, Bulk Indian Spices Supplier Malaysia, Indian Agricultural Products Exporter Malaysia, Indian Food Products Wholesale Malaysia',
    },
    {
      countryCode: 'TH',
      countryName: 'Thailand',
      languageCode: 'en',
      hreflang: 'en',
      enabled: true,
      priority: 'primary',
      landingPageSlug: 'products',
      canonicalUrl: 'https://vedantainternational.com/product.html',
      metaTitle: 'Indian Spices, Rice & Pulses Supplier to Thailand | Vedanta International',
      metaDescription: 'Bulk Indian spices, whole seeds, rice, and pulses sourced from India for food importers, distributors, and wholesale buyers in Thailand.',
      keywords: 'Indian Spices Exporter to Thailand, Indian Rice Supplier Thailand, Indian Pulses Exporter Thailand, Indian Agricultural Products Supplier Thailand, Indian Food Products Import from India',
    },
    {
      countryCode: 'VN',
      countryName: 'Vietnam',
      languageCode: 'en',
      hreflang: 'en',
      enabled: true,
      priority: 'primary',
      landingPageSlug: 'products',
      canonicalUrl: 'https://vedantainternational.com/product.html',
      metaTitle: 'Indian Spices, Pulses & Rice Exporter to Vietnam | Vedanta International',
      metaDescription: 'Direct Indian export sourcing of cumin, chilli, turmeric, pulses, and Basmati rice for commercial importers and wholesalers in Vietnam.',
      keywords: 'Indian Spices Exporter to Vietnam, Indian Rice Exporter Vietnam, Indian Pulses Supplier Vietnam, Indian Agricultural Products Exporter Vietnam, Indian Food Products Wholesale Vietnam',
    },
    {
      countryCode: 'ID',
      countryName: 'Indonesia',
      languageCode: 'en',
      hreflang: 'en',
      enabled: true,
      priority: 'primary',
      landingPageSlug: 'products',
      canonicalUrl: 'https://vedantainternational.com/product.html',
      metaTitle: 'Indian Spices, Rice & Pulses Exporter to Indonesia | Vedanta International',
      metaDescription: 'Wholesale Indian spices, Basmati and Non-Basmati rice, and Indian pulses supplied from India with export documentation for importers in Indonesia.',
      keywords: 'Indian Spices Exporter to Indonesia, Indian Rice Supplier Indonesia, Indian Pulses Exporter Indonesia, Indian Agricultural Products Exporter Indonesia, Indian Food Products Import from India',
    },
    {
      countryCode: 'SG',
      countryName: 'Other International Markets (Singapore Hub)',
      languageCode: 'en',
      hreflang: 'en',
      enabled: true,
      priority: 'secondary',
      landingPageSlug: 'products',
      canonicalUrl: 'https://vedantainternational.com/product.html',
      metaTitle: 'Indian Spices, Pulses & Rice Exporter | Global B2B Supply | Vedanta International',
      metaDescription: 'Global B2B export supply of Indian whole spices, spice powders, Basmati rice, and pulses from India across Southeast Asia, Middle East, Europe, and North America.',
      keywords: 'Indian Spices Exporter, Indian Agricultural Products Exporter, Indian Rice Exporter, Indian Pulses Supplier, Indian Food Products Import from India',
    },
    {
      countryCode: 'AE',
      countryName: 'United Arab Emirates (GCC)',
      languageCode: 'en',
      hreflang: 'en',
      enabled: true,
      priority: 'secondary',
      landingPageSlug: 'home',
      canonicalUrl: 'https://vedantainternational.com/',
      metaTitle: 'Indian Spices, Rice & Pulses Exporter to UAE & GCC | Vedanta International',
      metaDescription: 'Containerized Indian Basmati rice, spices, and pulses supplied from Indian origin ports to food distributors and wholesalers across the UAE and GCC.',
      keywords: 'Indian rice exporter Dubai, Indian spices supplier UAE, bulk pulses exporter Jebel Ali',
    },
  ],
};

function cleanProductShortName(name = '') {
  const raw = String(name || '').trim();
  if (`${raw} Exporter | Vedanta International`.length <= 60) return raw;
  const noParens = raw.replace(/\s*\([^)]*\)/g, '').trim();
  if (noParens && `${noParens} Exporter | Vedanta International`.length <= 60) return noParens;
  return noParens || raw;
}

export function cleanSeoTitle(name, suffix = 'Exporter | Vedanta International', maxLen = 60) {
  const cleanName = cleanProductShortName(name);
  const full = `${cleanName} ${suffix}`.replace(/\s+/g, ' ').trim();
  if (full.length <= maxLen) return full;
  const shortSuffix = '| Vedanta International';
  const withShort = `${cleanName} ${shortSuffix}`.trim();
  if (withShort.length <= maxLen) return withShort;
  const trimmed = cleanName.slice(0, maxLen - shortSuffix.length - 1).replace(/[\s(&/-]+$/, '').trim();
  return `${trimmed} ${shortSuffix}`.trim();
}

export function cleanTextSentence(text = '', maxLen = 158) {
  const str = String(text || '').replace(/\s+/g, ' ').trim();
  if (!str) return '';
  if (str.length <= maxLen) return str;
  const slice = str.slice(0, maxLen - 1);
  const lastPeriod = slice.lastIndexOf('.');
  if (lastPeriod >= Math.floor(maxLen * 0.6)) return slice.slice(0, lastPeriod + 1).trim();
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > 40 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,:;(\/-]+$/, '').trim()}.`;
}

function getCategoryBuyerNoun(category = 'spices', subcategory = '') {
  const c = String(category || 'spices').toLowerCase();
  const sc = String(subcategory || '').toLowerCase();
  if (c === 'rice') {
    if (sc === 'basmati') return { singular: 'Basmati Rice', label: 'Indian Basmati Rice' };
    if (sc === 'non-basmati') return { singular: 'Non-Basmati Rice', label: 'Indian Rice' };
    return { singular: 'Rice', label: 'Indian Rice' };
  }
  if (c === 'pulses') {
    if (sc === 'dal') return { singular: 'Pulses & Dal', label: 'Indian Pulses' };
    return { singular: 'Pulses & Beans', label: 'Indian Pulses' };
  }
  if (sc === 'powder') return { singular: 'Spice Powder', label: 'Indian Spice Powders' };
  if (sc === 'whole') return { singular: 'Whole Spice', label: 'Indian Spices' };
  return { singular: c.charAt(0).toUpperCase() + c.slice(1), label: `Indian ${c.charAt(0).toUpperCase() + c.slice(1)}` };
}

export function getProductCountryKeywordsMap(product = {}, categoryName = '') {
  const name = String(product.name || '').trim();
  const shortName = cleanProductShortName(name);
  const cat = String(product.category || categoryName || 'spices').toLowerCase();
  const { label } = getCategoryBuyerNoun(cat, product.subcategory);

  const malaysia = `${shortName} Exporter to Malaysia, ${label} Supplier Malaysia, Bulk ${shortName} Malaysia`;
  const thailand = `${shortName} Supplier to Thailand, ${label} Exporter Thailand, Import ${shortName} Thailand`;
  const vietnam = `${shortName} Exporter to Vietnam, ${label} Wholesale Vietnam, Bulk ${shortName} Vietnam`;
  const indonesia = `${shortName} Supplier to Indonesia, ${label} Exporter Indonesia, Import ${shortName} from India Indonesia`;

  return { malaysia, thailand, vietnam, indonesia };
}

export function formatCountryKeywordsString(countryTargets = {}) {
  return TARGET_COUNTRIES
    .map((c) => String(countryTargets?.[c.key] || '').trim())
    .filter(Boolean)
    .join(', ');
}

export function buildProductSeoSuggestion(product = {}, categoryName = '') {
  const name = String(product.name || '').trim();
  const shortName = cleanProductShortName(name);
  const catSlug = String(product.category || categoryName || 'spices').toLowerCase().trim() || 'spices';
  const prodSlug = String(product.slug || product.id || '').trim();
  const origin = String(product.origin || 'India').trim();
  const specBit = String(product.varieties || product.purity || '').trim();
  const pkgBit = String(product.packaging || '').trim();
  const shortDesc = String(product.shortDesc || '').replace(/\.+$/, '').trim();
  const { label } = getCategoryBuyerNoun(catSlug, product.subcategory);

  const seoTitle = cleanSeoTitle(name, 'Exporter | Vedanta International', 60);

  // Build unique factual description highlighting commodity, origin/specs, and ASEAN + global B2B export
  const specClause = specBit ? ` (${specBit})` : '';
  const pkgClause = pkgBit ? ` Packed in ${pkgBit}.` : '';
  const baseDesc = shortDesc
    ? `Bulk ${name}${specClause} from ${origin}. ${shortDesc}. Export supply from India to Malaysia, Thailand, Vietnam, Indonesia & worldwide.${pkgClause}`
    : `Bulk ${name}${specClause} sourced from ${origin} by Vedanta International for wholesale importers in Malaysia, Thailand, Vietnam, Indonesia & global markets.${pkgClause}`;
  const metaDescription = cleanTextSentence(baseDesc, 158);

  const focusKeyword = `${shortName} Exporter India`;
  const additionalKeywords = [
    `Bulk ${shortName} Supplier`,
    `${label} Exporter`,
    `${shortName} Wholesale India`,
    `${origin} ${shortName}`.replace(/,\s*India$/i, ' India'),
  ].join(', ');

  const countryTargets = getProductCountryKeywordsMap(product, categoryName);
  const countryKeywords = formatCountryKeywordsString(countryTargets);
  const urlSlug = `products/${catSlug}/${prodSlug}`;
  const canonicalUrl = `https://vedantainternational.com/${urlSlug}`;
  const h1Heading = `${name} — Indian ${catSlug.charAt(0).toUpperCase() + catSlug.slice(1)} Exporter`;
  const imageAlt = `${name} — Bulk ${label} Exported from ${origin} by Vedanta International`;

  const ogTitle = seoTitle;
  const ogDescription = metaDescription;

  // Helpful, factual detailedDesc suggestion preserving only verified attributes
  const detailParts = [
    `${name} is supplied in bulk export quantities by Vedanta International from ${origin} to B2B importers, wholesalers, and food distributors in Malaysia, Thailand, Vietnam, Indonesia, and global markets.`,
    shortDesc ? `${shortDesc}.` : '',
    specBit ? `Available specification / grade: ${specBit}.` : '',
    product.moisture ? `Moisture limit: ${product.moisture}.` : '',
    product.admixture ? `Admixture / tolerance: ${product.admixture}.` : '',
    pkgBit ? `Export packaging: ${pkgBit}.` : '',
    product.moq ? `Minimum order quantity: ${product.moq}.` : '',
    product.incoterms ? `Trade terms: ${product.incoterms}.` : '',
  ].filter(Boolean);

  return {
    seoTitle,
    metaDescription,
    focusKeyword,
    additionalKeywords,
    keywords: [focusKeyword, additionalKeywords].filter(Boolean).join(', '),
    countryTargets,
    countryKeywords,
    urlSlug,
    h1Heading,
    imageAlt,
    imageTitle: `${name} | Vedanta International`,
    canonicalUrl,
    ogTitle,
    ogDescription,
    ogImage: String(product.image || ''),
    twitterCard: 'summary_large_image',
    twitterTitle: ogTitle,
    twitterDescription: ogDescription,
    twitterImage: String(product.image || ''),
    robotsIndex: 'index',
    robotsFollow: 'follow',
    schemaEnabled: true,
    detailedDescSuggestion: detailParts.join(' '),
  };
}

export function checkProductSeoCompleteness(product = {}, prodSeo = {}) {
  const seo = prodSeo && Object.keys(prodSeo).length > 0 ? prodSeo : (product.seo || {});
  const title = String(seo.seoTitle || '').trim();
  const desc = String(seo.metaDescription || '').trim();
  const focus = String(seo.focusKeyword || seo.keywords || '').trim();
  const secondary = String(seo.additionalKeywords || '').trim();
  const h1 = String(seo.h1Heading || '').trim();
  const alt = String(product.imageAlt || seo.imageAlt || '').trim();
  const canonical = String(seo.canonicalUrl || '').trim();
  const countryKw = String(seo.countryKeywords || '').toLowerCase();
  const ct = seo.countryTargets || {};

  const countryCoverage = {};
  for (const c of TARGET_COUNTRIES) {
    const val = String(ct[c.key] || '').trim();
    countryCoverage[c.key] = Boolean(val || countryKw.includes(c.name.toLowerCase()));
  }

  const missingFields = [];
  if (!title || /\([^)]*$/.test(title)) missingFields.push(!title ? 'SEO Title' : 'Clean SEO Title (unclosed parenthesis)');
  if (!desc || desc.length < 70) missingFields.push(!desc ? 'Meta Description' : 'Meta Description too short');
  if (!focus) missingFields.push('Primary Focus Keyword');
  if (!secondary) missingFields.push('Secondary Keywords');
  if (!h1) missingFields.push('Product H1 Heading');
  if (!alt) missingFields.push('Image ALT Text');
  if (!canonical) missingFields.push('Canonical URL');
  for (const c of TARGET_COUNTRIES) {
    if (!countryCoverage[c.key]) missingFields.push(`${c.name} Keywords`);
  }

  return {
    complete: missingFields.length === 0,
    missingFields,
    countryCoverage,
  };
}

export function computeCountryKeywordCoverage(db) {
  const intlRow = db.prepare("SELECT draft_value FROM site_configs WHERE key = 'international_seo'").get();
  const intlCfg = intlRow ? JSON.parse(intlRow.draft_value || '{}') : {};
  const markets = Array.isArray(intlCfg.markets) ? intlCfg.markets : [];

  const pageRows = db.prepare('SELECT id, slug, title, draft_seo FROM pages').all();
  const prodRows = db.prepare('SELECT id, slug, category, draft_data FROM products').all();

  const coverage = {};
  for (const c of TARGET_COUNTRIES) {
    const mkt = markets.find(
      (m) => m.countryCode === c.code || String(m.countryName || '').toLowerCase() === c.key
    );
    const marketConfigured = Boolean(mkt && mkt.enabled !== false && String(mkt.keywords || '').trim());

    let pagesCovered = 0;
    for (const p of pageRows) {
      const seo = JSON.parse(p.draft_seo || '{}');
      const kwAll = [
        seo.countryKeywords,
        seo.countryTargets?.[c.key],
        seo.additionalKeywords,
        seo.focusKeyword,
        seo.metaDescription,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (kwAll.includes(c.key)) pagesCovered++;
    }

    let productsCovered = 0;
    for (const pr of prodRows) {
      const d = JSON.parse(pr.draft_data || '{}');
      const seo = d.seo || {};
      const ctVal = String(seo.countryTargets?.[c.key] || '').trim();
      const kwAll = [seo.countryKeywords, ctVal, seo.additionalKeywords, seo.metaDescription]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (ctVal || kwAll.includes(c.key)) productsCovered++;
    }

    const totalP = pageRows.length;
    const totalPr = prodRows.length;
    let status = 'Missing';
    if (marketConfigured && pagesCovered === totalP && productsCovered === totalPr && totalPr > 0) {
      status = 'Completed';
    } else if (marketConfigured || pagesCovered > 0 || productsCovered > 0) {
      status = 'Pending';
    }

    coverage[c.key] = {
      countryCode: c.code,
      countryName: c.name,
      marketConfigured,
      pagesCovered,
      totalPages: totalP,
      productsCovered,
      totalProducts: totalPr,
      status,
    };
  }
  return coverage;
}

export function ensureInternationalSeoUpgrade(db, exportBundleFn) {
  const marker = db.prepare("SELECT published_value FROM site_configs WHERE key = 'intl_seo_upgrade_v2'").get();
  if (marker?.published_value === 'done') return false;

  const now = new Date().toISOString();

  // 1. Upgrade international_seo targets (Malaysia, Thailand, Vietnam, Indonesia + clean English global coverage)
  const existingIntlRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'international_seo'").get();
  const prevIntl = existingIntlRow ? JSON.parse(existingIntlRow.published_value || '{}') : {};
  const hasMalaysia = Array.isArray(prevIntl.markets) && prevIntl.markets.some((m) => m.countryCode === 'MY');
  if (!hasMalaysia) {
    const nextIntlStr = JSON.stringify(INTERNATIONAL_MARKETS_DEFAULT);
    db.prepare(`
      INSERT INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
      VALUES ('international_seo', ?, ?, 0, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        draft_value = excluded.draft_value,
        published_value = excluded.published_value,
        has_unpublished_changes = 0,
        updated_at = excluded.updated_at,
        published_at = excluded.published_at
    `).run(nextIntlStr, nextIntlStr, now, now);
  }

  // 2. Upgrade all 5 public pages SEO & truthful international content
  const pageUpgrades = {
    home: {
      seo: {
        seoTitle: 'Indian Import Export Company | Vedanta International',
        metaDescription: 'Indian agro exporter supplying bulk spices, Basmati rice & pulses to Malaysia, Thailand, Vietnam, Indonesia & global buyers | Vedanta International.',
        focusKeyword: 'Indian Import Export Company',
        additionalKeywords: 'Indian Spices Exporter, Indian Rice Exporter, Indian Pulses Exporter, Agricultural Products Exporter India, Indian Food Products Import from India',
        countryTargets: {
          malaysia: 'Indian Spices Exporter to Malaysia, Indian Rice Exporter Malaysia, Indian Pulses Supplier Malaysia, Indian Agricultural Products Exporter Malaysia',
          thailand: 'Indian Spices Exporter to Thailand, Indian Rice Supplier Thailand, Indian Pulses Exporter Thailand, Indian Agricultural Products Supplier Thailand',
          vietnam: 'Indian Spices Exporter to Vietnam, Indian Rice Exporter Vietnam, Indian Pulses Supplier Vietnam, Indian Food Products Wholesale Vietnam',
          indonesia: 'Indian Spices Exporter to Indonesia, Indian Rice Supplier Indonesia, Indian Pulses Exporter Indonesia, Indian Agricultural Products Exporter Indonesia',
        },
        h1Heading: 'Indian Import Export Company',
        h2Headings: [
          'Connecting India to Global Markets',
          'Our Export Products',
          'Why Choose Vedanta International',
        ],
      },
      extraIntroParagraph: 'We coordinate bulk export shipments, export documentation, and commercial sourcing from India for importers and wholesale distributors across Malaysia, Thailand, Vietnam, Indonesia, and other international markets.',
    },
    about: {
      seo: {
        seoTitle: 'About Vedanta International | Indian Export Company',
        metaDescription: 'India-based agricultural exporter supplying spices, rice & pulses with B2B sourcing for importers across Malaysia, Thailand, Vietnam, Indonesia & globally.',
        focusKeyword: 'Indian Agricultural Products Exporter',
        additionalKeywords: 'Spices Supplier from India, Bulk Indian Food Products Supplier, Indian Export Company, B2B Trade Partner India',
        countryTargets: {
          malaysia: 'Indian Agricultural Products Exporter Malaysia, Bulk Indian Spices Supplier Malaysia, Indian Food Products Wholesale Malaysia',
          thailand: 'Indian Agricultural Products Supplier Thailand, Indian Food Products Import from India Thailand',
          vietnam: 'Indian Agricultural Products Exporter Vietnam, Indian Food Products Wholesale Vietnam',
          indonesia: 'Indian Agricultural Products Exporter Indonesia, Indian Food Products Import from India Indonesia',
        },
        h1Heading: 'About Vedanta International',
        h2Headings: [
          'Who We Are',
          'Our Business Approach',
          'Our Vision & Mission',
        ],
      },
      extraOverviewParagraph: 'From sourcing hubs in India, we support wholesale food importers and buyers across Malaysia, Thailand, Vietnam, Indonesia, and worldwide with transparent specifications, packaging options, and coordinated container shipments.',
    },
    products: {
      seo: {
        seoTitle: 'Indian Spices, Rice & Pulses Exporter | Vedanta International',
        metaDescription: 'Bulk Indian spices, 1121 & 1509 Basmati rice, IR-64 rice & pulses exported from India to Malaysia, Thailand, Vietnam, Indonesia & wholesale buyers.',
        focusKeyword: 'Indian Spices Exporter',
        additionalKeywords: 'Basmati Rice Exporter, Indian Rice Exporter, Indian Pulses Exporter, Bulk Indian Spices Supplier India',
        countryTargets: {
          malaysia: 'Indian Spices Exporter to Malaysia, Indian Rice Exporter Malaysia, Indian Pulses Supplier Malaysia, Bulk Indian Spices Supplier Malaysia',
          thailand: 'Indian Spices Exporter to Thailand, Indian Rice Supplier Thailand, Indian Pulses Exporter Thailand',
          vietnam: 'Indian Spices Exporter to Vietnam, Indian Rice Exporter Vietnam, Indian Pulses Supplier Vietnam',
          indonesia: 'Indian Spices Exporter to Indonesia, Indian Rice Supplier Indonesia, Indian Pulses Exporter Indonesia',
        },
        h1Heading: 'Indian Spices, Rice & Pulses Exporter',
      },
    },
    blog: {
      seo: {
        seoTitle: 'Import Export Knowledge & Trade Insights | Vedanta International',
        metaDescription: 'Trade guides on Indian spices, Basmati rice, pulses, sea freight & export compliance for buyers in Malaysia, Thailand, Vietnam & Indonesia.',
        focusKeyword: 'Indian Import Export Trade Insights',
        additionalKeywords: 'International Trade Insights, Export Documentation India, Indian Spices Export Guide, ASEAN Agro Import Logistics',
        countryTargets: {
          malaysia: 'Indian Food Products Import Guide Malaysia, Indian Agro Export Malaysia',
          thailand: 'Indian Agricultural Products Import from India Thailand',
          vietnam: 'Indian Spices & Grains Import Knowledge Vietnam',
          indonesia: 'Indian Agricultural Export & Documentation Indonesia',
        },
        h1Heading: 'Import Export Knowledge & Insights',
      },
    },
    contact: {
      seo: {
        seoTitle: 'Contact Vedanta International | Indian Export Company',
        metaDescription: 'Request bulk FOB/CIF/CFR quotes from Vedanta International for Indian spices, rice & pulses to Malaysia, Thailand, Vietnam, Indonesia & global ports.',
        focusKeyword: 'Contact Vedanta International',
        additionalKeywords: 'Bulk Indian Food Products Inquiry, Indian Spices Export Quote, Agro Commodity Sourcing India',
        countryTargets: {
          malaysia: 'Indian Spices & Rice Import Inquiry Malaysia, Vedanta International Export Quote Malaysia',
          thailand: 'Indian Spices & Pulses Import Inquiry Thailand',
          vietnam: 'Indian Spices & Rice Export Quote Vietnam',
          indonesia: 'Indian Spices & Pulses Wholesale Inquiry Indonesia',
        },
        h1Heading: 'Contact Vedanta International',
      },
      extraContactParagraph: 'We welcome bulk export inquiries from commercial importers across Malaysia, Thailand, Vietnam, Indonesia, and worldwide.',
    },
  };

  for (const [slug, cfg] of Object.entries(pageUpgrades)) {
    const pRow = db.prepare('SELECT * FROM pages WHERE slug = ?').get(slug);
    if (!pRow) continue;
    const prevDraftSeo = JSON.parse(pRow.draft_seo || '{}');
    const prevPubSeo = JSON.parse(pRow.published_seo || '{}');
    const countryKeywords = formatCountryKeywordsString(cfg.seo.countryTargets);
    const nextDraftSeo = { ...prevDraftSeo, ...cfg.seo, countryKeywords };
    const nextPubSeo = { ...prevPubSeo, ...cfg.seo, countryKeywords };

    let draftSecs = JSON.parse(pRow.draft_sections || '[]');
    let pubSecs = JSON.parse(pRow.published_sections || '[]');

    const addParaIfMissing = (secs, sectionId, extraText) => {
      if (!extraText) return secs;
      return secs.map((s) => {
        if (s.id !== sectionId) return s;
        const paras = Array.isArray(s.content?.paragraphs) ? [...s.content.paragraphs] : [];
        if (paras.some((pt) => /malaysia/i.test(pt) && /indonesia/i.test(pt))) return s;
        return { ...s, content: { ...(s.content || {}), paragraphs: [...paras, extraText] } };
      });
    };

    if (cfg.extraIntroParagraph) {
      draftSecs = addParaIfMissing(draftSecs, 'home-intro', cfg.extraIntroParagraph);
      pubSecs = addParaIfMissing(pubSecs, 'home-intro', cfg.extraIntroParagraph);
    }
    if (cfg.extraOverviewParagraph) {
      draftSecs = addParaIfMissing(draftSecs, 'about-overview', cfg.extraOverviewParagraph);
      pubSecs = addParaIfMissing(pubSecs, 'about-overview', cfg.extraOverviewParagraph);
    }
    if (cfg.extraContactParagraph) {
      draftSecs = addParaIfMissing(draftSecs, 'contact-main', cfg.extraContactParagraph);
      pubSecs = addParaIfMissing(pubSecs, 'contact-main', cfg.extraContactParagraph);
    }

    db.prepare(`
      UPDATE pages
      SET draft_seo = ?, published_seo = ?, draft_sections = ?, published_sections = ?, updated_at = ?
      WHERE id = ?
    `).run(
      JSON.stringify(nextDraftSeo),
      JSON.stringify(nextPubSeo),
      JSON.stringify(draftSecs),
      JSON.stringify(pubSecs),
      now,
      pRow.id
    );
  }

  // 3. Upgrade 3 product categories with Malaysia/Thailand/Vietnam/Indonesia keywords
  const catKeywords = {
    spices: {
      malaysia: 'Indian Spices Exporter to Malaysia, Bulk Indian Spices Supplier Malaysia',
      thailand: 'Indian Spices Exporter to Thailand, Whole & Ground Indian Spices Thailand',
      vietnam: 'Indian Spices Exporter to Vietnam, Bulk Indian Spices Vietnam',
      indonesia: 'Indian Spices Exporter to Indonesia, Indian Spice Supplier Indonesia',
    },
    pulses: {
      malaysia: 'Indian Pulses Supplier Malaysia, Indian Lentils & Dal Exporter Malaysia',
      thailand: 'Indian Pulses Exporter Thailand, Wholesale Indian Dal Thailand',
      vietnam: 'Indian Pulses Supplier Vietnam, Indian Chickpeas & Beans Vietnam',
      indonesia: 'Indian Pulses Exporter Indonesia, Bulk Indian Pulses Indonesia',
    },
    rice: {
      malaysia: 'Indian Rice Exporter Malaysia, Basmati Rice Exporter to Malaysia',
      thailand: 'Indian Rice Supplier Thailand, 1121 Basmati Rice Thailand',
      vietnam: 'Indian Rice Exporter Vietnam, Indian Basmati & Non-Basmati Rice Vietnam',
      indonesia: 'Indian Rice Supplier Indonesia, IR-64 & Basmati Rice Indonesia',
    },
  };

  for (const cat of db.prepare('SELECT * FROM product_categories').all()) {
    const ct = catKeywords[cat.slug];
    if (!ct) continue;
    const dd = cat.draft_data && cat.draft_data !== '{}' ? JSON.parse(cat.draft_data) : {};
    const pd = cat.published_data && cat.published_data !== '{}' ? JSON.parse(cat.published_data) : {};
    const sj = cat.seo_json && cat.seo_json !== '{}' ? JSON.parse(cat.seo_json) : {};
    const countryKeywords = formatCountryKeywordsString(ct);
    const patchSeo = (obj = {}) => ({ ...obj, countryTargets: ct, countryKeywords });
    const nextSj = patchSeo(sj);
    const nextDd = { ...dd, seo: patchSeo(dd.seo || nextSj) };
    const nextPd = { ...pd, seo: patchSeo(pd.seo || nextSj) };
    db.prepare(`
      UPDATE product_categories
      SET seo_json = ?, draft_data = ?, published_data = ?, updated_at = ?
      WHERE id = ?
    `).run(JSON.stringify(nextSj), JSON.stringify(nextDd), JSON.stringify(nextPd), now, cat.id);
  }

  // 4. Upgrade all individual products cleanly (unique titles without broken parenthesis, unique descriptions, Malaysia/Thailand/Vietnam/Indonesia keywords, h1Heading, imageAlt)
  const catNamesMap = new Map(
    db.prepare('SELECT slug, name FROM product_categories').all().map((r) => [r.slug, r.name])
  );
  const prodRows = db.prepare('SELECT * FROM products').all();
  const updProd = db.prepare('UPDATE products SET draft_data = ?, published_data = ?, updated_at = ? WHERE id = ?');

  for (const r of prodRows) {
    const dd = JSON.parse(r.draft_data || '{}');
    const pd = r.published_data ? JSON.parse(r.published_data) : null;
    const catName = catNamesMap.get(r.category) || r.category;
    const sug = buildProductSeoSuggestion(dd, catName);
    const { detailedDescSuggestion, ...seoSuggestionFields } = sug;

    const mergeProd = (obj) => {
      if (!obj) return null;
      const prevSeo = obj.seo || {};
      const nextSeo = {
        ...prevSeo,
        ...seoSuggestionFields,
        imageAlt: seoSuggestionFields.imageAlt,
      };
      return {
        ...obj,
        imageAlt: seoSuggestionFields.imageAlt,
        detailedDesc: detailedDescSuggestion || obj.detailedDesc,
        seo: nextSeo,
      };
    };

    const nextDd = mergeProd(dd);
    const nextPd = mergeProd(pd);
    updProd.run(JSON.stringify(nextDd), nextPd ? JSON.stringify(nextPd) : null, now, r.id);
  }

  // Mark upgrade completed so future manual admin edits are never overwritten
  db.prepare(`
    INSERT INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
    VALUES ('intl_seo_upgrade_v2', 'done', 'done', 0, ?, ?)
    ON CONFLICT(key) DO UPDATE SET draft_value = 'done', published_value = 'done', updated_at = excluded.updated_at, published_at = excluded.published_at
  `).run(now, now);

  if (typeof exportBundleFn === 'function') {
    try { exportBundleFn(db); } catch { /* ignore */ }
  }
  return true;
}
