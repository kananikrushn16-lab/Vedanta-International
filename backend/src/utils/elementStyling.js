function hexToRgba(hex, alpha) {
  const clean = String(hex || '').trim().replace('#', '');
  if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(clean)) return hex;
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const a = Math.max(0, Math.min(1, Number(alpha)));
  return `rgba(${r}, ${g}, ${b}, ${Number.isNaN(a) ? 1 : a})`;
}

function resolveUrlForCss(url, assetPrefix = '/preview-assets/') {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('/')) {
    return url;
  }
  if (url.startsWith('uploads/')) return `/${url}`;
  return `${assetPrefix}${url.replace(/^\.\//, '')}`;
}

function propsToDeclarations(p, assetPrefix) {
  if (!p || typeof p !== 'object') return { base: [], hover: [] };
  const base = [];
  const hover = [];
  const headingRules = [];

  // Background
  if (p.backgroundColor) {
    const bgVal = p.backgroundOpacity !== undefined && p.backgroundOpacity !== '' && p.backgroundColor.startsWith('#')
      ? hexToRgba(p.backgroundColor, p.backgroundOpacity)
      : p.backgroundColor;
    base.push(`background-color: ${bgVal} !important`);
  }
  const bgLayers = [];
  if (p.overlayColor) {
    const ovColor = p.overlayOpacity !== undefined && p.overlayOpacity !== '' && p.overlayColor.startsWith('#')
      ? hexToRgba(p.overlayColor, p.overlayOpacity)
      : p.overlayColor;
    bgLayers.push(`linear-gradient(${ovColor}, ${ovColor})`);
  }
  if (p.backgroundGradient) {
    bgLayers.push(p.backgroundGradient);
  }
  if (p.backgroundImage) {
    bgLayers.push(`url('${resolveUrlForCss(p.backgroundImage, assetPrefix)}')`);
  }
  if (bgLayers.length > 0) {
    base.push(`background-image: ${bgLayers.join(', ')} !important`);
    if (p.backgroundImage) {
      base.push(`background-position: ${p.backgroundPosition || 'center center'} !important`);
      base.push(`background-size: ${p.backgroundSize || 'cover'} !important`);
      base.push('background-repeat: no-repeat !important');
    }
  } else {
    if (p.backgroundPosition) base.push(`background-position: ${p.backgroundPosition} !important`);
    if (p.backgroundSize) base.push(`background-size: ${p.backgroundSize} !important`);
  }

  // Typography & Color
  if (p.color) base.push(`color: ${p.color} !important`);
  if (p.headingColor) headingRules.push(`color: ${p.headingColor} !important`);
  if (p.fontFamily) base.push(`font-family: '${p.fontFamily}', sans-serif !important`);
  if (p.fontSize) base.push(`font-size: ${p.fontSize} !important`);
  if (p.fontWeight) base.push(`font-weight: ${p.fontWeight} !important`);
  if (p.lineHeight) base.push(`line-height: ${p.lineHeight} !important`);
  if (p.letterSpacing) base.push(`letter-spacing: ${p.letterSpacing} !important`);
  if (p.textAlign) base.push(`text-align: ${p.textAlign} !important`);
  if (p.textDecoration) base.push(`text-decoration: ${p.textDecoration} !important`);
  if (p.textTransform) base.push(`text-transform: ${p.textTransform} !important`);

  // Size
  if (p.width) base.push(`width: ${p.width} !important`);
  if (p.height) base.push(`height: ${p.height} !important`);
  if (p.minWidth) base.push(`min-width: ${p.minWidth} !important`);
  if (p.maxWidth) base.push(`max-width: ${p.maxWidth} !important`);
  if (p.minHeight) base.push(`min-height: ${p.minHeight} !important`);
  if (p.maxHeight) base.push(`max-height: ${p.maxHeight} !important`);

  // Spacing
  if (p.paddingTop) base.push(`padding-top: ${p.paddingTop} !important`);
  if (p.paddingRight) base.push(`padding-right: ${p.paddingRight} !important`);
  if (p.paddingBottom) base.push(`padding-bottom: ${p.paddingBottom} !important`);
  if (p.paddingLeft) base.push(`padding-left: ${p.paddingLeft} !important`);
  if (p.marginTop) base.push(`margin-top: ${p.marginTop} !important`);
  if (p.marginRight) base.push(`margin-right: ${p.marginRight} !important`);
  if (p.marginBottom) base.push(`margin-bottom: ${p.marginBottom} !important`);
  if (p.marginLeft) base.push(`margin-left: ${p.marginLeft} !important`);
  if (p.gap) base.push(`gap: ${p.gap} !important`);

  // Border
  if (p.borderWidth || p.borderStyle || p.borderColor) {
    if (p.borderWidth) base.push(`border-width: ${p.borderWidth} !important`);
    if (p.borderStyle) base.push(`border-style: ${p.borderStyle} !important`);
    else if (p.borderWidth || p.borderColor) base.push('border-style: solid !important');
    if (p.borderColor) base.push(`border-color: ${p.borderColor} !important`);
  }
  if (p.borderRadius) base.push(`border-radius: ${p.borderRadius} !important`);

  // Effects
  if (p.boxShadow) base.push(`box-shadow: ${p.boxShadow} !important`);
  if (p.opacity !== undefined && p.opacity !== '') base.push(`opacity: ${p.opacity} !important`);
  if (p.transition) base.push(`transition: ${p.transition} !important`);
  else if (p.hoverBackgroundColor || p.hoverColor || p.hoverTransform || p.hoverBoxShadow) {
    base.push('transition: all 0.25s ease !important');
  }

  if (p.hoverBackgroundColor) hover.push(`background-color: ${p.hoverBackgroundColor} !important`);
  if (p.hoverColor) hover.push(`color: ${p.hoverColor} !important`);
  if (p.hoverTransform) hover.push(`transform: ${p.hoverTransform} !important`);
  if (p.hoverBoxShadow) hover.push(`box-shadow: ${p.hoverBoxShadow} !important`);

  // Position & Alignment
  if (p.position) base.push(`position: ${p.position} !important`);
  if (p.top) base.push(`top: ${p.top} !important`);
  if (p.right) base.push(`right: ${p.right} !important`);
  if (p.bottom) base.push(`bottom: ${p.bottom} !important`);
  if (p.left) base.push(`left: ${p.left} !important`);
  if (p.zIndex !== undefined && p.zIndex !== '') base.push(`z-index: ${p.zIndex} !important`);
  if (p.display) base.push(`display: ${p.display} !important`);
  if (p.flexDirection) base.push(`flex-direction: ${p.flexDirection} !important`);
  if (p.justifyContent) base.push(`justify-content: ${p.justifyContent} !important`);
  if (p.alignItems) base.push(`align-items: ${p.alignItems} !important`);
  if (p.gridTemplateColumns) base.push(`grid-template-columns: ${p.gridTemplateColumns} !important`);

  return { base, hover, headingRules };
}

