import express from 'express';
import { getDb } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import {
  renderWebsitePage,
  renderCategoryCataloguePage,
  renderProductCatalogueDetailPage,
} from '../utils/previewRenderer.js';
import { exportPublishedIntegrationBundle } from '../utils/bundleExporter.js';

const router = express.Router();

// Authenticated live preview & visual editor HTML renderer
router.get('/render/:slug', requireAuth, (req, res) => {
  try {
    const db = getDb();
    const mode = req.query.mode === 'published' ? 'published' : 'draft';
    const visual = req.query.visual === '1' || req.query.visual === 'true';
    const html = renderWebsitePage(db, {
      pageSlug: req.params.slug,
      mode,
      visual,
      assetPrefix: '/preview-assets/',
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    res.status(404).send(`<h1>Preview Error</h1><p>${err.message}</p>`);
  }
});

// Live unsaved-state preview renderer for Desktop / Tablet / Mobile previewing
router.post('/render/:slug', requireAuth, (req, res) => {
  try {
    const db = getDb();
    const mode = req.query.mode === 'published' ? 'published' : 'draft';
    const overrideSections = Array.isArray(req.body?.sections) ? req.body.sections : null;
    const overrideContactConfig = req.body?.contactConfig && typeof req.body.contactConfig === 'object' ? req.body.contactConfig : null;
    const html = renderWebsitePage(db, {
      pageSlug: req.params.slug,
      mode,
      visual: false,
      assetPrefix: '/preview-assets/',
      overrideSections,
      overrideContactConfig,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    res.status(404).send(`<h1>Preview Error</h1><p>${err.message}</p>`);
  }
});

router.get('/category/:categorySlug', requireAuth, (req, res) => {
  try {
    const db = getDb();
    const mode = req.query.mode === 'published' ? 'published' : 'draft';
    const html = renderCategoryCataloguePage(db, {
      categorySlug: req.params.categorySlug,
      mode,
      assetPrefix: '/preview-assets/',
    });
    if (!html) return res.status(404).send('<h1>Category not found or hidden</h1>');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    res.status(500).send(`<h1>Preview Error</h1><p>${err.message}</p>`);
  }
});

router.get('/product/:productSlug', requireAuth, (req, res) => {
  try {
    const db = getDb();
    const mode = req.query.mode === 'published' ? 'published' : 'draft';
    const prod = db.prepare('SELECT category, slug FROM products WHERE slug = ? OR id = ?').get(req.params.productSlug, req.params.productSlug);
    if (!prod) return res.status(404).send('<h1>Product not found</h1>');
    const html = renderProductCatalogueDetailPage(db, {
      categorySlug: prod.category,
      productSlug: prod.slug,
      mode,
      assetPrefix: '/preview-assets/',
    });
    if (!html) return res.status(404).send('<h1>Product or category is currently hidden/unpublished</h1>');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    res.status(500).send(`<h1>Preview Error</h1><p>${err.message}</p>`);
  }
});

// Public read-only published integration endpoint (for vedanta-cms-bridge.js)
router.get('/public-bundle', (req, res) => {
  const db = getDb();
  const bundle = exportPublishedIntegrationBundle(db);
  res.json(bundle);
});

export default router;
