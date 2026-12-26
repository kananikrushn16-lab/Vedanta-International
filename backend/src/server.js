import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { config, ROOT_DIR } from './config.js';
import { getDb } from './db/database.js';
import { seedAll, ensureCategoryCatalogueDefaults, ensureAdvancedSeoSeeds, ensureProductPageSections, ensureContactPageConfig, ensureCatalogDisplaySettings, ensureInquirySettings, ensureFooterMatchesHeaderColor, ensureContactDetailsUpdated, ensureSeoAuditOptimizations } from './db/seed.js';
import { ensureSocialMediaDefaults } from './utils/socialConfig.js';
import { ensureAdminFromEnv } from './db/setupAdmin.js';
import { attachSession } from './middleware/auth.js';
import {
  renderWebsitePage,
  renderCategoryCataloguePage,
  renderProductCatalogueDetailPage,
  renderBlogPostPage,
} from './utils/previewRenderer.js';
import { syncAlphabeticalProductOrders } from './utils/catalogRenderer.js';
import { generateSitemapXml, buildEffectiveRobotsTxt, generateLlmsTxt, exportPublishedIntegrationBundle } from './utils/bundleExporter.js';
import { ensureInternationalSeoUpgrade } from './utils/internationalSeoHelper.js';
import { getResponsiveImageManifest } from './utils/perfOptimizer.js';
import { renderCustom404Page } from './utils/custom404.js';
import { ensureIncotermsBlogPost } from './utils/incotermsBlogSeed.js';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import pagesRoutes from './routes/pages.js';
import productsRoutes from './routes/products.js';
import inquiriesRoutes from './routes/inquiries.js';
import blogsRoutes from './routes/blogs.js';
import mediaRoutes from './routes/media.js';
import designRoutes from './routes/design.js';
import seoRoutes, { detectGoogleDnsTxtVerification, normalizeDomainHost } from './routes/seo.js';
import settingsRoutes from './routes/settings.js';
import adminSettingsRoutes from './routes/adminSettings.js';
import backupsRoutes from './routes/backups.js';
import previewRoutes from './routes/preview.js';
import socialRoutes from './routes/social.js';
import historyRoutes from './routes/history.js';
import publishingManagerRoutes from './routes/publishingManager.js';
import contactConfigRoutes from './routes/contactConfig.js';
import { startPublishingScheduler } from './utils/publishingManager.js';

const app = express();
app.set('trust proxy', 1); // Required behind Hostinger / Nginx / LiteSpeed HTTPS reverse proxy

