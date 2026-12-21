import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { compareProductsAlphabetically } from './catalogRenderer.js';

function getPublishedConfig(db, key) {
  const row = db.prepare('SELECT published_value FROM site_configs WHERE key = ?').get(key);
  if (!row) return {};
  try {
    return JSON.parse(row.published_value);
  } catch {
    return {};
  }
}

function readModeConfig(db, key, mode = 'published') {
  const row = db.prepare('SELECT draft_value, published_value FROM site_configs WHERE key = ?').get(key);
  if (!row) return {};
  try {
    return JSON.parse(mode === 'draft' ? row.draft_value : row.published_value);
  } catch {
    return {};
  }
}

export function buildEffectiveRobotsTxt(globalSeo = {}) {
  let base = String(globalSeo.robotsTxt || 'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /admin\nDisallow: /api/\n').trimEnd();
  if (!/Disallow:\s*\/admin/i.test(base)) {
    const lines = base.split(/\r?\n/);
    const smIdx = lines.findIndex((l) => /^Sitemap:/i.test(l));
    const rules = ['Disallow: /admin/', 'Disallow: /admin', 'Disallow: /api/'];
    if (smIdx >= 0) lines.splice(smIdx, 0, ...rules);
    else lines.push(...rules);
    base = lines.join('\n');
  }
  const ai = globalSeo.aiSeo;
  if (!ai || !ai.applyCrawlerRulesToRobots) return `${base}\n`;
  const bots = [
    ['GPTBot', ai.allowGptBot !== false],
    ['OAI-SearchBot', ai.allowOaiSearchBot !== false],
    ['ClaudeBot', ai.allowClaudeBot !== false],
    ['PerplexityBot', ai.allowPerplexityBot !== false],
    ['Google-Extended', ai.allowGoogleExtended !== false],
  ];
  const lines = [base, '', '# AI Crawler Rules (Managed in Admin SEO Management)'];
  for (const [ua, allow] of bots) {
    lines.push(`User-agent: ${ua}`, allow ? 'Allow: /' : 'Disallow: /');
  }
  return `${lines.join('\n')}\n`;
}

