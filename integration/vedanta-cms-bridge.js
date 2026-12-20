/**
 * VEDANTA INTERNATIONAL — STANDALONE CMS INTEGRATION BRIDGE
 * Non-invasive integration layer that hydrates a deployed copy of the static website
 * using published state from the Admin Panel API (/api/preview/public-bundle)
 * or an exported static cms-state.json file.
 *
 * Original website files in Vedanta International.rar remain 100% untouched.
 */
(function () {
  'use strict';

  const ENDPOINT = window.VEDANTA_CMS_ENDPOINT || '/api/preview/public-bundle';

  function detectPageSlug() {
    const path = window.location.pathname.split('/').pop() || 'index.html';
    if (path === '' || path === 'index.html') return 'home';
    if (path === 'about.html') return 'about';
    if (path === 'product.html' || path === 'products.html') return 'products';
    if (path === 'blog.html') return 'blog';
    if (path === 'contact.html') return 'contact';
    return null;
  }

  function applyDesignVars(design) {
    if (!design) return;
    const root = document.documentElement.style;
    const c = design.colors || {};
    const t = design.typography || {};
    if (c.primaryColor) root.setProperty('--color-primary', c.primaryColor);
    if (c.headerColor) root.setProperty('--color-header', c.headerColor);
    if (c.backgroundColor) root.setProperty('--color-background', c.backgroundColor);
    if (c.headingColor) root.setProperty('--color-heading', c.headingColor);
    if (c.textColor) root.setProperty('--color-body', c.textColor);
    if (c.surfaceColor) root.setProperty('--color-white', c.surfaceColor);
    if (t.headingFont) root.setProperty('--font-heading', "'" + t.headingFont + "', sans-serif");
    if (t.bodyFont) root.setProperty('--font-body', "'" + t.bodyFont + "', sans-serif");
    if (t.heroSize) root.setProperty('--font-hero', t.heroSize);
    if (t.sectionHeadingSize) root.setProperty('--font-section', t.sectionHeadingSize);
    if (t.bodySize) root.setProperty('--font-body-size', t.bodySize);
  }

  function applySeo(seo) {
    if (!seo) return;
    if (seo.seoTitle) document.title = seo.seoTitle;
    if (seo.metaDescription) {
      let meta = document.querySelector('meta[name="description"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'description';
        document.head.appendChild(meta);
      }
      meta.content = seo.metaDescription;
    }
  }

  function applySections(page) {
    if (!page || !Array.isArray(page.sections)) return;
    page.sections.forEach(function (sec) {
      if (!sec.selector) return;
      const el = document.querySelector(sec.selector);
      if (!el) return;
      if (sec.visible === false) {
        el.style.display = 'none';
        return;
      }
      if (sec.content && sec.content.heading) {
        const h = el.querySelector('h1, h2.section-title');
        if (h) h.textContent = sec.content.heading;
      }
      if (sec.design && sec.design.backgroundColor) {
        el.style.backgroundColor = sec.design.backgroundColor;
      }
    });
  }

  function applyProducts(products) {
    if (!Array.isArray(products) || typeof window.PRODUCTS_DATA === 'undefined') return;
    window.PRODUCTS_DATA.length = 0;
    products.forEach(function (p) {
      window.PRODUCTS_DATA.push(p);
    });
    if (typeof window.renderProducts === 'function') {
      window.renderProducts();
    }
  }

  fetch(ENDPOINT)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (bundle) {
      if (!bundle) return;
      applyDesignVars(bundle.design);
      const slug = detectPageSlug();
      if (slug && Array.isArray(bundle.pages)) {
        const page = bundle.pages.find(function (p) { return p.slug === slug; });
        if (page) {
          applySeo(page.seo);
          applySections(page);
        }
      }
      if (slug === 'products') {
        applyProducts(bundle.products);
      }
    })
    .catch(function () {});
})();