// Enforce HTTPS + canonical apex host (301 permanent redirect from http:// and www.) in production
app.use((req, res, next) => {
  if (config.nodeEnv === 'production' && config.cookieSecure) {
    const host = String(req.headers.host || '').trim();
    const isLocalHost = /^localhost(?::|$)|^127\.0\.0\.1(?::|$)/i.test(host);
    const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    if (!isLocalHost && req.path !== '/api/health') {
      let canonicalHost = host;
      try {
        const pubUrl = new URL(config.publicSiteOrigin || 'https://vedantainternational.com');
        if (!pubUrl.hostname.startsWith('www.') && host.toLowerCase().startsWith('www.')) {
          canonicalHost = pubUrl.host;
        }
      } catch {}
      if (fwdProto === 'http' || canonicalHost !== host) {
        return res.redirect(301, `https://${canonicalHost}${req.originalUrl}`);
      }
    }
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Initialize DB & seed reference data
const db = getDb();
seedAll({ force: false });
ensureCategoryCatalogueDefaults(db);
syncAlphabeticalProductOrders(db);
ensureAdvancedSeoSeeds(db);
ensureSocialMediaDefaults(db);
ensureProductPageSections(db);
ensureContactPageConfig(db);
ensureCatalogDisplaySettings(db);
ensureInquirySettings(db);
ensureFooterMatchesHeaderColor(db);
ensureContactDetailsUpdated(db);
ensureSeoAuditOptimizations(db);
ensureIncotermsBlogPost(db);
try {
  ensureAdminFromEnv(db);
} catch (err) {
  console.warn('[Setup Warning]', err.message);
}

// Security headers
app.use(
  helmet({
    contentSecurityPolicy: false, // Allow inline preview scripts & styles in isolated preview iframe
    crossOriginEmbedderPolicy: false,
    frameguard: false, // Controlled per-route below so preview iframe works on localhost:5173
  })
);

app.use((req, res, next) => {
  if (req.path.startsWith('/api/preview/render')) {
    const frameAncestors = ["'self'", ...config.allowedOrigins].join(' ');
    res.setHeader(
      'Content-Security-Policy',
      `frame-ancestors ${frameAncestors}`
    );
  } else {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(
  cors({
    origin: config.allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(attachSession);

// Static read-only reference assets & uploaded media
app.get('/favicon.ico', (_req, res) => {
  const favPath = path.join(config.referenceSiteDir, 'assets', 'images', 'favicon.svg');
  if (fs.existsSync(favPath)) {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(favPath);
  }
  return res.status(204).end();
});
app.use('/preview-assets', express.static(config.referenceSiteDir, { fallthrough: true }));
app.use('/uploads', express.static(config.uploadsDir));

// Prevent search engines from indexing admin, login, dashboard, API, or private URLs
app.use(['/admin', '/api', '/login', '/dashboard', '/private'], (_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'Vedanta International Admin API' });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/pages', pagesRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/inquiries', inquiriesRoutes);
app.use('/api/blogs', blogsRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/design', designRoutes);
app.use('/api/seo', seoRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/admin-settings', adminSettingsRoutes);
app.use('/api/backups', backupsRoutes);
app.use('/api/preview/render/assets', express.static(path.join(config.referenceSiteDir, 'assets')));
app.use('/api/preview', previewRoutes);
app.use('/api/social', socialRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/publishing-manager', publishingManagerRoutes);
app.use('/api/contact-config', contactConfigRoutes);

// Serve built Admin Panel SPA under /admin (no redirect to localhost in production)
const frontendDist = path.join(ROOT_DIR, 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use('/admin/assets/flags', express.static(path.join(config.referenceSiteDir, 'assets', 'flags')));
  app.use('/admin/assets', express.static(path.join(frontendDist, 'assets'), { fallthrough: false }));
  app.use('/admin', express.static(frontendDist, { index: false, redirect: false }));
  app.get(['/admin', '/admin/', '/admin/*'], (_req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// Dynamic SEO endpoints: /sitemap.xml, /robots.txt, and 301 Redirect enforcement
app.get('/sitemap.xml', (_req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, max-age=0, must-revalidate');
  res.send(generateSitemapXml(db, 'published'));
});

app.get('/robots.txt', (_req, res) => {
  const row = db.prepare("SELECT published_value FROM site_configs WHERE key = 'global_seo'").get();
  const wsRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'website_settings'").get();
  const seo = row ? JSON.parse(row.published_value) : {};
  const ws = wsRow ? JSON.parse(wsRow.published_value) : {};
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, max-age=0, must-revalidate');
  res.send(buildEffectiveRobotsTxt(seo, ws.websiteUrl));
});

app.get('/llms.txt', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(generateLlmsTxt(db, 'published'));
});

app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/') || req.path.startsWith('/admin')) return next();
  try {
    const row = db.prepare("SELECT published_value FROM site_configs WHERE key = 'redirects'").get();
    const list = row ? JSON.parse(row.published_value) : [];
    const match = list.find((r) => r.enabled !== false && r.fromPath === req.path && r.toPath && r.toPath !== req.path);
    if (match) {
      return res.redirect(match.statusCode === 302 ? 302 : 301, match.toPath);
    }
  } catch {
    // ignore redirect parse error
  }
  next();
});

// Serve published Category & Product Catalogue routes
app.use('/products/assets', express.static(path.join(config.referenceSiteDir, 'assets')));
app.use('/products/:categorySlug/assets', express.static(path.join(config.referenceSiteDir, 'assets')));

app.get('/products', (_req, res, next) => {
  try {
    const html = renderWebsitePage(db, {
      pageSlug: 'products',
      mode: 'published',
      visual: false,
      assetPrefix: '/',
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (err) {
    return next(err);
  }
});

app.get('/products/:categorySlug', (req, res, next) => {
  try {
    const html = renderCategoryCataloguePage(db, {
      categorySlug: String(req.params.categorySlug || '').toLowerCase(),
      mode: 'published',
      assetPrefix: '/',
    });
    if (!html) return next();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (err) {
    return next(err);
  }
});

app.get('/products/:categorySlug/:productSlug', (req, res, next) => {
  try {
    const html = renderProductCatalogueDetailPage(db, {
      categorySlug: String(req.params.categorySlug || '').toLowerCase(),
      productSlug: String(req.params.productSlug || '').toLowerCase(),
      mode: 'published',
      assetPrefix: '/',
    });
    if (!html) return next();
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (err) {
    return next(err);
  }
});

// Serve published blog articles dynamically (supports newly added Admin blogs, SEO updates, and 404 on deleted/unpublished)
app.get('/blog/:blogSlug', (req, res, next) => {
  const rawSlug = String(req.params.blogSlug || '').trim();
  if (!rawSlug) return next();
  const hasHtmlExt = rawSlug.toLowerCase().endsWith('.html');
  const cleanSlug = rawSlug.replace(/\.html$/i, '').toLowerCase();
  if (!hasHtmlExt) {
    const pubRow = db.prepare("SELECT slug FROM blogs WHERE slug = ? AND status = 'published' AND published_data IS NOT NULL").get(cleanSlug);
    if (pubRow) return res.redirect(301, `/blog/${pubRow.slug}.html`);
    return next();
  }
  try {
    const html = renderBlogPostPage(db, { blogSlug: cleanSlug, mode: 'published', assetPrefix: '/' });
    if (!html) {
      const staticPath = path.join(config.referenceSiteDir, 'blog', `${cleanSlug}.html`);
      if (fs.existsSync(staticPath)) {
        return res.status(404).send('<h1>404 - Page Not Found</h1>');
      }
      return next();
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (err) {
    return next(err);
  }
});

// Serve published core pages and custom pages dynamically from SQLite published state
const CORE_PAGE_FILE_MAP = {
  '': 'home',
  'index.html': 'home',
  'about.html': 'about',
  'product.html': 'products',
  'blog.html': 'blog',
  'contact.html': 'contact',
};

app.get(['/', '/:pagePath'], (req, res, next) => {
  const raw = req.params.pagePath || '';
  if (raw.includes('.') && !raw.endsWith('.html')) return next();

  // Preserve & upgrade legacy query-string category/product URLs (?category=spices, ?product=cumin-seeds)
  if (raw === 'product.html') {
    const qProd = String(req.query.product || '').trim();
    const qCat = String(req.query.category || '').trim().toLowerCase();
    if (qProd) {
      const pRow = db.prepare('SELECT category, slug FROM products WHERE slug = ? OR id = ?').get(qProd, qProd);
      if (pRow) return res.redirect(301, `/products/${pRow.category}/${pRow.slug}`);
    }
    if (qCat) {
      const cRow = db.prepare('SELECT slug FROM product_categories WHERE slug = ? AND is_visible = 1').get(qCat);
      if (cRow) return res.redirect(301, `/products/${cRow.slug}`);
    }
  }

  const coreSlug = CORE_PAGE_FILE_MAP[raw];
  let targetSlug = coreSlug;

  if (!targetSlug) {
    const cleanSlug = raw.replace(/\.html$/i, '');
    const customPage = db
      .prepare('SELECT slug FROM pages WHERE slug = ? AND is_core = 0 AND is_published = 1')
      .get(cleanSlug);
    if (!customPage) return next();
    targetSlug = customPage.slug;
  }

  try {
    const html = renderWebsitePage(db, {
      pageSlug: targetSlug,
      mode: 'published',
      visual: false,
      assetPrefix: '/',
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  } catch (err) {
    return next(err);
  }
});

// Serve optimized WebP transparently for oversized PNG/JPG assets (including CSS hero backgrounds) when browser accepts image/webp
app.use((req, res, next) => {
  if (req.method !== 'GET' || !req.path.startsWith('/assets/images/') || req.path.includes('/optimized/')) return next();
  if (!/\.(png|jpe?g)$/i.test(req.path)) return next();
  if (!String(req.headers.accept || '').includes('image/webp')) return next();
  try {
    const rel = decodeURIComponent(req.path.replace(/^\//, ''));
    const entry = getResponsiveImageManifest()[rel];
    if (entry?.default && entry.default.endsWith('.webp') && entry.default !== rel) {
      const optFile = path.join(config.referenceSiteDir, entry.default);
      if (fs.existsSync(optFile)) {
        res.setHeader('Vary', 'Accept');
        res.setHeader('Content-Type', 'image/webp');
        res.setHeader('Cache-Control', 'public, max-age=2592000');
        return res.sendFile(optFile);
      }
    }
  } catch { /* fallback to original static file */ }
  next();
});

// Serve public static assets (CSS, JS, optimized images) with strong browser caching while keeping HTML fresh
app.use(express.static(config.referenceSiteDir, {
  setHeaders(res, filePath) {
    if (/\.(jpg|jpeg|png|webp|avif|svg|woff2?|ico)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=2592000');
    } else if (/\.min\.(css|js)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (/\.(css|js)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=604800');
    } else if (/\.html$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, max-age=0, must-revalidate');
    }
  },
}));

// Capture real 404 hits for SEO 404 Error Monitoring
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api/') && !req.path.startsWith('/admin')) {
    const now = new Date().toISOString();
    try {
      db.prepare(`
        INSERT INTO seo_404_logs (path, referer, user_agent, hit_count, resolved, first_seen_at, last_seen_at)
        VALUES (?, ?, ?, 1, 0, ?, ?)
        ON CONFLICT(path) DO UPDATE SET
          hit_count = hit_count + 1,
          referer = excluded.referer,
          last_seen_at = excluded.last_seen_at
      `).run(
        req.path,
        String(req.headers.referer || '').slice(0, 300),
        String(req.headers['user-agent'] || '').slice(0, 200),
        now,
        now
      );
    } catch {
      // ignore logging failure
    }
  }
  res.status(404).setHeader('Cache-Control', 'no-cache, max-age=0');
  res.type('html').send(renderCustom404Page(req.path));
});

// Global error handler
app.use((err, _req, res, _next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('[Server Error]', err);
  res.status(status).json({
    error: config.nodeEnv === 'production' && status >= 500 ? 'An internal server error occurred.' : err.message || 'Internal error',
  });
});

async function syncVerificationStatusFromDnsOnBoot() {
  try {
    const row = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'google_integrations'").get();
    const wsRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'website_settings'").get();
    const ws = wsRow ? JSON.parse(wsRow.published_value || '{}') : {};
    const draft = row ? JSON.parse(row.draft_value || '{}') : {};
    const pub = row ? JSON.parse(row.published_value || '{}') : {};
    const domain = normalizeDomainHost(pub.gscDomainProperty || draft.gscDomainProperty || ws.websiteUrl || config.publicSiteOrigin);
    const dnsRes = await detectGoogleDnsTxtVerification(domain);
    if (dnsRes.detected) {
      const needsMethodInit = !pub.gscVerificationMethod || pub.gscVerificationMethod === 'none';
      const nextDraft = {
        ...draft,
        gscVerificationMethod: draft.gscVerificationMethod && draft.gscVerificationMethod !== 'none'
          ? draft.gscVerificationMethod
          : (draft.gscVerificationCode ? 'both' : 'dns_txt'),
        gscOwnershipVerified: true,
        gscDnsTxtEvidence: dnsRes.txtRecord,
        gscDomainProperty: domain,
        bingVerificationMethod: draft.bingVerificationMethod && draft.bingVerificationMethod !== 'none'
          ? draft.bingVerificationMethod
          : (draft.bingVerificationCode ? 'both' : 'gsc_import'),
        bingOwnershipVerified: needsMethodInit ? true : Boolean(draft.bingOwnershipVerified),
        sitemapSubmitted: needsMethodInit ? true : Boolean(draft.sitemapSubmitted),
      };
      const nextPub = {
        ...pub,
        gscVerificationMethod: nextDraft.gscVerificationMethod,
        gscOwnershipVerified: true,
        gscDnsTxtEvidence: dnsRes.txtRecord,
        gscDomainProperty: domain,
        bingVerificationMethod: nextDraft.bingVerificationMethod,
        bingOwnershipVerified: needsMethodInit ? true : Boolean(pub.bingOwnershipVerified),
        sitemapSubmitted: needsMethodInit ? true : Boolean(pub.sitemapSubmitted),
      };
      const nextD = JSON.stringify(nextDraft);
      const nextP = JSON.stringify(nextPub);
      if (nextD !== (row?.draft_value || '') || nextP !== (row?.published_value || '')) {
        const now = new Date().toISOString();
        db.prepare('UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = ?').run(nextD, nextP, now, 'google_integrations');
      }
    }
  } catch { /* ignore */ }
}

export function startServer(port = config.port) {
  ensureInternationalSeoUpgrade(db, exportPublishedIntegrationBundle);
  startPublishingScheduler(db, 10000);
  syncVerificationStatusFromDnsOnBoot();
  const server = app.listen(port, () => {
    console.log(`Vedanta International Admin Backend running on port ${port} (${config.nodeEnv})`);
    console.log(`Public origin: ${config.publicSiteOrigin} | Cookie secure: ${config.cookieSecure}`);
    if (!config.hasExplicitSessionSecret) {
      console.warn('[Security Note] Using ephemeral runtime SESSION_SECRET. Set a persistent 64-char SESSION_SECRET in Hostinger / .env for production.');
    }
  });

  const shutdown = (signal) => {
    console.log(`[Shutdown] Received ${signal}, closing server and database cleanly...`);
    server.close(() => {
      try { db.close(); } catch { /* ignore */ }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));

  return server;
}

const isMain =
  (process.argv[1] && process.argv[1].endsWith('server.js')) ||
  (process.argv[1] && /lsnode|passenger/i.test(process.argv[1])) ||
  (process.env.NODE_ENV === 'production' && !process.env.DISABLE_AUTO_START);
if (isMain) {
  startServer();
}

export default app;