export function generateLlmsTxt(db, mode = 'published') {
  const globalSeo = readModeConfig(db, 'global_seo', mode);
  const settings = readModeConfig(db, 'website_settings', mode);
  const baseUrl = (settings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  const custom = String(globalSeo?.aiSeo?.llmsTxt || '').trim();
  if (custom) return `${custom}\n`;
  const categories = db.prepare('SELECT slug, name FROM product_categories WHERE is_visible = 1 ORDER BY sort_order ASC').all();
  return [
    `# ${settings.websiteName || 'Vedanta International'}`,
    `> ${globalSeo?.aiSeo?.entitySummary || 'India-based B2B exporter of Indian spices, pulses, and Basmati & Non-Basmati rice.'}`,
    '',
    '## Core Pages',
    '- Home: ' + `${baseUrl}/`,
    `- About Us: ${baseUrl}/about.html`,
    `- Products: ${baseUrl}/product.html`,
    `- Blog: ${baseUrl}/blog.html`,
    `- Contact Us: ${baseUrl}/contact.html`,
    '',
    '## Product Categories',
    ...categories.map((c) => `- ${c.name}: ${baseUrl}/products/${c.slug}`),
    '',
  ].join('\n');
}

export function generateSitemapXml(db, mode = 'published') {
  const globalSeo = readModeConfig(db, 'global_seo', mode);
  const settings = readModeConfig(db, 'website_settings', mode);
  const baseUrl = (settings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  const smCfg = {
    includePages: true,
    includeCategories: true,
    includeProducts: true,
    includeBlogs: true,
    ...(globalSeo?.sitemapSettings || {}),
  };

  const urls = [];

  if (smCfg.includePages !== false) {
    const pages = db.prepare('SELECT slug, file_name, is_published, draft_seo, published_seo, published_at FROM pages ORDER BY sort_order ASC').all()
      .filter((p) => p.is_published === 1);
    for (const p of pages) {
      let seo = {};
      try { seo = JSON.parse(mode === 'published' ? p.published_seo : p.draft_seo); } catch {}
      if (seo.robotsIndex === 'noindex') continue;
      urls.push({
        loc: p.slug === 'home' ? `${baseUrl}/` : `${baseUrl}/${p.file_name}`,
        changefreq: p.slug === 'home' || p.slug === 'blog' || p.slug === 'products' ? 'weekly' : 'monthly',
        priority: p.slug === 'home' ? '1.0' : p.slug === 'products' || p.slug === 'blog' ? '0.9' : '0.8',
        lastmod: (p.published_at || new Date().toISOString()).slice(0, 10),
      });
    }
  }

  const categories = db.prepare('SELECT slug, is_visible, is_published, seo_json, draft_data, published_data, updated_at, published_at FROM product_categories ORDER BY sort_order ASC').all()
    .filter((c) => c.is_visible === 1 && (mode === 'draft' || c.is_published === 1));
  const visibleCatSet = new Set(categories.map((c) => c.slug));

  if (smCfg.includeCategories !== false) {
    for (const c of categories) {
      let seo = {};
      try {
        const d = mode === 'published' && c.published_data ? JSON.parse(c.published_data) : JSON.parse(c.draft_data || '{}');
        seo = { ...JSON.parse(c.seo_json || '{}'), ...(d.seo || {}) };
      } catch {}
      if (seo.robotsIndex === 'noindex') continue;
      urls.push({
        loc: `${baseUrl}/products/${c.slug}`,
        changefreq: 'weekly',
        priority: '0.85',
        lastmod: (c.published_at || c.updated_at || new Date().toISOString()).slice(0, 10),
      });
    }
  }

  if (smCfg.includeProducts !== false) {
    const products = db.prepare('SELECT slug, category, is_visible, draft_data, published_data, published_at, updated_at FROM products ORDER BY sort_order ASC').all()
      .filter((r) => r.is_visible === 1 && visibleCatSet.has(r.category) && (mode === 'draft' || r.published_data));
    for (const p of products) {
      const data = JSON.parse(mode === 'published' && p.published_data ? p.published_data : p.draft_data);
      if (data.isVisible === false || data.seo?.robotsIndex === 'noindex') continue;
      urls.push({
        loc: `${baseUrl}/products/${data.category || p.category}/${data.slug || p.slug}`,
        changefreq: 'monthly',
        priority: '0.8',
        lastmod: (p.published_at || p.updated_at || new Date().toISOString()).slice(0, 10),
      });
    }
  }

  if (smCfg.includeBlogs !== false) {
    const blogs = db.prepare('SELECT slug, status, draft_data, published_data, published_at FROM blogs ORDER BY created_at DESC').all();
    for (const b of blogs) {
      const data = JSON.parse(mode === 'published' && b.published_data ? b.published_data : b.draft_data);
      if (data.status === 'published' && data.seo?.robotsIndex !== 'noindex') {
        urls.push({
          loc: `${baseUrl}/blog/${data.slug}.html`,
          changefreq: 'monthly',
          priority: '0.7',
          lastmod: (data.date || b.published_at || new Date().toISOString()).slice(0, 10),
        });
      }
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(
      (u) => `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n')}\n</urlset>\n`;
}

export function exportPublishedIntegrationBundle(db) {
  fs.mkdirSync(config.integrationBundleDir, { recursive: true });

  const pages = db.prepare('SELECT slug, file_name, title, is_core, is_published, show_in_nav, show_in_footer, sort_order, published_sections, published_seo, published_at FROM pages ORDER BY sort_order ASC').all()
    .filter((p) => p.is_published === 1)
    .map((p) => ({
      slug: p.slug,
      fileName: p.file_name,
      title: p.title,
      isCore: Boolean(p.is_core),
      showInNav: Boolean(p.show_in_nav),
      showInFooter: Boolean(p.show_in_footer),
      sortOrder: p.sort_order,
      sections: JSON.parse(p.published_sections),
      seo: JSON.parse(p.published_seo),
      publishedAt: p.published_at,
    }));

  const categories = db.prepare('SELECT slug, name, description, intro, image, banner_image, image_alt, sort_order, is_visible, is_published, published_data FROM product_categories ORDER BY sort_order ASC').all()
    .filter((c) => c.is_visible === 1 && c.is_published === 1)
    .map((c) => {
      try {
        return c.published_data && c.published_data !== '{}' ? JSON.parse(c.published_data) : c;
      } catch {
        return c;
      }
    });

  const products = db.prepare('SELECT id, published_data, is_visible FROM products').all()
    .filter((r) => r.published_data && r.is_visible === 1)
    .map((r) => ({ ...JSON.parse(r.published_data), id: r.id }))
    .sort(compareProductsAlphabetically)
    .map((p, idx) => ({ ...p, sortOrder: idx + 1 }));

  const blogs = db.prepare('SELECT published_data FROM blogs ORDER BY created_at DESC').all()
    .filter((r) => r.published_data)
    .map((r) => JSON.parse(r.published_data))
    .filter((b) => b.status === 'published');

  const bundle = {
    generatedAt: new Date().toISOString(),
    pages,
    categories,
    products,
    blogs,
    design: {
      colors: getPublishedConfig(db, 'design_colors'),
      typography: getPublishedConfig(db, 'design_typography'),
      layout: getPublishedConfig(db, 'design_layout'),
    },
    header: getPublishedConfig(db, 'header_config'),
    footer: getPublishedConfig(db, 'footer_config'),
    socialMedia: getPublishedConfig(db, 'social_media_config'),
    contactPage: getPublishedConfig(db, 'contact_page_config'),
    inquirySettings: getPublishedConfig(db, 'inquiry_settings'),
    catalogDisplaySettings: getPublishedConfig(db, 'catalog_display_settings'),
    settings: getPublishedConfig(db, 'website_settings'),
    globalSeo: getPublishedConfig(db, 'global_seo'),
    redirects: getPublishedConfig(db, 'redirects'),
  };

  fs.writeFileSync(path.join(config.integrationBundleDir, 'cms-state.json'), JSON.stringify(bundle, null, 2), 'utf8');
  fs.writeFileSync(path.join(config.integrationBundleDir, 'sitemap.xml'), generateSitemapXml(db, 'published'), 'utf8');

  const globalSeo = getPublishedConfig(db, 'global_seo');
  fs.writeFileSync(
    path.join(config.integrationBundleDir, 'robots.txt'),
    buildEffectiveRobotsTxt(globalSeo),
    'utf8'
  );
  fs.writeFileSync(
    path.join(config.integrationBundleDir, 'llms.txt'),
    generateLlmsTxt(db, 'published'),
    'utf8'
  );

  return bundle;
}
