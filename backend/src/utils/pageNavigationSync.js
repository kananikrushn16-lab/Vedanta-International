export function syncNavigationConfigsFromPages(db) {
  const pages = db.prepare('SELECT slug, file_name, title, is_core, is_published, show_in_nav, show_in_footer, sort_order FROM pages ORDER BY sort_order ASC').all();
  const now = new Date().toISOString();

  // Sync header_config.menuItems (draft & published)
  const headerRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'header_config'").get();
  if (headerRow) {
    const syncMenu = (rawJson, onlyPublished) => {
      const cfg = JSON.parse(rawJson || '{}');
      const existingBySlug = new Map((cfg.menuItems || []).map((m) => [m.pageSlug, m]));
      const nextItems = [];
      for (const p of pages) {
        if (!p.is_core && onlyPublished && !p.is_published) continue;
        if (!p.is_core && !p.show_in_nav) continue;
        const prev = existingBySlug.get(p.slug);
        const defaultLabel = p.slug === 'products' ? 'Product' : p.title;
        nextItems.push({
          id: prev?.id || `nav_${p.slug}`,
          label: prev?.label && p.is_core ? prev.label : p.is_core ? defaultLabel : p.title,
          link: p.file_name,
          pageSlug: p.slug,
          visible: p.show_in_nav === 1,
        });
      }
      cfg.menuItems = nextItems;
      return JSON.stringify(cfg);
    };

    const nextDraft = syncMenu(headerRow.draft_value, false);
    const nextPub = syncMenu(headerRow.published_value, true);
    db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = 'header_config'")
      .run(nextDraft, nextPub, now);
  }

  // Sync footer_config Quick Links column (col 0)
  const footerRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'footer_config'").get();
  if (footerRow) {
    const syncFooter = (rawJson, onlyPublished) => {
      const cfg = JSON.parse(rawJson || '{}');
      if (Array.isArray(cfg.columns) && cfg.columns.length > 0) {
        const coreLabels = {
          home: 'Home',
          about: 'About Us',
          products: 'Product Catalog',
          blog: 'Trade Insights & Blog',
          contact: 'Contact & Inquiries',
        };
        cfg.columns[0].links = pages
          .filter((p) => {
            if (!p.is_core && onlyPublished && !p.is_published) return false;
            return p.show_in_footer === 1;
          })
          .map((p) => ({
            label: coreLabels[p.slug] || p.title,
            url: p.file_name,
          }));
      }
      return JSON.stringify(cfg);
    };

    const nextDraftF = syncFooter(footerRow.draft_value, false);
    const nextPubF = syncFooter(footerRow.published_value, true);
    db.prepare("UPDATE site_configs SET draft_value = ?, published_value = ?, updated_at = ? WHERE key = 'footer_config'")
      .run(nextDraftF, nextPubF, now);
  }
}