export function compileElementStyleCss(sectionId, elementStyles, assetPrefix = '/preview-assets/') {
  if (!elementStyles || typeof elementStyles !== 'object') return '';
  const entries = Object.entries(elementStyles);
  if (entries.length === 0) return '';

  // Group rules first, then specific node rules so individual nodes always override group defaults
  const orderedEntries = [
    ...entries.filter(([k]) => k.startsWith('group:')),
    ...entries.filter(([k]) => !k.startsWith('group:')),
  ];

  const rules = [];
  for (const [key, entry] of orderedEntries) {
    if (!entry || typeof entry !== 'object') continue;
    let selector;
    if (key === 'root') {
      selector = `[data-cms-section="${sectionId}"]`;
    } else if (key.startsWith('group:')) {
      const grp = key.slice('group:'.length);
      selector = `[data-cms-section="${sectionId}"] [data-cms-group="${grp}"]`;
    } else {
      selector = `[data-cms-section="${sectionId}"] [data-cms-node="${key}"]`;
    }

    const emitDevice = (mediaQuery, styleObj) => {
      if (!styleObj) return;
      const { base, hover, headingRules } = propsToDeclarations(styleObj, assetPrefix);
      if (base.length) {
        const rule = `${selector} { ${base.join('; ')}; }`;
        rules.push(mediaQuery ? `@media ${mediaQuery} { ${rule} }` : rule);
      }
      if (headingRules.length) {
        const hDescRule = `${selector} h1, ${selector} h2, ${selector} h3, ${selector} h4, ${selector} h5, ${selector} h6 { ${headingRules.join('; ')}; }`;
        rules.push(mediaQuery ? `@media ${mediaQuery} { ${hDescRule} }` : hDescRule);
      }
      if (hover.length) {
        const hRule = `${selector}:hover { ${hover.join('; ')}; }`;
        rules.push(mediaQuery ? `@media ${mediaQuery} { ${hRule} }` : hRule);
      }
    };

    emitDevice(null, entry.desktop);
    emitDevice('(max-width: 1024px) and (min-width: 769px)', entry.tablet);
    emitDevice('(max-width: 768px)', entry.mobile);
  }

  return rules.join('\n');
}

function markNode($el, nodeId, label, group = '') {
  if (!$el || !$el.length) return;
  if (!$el.attr('data-cms-node')) {
    $el.attr('data-cms-node', nodeId);
  }
  if (label && !$el.attr('data-cms-label')) {
    $el.attr('data-cms-label', label);
  }
  if (group && !$el.attr('data-cms-group')) {
    $el.attr('data-cms-group', group);
  }
}

export function annotatePageElements($) {
  // Annotate Footer cleanly across all pages
  const $footer = $('footer.site-footer').first();
  if ($footer.length) {
    $footer.attr('data-cms-section', 'cms-global-footer');
    $footer.attr('data-cms-node', 'root');
    $footer.attr('data-cms-label', 'Footer Background');
    markNode($footer.find('> .container').first(), 'container', 'Footer Container');
    markNode($footer.find('.footer-grid').first(), 'footer-grid', 'Footer Grid');
    const $brand = $footer.find('.footer-brand').first();
    if ($brand.length) {
      markNode($brand, 'footer-brand', 'Brand Info Box', 'footer-cols');
      markNode($brand.find('.footer-logo-text').first(), 'footer-logo', 'Footer Logo');
      markNode($brand.find('.footer-sub-text').first(), 'footer-subtext', 'Footer Tagline');
      markNode($brand.find('> p').first(), 'footer-brand-desc', 'Brand Description');
      $brand.find('.footer-contact-item').each((i, el) => {
        markNode($(el), `footer-contact-${i}`, `Contact Item ${i + 1}`, 'footer-contacts');
      });
    }
    let colIdx = 0;
    $footer.find('.footer-grid > div').each((_, colEl) => {
      const $c = $(colEl);
      if ($c.hasClass('footer-brand') || $c.hasClass('footer-newsletter')) return;
      const cIdx = colIdx++;
      markNode($c, `footer-col-${cIdx}`, `Footer Column ${cIdx + 1}`, 'footer-cols');
      markNode($c.find('h3.footer-heading, h4.footer-heading').first(), `footer-heading-${cIdx}`, `Column ${cIdx + 1} Heading`, 'footer-headings');
      markNode($c.find('ul.footer-links').first(), `footer-list-${cIdx}`, `Column ${cIdx + 1} Links List`);
      $c.find('a.footer-link').each((lIdx, aEl) => {
        markNode($(aEl), `footer-link-${cIdx}-${lIdx}`, `Link: ${$(aEl).text().trim() || lIdx + 1}`, 'footer-links');
      });
    });
    const $nl = $footer.find('.footer-newsletter').first();
    if ($nl.length) {
      markNode($nl, 'footer-newsletter', 'Newsletter / Follow Column', 'footer-cols');
      markNode($nl.find('h3.footer-heading, h4').first(), 'footer-nl-heading', 'Newsletter Heading', 'footer-headings');
      markNode($nl.find('p').first(), 'footer-nl-desc', 'Newsletter Description');
      markNode($nl.find('.footer-newsletter-form').first(), 'footer-nl-form', 'Newsletter Form Box');
      markNode($nl.find('.btn-footer-cta').first(), 'footer-cta-btn', 'Newsletter Button');
      markNode($nl.find('.vi-footer-follow').first(), 'footer-social-box', 'Follow Us Social Box');
      $nl.find('.vi-social-btn').each((sIdx, sEl) => {
        markNode($(sEl), `footer-social-${sIdx}`, `Social Icon ${sIdx + 1}`, 'footer-social-btns');
      });
    }
    markNode($footer.find('.footer-divider').first(), 'divider', 'Footer Divider Line', 'dividers');
    markNode($footer.find('.footer-bottom').first(), 'footer-bottom', 'Footer Bottom Bar');
    markNode($footer.find('.footer-copyright').first(), 'footer-copyright', 'Copyright Text');
    markNode($footer.find('.footer-legal-links').first(), 'footer-legal-links', 'Legal Links Row');
  }

  // Annotate every page section & all nested DOM elements (whether tag is <section> or container <div>)
  $('[data-cms-section]').each((_, secEl) => {
    const $sec = $(secEl);
    if ($sec.attr('data-cms-section') === 'cms-global-footer') return;
    markNode($sec, 'root', 'Main Section Background');
    markNode($sec.find('> [class*="-hero-overlay"], > .cms-sec-overlay').first(), 'overlay', 'Background Overlay');
    markNode($sec.find('> .container').first(), 'container', 'Outer Container');

    // Inner content & layout containers
    const containerSelectors = [
      ['.home-hero-content, .about-hero-content, .product-hero-content, .blog-hero-content, .contact-hero-content', 'hero-content', 'Hero Content Box'],
      ['.intro-content, .story-content', 'text-content-box', 'Text Content Box'],
      ['.intro-media, .story-media-stack', 'media-wrapper', 'Media Wrapper'],
      ['.section-header', 'section-header', 'Section Header Box'],
      ['.contact-info-col', 'contact-info-col', 'Contact Info Column'],
      ['.contact-form-col', 'contact-form-col', 'Contact Form Column'],
      ['.process-nav-wrapper', 'process-nav-wrapper', 'Timeline Navigation Box'],
      ['.process-content-container', 'process-content-container', 'Process Panels Container'],
      ['.process-controls-bar', 'process-controls-bar', 'Process Controls Bar'],
      ['.intro-grid, .story-grid, .contact-layout-grid', 'layout-grid', 'Main Layout Grid'],
      ['.why-grid-12, .home-products-grid, .products-grid, .vision-mission-grid, .blog-entries-grid, .cms-custom-items-grid', 'cards-grid', 'Cards Grid Container'],
      ['.intro-stats-row', 'stats-row', 'Stats Row Container'],
      ['.home-hero-actions, .about-hero-actions, .product-hero-actions, .blog-hero-actions, .contact-hero-actions, .intro-cta', 'actions-row', 'Buttons Row'],
      ['.product-filter-bar, .blog-category-nav', 'filter-bar', 'Category / Filter Bar'],
    ];
    for (const [sel, nodeId, lbl] of containerSelectors) {
      markNode($sec.find(sel).first(), nodeId, lbl);
    }

    // Cards (individual & shared group "cards")
    let cardIdx = 0;
    const cardSelectors = '.why-card, .product-card, .vi-category-card, .vi-prod-card, .vi-bulk-card, .vi-inq-info-card, .vi-inq-form-card, .cat-card, .prod-card, .vm-card, .blog-entry-card, .contact-info-card, #inquiryFormCard, .process-panel, .cms-custom-items-grid > div, div[style*="grid-template-columns"] > div';
    $sec.find(cardSelectors).each((_, cEl) => {
      const $card = $(cEl);
      if ($card.attr('data-cms-node')) return;
      const idx = cardIdx++;
      const cardTitle = $card.find('h2, h3, h4, .why-title, .product-title, .vi-category-name, .vi-prod-name, .vi-bulk-card-title, .vi-inq-info-heading, .vm-title, .card-entry-title, .process-card-title').first().text().trim();
      markNode($card, `card-${idx}`, cardTitle ? `Card ${idx + 1}: ${cardTitle.slice(0, 26)}` : `Card ${idx + 1}`, 'cards');

      // Card nested icon box
      markNode($card.find('.why-icon-box, .process-nav-icon, .vi-bulk-icon-box').first(), `card-${idx}-icon`, `Card ${idx + 1} Icon Box`, 'card-icons');
      markNode($card.find('.why-icon-box svg, .vi-bulk-icon-box svg').first(), `card-${idx}-svg`, `Card ${idx + 1} Icon SVG`, 'card-svgs');

      // Card nested media box
      markNode($card.find('.product-thumb, .vi-category-media, .vi-prod-thumb, .vi-bulk-media, .vi-pl-media-frame, .card-img-frame, .process-card-image-box').first(), `card-${idx}-media`, `Card ${idx + 1} Image Box`, 'media-boxes');

      // Card inner body box
      markNode($card.find('.product-info, .vi-category-body, .vi-prod-body, .vi-bulk-body, .card-entry-body, .process-card-content, .process-card-highlights').first(), `card-${idx}-body`, `Card ${idx + 1} Inner Box`, 'card-bodies');

      // Card nested badges / number pills
      $card.find('.product-category-badge, .vi-category-count-badge, .vi-prod-badge, .vi-prod-chip, .entry-category-badge, .process-badge-pill, .process-card-badge, .why-number, .spec-pill, .section-tag, .vi-ext-pill').each((bIdx, bEl) => {
        markNode($(bEl), `card-${idx}-badge-${bIdx}`, `Card ${idx + 1} Tag`, 'card-badges');
      });

      // Card title & paragraph
      markNode($card.find('h2, h3, h4, .why-title, .product-title, .vi-category-name, .vi-prod-name, .vi-bulk-card-title, .vm-title, .card-entry-title, .process-card-title').first(), `card-${idx}-title`, `Card ${idx + 1} Title`, 'card-titles');
      markNode($card.find('p, .why-desc, .product-desc, .vi-category-desc, .vi-prod-desc, .vi-bulk-card-desc, .vm-text, .card-entry-desc, .process-card-desc').first(), `card-${idx}-desc`, `Card ${idx + 1} Text`, 'card-descs');
    });

    // Stat cards
    $sec.find('.stat-item').each((sIdx, sEl) => {
      const $st = $(sEl);
      markNode($st, `stat-${sIdx}`, `Stat Box ${sIdx + 1}`, 'stats');
      markNode($st.find('.stat-number').first(), `stat-${sIdx}-num`, `Stat ${sIdx + 1} Number`, 'stat-numbers');
      markNode($st.find('.stat-label').first(), `stat-${sIdx}-lbl`, `Stat ${sIdx + 1} Label`, 'stat-labels');
    });

    // Individual Points & Items
    let pointIdx = 0;
    $sec.find('.info-item-box, .vi-pl-feature, .vi-inq-contact-item, .trust-item, ul.process-checklist li, .process-nav-btn, .category-pill-btn, .filter-btn, .form-group').each((_, ptEl) => {
      const $pt = $(ptEl);
      if ($pt.attr('data-cms-node')) return;
      const idx = pointIdx++;
      const ptTxt = $pt.text().replace(/\s+/g, ' ').trim();
      markNode($pt, `point-${idx}`, ptTxt ? `Point ${idx + 1}: ${ptTxt.slice(0, 24)}` : `Point ${idx + 1}`, 'points');
      markNode($pt.find('.info-icon-badge, .vi-pl-feat-icon, .vi-inq-contact-icon, .process-nav-icon, > svg').first(), `point-${idx}-icon`, `Point ${idx + 1} Icon Box`, 'point-icons');
      markNode($pt.find('.info-text, .process-nav-title, > span').first(), `point-${idx}-text`, `Point ${idx + 1} Text Box`, 'point-texts');
    });

    // Badges
    $sec.find('.home-hero-badge, .about-hero-badge, .product-hero-badge, .blog-hero-badge, .contact-hero-badge, .section-tag, .vi-ext-pill').each((bIdx, bEl) => {
      markNode($(bEl), `badge-${bIdx}`, `Badge / Tag ${bIdx + 1}`, 'badges');
    });

    // Headings & highlights
    $sec.find('h1, h2, h3, h4, h5, h6').each((hIdx, hEl) => {
      markNode($(hEl), `heading-${hIdx}`, `${hEl.tagName.toUpperCase()} Heading ${hIdx + 1}`, 'headings');
      $(hEl).find('.highlight').each((hlIdx, hlEl) => {
        markNode($(hlEl), `highlight-${hIdx}-${hlIdx}`, 'Highlighted Text Span', 'highlights');
      });
    });

    // Paragraphs
    $sec.find('p').each((pIdx, pEl) => {
      markNode($(pEl), `p-${pIdx}`, `Paragraph ${pIdx + 1}`, 'paragraphs');
    });

    // Images & Media Frames
    $sec.find('.intro-img-frame, .story-img-main, .vi-pl-media-frame, .vi-inq-trade-visual').each((mIdx, mEl) => {
      markNode($(mEl), `media-frame-${mIdx}`, `Image Frame ${mIdx + 1}`, 'media-boxes');
    });
    $sec.find('img').each((iIdx, iEl) => {
      markNode($(iEl), `img-${iIdx}`, `Image ${iIdx + 1}`, 'images');
    });

    // Buttons
    $sec.find('a.btn, button.btn, .btn-header-cta, .vi-btn-outline, .vi-btn-solid, .vi-category-cta, .vi-pl-cta-btn, .vi-inq-submit-btn').each((bIdx, bEl) => {
      const txt = $(bEl).text().trim();
      markNode($(bEl), `btn-${bIdx}`, txt ? `Button: ${txt.slice(0, 22)}` : `Button ${bIdx + 1}`, 'buttons');
    });

    // Dividers, Trackers, Lists, Inputs
    $sec.find('hr, [class*="divider"], .process-track-bg, #processTrackFill').each((dIdx, dEl) => {
      markNode($(dEl), `divider-${dIdx}`, `Divider / Track ${dIdx + 1}`, 'dividers');
    });
    $sec.find('ul, ol').each((lIdx, lEl) => {
      markNode($(lEl), `list-${lIdx}`, `List ${lIdx + 1}`, 'lists');
    });
    $sec.find('input, select, textarea').each((fIdx, fEl) => {
      markNode($(fEl), `input-${fIdx}`, `Form Field ${fIdx + 1}`, 'fields');
    });

    // Fallback: tag any remaining direct SVG or styled div box so 100% of visible items are selectable
    let extraIdx = 0;
    $sec.find('div, span, svg, a').each((_, el) => {
      const $el = $(el);
      if ($el.attr('data-cms-node')) return;
      const tag = el.tagName.toLowerCase();
      if (tag === 'span' && !$el.attr('class')) return;
      if (tag === 'a' && !$el.attr('class')) return;
      markNode($el, `el-${extraIdx++}`, `${tag.toUpperCase()} Element`, '');
    });
  });
}
