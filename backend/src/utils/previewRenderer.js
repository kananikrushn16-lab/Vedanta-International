import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import {
  CATALOGUE_CSS,
  compareProductsAlphabetically,
  getPublishedCategoriesWithCounts,
  buildMainProductsCategoriesSectionHtml,
  buildCategoryPageHtmlContent,
  buildProductDetailHtmlContent,
  injectCatalogueSchemasAndMeta,
  rewriteNestedAssetUrls,
} from './catalogRenderer.js';
import {
  buildCategoryCollectionSchema,
  buildCatalogueBreadcrumbSchema,
} from './schemaBuilder.js';
import { config } from '../config.js';
import {
  buildOrganizationSchema,
  buildWebSiteSchema,
  buildLocalBusinessSchema,
  buildContactSchema,
  buildBreadcrumbSchema,
  buildProductSchema,
  buildFaqSchema,
  buildAboutPageSchema,
  buildArticleSchema,
} from './schemaBuilder.js';
import { getActiveSocialLinks } from './socialConfig.js';
import { annotatePageElements, compileElementStyleCss } from './elementStyling.js';
import { applyMinifiedAssetLinks, applyResponsiveImages, buildGa4HeadSnippet, minifyHtml } from './perfOptimizer.js';
import {
  PRODUCT_EXTENSIONS_CSS,
  renderBulkSupplySectionHtml,
  renderPrivateLabelSectionHtml,
  renderProductInquirySectionHtml,
} from './productExtensionsRenderer.js';
import {
  CONTACT_PAGE_CSS,
  renderContactPageSectionsHtml,
} from './contactPageRenderer.js';

function baseUrlForHead(siteSettings = {}) {
  return (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
}

function getConfigVal(db, key, mode = 'draft') {
  const row = db.prepare('SELECT draft_value, published_value FROM site_configs WHERE key = ?').get(key);
  if (!row) return {};
  const raw = mode === 'published' ? row.published_value : row.draft_value;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function resolvePreviewAssetUrl(url, assetPrefix = '/preview-assets/') {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('/')) {
    return url;
  }
  if (url.startsWith('uploads/')) {
    return `/${url}`;
  }
  return `${assetPrefix}${url.replace(/^\.\//, '')}`;
}

export function buildSectionCss(section, assetPrefix = '/preview-assets/') {
  const rules = [];
  const sel = `[data-cms-section="${section.id}"]`;
  const d = section.design || {};
  const l = section.layout || {};

  const baseStyles = [];
  if (d.backgroundColor) baseStyles.push(`background-color: ${d.backgroundColor} !important`);
  if (d.backgroundGradient) baseStyles.push(`background-image: ${d.backgroundGradient} !important`);
  if (d.backgroundOpacity !== undefined && d.backgroundOpacity !== '') baseStyles.push(`opacity: ${d.backgroundOpacity} !important`);
  if (d.textColor) baseStyles.push(`color: ${d.textColor} !important`);
  if (d.fontFamily) baseStyles.push(`font-family: '${d.fontFamily}', sans-serif !important`);
  if (d.fontSize) baseStyles.push(`font-size: ${d.fontSize} !important`);
  if (d.fontWeight) baseStyles.push(`font-weight: ${d.fontWeight} !important`);
  if (d.lineHeight) baseStyles.push(`line-height: ${d.lineHeight} !important`);
  if (d.letterSpacing) baseStyles.push(`letter-spacing: ${d.letterSpacing} !important`);
  if (d.textDecoration) baseStyles.push(`text-decoration: ${d.textDecoration} !important`);
  if (d.textTransform) baseStyles.push(`text-transform: ${d.textTransform} !important`);
  if (d.borderColor || d.borderWidth || d.borderStyle) {
    const bw = d.borderWidth || '1px';
    const bs = d.borderStyle || 'solid';
    const bc = d.borderColor || 'transparent';
    baseStyles.push(`border: ${bw} ${bs} ${bc} !important`);
  }
  if (d.borderRadius) baseStyles.push(`border-radius: ${d.borderRadius} !important`);
  if (d.shadow) baseStyles.push(`box-shadow: ${d.shadow} !important`);
  if (d.alignment) baseStyles.push(`text-align: ${d.alignment} !important`);
  if (l.sectionWidth) baseStyles.push(`width: ${l.sectionWidth}`);
  if (l.sectionHeight && l.sectionHeight !== 'auto') baseStyles.push(`height: ${l.sectionHeight} !important`);
  if (l.minHeight) baseStyles.push(`min-height: ${l.minHeight} !important`);
  if (l.maxHeight) baseStyles.push(`max-height: ${l.maxHeight} !important`);
  if (l.paddingTop) baseStyles.push(`padding-top: ${l.paddingTop} !important`);
  if (l.paddingBottom) baseStyles.push(`padding-bottom: ${l.paddingBottom} !important`);
  if (l.paddingLeft) baseStyles.push(`padding-left: ${l.paddingLeft} !important`);
  if (l.paddingRight) baseStyles.push(`padding-right: ${l.paddingRight} !important`);
  if (l.marginTop) baseStyles.push(`margin-top: ${l.marginTop} !important`);
  if (l.marginBottom) baseStyles.push(`margin-bottom: ${l.marginBottom} !important`);
  if (l.marginLeft) baseStyles.push(`margin-left: ${l.marginLeft} !important`);
  if (l.marginRight) baseStyles.push(`margin-right: ${l.marginRight} !important`);
  if (section.visible === false) baseStyles.push(`display: none !important`);

  if (baseStyles.length) {
    rules.push(`${sel} { ${baseStyles.join('; ')}; }`);
  }

  // Heading-level Typography overrides
  const hStyles = [];
  if (d.headingColor) hStyles.push(`color: ${d.headingColor} !important`);
  if (d.headingFontSize) hStyles.push(`font-size: ${d.headingFontSize} !important`);
  if (d.headingFontWeight) hStyles.push(`font-weight: ${d.headingFontWeight} !important`);
  if (d.headingLineHeight) hStyles.push(`line-height: ${d.headingLineHeight} !important`);
  if (d.headingLetterSpacing) hStyles.push(`letter-spacing: ${d.headingLetterSpacing} !important`);
  if (d.headingTextTransform) hStyles.push(`text-transform: ${d.headingTextTransform} !important`);
  if (d.textDecoration) hStyles.push(`text-decoration: ${d.textDecoration} !important`);
  if (hStyles.length) {
    rules.push(`${sel} h1, ${sel} h2, ${sel} h3, ${sel} h4 { ${hStyles.join('; ')}; }`);
  }

  // Paragraph / Body Typography overrides
  const pStyles = [];
  if (d.bodyColor) pStyles.push(`color: ${d.bodyColor} !important`);
  if (d.bodyFontSize) pStyles.push(`font-size: ${d.bodyFontSize} !important`);
  if (d.bodyFontWeight) pStyles.push(`font-weight: ${d.bodyFontWeight} !important`);
  if (d.bodyLineHeight) pStyles.push(`line-height: ${d.bodyLineHeight} !important`);
  if (d.letterSpacing) pStyles.push(`letter-spacing: ${d.letterSpacing} !important`);
  if (d.textDecoration) pStyles.push(`text-decoration: ${d.textDecoration} !important`);
  if (d.textTransform) pStyles.push(`text-transform: ${d.textTransform} !important`);
  if (d.alignment) pStyles.push(`text-align: ${d.alignment} !important`);
  if (pStyles.length) {
    rules.push(`${sel} p, ${sel} .section-description { ${pStyles.join('; ')}; }`);
  }

  if (l.maxWidth) {
    rules.push(`${sel} > .container { max-width: ${l.maxWidth} !important; }`);
  }

  // Flex / Grid container overrides
  if (l.displayMode === 'flex' || l.displayMode === 'grid' || l.gridColumns || l.gap) {
    const layoutStyles = [];
    if (l.displayMode === 'flex') {
      layoutStyles.push('display: flex !important');
      if (l.flexDirection) layoutStyles.push(`flex-direction: ${l.flexDirection} !important`);
      if (l.justifyContent) layoutStyles.push(`justify-content: ${l.justifyContent} !important`);
      if (l.alignItems) layoutStyles.push(`align-items: ${l.alignItems} !important`);
    } else if (l.displayMode === 'grid' || l.gridColumns) {
      layoutStyles.push('display: grid !important');
      if (l.gridColumns) layoutStyles.push(`grid-template-columns: repeat(${l.gridColumns}, minmax(0, 1fr)) !important`);
      if (l.alignItems) layoutStyles.push(`align-items: ${l.alignItems} !important`);
    }
    if (l.gap) layoutStyles.push(`gap: ${l.gap} !important`);
    if (layoutStyles.length) {
      rules.push(`${sel} .cms-layout-target, ${sel} .cms-custom-items-grid, ${sel} .why-grid, ${sel} .home-products-grid { ${layoutStyles.join('; ')}; }`);
    }
  }

  // Overlay layer (both Hero overlay & generic .cms-sec-overlay)
  if (d.overlayColor || (d.overlayOpacity !== undefined && d.overlayOpacity !== '')) {
    const ovStyles = [];
    if (d.overlayColor) ovStyles.push(`background: ${d.overlayColor} !important`);
    if (d.overlayOpacity !== undefined && d.overlayOpacity !== '') ovStyles.push(`opacity: ${d.overlayOpacity} !important`);
    rules.push(`${sel} > [class*="-hero-overlay"], ${sel} > .cms-sec-overlay { ${ovStyles.join('; ')}; pointer-events: none; }`);
  }

  // Hero / Background image override
  const bgImg = (section.images || []).find((i) => i.slot === 'background');
  if (bgImg && bgImg.url) {
    const resolved = resolvePreviewAssetUrl(bgImg.url, assetPrefix);
    const bgCss = d.backgroundGradient
      ? `background-image: ${d.backgroundGradient}, url('${resolved}') !important`
      : `background-image: url('${resolved}') !important`;
    rules.push(`${sel} { ${bgCss}; background-position: ${bgImg.position || 'center center'} !important; background-size: ${bgImg.fit === 'contain' ? 'contain' : 'cover'} !important; }`);
  }

  // Per-Button Styling & Hover Effects
  (section.content?.buttons || []).forEach((btn, idx) => {
    const bs = [];
    const bh = [];
    if (btn.bgColor) bs.push(`background: ${btn.bgColor} !important`);
    if (btn.textColor) bs.push(`color: ${btn.textColor} !important`);
    if (btn.borderColor) bs.push(`border: 1.5px solid ${btn.borderColor} !important`);
    if (btn.borderRadius) bs.push(`border-radius: ${btn.borderRadius} !important`);
    if (btn.size === 'sm') bs.push('padding: 8px 16px !important; font-size: 13px !important');
    else if (btn.size === 'lg') bs.push('padding: 15px 32px !important; font-size: 16px !important');
    if (bs.length) {
      rules.push(`${sel} [data-cms-btn-idx="${idx}"] { ${bs.join('; ')}; transition: all 0.2s ease !important; }`);
    }
    if (btn.hoverBgColor) bh.push(`background: ${btn.hoverBgColor} !important; border-color: ${btn.hoverBgColor} !important`);
    if (btn.hoverTextColor) bh.push(`color: ${btn.hoverTextColor} !important`);
    if (bh.length) {
      rules.push(`${sel} [data-cms-btn-idx="${idx}"]:hover { ${bh.join('; ')}; }`);
    }
  });

  // Responsive overrides
  const resp = section.responsive || {};
  const addMediaRule = (mediaQuery, r) => {
    if (!r) return;
    const s = [];
    if (r.visible === false) s.push('display: none !important');
    else if (r.visible === true && section.visible === false) s.push(`display: ${section.type === 'hero' ? 'flex' : 'block'} !important`);
    if (r.fontSize) s.push(`font-size: ${r.fontSize} !important`);
    if (r.sectionHeight) {
      s.push(`height: ${r.sectionHeight} !important`);
      if (r.sectionHeight !== 'auto') {
        if (!r.minHeight && l.minHeight) s.push(`min-height: ${r.sectionHeight} !important`);
        if (!r.maxHeight && l.maxHeight) s.push(`max-height: ${r.sectionHeight} !important`);
      }
    }
    if (r.minHeight) s.push(`min-height: ${r.minHeight} !important`);
    if (r.maxHeight) s.push(`max-height: ${r.maxHeight} !important`);
    if (r.sectionWidth) s.push(`width: ${r.sectionWidth} !important`);
    if (r.padding) s.push(`padding: ${r.padding} !important`);
    if (r.margin) s.push(`margin: ${r.margin} !important`);
    if (r.alignment) s.push(`text-align: ${r.alignment} !important`);
    if (r.alignItems) s.push(`align-items: ${r.alignItems} !important`);
    if (r.imagePosition) s.push(`background-position: ${r.imagePosition} !important`);
    if (r.imageSize) s.push(`background-size: ${r.imageSize} !important`);
    if (s.length) {
      rules.push(`@media ${mediaQuery} { ${sel} { ${s.join('; ')}; } }`);
    }
    if (r.fontSize) {
      rules.push(`@media ${mediaQuery} { ${sel} h1, ${sel} h2, ${sel} p { font-size: ${r.fontSize}; } }`);
    }
    if (r.columns) {
      rules.push(`@media ${mediaQuery} { ${sel} .cms-layout-target, ${sel} .cms-custom-items-grid, ${sel} .why-grid, ${sel} .home-products-grid { grid-template-columns: repeat(${r.columns}, minmax(0, 1fr)) !important; } }`);
    }
    if (r.overlayBackground) {
      rules.push(`@media ${mediaQuery} { ${sel} > [class*="-hero-overlay"] { background: ${r.overlayBackground} !important; } }`);
    }
    if (r.imageWidth || r.imageHeight || r.imagePosition) {
      const imgS = [];
      if (r.imageWidth) imgS.push(`width: ${r.imageWidth} !important`);
      if (r.imageHeight) imgS.push(`height: ${r.imageHeight} !important`);
      if (r.imagePosition) imgS.push(`object-position: ${r.imagePosition} !important`);
      rules.push(`@media ${mediaQuery} { ${sel} img { ${imgS.join('; ')}; } }`);
    }
  };

  addMediaRule('(max-width: 1024px) and (min-width: 769px)', resp.tablet);
  addMediaRule('(max-width: 768px)', resp.mobile);
  addMediaRule('(max-width: 480px)', resp.mobileSmall);

  const elCss = compileElementStyleCss(section.id, section.elementStyles, assetPrefix);
  if (elCss) rules.push(elCss);

  return rules.join('\n');
}

function applySectionToDom($, $sec, section, assetPrefix) {
  if (!$sec || !$sec.length) return;
  $sec.attr('data-cms-section', section.id);
  const c = section.content || {};
  const d = section.design || {};

  // Overlay layer for sections with overlayColor/overlayOpacity that lack a hero overlay
  if ((d.overlayColor || (d.overlayOpacity !== undefined && d.overlayOpacity !== '')) && !$sec.find('> [class*="-hero-overlay"]').length) {
    $sec.css({ position: 'relative' });
    $sec.find('> .container').css({ position: 'relative', 'z-index': '2' });
    if (!$sec.find('> .cms-sec-overlay').length) {
      $sec.prepend('<div class="cms-sec-overlay" style="position:absolute;inset:0;z-index:1;pointer-events:none;"></div>');
    }
  }

  // Badge / tag
  const badgeEl = $sec.find('.home-hero-badge, .about-hero-badge, .product-hero-badge, .blog-hero-badge, .contact-hero-badge, .section-header .section-tag, .intro-content .section-tag, .story-content .section-tag, .contact-info-card .section-tag').first();
  if (badgeEl.length) {
    badgeEl.attr('data-cms-el', 'badge');
    if (c.badge !== undefined) badgeEl.text(c.badge);
  }

  // Heading
  const hEl = $sec.find('h1, h2.section-title, .contact-info-card h3').first();
  if (hEl.length) {
    hEl.attr('data-cms-el', 'heading');
    if (c.heading !== undefined) {
      const htmlTextMatches = c.headingHtml
        ? cheerio.load(`<span>${c.headingHtml}</span>`)('span').text().replace(/\s+/g, ' ').trim() ===
          String(c.heading).replace(/\s+/g, ' ').trim()
        : false;
      if (section.type === 'hero' && c.headingHtml && htmlTextMatches) {
        hEl.html(c.headingHtml);
      } else if (section.type === 'hero' && c.subheading && section.id === 'products-hero') {
        hEl.html(`${c.heading} <span class="product-hero-subheading">${c.subheading}</span>`);
      } else {
        hEl.text(c.heading);
      }
    }
  }

  // Paragraphs / Description
  if (Array.isArray(c.paragraphs) && c.paragraphs.length > 0) {
    if (section.type === 'hero') {
      const pEl = $sec.find('.home-hero-desc, .about-hero-desc, .product-hero-desc, .blog-hero-desc, .contact-hero-desc').first();
      if (pEl.length) {
        pEl.attr('data-cms-el', 'paragraph').attr('data-cms-p-idx', '0');
        pEl.text(c.paragraphs[0]);
      }
    } else if (section.type === 'intro' || section.type === 'story') {
      const pEls = $sec.find('.intro-content > p, .story-content > p');
      c.paragraphs.forEach((txt, idx) => {
        if (pEls.eq(idx).length) {
          pEls.eq(idx).attr('data-cms-el', 'paragraph').attr('data-cms-p-idx', String(idx));
          pEls.eq(idx).text(txt);
        }
      });
    } else {
      const descEl = $sec.find('.section-description').first();
      if (descEl.length) {
        descEl.attr('data-cms-el', 'paragraph').attr('data-cms-p-idx', '0');
        descEl.text(c.paragraphs[0]);
      }
    }
  }

  // Buttons
  if (Array.isArray(c.buttons) && c.buttons.length > 0) {
    const btnEls = $sec.find('.home-hero-actions a, .about-hero-actions a, .product-hero-actions a, .blog-hero-actions a, .contact-hero-actions a, .intro-cta a, .story-content a, > .container > .text-center a');
    c.buttons.forEach((btn, idx) => {
      const el = btnEls.eq(idx);
      if (el.length) {
        el.attr('data-cms-el', 'button').attr('data-cms-btn-idx', String(idx));
        const span = el.find('span').first();
        if (span.length) span.text(btn.text);
        else el.text(btn.text);
        if (btn.link) el.attr('href', btn.link);
        if (btn.target === '_blank') {
          el.attr('target', '_blank').attr('rel', 'noopener noreferrer');
        } else {
          el.removeAttr('target');
        }
      }
    });
  }

  // Stats (Home intro)
  if (Array.isArray(c.stats) && c.stats.length > 0) {
    const statEls = $sec.find('.intro-stats-row .stat-item');
    c.stats.forEach((st, idx) => {
      const el = statEls.eq(idx);
      if (el.length) {
        el.find('.stat-number').text(st.number);
        el.find('.stat-label').text(st.label);
      }
    });
  }

  // Specific Items
  if (section.type === 'trust-strip' && Array.isArray(c.items)) {
    const itemEls = $sec.find('.trust-item span');
    c.items.forEach((it, idx) => {
      if (itemEls.eq(idx).length) itemEls.eq(idx).text(it.title || it);
    });
  } else if (section.type === 'products-showcase' && Array.isArray(c.items)) {
    const cards = $sec.find('.home-products-grid .product-card');
    c.items.forEach((it, idx) => {
      const card = cards.eq(idx);
      if (card.length) {
        card.find('.product-category-badge').text(it.badge || '');
        card.find('.product-title').text(it.title || '');
        card.find('.product-desc').text(it.description || '');
        if (it.buttonText) card.find('.product-actions a').text(it.buttonText);
        if (it.buttonLink) card.find('.product-actions a').attr('href', it.buttonLink);
        if (it.image) {
          card.find('.product-thumb img').attr('src', resolvePreviewAssetUrl(it.image, assetPrefix));
          if (it.imageAlt) card.find('.product-thumb img').attr('alt', it.imageAlt);
        }
      }
    });
  } else if (section.type === 'why-choose' && Array.isArray(c.items)) {
    const cards = $sec.find('.why-card');
    c.items.forEach((it, idx) => {
      const card = cards.eq(idx);
      if (card.length) {
        card.find('.why-number').text(it.number || `0${idx + 1}`);
        card.find('.why-title').text(it.title || '');
        card.find('.why-desc').text(it.description || '');
      }
    });
    if (cards.length > c.items.length) {
      cards.slice(c.items.length).remove();
    }
  } else if (section.type === 'vision-mission' && Array.isArray(c.items)) {
    const cards = $sec.find('.vm-card');
    c.items.forEach((it, idx) => {
      const card = cards.eq(idx);
      if (card.length) {
        if (it.tag) card.find('.section-tag').text(it.tag);
        card.find('.vm-title').text(it.title || '');
        card.find('.vm-text').text(it.description || '');
      }
    });
  } else if (section.type === 'export-process' && Array.isArray(c.items)) {
    const panels = $sec.find('.process-panel');
    const navBtns = $sec.find('.process-nav-btn');
    c.items.forEach((st, idx) => {
      const nav = navBtns.eq(idx);
      if (nav.length && st.navTitle) nav.find('.process-nav-title').text(st.navTitle);
      const panel = panels.eq(idx);
      if (panel.length) {
        if (st.badge) panel.find('.process-badge-pill').text(st.badge);
        if (st.cardBadge) panel.find('.process-card-badge').text(st.cardBadge);
        if (st.title) panel.find('.process-card-title').text(st.title);
        if (st.description) panel.find('.process-card-desc').text(st.description);
        if (st.image) {
          panel.find('img').attr('src', resolvePreviewAssetUrl(st.image, assetPrefix));
          if (st.imageAlt) panel.find('img').attr('alt', st.imageAlt);
        }
        if (Array.isArray(st.deliverables)) {
          const lis = panel.find('.process-checklist li span');
          st.deliverables.forEach((dText, dIdx) => {
            if (lis.eq(dIdx).length) lis.eq(dIdx).text(dText);
          });
        }
      }
    });
  } else if (section.type === 'packaging' && Array.isArray(c.items)) {
    const cards = $sec.find('div[style*="grid-template-columns"] > div');
    c.items.forEach((it, idx) => {
      const card = cards.eq(idx);
      if (card.length) {
        card.find('h4').text(it.title || '');
        card.find('p').text(it.description || '');
      }
    });
  } else if (section.type === 'contact-main') {
    if (c.subheading) $sec.find('.contact-form-card h3').text(c.subheading);
    if (Array.isArray(c.paragraphs) && c.paragraphs[1]) {
      $sec.find('.contact-form-card > p').text(c.paragraphs[1]);
    }
    if (Array.isArray(c.items)) {
      const boxes = $sec.find('.info-item-box');
      c.items.forEach((it, idx) => {
        const box = boxes.eq(idx);
        if (box.length) {
          box.find('.info-text h5').text(it.title || '');
          box.find('.info-text p').text(it.description || '');
        }
      });
    }
  }

  // Foreground images (non-background slots)
  if (Array.isArray(section.images)) {
    const fgImg = section.images.find((i) => i.slot === 'featured' || i.slot === 'shipping');
    if (fgImg && fgImg.url) {
      const imgEl = $sec.find('.intro-img-frame img, .story-img-main img, .contact-info-card img').first();
      if (imgEl.length) {
        imgEl.attr('data-cms-el', 'image').attr('data-cms-img-slot', fgImg.slot);
        imgEl.attr('src', resolvePreviewAssetUrl(fgImg.url, assetPrefix));
        if (fgImg.alt) imgEl.attr('alt', fgImg.alt);
        if (fgImg.title) imgEl.attr('title', fgImg.title);
        const imgStyle = [];
        if (fgImg.customWidth) imgStyle.push(`width:${fgImg.customWidth}`);
        if (fgImg.customHeight) imgStyle.push(`height:${fgImg.customHeight}`);
        if (fgImg.fit) imgStyle.push(`object-fit:${fgImg.fit}`);
        if (fgImg.position) imgStyle.push(`object-position:${fgImg.position}`);
        if (fgImg.borderRadius) imgStyle.push(`border-radius:${fgImg.borderRadius}`);
        if (fgImg.opacity !== undefined && fgImg.opacity !== '') imgStyle.push(`opacity:${fgImg.opacity}`);
        if (fgImg.alignment === 'center') imgStyle.push('margin-left:auto;margin-right:auto;display:block');
        else if (fgImg.alignment === 'right') imgStyle.push('margin-left:auto;margin-right:0;display:block');
        else if (fgImg.alignment === 'left') imgStyle.push('margin-left:0;margin-right:auto;display:block');
        if (imgStyle.length) imgEl.attr('style', imgStyle.join(';'));
        if (fgImg.linkUrl && imgEl.parent().prop('tagName') !== 'A') {
          const targetAttr = fgImg.linkTarget === '_blank' ? ' target="_blank" rel="noopener noreferrer"' : '';
          imgEl.wrap(`<a href="${fgImg.linkUrl}"${targetAttr}></a>`);
        }
      }
    }
  }
}

export function renderWebsitePage(db, { pageSlug, mode = 'draft', visual = false, assetPrefix = '/preview-assets/', overrideSections = null, overrideContactConfig = null }) {
  const pageRow = db.prepare('SELECT * FROM pages WHERE slug = ?').get(pageSlug);
  if (!pageRow) {
    throw new Error(`Page "${pageSlug}" not found.`);
  }

  const templateFile = pageRow.is_core ? pageRow.file_name : 'about.html';
  const htmlPath = path.join(config.referenceSiteDir, templateFile);
  const rawHtml = fs.readFileSync(htmlPath, 'utf8');
  const $ = cheerio.load(rawHtml);

  // If custom (non-core) page, strip template body sections between header and footer
  if (!pageRow.is_core) {
    $('header.site-header').nextUntil('footer.site-footer').remove();
  }

  const sections = Array.isArray(overrideSections)
    ? overrideSections
    : JSON.parse(mode === 'published' ? pageRow.published_sections : pageRow.draft_sections);
  const seo = JSON.parse(mode === 'published' ? pageRow.published_seo : pageRow.draft_seo);
  const colors = getConfigVal(db, 'design_colors', mode);
  const typography = getConfigVal(db, 'design_typography', mode);
  const layoutCfg = getConfigVal(db, 'design_layout', mode);
  const headerCfg = getConfigVal(db, 'header_config', mode);
  const footerCfg = getConfigVal(db, 'footer_config', mode);
  const socialCfg = getConfigVal(db, 'social_media_config', mode);
  const siteSettings = getConfigVal(db, 'website_settings', mode);
  const globalSeo = getConfigVal(db, 'global_seo', mode);
  const intlSeo = getConfigVal(db, 'international_seo', mode);
  const localSeo = getConfigVal(db, 'local_seo', mode);
  const googleCfg = getConfigVal(db, 'google_integrations', mode);

  // Rewrite existing relative paths in reference HTML to /preview-assets/
  $('link[rel="stylesheet"], link[rel="icon"]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && !href.startsWith('http') && !href.startsWith('/')) {
      $(el).attr('href', `${assetPrefix}${href}`);
    }
  });
  $('script[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && !src.startsWith('http') && !src.startsWith('/')) {
      $(el).attr('src', `${assetPrefix}${src}`);
    }
  });
  $('img[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && !src.startsWith('http') && !src.startsWith('data:') && !src.startsWith('/')) {
      $(el).attr('src', `${assetPrefix}${src}`);
    }
  });

  // Apply SEO tags (deduplicated to guarantee clean <head> without duplicate tags)
  const defaultCanonical = pageSlug === 'home' ? `${baseUrlForHead(siteSettings)}/` : `${baseUrlForHead(siteSettings)}/${pageRow.file_name}`;
  if (seo.seoTitle) $('title').text(seo.seoTitle);
  $('meta[name="description"]').remove();
  if (seo.metaDescription) {
    $('head').append(`<meta name="description" content="${seo.metaDescription.replace(/"/g, '&quot;')}">`);
  }
  $('link[rel="canonical"]').remove();
  $('head').append(`<link rel="canonical" href="${seo.canonicalUrl || defaultCanonical}">`);

  $('meta[name="robots"]').remove();
  const robotsVal = `${seo.robotsIndex || 'index'}, ${seo.robotsFollow || 'follow'}`;
  $('head').append(`<meta name="robots" content="${robotsVal}">`);

  $('html').attr('lang', 'en');
  // Keywords, Open Graph & Twitter Card tags
  $('meta[name="keywords"]').remove();
  const countryKws = [
    seo.countryKeywords,
    ...(seo.countryTargets ? Object.values(seo.countryTargets) : []),
  ].filter(Boolean).join(', ');
  const kwCombined = [seo.focusKeyword, seo.additionalKeywords, countryKws].filter(Boolean).join(', ');
  if (kwCombined) {
    $('head').append(`<meta name="keywords" content="${kwCombined.replace(/"/g, '&quot;')}">`);
  }
  const baseUrl = baseUrlForHead(siteSettings);
  const ogImgFull = seo.ogImage
    ? (seo.ogImage.startsWith('http') ? seo.ogImage : `${baseUrl}/${seo.ogImage.replace(/^\//, '')}`)
    : '';
  $('meta[property^="og:"]').remove();
  const ogTags = [
    ['og:locale', 'en_US'],
    ['og:site_name', siteSettings.websiteName || 'Vedanta International'],
    ['og:title', seo.ogTitle || seo.seoTitle || pageRow.title],
    ['og:description', seo.ogDescription || seo.metaDescription || ''],
    ['og:type', 'website'],
    ['og:url', seo.canonicalUrl || defaultCanonical],
    ...(ogImgFull ? [['og:image', ogImgFull]] : []),
  ];
  for (const [prop, val] of ogTags) {
    if (val) {
      $('head').append(`<meta property="${prop}" content="${String(val).replace(/"/g, '&quot;')}">`);
    }
  }
  $('meta[name^="twitter:"]').remove();
  const twCard = seo.twitterCard || 'summary_large_image';
  $('head').append(`<meta name="twitter:card" content="${twCard}">`);
  if (seo.twitterTitle || seo.ogTitle || seo.seoTitle) {
    $('head').append(`<meta name="twitter:title" content="${String(seo.twitterTitle || seo.ogTitle || seo.seoTitle).replace(/"/g, '&quot;')}">`);
  }
  if (seo.twitterDescription || seo.ogDescription || seo.metaDescription) {
    $('head').append(`<meta name="twitter:description" content="${String(seo.twitterDescription || seo.ogDescription || seo.metaDescription).replace(/"/g, '&quot;')}">`);
  }
  if (ogImgFull) {
    $('head').append(`<meta name="twitter:image" content="${ogImgFull.replace(/"/g, '&quot;')}">`);
  }

  // International SEO Hreflang tags: emit self-referencing en + x-default; only emit regional alternates if genuinely separate localized URLs exist
  $('link[rel="alternate"][hreflang]').remove();
  const primaryCanonicalHref = seo.canonicalUrl || defaultCanonical;
  if (intlSeo?.hreflangEnabled !== false) {
    const normHref = (u) => String(u || '').trim().replace(/\/$/, '').toLowerCase();
    $('head').append(`<link rel="alternate" hreflang="en" href="${primaryCanonicalHref}">`);
    if (Array.isArray(intlSeo?.markets)) {
      const seenHreflangs = new Set(['en', 'x-default']);
      for (const m of intlSeo.markets.filter((mkt) => mkt.enabled !== false && mkt.hreflang)) {
        const hl = String(m.hreflang).trim().toLowerCase();
        const targetHref = m.canonicalUrl || primaryCanonicalHref;
        if (!seenHreflangs.has(hl) && normHref(targetHref) !== normHref(primaryCanonicalHref)) {
          seenHreflangs.add(hl);
          $('head').append(`<link rel="alternate" hreflang="${hl}" href="${targetHref}">`);
        }
      }
    }
    $('head').append(`<link rel="alternate" hreflang="${intlSeo?.defaultHreflang || 'x-default'}" href="${primaryCanonicalHref}">`);
  }

  // Google Search Console, Bing Webmaster Tools, GA4, and GTM Integrations (only injected if configured)
  $('meta[name="google-site-verification"], meta[name="msvalidate.01"]').remove();
  const gscCode = String(googleCfg?.gscVerificationCode || globalSeo?.googleSearchConsoleCode || '').trim();
  if (gscCode) {
    $('head').append(`<meta name="google-site-verification" content="${gscCode.replace(/"/g, '&quot;')}">`);
  }
  const bingCode = String(googleCfg?.bingVerificationCode || '').trim();
  if (bingCode) {
    $('head').append(`<meta name="msvalidate.01" content="${bingCode.replace(/"/g, '&quot;')}">`);
  }
  const ga4Id = googleCfg?.ga4MeasurementId || globalSeo?.googleAnalyticsId || process.env.GA4_MEASUREMENT_ID || '';
  if (mode === 'published' && !visual) {
    $('head').append(buildGa4HeadSnippet(ga4Id));
  }
  const gtmId = googleCfg?.gtmContainerId || globalSeo?.googleTagManagerId;
  if (gtmId && /^GTM-[A-Z0-9]+$/i.test(gtmId.trim()) && mode === 'published') {
    $('head').append(`<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId.trim()}');</script>`);
  }

  // Apply Global Header
  if (headerCfg) {
    const header = $('.site-header');
    if (headerCfg.logoMainText) {
      header.find('.logo-main-text').html(`${headerCfg.logoMainText} <span>${headerCfg.logoAccentText || ''}</span>`);
    }
    if (headerCfg.logoSubText) header.find('.logo-sub-text').text(headerCfg.logoSubText);
    if (headerCfg.logoMarkText) header.find('.logo-mark').text(headerCfg.logoMarkText);
    if (headerCfg.ctaText) header.find('.btn-header-cta').text(headerCfg.ctaText);
    if (headerCfg.ctaLink) header.find('.btn-header-cta').attr('href', headerCfg.ctaLink);

    if (Array.isArray(headerCfg.menuItems)) {
      const navUl = header.find('.nav-links');
      const visibleItems = headerCfg.menuItems.filter((m) => m.visible !== false);
      navUl.html(
        visibleItems
          .map((m) => {
            const isActive = m.pageSlug === pageSlug || m.link === pageRow.file_name;
            return `<li><a href="${m.link}" class="nav-link${isActive ? ' active' : ''}">${m.label}</a></li>`;
          })
          .join('')
      );
    }
  }

  // Ensure "Inquire Now" CTA buttons navigate directly to the Contact Us Inquiry Form section
  if (!visual) {
    $('.site-header .btn-header-cta, .btn-header-cta').each((_, el) => {
      const curHref = String($(el).attr('href') || '').trim();
      const targetsContactForm =
        !curHref ||
        curHref === '#' ||
        /(?:^|\/)contact(?:\.html)?(?:#.*)?$/i.test(curHref) ||
        curHref === '#business-inquiry-form' ||
        curHref === '#inquiryFormCard';
      if (targetsContactForm) {
        if (pageSlug === 'contact') {
          $(el).attr('href', '#business-inquiry-form');
        } else if (assetPrefix && assetPrefix.startsWith('/api/preview')) {
          $(el).attr('href', `${assetPrefix}/contact?mode=${encodeURIComponent(mode)}#business-inquiry-form`);
        } else {
          $(el).attr('href', '/contact.html#business-inquiry-form');
        }
      }
    });
  }

  // Apply Global Footer
  if (footerCfg) {
    const footer = $('.site-footer');
    if (footerCfg.logoMainText) {
      footer.find('.footer-logo-text').html(`${footerCfg.logoMainText} <span>${footerCfg.logoAccentText || ''}</span>`);
    }
    if (footerCfg.logoSubText) footer.find('.footer-sub-text').text(footerCfg.logoSubText);
    if (footerCfg.description) footer.find('.footer-brand > p').text(footerCfg.description);
    if (footerCfg.address) footer.find('.footer-contact-item span').eq(0).text(footerCfg.address);
    if (footerCfg.email) footer.find('.footer-contact-item span').eq(1).text(footerCfg.email);
    if (footerCfg.copyrightText) footer.find('.footer-copyright').text(footerCfg.copyrightText);
    if (footerCfg.newsletterTitle) footer.find('.footer-newsletter h4').text(footerCfg.newsletterTitle);
    if (footerCfg.newsletterDescription) footer.find('.footer-newsletter p').text(footerCfg.newsletterDescription);
    if (footerCfg.newsletterButtonText) footer.find('.btn-footer-cta').text(footerCfg.newsletterButtonText);
    if (Array.isArray(footerCfg.columns) && footerCfg.columns[0]?.links) {
      const quickUl = footer.find('.footer-links').first();
      if (quickUl.length) {
        quickUl.html(
          footerCfg.columns[0].links
            .map((l) => `<li><a href="${l.url}" class="footer-link">${l.label}</a></li>`)
            .join('')
        );
      }
    }
  }

  // Apply Social Media "Follow Us" Section in Website Footer
  const activeSocial = getActiveSocialLinks(socialCfg);
  if (activeSocial.links.length > 0) {
    const newsletterCol = $('.site-footer .footer-newsletter').first();
    const escapeAttr = (v) => String(v || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const iconsHtml = activeSocial.links
      .map(
        (item) =>
          `<a href="${escapeAttr(item.href)}" class="vi-social-btn vi-social-${escapeAttr(item.key)}" style="--vi-hover-bg: ${escapeAttr(item.hoverBackground)}; --vi-hover-shadow: ${escapeAttr(item.hoverShadow)};" target="_blank" rel="noopener noreferrer" aria-label="Follow Vedanta International on ${escapeAttr(item.label)}" title="${escapeAttr(item.label)}${item.handle ? ` (${escapeAttr(item.handle)})` : ''}">${item.iconSvg}</a>`
      )
      .join('');
    const followHtml = `
      <div class="vi-footer-follow" data-cms-social="follow-us">
        <h3 class="footer-heading vi-follow-heading">${escapeAttr(activeSocial.sectionTitle)}</h3>
        <div class="vi-social-row">${iconsHtml}</div>
      </div>
    `;
    if (newsletterCol.length) {
      newsletterCol.append(followHtml);
    } else {
      $('.site-footer .footer-divider').first().before(followHtml);
    }
  }

  // Apply existing sections + collect custom CSS
  const sectionCssBlocks = [];
  const sortedSections = [...sections].sort((a, b) => (a.order || 0) - (b.order || 0));

  // Remove any core template section that was deleted from the page's section list
  const CORE_SELECTORS_BY_PAGE = {
    home: ['.home-hero-section', '.trust-strip', '.intro-section', '.products-showcase-section', '.why-choose-section'],
    about: ['.about-hero-section', '.intro-section', '.story-section'],
    products: ['.product-hero-section', '#productGridSection'],
    blog: ['.blog-hero-section', '.blog-category-section', '.blog-entries-section'],
    contact: ['.contact-hero-section', '.contact-layout-grid'],
  };
  const activeSelectors = new Set(sortedSections.map((s) => s.selector).filter(Boolean));
  for (const coreSel of CORE_SELECTORS_BY_PAGE[pageSlug] || []) {
    if (!activeSelectors.has(coreSel)) {
      const $rm = $(coreSel);
      if ($rm.length && !$rm.is('section') && $rm.closest('section').length) {
        $rm.closest('section').remove();
      } else {
        $rm.remove();
      }
    }
  }

  const renderedSections = [];
  let hasProductExtensionsCss = false;
  for (const sec of sortedSections) {
    let $renderedSec = null;
    if (sec.type === 'bulk-supply' || sec.type === 'private-label' || sec.type === 'product-inquiry') {
      if (!hasProductExtensionsCss) {
        $('head').append(PRODUCT_EXTENSIONS_CSS);
        hasProductExtensionsCss = true;
      }
      let extHtml = '';
      if (sec.type === 'bulk-supply') {
        extHtml = renderBulkSupplySectionHtml(sec, { assetPrefix });
      } else if (sec.type === 'private-label') {
        extHtml = renderPrivateLabelSectionHtml(sec, { assetPrefix });
      } else {
        extHtml = renderProductInquirySectionHtml(db, sec, { mode, assetPrefix, localSeo, footerCfg });
      }
      $renderedSec = $(extHtml);
      const footerEl = $('footer.site-footer');
      if (footerEl.length) footerEl.before($renderedSec);
      else $('body').append($renderedSec);
    } else if (!pageRow.is_core && sec.type === 'hero') {
      const heroImg = (sec.images || []).find((i) => i.slot === 'background');
      const bgCss = heroImg?.url ? `background-image:url('${resolvePreviewAssetUrl(heroImg.url, assetPrefix)}');` : '';
      const btnsHtml = (sec.content?.buttons || [])
        .map((b, bIdx) => `<a href="${b.link || 'contact.html'}" data-cms-el="button" data-cms-btn-idx="${bIdx}"${b.target === '_blank' ? ' target="_blank" rel="noopener noreferrer"' : ''} class="btn ${b.style === 'secondary' ? 'btn-secondary' : b.style === 'outline' ? 'btn-outline' : 'btn-primary'}"><span>${b.text}</span></a>`)
        .join(' ');
      const heroHtml = `
        <section class="about-hero-section" data-cms-section="${sec.id}" style="${bgCss}">
          <div class="about-hero-overlay"></div>
          <div class="container">
            <div class="about-hero-content">
              ${sec.content?.badge ? `<div class="about-hero-badge" data-cms-el="badge">${sec.content.badge}</div>` : ''}
              <h1 class="about-hero-heading" data-cms-el="heading">${sec.content?.heading || pageRow.title}</h1>
              ${(sec.content?.paragraphs || []).map((p, pIdx) => `<p class="about-hero-desc" data-cms-el="paragraph" data-cms-p-idx="${pIdx}">${p}</p>`).join('')}
              ${btnsHtml ? `<div class="about-hero-actions">${btnsHtml}</div>` : ''}
            </div>
          </div>
        </section>
      `;
      $renderedSec = $(heroHtml);
      const footerEl = $('footer.site-footer');
      if (footerEl.length) footerEl.before($renderedSec);
      else $('body').append($renderedSec);
    } else if (sec.type === 'faq') {
      const faqItems = Array.isArray(sec.content?.items) ? sec.content.items : [];
      const faqHtml = `
        <section id="${sec.id || 'home-faq'}" class="section-padding" data-cms-section="${sec.id}" style="background-color: var(--color-white);">
          <div class="container">
            <div class="section-header text-center">
              ${sec.content?.badge ? `<span class="section-tag" data-cms-el="badge">${sec.content.badge}</span>` : ''}
              <h2 class="section-title" data-cms-el="heading">${sec.content?.heading || 'Frequently Asked Questions'}</h2>
              ${Array.isArray(sec.content?.paragraphs) && sec.content.paragraphs[0]
                ? `<p class="section-description" data-cms-el="paragraph" data-cms-p-idx="0">${sec.content.paragraphs[0]}</p>`
                : ''}
            </div>
            <div class="faq-grid">
              ${faqItems.map((it) => `
                <article class="faq-item">
                  <h3>${it.question || it.title || ''}</h3>
                  <p>${it.answer || it.description || ''}</p>
                </article>
              `).join('')}
            </div>
          </div>
        </section>
      `;
      $renderedSec = $(faqHtml);
      const footerEl = $('footer.site-footer');
      if (footerEl.length) footerEl.before($renderedSec);
      else $('body').append($renderedSec);
    } else if (sec.type === 'custom' || !pageRow.is_core) {
      const imgsHtml = (sec.images || [])
        .filter((im) => im.url)
        .map((im, iIdx) => {
          const st = [
            im.customWidth ? `width:${im.customWidth}` : 'max-width:100%',
            im.customHeight ? `height:${im.customHeight}` : '',
            im.fit ? `object-fit:${im.fit}` : '',
            im.position ? `object-position:${im.position}` : '',
            `border-radius:${im.borderRadius || '12px'}`,
            im.opacity !== undefined && im.opacity !== '' ? `opacity:${im.opacity}` : '',
            'margin-top:16px',
          ].filter(Boolean).join(';');
          const imgTag = `<img src="${resolvePreviewAssetUrl(im.url, assetPrefix)}" alt="${im.alt || ''}" data-cms-el="image" data-cms-img-slot="${im.slot || `custom-${iIdx}`}" style="${st}" />`;
          return im.linkUrl ? `<a href="${im.linkUrl}"${im.linkTarget === '_blank' ? ' target="_blank" rel="noopener noreferrer"' : ''}>${imgTag}</a>` : imgTag;
        })
        .join('');
      const btnsHtml = (sec.content?.buttons || [])
        .map((b, bIdx) => `<a href="${b.link || '#'}" data-cms-el="button" data-cms-btn-idx="${bIdx}"${b.target === '_blank' ? ' target="_blank" rel="noopener noreferrer"' : ''} class="btn ${b.style === 'secondary' ? 'btn-secondary' : b.style === 'outline' ? 'btn-outline' : 'btn-primary'}">${b.text}</a>`)
        .join(' ');
      const itemsHtml = Array.isArray(sec.content?.items) && sec.content.items.length > 0
        ? `<div class="cms-custom-items-grid" style="display:grid;grid-template-columns:repeat(${sec.layout?.gridColumns || 'auto-fit'},minmax(240px,1fr));gap:${sec.layout?.gap || '24px'};margin-top:28px;text-align:left;">${sec.content.items.map((it) => `
            <div style="padding:24px;background:#fff;border:1.5px solid var(--color-header);border-radius:12px;">
              <h4 style="font-size:18px;margin-bottom:8px;color:var(--color-heading);">${it.title || it.label || ''}</h4>
              <p style="font-size:14px;color:var(--color-body);margin:0;">${it.description || ''}</p>
            </div>
          `).join('')}</div>`
        : '';
      const hasOv = Boolean(sec.design?.overlayColor || (sec.design?.overlayOpacity !== undefined && sec.design?.overlayOpacity !== ''));
      const customHtml = `
        <section class="section-padding" data-cms-section="${sec.id}" style="position:relative;">
          ${hasOv ? '<div class="cms-sec-overlay" style="position:absolute;inset:0;z-index:1;pointer-events:none;"></div>' : ''}
          <div class="container cms-layout-target" style="position:relative;z-index:2;">
            <div class="section-header" style="${sec.design?.alignment === 'center' ? 'text-align:center;margin-left:auto;margin-right:auto;' : ''}">
              ${sec.content?.badge ? `<span class="section-tag" data-cms-el="badge">${sec.content.badge}</span>` : ''}
              ${sec.content?.heading ? `<h2 class="section-title" data-cms-el="heading">${sec.content.heading}</h2>` : ''}
              ${(sec.content?.paragraphs || []).map((p, pIdx) => `<p class="section-description" data-cms-el="paragraph" data-cms-p-idx="${pIdx}" style="${sec.design?.alignment === 'center' ? '' : 'margin-left:0;'}">${p}</p>`).join('')}
              ${btnsHtml ? `<div style="margin-top:20px;display:flex;gap:12px;flex-wrap:wrap;${sec.design?.alignment === 'center' ? 'justify-content:center;' : ''}">${btnsHtml}</div>` : ''}
              ${imgsHtml}
              ${itemsHtml}
            </div>
          </div>
        </section>
      `;
      $renderedSec = $(customHtml);
      const footerEl = $('footer.site-footer');
      if (footerEl.length) footerEl.before($renderedSec);
      else $('body').append($renderedSec);
    } else if (sec.selector) {
      let $sec = $(sec.selector).first();
      if (!$sec.length && sec.id === 'products-packaging') {
        $sec = $('section').filter((_, el) => $(el).text().includes('International Packaging')).first();
      }
      if (!$sec.length && sec.id === 'about-vision-mission') {
        $sec = $('.vision-mission-grid').closest('section');
      }
      if ($sec.length && !$sec.is('section') && $sec.closest('section').length) {
        $sec = $sec.closest('section');
      }
      applySectionToDom($, $sec, sec, assetPrefix);
      if ($sec.length) $renderedSec = $sec;
    }
    if ($renderedSec && $renderedSec.length) renderedSections.push($renderedSec);
    sectionCssBlocks.push(buildSectionCss(sec, assetPrefix));
  }

  // Ensure DOM section order matches user-defined sortedSections order
  if (renderedSections.length > 1) {
    const mainWrap = $('main').first();
    const footerEl = $('footer.site-footer').first();
    for (const $el of renderedSections) {
      if (mainWrap.length && $el.parent().is('main')) mainWrap.append($el);
      else if (footerEl.length) footerEl.before($el);
    }
  }

  // On Products page, render the Premium Category Showcase (Spices, Pulses, Rice + any published future categories)
  if (pageSlug === 'products') {
    $('head').append(CATALOGUE_CSS);
    const primaryCta = $('.product-hero-actions a.btn-primary').first();
    if (primaryCta.length) {
      primaryCta.attr('href', '#categoryCatalogSection');
    }
    const gridSection = $('#productGridSection');
    const prodGridSecCfg = sortedSections.find((s) => s.selector === '#productGridSection' || s.id === 'products-grid');
    if (gridSection.length) {
      gridSection.replaceWith(buildMainProductsCategoriesSectionHtml(db, { mode, assetPrefix }));
      $('script:not([src])').each((_, sEl) => {
        const txt = $(sEl).html() || '';
        if (txt.includes('noResultsState') && txt.includes('renderProducts')) {
          $(sEl).remove();
        }
      });
      const catCatalog = $('#categoryCatalogSection');
      if (catCatalog.length) {
        catCatalog.attr('data-cms-section', prodGridSecCfg?.id || 'products-grid');
      }
    }
    if (assetPrefix === '/') {
      rewriteNestedAssetUrls($, '/');
    }
  }

  // On Contact Us page, keep Hero, Header & Footer untouched and render ONLY Business Inquiry Form + Our Company Details
  if (pageSlug === 'contact') {
    $('head').append(CONTACT_PAGE_CSS);
    const contactCfg = overrideContactConfig || getConfigVal(db, 'contact_page_config', mode);
    const $heroSec = $('.contact-hero-section').first();
    const $footerEl = $('footer.site-footer').first();
    if ($heroSec.length && $footerEl.length) {
      $heroSec.nextUntil('footer.site-footer').remove();
      $heroSec.after(renderContactPageSectionsHtml(contactCfg));
    }
  }

  // On Blog page, inject live blogs from DB
  if (pageSlug === 'blog') {
    const blogRows = db.prepare('SELECT * FROM blogs ORDER BY created_at DESC').all();
    const blogsList = blogRows
      .map((r) => JSON.parse(mode === 'published' && r.published_data ? r.published_data : r.draft_data))
      .filter((b) => mode === 'draft' || b.status === 'published');

    const grid = $('#blogEntriesGrid');
    if (grid.length) {
      grid.html(
        blogsList
          .map((b) => `
          <article class="blog-entry-card" data-category="${b.category}">
            <a href="blog/${b.slug}.html" class="card-img-frame" aria-label="${b.title}">
              <img src="${resolvePreviewAssetUrl(b.image, assetPrefix)}" alt="${b.imageAlt || b.title}" loading="lazy" width="600" height="375">
            </a>
            <div class="card-entry-body">
              <div class="entry-meta-header">
                <span class="entry-category-badge">${b.category}</span>
                <span class="meta-dot" aria-hidden="true">•</span>
                <span class="entry-read-time">${b.readTime || '5 min read'}</span>
              </div>
              <h3 class="card-entry-title">
                <a href="blog/${b.slug}.html" style="color: inherit; text-decoration: none;">${b.title}</a>
              </h3>
              <p class="card-entry-desc">${b.shortDesc || ''}</p>
              <div class="entry-action-footer">
                <span class="entry-pub-date">${b.dateFormatted || b.date}</span>
                <a href="blog/${b.slug}.html" class="read-insight-btn"><span>Read Insight</span></a>
              </div>
            </div>
          </article>`)
          .join('')
      );
    }

    // Ensure sequential H2 headings for Blog Categories & Latest Articles
    const catSecCont = $('.blog-category-section .container').first();
    if (catSecCont.length && !catSecCont.find('h2').length) {
      catSecCont.prepend('<h2 style="font-size:18px;font-weight:700;color:var(--color-heading);margin:0 0 12px;">Blog Categories</h2>');
    }
    const entriesSecCont = $('.blog-entries-section .container').first();
    if (entriesSecCont.length && !entriesSecCont.find('h2').length) {
      entriesSecCont.prepend('<h2 class="section-title" style="font-size:26px;margin-bottom:24px;">Latest Articles</h2>');
    }
    if ($('#blogEntriesGrid .blog-entry-card').length > 0 && $('#blogEmptyState').length) {
      $('#blogEmptyState').empty().attr('style', 'display: none;');
    }
  }

  // Normalize sequential heading hierarchy (H1 -> H2 -> H3) without changing visual classes
  $('h4.product-title, h4.why-title').each((_, el) => {
    const $el = $(el);
    $el.replaceWith(`<h3 class="${$el.attr('class') || ''}">${$el.html()}</h3>`);
  });
  if (pageSlug === 'about') {
    const vmSec = $('.vision-mission-grid').closest('section');
    if (vmSec.length) {
      vmSec.find('.section-header h2.section-title').each((_, el) => {
        const $el = $(el);
        $el.replaceWith(`<p class="section-title" style="margin-bottom:12px;">${$el.html()}</p>`);
      });
      vmSec.find('h3.vm-title').each((_, el) => {
        const $el = $(el);
        $el.replaceWith(`<h2 class="${$el.attr('class') || 'vm-title'}">${$el.html()}</h2>`);
      });
    }
  }
  // Ensure direct canonical links (eliminate internal 301 redirect hops to /products/:category)
  $('a[href^="product.html?category="]').each((_, a) => {
    const href = $(a).attr('href') || '';
    const m = href.match(/category=([a-z0-9-]+)/i);
    if (m) $(a).attr('href', `/products/${m[1].toLowerCase()}`);
  });
  // Normalize any legacy Blog JSON-LD org name from reference template
  $('script[type="application/ld+json"]').each((_, el) => {
    const txt = $(el).html() || '';
    if (/Vedant International/i.test(txt)) {
      $(el).html(txt.replace(/Vedant International/gi, 'Vedanta International'));
    }
  });

  // Annotate all sections, nested cards/points/icons/boxes, and footer with deterministic data-cms-node & data-cms-group
  annotatePageElements($);

  const footerElementCss = compileElementStyleCss('cms-global-footer', footerCfg?.elementStyles, assetPrefix);

  // Global Design + Header + Footer CSS variables override
  const isCustomVal = (val, defVal) => Boolean(val && String(val).trim() !== '' && String(val).trim().toLowerCase() !== String(defVal).toLowerCase());
  const customGlobalRules = [];
  if (isCustomVal(colors.gradientBackground, '')) {
    customGlobalRules.push(`body { background-image: ${colors.gradientBackground} !important; background-attachment: fixed; }`);
  }
  if (isCustomVal(colors.cardBgColor, '') || isCustomVal(colors.borderColor, '#C8E0F0')) {
    const cRules = [];
    if (isCustomVal(colors.cardBgColor, '')) cRules.push(`background-color: ${colors.cardBgColor} !important`);
    if (isCustomVal(colors.borderColor, '#C8E0F0')) cRules.push(`border-color: ${colors.borderColor} !important`);
    if (cRules.length) customGlobalRules.push(`.why-card, .product-card, .vi-category-card, .vi-prod-card, .vm-card, .blog-entry-card, .contact-info-card, .contact-form-card { ${cRules.join('; ')}; }`);
  }
  if (isCustomVal(colors.buttonColor, '#0088C8') || isCustomVal(colors.buttonTextColor, '#FFFFFF')) {
    const bRules = [];
    if (isCustomVal(colors.buttonColor, '#0088C8')) {
      bRules.push(`background-color: ${colors.buttonColor} !important`);
      bRules.push(`border-color: ${colors.buttonColor} !important`);
    }
    if (isCustomVal(colors.buttonTextColor, '#FFFFFF')) bRules.push(`color: ${colors.buttonTextColor} !important`);
    customGlobalRules.push(`.btn-primary, .vi-btn-solid, .btn-header-cta { ${bRules.join('; ')}; }`);
  }
  if (isCustomVal(colors.hoverPrimaryColor, '#078BC7')) {
    customGlobalRules.push(`.btn-primary:hover, .vi-btn-solid:hover, .btn-header-cta:hover { background-color: ${colors.hoverPrimaryColor} !important; border-color: ${colors.hoverPrimaryColor} !important; }`);
  }
  if (isCustomVal(typography.headingWeight, '700')) {
    customGlobalRules.push(`h1, h2, h3, h4, h5, h6 { font-weight: ${typography.headingWeight} !important; }`);
  }
  const bodyTypoRules = [];
  if (isCustomVal(typography.bodyWeight, '400')) bodyTypoRules.push(`font-weight: ${typography.bodyWeight}`);
  if (isCustomVal(typography.lineHeight, '1.6')) bodyTypoRules.push(`line-height: ${typography.lineHeight}`);
  if (isCustomVal(typography.letterSpacing, '0px')) bodyTypoRules.push(`letter-spacing: ${typography.letterSpacing}`);
  if (isCustomVal(typography.alignment, '') || isCustomVal(layoutCfg.alignment, 'left')) {
    bodyTypoRules.push(`text-align: ${typography.alignment || layoutCfg.alignment}`);
  }
  if (bodyTypoRules.length) customGlobalRules.push(`body, p { ${bodyTypoRules.join('; ')}; }`);
  if (isCustomVal(layoutCfg.sectionPaddingTop, '80px') || isCustomVal(layoutCfg.sectionPaddingBottom, '80px')) {
    const sp = [];
    if (isCustomVal(layoutCfg.sectionPaddingTop, '80px')) sp.push(`padding-top: ${layoutCfg.sectionPaddingTop} !important`);
    if (isCustomVal(layoutCfg.sectionPaddingBottom, '80px')) sp.push(`padding-bottom: ${layoutCfg.sectionPaddingBottom} !important`);
    if (sp.length) customGlobalRules.push(`.section-padding { ${sp.join('; ')}; }`);
  }
  if (isCustomVal(layoutCfg.borderRadius, '12px')) {
    customGlobalRules.push(`.why-card, .product-card, .vi-category-card, .vi-prod-card, .vm-card, .blog-entry-card, .contact-info-card, .contact-form-card { border-radius: ${layoutCfg.borderRadius} !important; }`);
  }
  if (isCustomVal(layoutCfg.sectionGap, '28px')) {
    customGlobalRules.push(`.why-grid-12, .home-products-grid, .products-grid, .vi-categories-grid, .vi-cat-products-grid, .vision-mission-grid, .blog-entries-grid { gap: ${layoutCfg.sectionGap} !important; }`);
  }

  const designCss = `
    <style id="vedanta-cms-design-overrides">
      :root {
        ${colors.headerColor ? `--color-header: ${colors.headerColor};` : ''}
        ${colors.backgroundColor ? `--color-background: ${colors.backgroundColor};` : ''}
        ${colors.primaryColor ? `--color-primary: ${colors.primaryColor};` : ''}
        ${colors.headingColor ? `--color-heading: ${colors.headingColor};` : ''}
        ${colors.textColor ? `--color-body: ${colors.textColor};` : ''}
        ${colors.surfaceColor ? `--color-white: ${colors.surfaceColor};` : ''}
        ${typography.headingFont ? `--font-heading: '${typography.headingFont}', sans-serif;` : ''}
        ${typography.bodyFont ? `--font-body: '${typography.bodyFont}', sans-serif;` : ''}
        ${typography.heroSize ? `--font-hero: ${typography.heroSize};` : ''}
        ${typography.sectionHeadingSize ? `--font-section: ${typography.sectionHeadingSize};` : ''}
        ${typography.subheadingSize ? `--font-subheading: ${typography.subheadingSize};` : ''}
        ${typography.cardTitleSize ? `--font-card: ${typography.cardTitleSize};` : ''}
        ${typography.bodySize ? `--font-body-size: ${typography.bodySize};` : ''}
        ${typography.navSize ? `--font-nav: ${typography.navSize};` : ''}
        ${typography.buttonSize ? `--font-button: ${typography.buttonSize};` : ''}
      }
      ${layoutCfg.containerWidth ? `.container { max-width: ${layoutCfg.containerWidth}; }` : ''}
      ${headerCfg.headerHeight ? `.header-inner { height: ${headerCfg.headerHeight}; }` : ''}
      ${headerCfg.backgroundColor ? `.site-header { background-color: ${headerCfg.backgroundColor}; }` : ''}
      ${headerCfg.ctaBgColor ? `.btn-header-cta { background-color: ${headerCfg.ctaBgColor}; color: ${headerCfg.ctaTextColor || '#fff'}; }` : ''}
      ${footerCfg.backgroundColor ? `.site-footer { background-color: ${footerCfg.backgroundColor}; }` : ''}
      ${customGlobalRules.join('\n      ')}
      .vi-footer-follow { margin-top: 24px; }
      .vi-follow-heading { margin-bottom: 12px !important; }
      .vi-social-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
      .vi-social-btn {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background-color: #FFFFFF;
        color: #123D64;
        border: 1.5px solid rgba(18, 61, 100, 0.14);
        box-shadow: 0 2px 8px rgba(18, 61, 100, 0.06);
        text-decoration: none;
        transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.25s ease, color 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
        flex-shrink: 0;
      }
      .vi-social-btn svg { transition: transform 0.25s ease; }
      .vi-social-btn:hover { transform: translateY(-3px) scale(1.06); color: #FFFFFF; border-color: transparent; background: var(--vi-hover-bg, #0088C8); box-shadow: var(--vi-hover-shadow, 0 6px 16px rgba(0, 136, 200, 0.32)); }
      .vi-social-btn:hover svg { transform: scale(1.06); }
      @media (max-width: 1024px) { .vi-social-row { flex-wrap: wrap; } }
      ${sectionCssBlocks.join('\n')}
      ${footerElementCss}
    </style>
  `;
  $('head').append(designCss);

  if (assetPrefix !== '/') {
    const cleanAssetPrefix = assetPrefix.endsWith('/') ? assetPrefix : `${assetPrefix}/`;
    const previewRuntimeFix = `
      <script id="vedanta-preview-runtime-fix">
        (function() {
          var prefix = ${JSON.stringify(cleanAssetPrefix)};
          // Prevent embedded preview iframes from scrolling parent Admin Panel windows on initial load
          if (window.self !== window.top && Element.prototype.scrollIntoView) {
            var origScrollIntoView = Element.prototype.scrollIntoView;
            var allowScroll = false;
            window.addEventListener('pointerdown', function() { allowScroll = true; }, { capture: true, passive: true });
            window.addEventListener('keydown', function() { allowScroll = true; }, { capture: true, passive: true });
            Element.prototype.scrollIntoView = function(arg) {
              if (!allowScroll) return;
              return origScrollIntoView.call(this, arg);
            };
          }
          // Rewrite dynamic relative asset paths (e.g. translations.js / multilingual.js flag SVGs)
          function fixImgSrc(img) {
            try {
              var raw = img && img.getAttribute && img.getAttribute('src');
              if (raw && raw.indexOf('assets/') === 0) {
                img.setAttribute('src', prefix + raw);
              }
            } catch (e) {}
          }
          var origSetAttr = Element.prototype.setAttribute;
          Element.prototype.setAttribute = function(name, value) {
            if (this.tagName === 'IMG' && String(name).toLowerCase() === 'src' && typeof value === 'string' && value.indexOf('assets/') === 0) {
              value = prefix + value;
            }
            return origSetAttr.call(this, name, value);
          };
          var srcDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
          if (srcDesc && srcDesc.set) {
            Object.defineProperty(HTMLImageElement.prototype, 'src', {
              configurable: true,
              enumerable: srcDesc.enumerable,
              get: function() { return srcDesc.get.call(this); },
              set: function(val) {
                if (typeof val === 'string' && val.indexOf('assets/') === 0) {
                  val = prefix + val;
                }
                return srcDesc.set.call(this, val);
              }
            });
          }
          document.addEventListener('DOMContentLoaded', function() {
            if (Array.isArray(window.VI_LANGUAGES)) {
              window.VI_LANGUAGES.forEach(function(l) {
                if (l && typeof l.flag === 'string' && l.flag.indexOf('assets/') === 0) {
                  l.flag = prefix + l.flag;
                }
              });
            }
            document.querySelectorAll('img[src^="assets/"]').forEach(fixImgSrc);
          });
        })();
      </script>
    `;
    $('head').prepend(previewRuntimeFix);
  }

  // Route preview navigation links cleanly between preview pages
  $('a[href]').each((_, a) => {
    const href = $(a).attr('href') || '';
    const map = {
      'index.html': 'home',
      'about.html': 'about',
      'product.html': 'products',
      'blog.html': 'blog',
      'contact.html': 'contact',
    };
    const baseHref = href.split('?')[0].split('#')[0];
    if (map[baseHref]) {
      $(a).attr('data-preview-page', map[baseHref]);
    }
  });

  // Global SEO structured data injection
  if (globalSeo?.organizationSchema?.enabled !== false) {
    $('head').append(`<script type="application/ld+json">${JSON.stringify(buildOrganizationSchema(globalSeo, siteSettings))}</script>`);
  }
  if (globalSeo?.websiteSchema?.enabled !== false) {
    $('head').append(`<script type="application/ld+json">${JSON.stringify(buildWebSiteSchema(globalSeo, siteSettings))}</script>`);
  }
  if (globalSeo?.localBusinessSchemaEnabled !== false && localSeo?.schemaEnabled !== false) {
    $('head').append(`<script type="application/ld+json">${JSON.stringify(buildLocalBusinessSchema(localSeo, siteSettings))}</script>`);
  }
  if (globalSeo?.contactSchemaEnabled !== false && pageSlug === 'contact') {
    $('head').append(`<script type="application/ld+json">${JSON.stringify(buildContactSchema(localSeo, siteSettings))}</script>`);
  }
  if (pageSlug === 'about') {
    $('head').append(`<script type="application/ld+json">${JSON.stringify(buildAboutPageSchema(siteSettings, pageRow))}</script>`);
  }
  if (globalSeo?.articleSchemaEnabled !== false && pageSlug === 'blog') {
    const blogRows = db.prepare("SELECT slug, status, draft_data, published_data FROM blogs ORDER BY created_at DESC").all();
    const articleSchemas = [];
    for (const br of blogRows) {
      if (mode === 'published' && (br.status !== 'published' || !br.published_data)) continue;
      try {
        const bd = JSON.parse(mode === 'published' ? br.published_data : (br.draft_data || br.published_data || '{}'));
        if (bd.status === 'published' && bd.title && bd.slug) {
          articleSchemas.push(buildArticleSchema(bd, siteSettings));
        }
      } catch {}
    }
    if (articleSchemas.length > 0) {
      $('head').append(`<script type="application/ld+json">${JSON.stringify(articleSchemas)}</script>`);
    }
  }
  if (globalSeo?.breadcrumbSchemaEnabled !== false) {
    $('head').append(`<script type="application/ld+json">${JSON.stringify(buildBreadcrumbSchema(pageRow, seo, siteSettings))}</script>`);
  }
  const faqSection = sortedSections.find((s) => s.type === 'faq' && s.visible !== false && Array.isArray(s.content?.items));
  if (faqSection) {
    const faqSchema = buildFaqSchema(faqSection.content.items);
    if (faqSchema) {
      $('head').append(`<script type="application/ld+json">${JSON.stringify(faqSchema)}</script>`);
    }
  }
  if (globalSeo?.productSchemaEnabled !== false && pageSlug === 'products') {
    const prodRows = db.prepare('SELECT draft_data, published_data, is_visible FROM products').all()
      .filter((r) => r.is_visible === 1 && (mode === 'draft' || Boolean(r.published_data)))
      .map((r) => JSON.parse(mode === 'published' && r.published_data ? r.published_data : r.draft_data))
      .filter((p) => p.isVisible !== false)
      .sort(compareProductsAlphabetically)
      .slice(0, 12);
    const prodSchemas = prodRows.map((p) => buildProductSchema(p, siteSettings));
    if (prodSchemas.length > 0) {
      $('head').append(`<script type="application/ld+json">${JSON.stringify(prodSchemas)}</script>`);
    }
  }

  // Visual Editor Interactive Bridge (Element Selection + Live Sync + Inline Text Edit)
  if (visual) {
    $('head').append(`
      <style id="vedanta-visual-editor-css">
        [data-cms-section] { position: relative; transition: outline 0.15s ease; }
        [data-cms-section]:hover { outline: 2px dashed rgba(0, 136, 200, 0.55); outline-offset: -2px; }
        [data-cms-section] [data-cms-node]:hover {
          outline: 1.5px dashed #f59e0b !important;
          outline-offset: 1px;
          cursor: pointer !important;
        }
        .cms-visual-active-sec { outline: 2.5px solid #0088C8 !important; outline-offset: -2px; }
        .cms-visual-active-el { outline: 2.5px solid #f59e0b !important; outline-offset: 2px; }
        [contenteditable="true"] {
          outline: 2px solid #10b981 !important;
          background: rgba(255,255,255,0.92) !important;
          color: #123D64 !important;
          border-radius: 4px;
          cursor: text !important;
        }
        #cms-hover-badge {
          position: fixed;
          z-index: 99999;
          pointer-events: none;
          background: #123D64;
          color: #fff;
          font-family: Inter, sans-serif;
          font-size: 11px;
          font-weight: 600;
          padding: 3px 8px;
          border-radius: 4px;
          display: none;
          box-shadow: 0 2px 8px rgba(0,0,0,0.22);
        }
      </style>
    `);

    $('body').append(`
      <div id="cms-hover-badge">Click to edit</div>
      <script>
        (function() {
          const badge = document.getElementById('cms-hover-badge');
          function resolveAsset(u) {
            if (!u) return '';
            if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('data:') || u.startsWith('/')) return u;
            if (u.startsWith('uploads/')) return '/' + u;
            return '/preview-assets/' + u.replace(/^\\.\\//, '');
          }
          function detectTarget(el) {
            if (!el) return null;
            const sec = el.closest('[data-cms-section]');
            if (!sec) return null;
            const sectionId = sec.getAttribute('data-cms-section');
            const nodeEl = el.closest('[data-cms-node]') || sec;
            const nodeId = nodeEl.getAttribute('data-cms-node') || 'root';
            const groupId = nodeEl.getAttribute('data-cms-group') || '';
            const nodeLabel = nodeEl.getAttribute('data-cms-label') || nodeId;

            let targetType = 'element';
            let index = 0;
            let slot = '';
            const btn = el.closest('a.btn, button.btn, .btn-header-cta, [data-cms-el="button"]');
            const img = el.tagName === 'IMG' ? el : null;
            const pEl = el.closest('p, [data-cms-el="paragraph"]');
            const badgeEl = el.closest('[data-cms-el="badge"], .home-hero-badge, .about-hero-badge, .product-hero-badge, .blog-hero-badge, .contact-hero-badge, .section-tag');
            const hEl = el.closest('h1, h2, h3, h4, h5, h6, [data-cms-el="heading"]');
            if (img) {
              targetType = 'image';
              slot = img.getAttribute('data-cms-img-slot') || '';
            } else if (btn) {
              targetType = 'button';
              const idxAttr = btn.getAttribute('data-cms-btn-idx');
              if (idxAttr !== null) index = Number(idxAttr) || 0;
              else {
                const allBtns = Array.from(sec.querySelectorAll('a.btn, button.btn'));
                index = Math.max(0, allBtns.indexOf(btn));
              }
            } else if (badgeEl && nodeId.startsWith('badge')) {
              targetType = 'badge';
            } else if (hEl && nodeId.startsWith('heading')) {
              targetType = 'heading';
            } else if (pEl && nodeId.startsWith('p-')) {
              targetType = 'paragraph';
              const idxAttr = pEl.getAttribute('data-cms-p-idx');
              if (idxAttr !== null) index = Number(idxAttr) || 0;
              else {
                const allPs = Array.from(sec.querySelectorAll('p'));
                index = Math.max(0, allPs.indexOf(pEl));
              }
            } else if (el === sec || nodeId === 'root' || nodeId === 'overlay' || el.className.indexOf('hero-overlay') !== -1 || el.className.indexOf('cms-sec-overlay') !== -1) {
              targetType = nodeId === 'root' ? 'section' : 'background';
            }
            return { sectionId, nodeId, groupId, nodeLabel, targetType, index, slot, tag: el.tagName };
          }

          function buildSectionTree(secEl) {
            const sectionId = secEl.getAttribute('data-cms-section');
            function walk(parent) {
              const items = [];
              Array.from(parent.children).forEach(function(ch) {
                const nId = ch.getAttribute('data-cms-node');
                const sub = walk(ch);
                if (nId) {
                  items.push({
                    nodeId: nId,
                    groupId: ch.getAttribute('data-cms-group') || '',
                    label: ch.getAttribute('data-cms-label') || nId,
                    tag: ch.tagName.toLowerCase(),
                    children: sub,
                  });
                } else {
                  items.push.apply(items, sub);
                }
              });
              return items;
            }
            return {
              sectionId,
              label: secEl.getAttribute('data-cms-label') || sectionId,
              children: walk(secEl),
            };
          }

          function emitDomTree() {
            const sections = Array.from(document.querySelectorAll('[data-cms-section]')).map(buildSectionTree);
            window.parent.postMessage({ type: 'CMS_DOM_TREE', sections }, '*');
          }

          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', emitDomTree);
          } else {
            emitDomTree();
          }

          document.addEventListener('mousemove', function(e) {
            const info = detectTarget(e.target);
            if (!info) { badge.style.display = 'none'; return; }
            badge.textContent = info.nodeLabel + ' • ' + info.sectionId + (['heading', 'badge', 'paragraph', 'button'].includes(info.targetType) ? ' (Dbl-click text)' : '');
            badge.style.display = 'block';
            badge.style.left = Math.min(window.innerWidth - 280, e.clientX + 12) + 'px';
            badge.style.top = Math.max(8, e.clientY - 26) + 'px';
          }, true);

          document.addEventListener('click', function(e) {
            if (e.target && e.target.isContentEditable) return;
            const link = e.target.closest('a');
            if (link) e.preventDefault();
            const info = detectTarget(e.target);
            if (info) {
              e.stopPropagation();
              document.querySelectorAll('.cms-visual-active-sec').forEach(s => s.classList.remove('cms-visual-active-sec'));
              document.querySelectorAll('.cms-visual-active-el').forEach(s => s.classList.remove('cms-visual-active-el'));
              const sec = document.querySelector('[data-cms-section="' + info.sectionId + '"]');
              if (sec) sec.classList.add('cms-visual-active-sec');
              const activeNodeEl = sec ? sec.querySelector('[data-cms-node="' + info.nodeId + '"]') : null;
              if (activeNodeEl && info.nodeId !== 'root') activeNodeEl.classList.add('cms-visual-active-el');
              window.parent.postMessage({ type: 'CMS_SELECT_ELEMENT', ...info }, '*');
            }
          }, true);

          // Inline double-click text editing for badge, heading, paragraph, button
          document.addEventListener('dblclick', function(e) {
            const info = detectTarget(e.target);
            if (!info || !['badge', 'heading', 'paragraph', 'button'].includes(info.targetType)) return;
            const targetEl = e.target.closest('[data-cms-el], h1, h2, h3, p, a.btn') || e.target;
            const editTarget = info.targetType === 'button' ? (targetEl.querySelector('span') || targetEl) : targetEl;
            e.preventDefault();
            e.stopPropagation();
            editTarget.setAttribute('contenteditable', 'true');
            editTarget.focus();
            function finishEdit() {
              editTarget.removeAttribute('contenteditable');
              window.parent.postMessage({
                type: 'CMS_INLINE_TEXT',
                sectionId: info.sectionId,
                targetType: info.targetType,
                index: info.index,
                value: editTarget.textContent || ''
              }, '*');
              editTarget.removeEventListener('blur', finishEdit);
              editTarget.removeEventListener('keydown', onKey);
            }
            function onKey(ev) {
              if (ev.key === 'Enter' && info.targetType !== 'paragraph') {
                ev.preventDefault();
                finishEdit();
              } else if (ev.key === 'Escape') {
                editTarget.removeAttribute('contenteditable');
                editTarget.removeEventListener('blur', finishEdit);
                editTarget.removeEventListener('keydown', onKey);
              }
            }
            editTarget.addEventListener('blur', finishEdit);
            editTarget.addEventListener('keydown', onKey);
          }, true);

          // Instant Live Sync listener from parent VisualEditor (0ms preview updates!)
          window.addEventListener('message', function(ev) {
            if (!ev.data || ev.data.type !== 'CMS_LIVE_APPLY') return;
            const sections = ev.data.sections || [];
            const selectedSectionId = ev.data.selectedSectionId || '';
            const selectedTarget = ev.data.selectedTarget || '';
            const selectedIndex = Number(ev.data.selectedIndex || 0);
            const liveRules = [];

            const sorted = [...sections].sort((a, b) => (a.order || 0) - (b.order || 0));
            const mainWrap = document.querySelector('main');
            const footerEl = document.querySelector('footer.site-footer');

            sorted.forEach(function(sec) {
              const secEl = document.querySelector('[data-cms-section="' + sec.id + '"]');
              if (!secEl) return;
              if (mainWrap && secEl.parentElement === mainWrap) mainWrap.appendChild(secEl);
              else if (footerEl && footerEl.parentElement) footerEl.parentElement.insertBefore(secEl, footerEl);

              const c = sec.content || {};
              const d = sec.design || {};
              const l = sec.layout || {};
              const sel = '[data-cms-section="' + sec.id + '"]';

              // DOM content updates
              const bEl = secEl.querySelector('[data-cms-el="badge"]');
              if (bEl && c.badge !== undefined) bEl.textContent = c.badge;
              const hEl = secEl.querySelector('[data-cms-el="heading"], h1, h2.section-title');
              if (hEl && c.heading !== undefined && !hEl.isContentEditable) hEl.textContent = c.heading;
              if (Array.isArray(c.paragraphs)) {
                c.paragraphs.forEach(function(pTxt, idx) {
                  const pEl = secEl.querySelector('[data-cms-el="paragraph"][data-cms-p-idx="' + idx + '"]') || secEl.querySelectorAll('p')[idx];
                  if (pEl && !pEl.isContentEditable) pEl.textContent = pTxt;
                });
              }
              if (Array.isArray(c.buttons)) {
                c.buttons.forEach(function(btn, idx) {
                  const btnEl = secEl.querySelector('[data-cms-btn-idx="' + idx + '"]') || secEl.querySelectorAll('a.btn')[idx];
                  if (btnEl) {
                    const sp = btnEl.querySelector('span');
                    if (sp) sp.textContent = btn.text || '';
                    else if (!btnEl.isContentEditable) btnEl.textContent = btn.text || '';
                    if (btn.link) btnEl.setAttribute('href', btn.link);
                  }
                });
              }
              if (Array.isArray(sec.images)) {
                sec.images.forEach(function(im) {
                  if (im.slot !== 'background' && im.url) {
                    const imgEl = secEl.querySelector('[data-cms-img-slot="' + im.slot + '"]') || secEl.querySelector('img');
                    if (imgEl) {
                      imgEl.setAttribute('src', resolveAsset(im.url));
                      if (im.alt !== undefined) imgEl.setAttribute('alt', im.alt);
                      if (im.customWidth) imgEl.style.width = im.customWidth;
                      if (im.customHeight) imgEl.style.height = im.customHeight;
                      if (im.fit) imgEl.style.objectFit = im.fit;
                      if (im.position) imgEl.style.objectPosition = im.position;
                      if (im.borderRadius) imgEl.style.borderRadius = im.borderRadius;
                      if (im.opacity !== undefined && im.opacity !== '') imgEl.style.opacity = im.opacity;
                    }
                  }
                });
              }

              // Inject overlay node if needed
              if ((d.overlayColor || d.overlayOpacity) && !secEl.querySelector('.cms-sec-overlay') && !secEl.querySelector('[class*="-hero-overlay"]')) {
                secEl.style.position = 'relative';
                const cont = secEl.querySelector('.container');
                if (cont) { cont.style.position = 'relative'; cont.style.zIndex = '2'; }
                const ov = document.createElement('div');
                ov.className = 'cms-sec-overlay';
                ov.style.cssText = 'position:absolute;inset:0;z-index:1;pointer-events:none;';
                secEl.prepend(ov);
              }

              // Dynamic CSS rules matching server buildSectionCss
              const base = [];
              if (d.backgroundColor) base.push('background-color:' + d.backgroundColor + ' !important');
              if (d.backgroundGradient) base.push('background-image:' + d.backgroundGradient + ' !important');
              if (d.backgroundOpacity !== undefined && d.backgroundOpacity !== '') base.push('opacity:' + d.backgroundOpacity + ' !important');
              if (d.textColor) base.push('color:' + d.textColor + ' !important');
              if (d.fontFamily) base.push("font-family:'" + d.fontFamily + "',sans-serif !important");
              if (d.fontSize) base.push('font-size:' + d.fontSize + ' !important');
              if (d.fontWeight) base.push('font-weight:' + d.fontWeight + ' !important');
              if (d.lineHeight) base.push('line-height:' + d.lineHeight + ' !important');
              if (d.letterSpacing) base.push('letter-spacing:' + d.letterSpacing + ' !important');
              if (d.textDecoration) base.push('text-decoration:' + d.textDecoration + ' !important');
              if (d.textTransform) base.push('text-transform:' + d.textTransform + ' !important');
              if (d.borderColor || d.borderWidth || d.borderStyle) base.push('border:' + (d.borderWidth || '1px') + ' ' + (d.borderStyle || 'solid') + ' ' + (d.borderColor || 'transparent') + ' !important');
              if (d.borderRadius) base.push('border-radius:' + d.borderRadius + ' !important');
              if (d.shadow) base.push('box-shadow:' + d.shadow + ' !important');
              if (d.alignment) base.push('text-align:' + d.alignment + ' !important');
              if (l.sectionWidth) base.push('width:' + l.sectionWidth);
              if (l.sectionHeight && l.sectionHeight !== 'auto') base.push('height:' + l.sectionHeight + ' !important');
              if (l.minHeight) base.push('min-height:' + l.minHeight + ' !important');
              if (l.maxHeight) base.push('max-height:' + l.maxHeight + ' !important');
              if (l.paddingTop) base.push('padding-top:' + l.paddingTop + ' !important');
              if (l.paddingBottom) base.push('padding-bottom:' + l.paddingBottom + ' !important');
              if (l.paddingLeft) base.push('padding-left:' + l.paddingLeft + ' !important');
              if (l.paddingRight) base.push('padding-right:' + l.paddingRight + ' !important');
              if (l.marginTop) base.push('margin-top:' + l.marginTop + ' !important');
              if (l.marginBottom) base.push('margin-bottom:' + l.marginBottom + ' !important');
              if (l.marginLeft) base.push('margin-left:' + l.marginLeft + ' !important');
              if (l.marginRight) base.push('margin-right:' + l.marginRight + ' !important');
              if (sec.visible === false) base.push('display:none !important');
              if (base.length) liveRules.push(sel + '{' + base.join(';') + ';}');

              const hs = [];
              if (d.headingColor) hs.push('color:' + d.headingColor + ' !important');
              if (d.headingFontSize) hs.push('font-size:' + d.headingFontSize + ' !important');
              if (d.headingFontWeight) hs.push('font-weight:' + d.headingFontWeight + ' !important');
              if (d.headingLineHeight) hs.push('line-height:' + d.headingLineHeight + ' !important');
              if (d.headingLetterSpacing) hs.push('letter-spacing:' + d.headingLetterSpacing + ' !important');
              if (d.headingTextTransform) hs.push('text-transform:' + d.headingTextTransform + ' !important');
              if (hs.length) liveRules.push(sel + ' h1,' + sel + ' h2,' + sel + ' h3,' + sel + ' h4{' + hs.join(';') + ';}');

              const ps = [];
              if (d.bodyColor) ps.push('color:' + d.bodyColor + ' !important');
              if (d.bodyFontSize) ps.push('font-size:' + d.bodyFontSize + ' !important');
              if (d.bodyFontWeight) ps.push('font-weight:' + d.bodyFontWeight + ' !important');
              if (d.bodyLineHeight) ps.push('line-height:' + d.bodyLineHeight + ' !important');
              if (ps.length) liveRules.push(sel + ' p,' + sel + ' .section-description{' + ps.join(';') + ';}');

              if (l.maxWidth) liveRules.push(sel + ' > .container{max-width:' + l.maxWidth + ' !important;}');
              if (d.overlayColor || (d.overlayOpacity !== undefined && d.overlayOpacity !== '')) {
                liveRules.push(sel + ' > [class*="-hero-overlay"],' + sel + ' > .cms-sec-overlay{' + (d.overlayColor ? 'background:' + d.overlayColor + ' !important;' : '') + (d.overlayOpacity !== undefined && d.overlayOpacity !== '' ? 'opacity:' + d.overlayOpacity + ' !important;' : '') + '}');
              }

              const bgImg = (sec.images || []).find(function(i){ return i.slot === 'background'; });
              if (bgImg && bgImg.url) {
                const res = resolveAsset(bgImg.url);
                liveRules.push(sel + '{background-image:' + (d.backgroundGradient ? d.backgroundGradient + ',' : '') + "url('" + res + "') !important;background-position:" + (bgImg.position || 'center center') + ' !important;background-size:' + (bgImg.fit === 'contain' ? 'contain' : 'cover') + ' !important;}');
              }

              (c.buttons || []).forEach(function(btn, idx) {
                const bs = [];
                if (btn.bgColor) bs.push('background:' + btn.bgColor + ' !important');
                if (btn.textColor) bs.push('color:' + btn.textColor + ' !important');
                if (btn.borderColor) bs.push('border:1.5px solid ' + btn.borderColor + ' !important');
                if (btn.borderRadius) bs.push('border-radius:' + btn.borderRadius + ' !important');
                if (btn.size === 'sm') bs.push('padding:8px 16px !important;font-size:13px !important');
                else if (btn.size === 'lg') bs.push('padding:15px 32px !important;font-size:16px !important');
                if (bs.length) liveRules.push(sel + ' [data-cms-btn-idx="' + idx + '"]{' + bs.join(';') + ';}');
                if (btn.hoverBgColor || btn.hoverTextColor) {
                  liveRules.push(sel + ' [data-cms-btn-idx="' + idx + '"]:hover{' + (btn.hoverBgColor ? 'background:' + btn.hoverBgColor + ' !important;' : '') + (btn.hoverTextColor ? 'color:' + btn.hoverTextColor + ' !important;' : '') + '}');
                }
              });

              const resp = sec.responsive || {};
              [['(max-width: 1024px) and (min-width: 769px)', resp.tablet], ['(max-width: 768px)', resp.mobile]].forEach(function(pair) {
                const r = pair[1];
                if (!r) return;
                const rs = [];
                if (r.visible === false) rs.push('display:none !important');
                else if (r.visible === true && sec.visible === false) rs.push('display:' + (sec.type === 'hero' ? 'flex' : 'block') + ' !important');
                if (r.fontSize) rs.push('font-size:' + r.fontSize + ' !important');
                if (r.sectionHeight) rs.push('height:' + r.sectionHeight + ' !important');
                if (r.sectionWidth) rs.push('width:' + r.sectionWidth + ' !important');
                if (r.padding) rs.push('padding:' + r.padding + ' !important');
                if (r.margin) rs.push('margin:' + r.margin + ' !important');
                if (r.alignment) rs.push('text-align:' + r.alignment + ' !important');
                if (r.imagePosition) rs.push('background-position:' + r.imagePosition + ' !important');
                if (rs.length) liveRules.push('@media ' + pair[0] + '{' + sel + '{' + rs.join(';') + ';}}');
                if (r.imageWidth || r.imageHeight) {
                  liveRules.push('@media ' + pair[0] + '{' + sel + ' img{' + (r.imageWidth ? 'width:' + r.imageWidth + ' !important;' : '') + (r.imageHeight ? 'height:' + r.imageHeight + ' !important;' : '') + '}}');
                }
              });

              if (sec.elementStyles) compileClientElStyles(sec.id, sec.elementStyles, liveRules);
            });

            if (ev.data.footerElementStyles) {
              compileClientElStyles('cms-global-footer', ev.data.footerElementStyles, liveRules);
            }

            let liveStyleTag = document.getElementById('cms-live-override-style');
            if (!liveStyleTag) {
              liveStyleTag = document.createElement('style');
              liveStyleTag.id = 'cms-live-override-style';
              document.head.appendChild(liveStyleTag);
            }
            liveStyleTag.textContent = liveRules.join('\\n');

            // Update active outline by exact nodeId or groupId
            const selectedNodeId = ev.data.selectedNodeId || '';
            document.querySelectorAll('.cms-visual-active-sec').forEach(function(s){ s.classList.remove('cms-visual-active-sec'); });
            document.querySelectorAll('.cms-visual-active-el').forEach(function(s){ s.classList.remove('cms-visual-active-el'); });
            if (selectedSectionId) {
              const activeSec = document.querySelector('[data-cms-section="' + selectedSectionId + '"]');
              if (activeSec) {
                activeSec.classList.add('cms-visual-active-sec');
                if (selectedNodeId && selectedNodeId !== 'root') {
                  if (selectedNodeId.startsWith('group:')) {
                    const grp = selectedNodeId.slice(6);
                    activeSec.querySelectorAll('[data-cms-group="' + grp + '"]').forEach(function(el){ el.classList.add('cms-visual-active-el'); });
                  } else {
                    const t = activeSec.querySelector('[data-cms-node="' + selectedNodeId + '"]');
                    if (t) t.classList.add('cms-visual-active-el');
                  }
                }
              }
            }
          });

          window.addEventListener('message', function(ev) {
            if (!ev.data || ev.data.type !== 'CMS_FOCUS_NODE') return;
            const sec = document.querySelector('[data-cms-section="' + ev.data.sectionId + '"]');
            if (!sec) return;
            const nId = ev.data.nodeId || 'root';
            const targetEl = nId === 'root' ? sec : (nId.startsWith('group:') ? sec.querySelector('[data-cms-group="' + nId.slice(6) + '"]') : sec.querySelector('[data-cms-node="' + nId + '"]'));
            if (targetEl && targetEl.scrollIntoView) {
              targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          });

          function hexToRgbaClient(hex, alpha) {
            const c = String(hex || '').trim().replace('#', '');
            if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c)) return hex;
            const f = c.length === 3 ? c.split('').map(function(x){ return x + x; }).join('') : c;
            const r = parseInt(f.slice(0,2), 16), g = parseInt(f.slice(2,4), 16), b = parseInt(f.slice(4,6), 16);
            return 'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, Math.min(1, Number(alpha))) + ')';
          }

          function compileClientElStyles(secId, elementStyles, outRules) {
            const entries = Object.entries(elementStyles || {});
            const ordered = entries.filter(function(e){ return e[0].startsWith('group:'); }).concat(entries.filter(function(e){ return !e[0].startsWith('group:'); }));
            ordered.forEach(function(pair) {
              const key = pair[0], entry = pair[1];
              if (!entry) return;
              const sel = key === 'root'
                ? '[data-cms-section="' + secId + '"]'
                : key.startsWith('group:')
                ? '[data-cms-section="' + secId + '"] [data-cms-group="' + key.slice(6) + '"]'
                : '[data-cms-section="' + secId + '"] [data-cms-node="' + key + '"]';

              [[null, entry.desktop], ['(max-width: 1024px) and (min-width: 769px)', entry.tablet], ['(max-width: 768px)', entry.mobile]].forEach(function(dp) {
                const mq = dp[0], p = dp[1];
                if (!p) return;
                const d = [], h = [], hd = [];
                if (p.backgroundColor) d.push('background-color:' + (p.backgroundOpacity !== undefined && p.backgroundOpacity !== '' && p.backgroundColor.startsWith('#') ? hexToRgbaClient(p.backgroundColor, p.backgroundOpacity) : p.backgroundColor) + ' !important');
                const layers = [];
                if (p.overlayColor) layers.push('linear-gradient(' + (p.overlayOpacity !== undefined && p.overlayOpacity !== '' && p.overlayColor.startsWith('#') ? hexToRgbaClient(p.overlayColor, p.overlayOpacity) : p.overlayColor) + ',' + (p.overlayOpacity !== undefined && p.overlayOpacity !== '' && p.overlayColor.startsWith('#') ? hexToRgbaClient(p.overlayColor, p.overlayOpacity) : p.overlayColor) + ')');
                if (p.backgroundGradient) layers.push(p.backgroundGradient);
                if (p.backgroundImage) layers.push("url('" + resolveAsset(p.backgroundImage) + "')");
                if (layers.length) {
                  d.push('background-image:' + layers.join(',') + ' !important');
                  if (p.backgroundImage) d.push('background-position:' + (p.backgroundPosition || 'center center') + ' !important;background-size:' + (p.backgroundSize || 'cover') + ' !important;background-repeat:no-repeat !important');
                }
                if (p.color) d.push('color:' + p.color + ' !important');
                if (p.headingColor) hd.push('color:' + p.headingColor + ' !important');
                if (p.fontFamily) d.push("font-family:'" + p.fontFamily + "',sans-serif !important");
                if (p.fontSize) d.push('font-size:' + p.fontSize + ' !important');
                if (p.fontWeight) d.push('font-weight:' + p.fontWeight + ' !important');
                if (p.lineHeight) d.push('line-height:' + p.lineHeight + ' !important');
                if (p.letterSpacing) d.push('letter-spacing:' + p.letterSpacing + ' !important');
                if (p.textAlign) d.push('text-align:' + p.textAlign + ' !important');
                if (p.textDecoration) d.push('text-decoration:' + p.textDecoration + ' !important');
                if (p.textTransform) d.push('text-transform:' + p.textTransform + ' !important');
                if (p.width) d.push('width:' + p.width + ' !important');
                if (p.height) d.push('height:' + p.height + ' !important');
                if (p.minWidth) d.push('min-width:' + p.minWidth + ' !important');
                if (p.maxWidth) d.push('max-width:' + p.maxWidth + ' !important');
                if (p.minHeight) d.push('min-height:' + p.minHeight + ' !important');
                if (p.maxHeight) d.push('max-height:' + p.maxHeight + ' !important');
                if (p.paddingTop) d.push('padding-top:' + p.paddingTop + ' !important');
                if (p.paddingRight) d.push('padding-right:' + p.paddingRight + ' !important');
                if (p.paddingBottom) d.push('padding-bottom:' + p.paddingBottom + ' !important');
                if (p.paddingLeft) d.push('padding-left:' + p.paddingLeft + ' !important');
                if (p.marginTop) d.push('margin-top:' + p.marginTop + ' !important');
                if (p.marginRight) d.push('margin-right:' + p.marginRight + ' !important');
                if (p.marginBottom) d.push('margin-bottom:' + p.marginBottom + ' !important');
                if (p.marginLeft) d.push('margin-left:' + p.marginLeft + ' !important');
                if (p.gap) d.push('gap:' + p.gap + ' !important');
                if (p.borderWidth) d.push('border-width:' + p.borderWidth + ' !important');
                if (p.borderStyle) d.push('border-style:' + p.borderStyle + ' !important');
                else if (p.borderWidth || p.borderColor) d.push('border-style:solid !important');
                if (p.borderColor) d.push('border-color:' + p.borderColor + ' !important');
                if (p.borderRadius) d.push('border-radius:' + p.borderRadius + ' !important');
                if (p.boxShadow) d.push('box-shadow:' + p.boxShadow + ' !important');
                if (p.opacity !== undefined && p.opacity !== '') d.push('opacity:' + p.opacity + ' !important');
                if (p.transition) d.push('transition:' + p.transition + ' !important');
                else if (p.hoverBackgroundColor || p.hoverColor || p.hoverTransform || p.hoverBoxShadow) d.push('transition:all 0.25s ease !important');
                if (p.hoverBackgroundColor) h.push('background-color:' + p.hoverBackgroundColor + ' !important');
                if (p.hoverColor) h.push('color:' + p.hoverColor + ' !important');
                if (p.hoverTransform) h.push('transform:' + p.hoverTransform + ' !important');
                if (p.hoverBoxShadow) h.push('box-shadow:' + p.hoverBoxShadow + ' !important');
                if (p.position) d.push('position:' + p.position + ' !important');
                if (p.top) d.push('top:' + p.top + ' !important');
                if (p.right) d.push('right:' + p.right + ' !important');
                if (p.bottom) d.push('bottom:' + p.bottom + ' !important');
                if (p.left) d.push('left:' + p.left + ' !important');
                if (p.zIndex !== undefined && p.zIndex !== '') d.push('z-index:' + p.zIndex + ' !important');
                if (p.display) d.push('display:' + p.display + ' !important');
                if (p.flexDirection) d.push('flex-direction:' + p.flexDirection + ' !important');
                if (p.justifyContent) d.push('justify-content:' + p.justifyContent + ' !important');
                if (p.alignItems) d.push('align-items:' + p.alignItems + ' !important');
                if (p.gridTemplateColumns) d.push('grid-template-columns:' + p.gridTemplateColumns + ' !important');
                if (d.length) outRules.push(mq ? '@media ' + mq + '{' + sel + '{' + d.join(';') + ';}}' : sel + '{' + d.join(';') + ';}');
                if (hd.length) {
                  const hSel = sel + ' h1,' + sel + ' h2,' + sel + ' h3,' + sel + ' h4,' + sel + ' h5,' + sel + ' h6';
                  outRules.push(mq ? '@media ' + mq + '{' + hSel + '{' + hd.join(';') + ';}}' : hSel + '{' + hd.join(';') + ';}');
                }
                if (h.length) outRules.push(mq ? '@media ' + mq + '{' + sel + ':hover{' + h.join(';') + ';}}' : sel + ':hover{' + h.join(';') + ';}');
              });
            });
          }
        })();
      </script>
    `);
  }

  if (!visual) {
    // Performance optimizations: preconnect font origins, preload LCP hero background, defer classic scripts, lazy-load below-fold images
    if (!$('link[rel="preconnect"][href="https://fonts.googleapis.com"]').length) {
      $('head').append('<link rel="preconnect" href="https://fonts.googleapis.com">');
    }
    if (!$('link[rel="preconnect"][href="https://fonts.gstatic.com"]').length) {
      $('head').append('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>');
    }
    const HERO_PRELOAD_MAP = {
      home: 'assets/images/01_HOME_PAGE/Vedant_Home_Hero_Background_HD.jpg',
      about: 'assets/images/02_ABOUT_US/Vedant_About_Us_Background_HD.png',
      products: 'assets/images/03_PRODUCT_PAGE/MK_Product_Hero_Quality_Books_2048px.png',
      blog: 'assets/images/04_BLOG_PAGE/Vedant_Blog_Hero_Original_2048x768.png',
      contact: 'assets/images/05_CONTACT_US/Vedant_Contact_Clean_Background_FullHD.jpg',
    };
    const heroRel = HERO_PRELOAD_MAP[pageSlug];
    if (heroRel) {
      const heroPrefix = assetPrefix.endsWith('/') ? assetPrefix : `${assetPrefix}/`;
      const heroHref = `${heroPrefix}${heroRel}`;
      if (!$(`link[rel="preload"][as="image"][href="${heroHref}"]`).length) {
        $('head').append(`<link rel="preload" as="image" href="${heroHref}" fetchpriority="high">`);
      }
    }
    $('script[src]').each((_, el) => {
      const type = ($(el).attr('type') || '').toLowerCase();
      if (type === 'module' || type === 'application/ld+json') return;
      if (!$(el).attr('defer') && !$(el).attr('async')) {
        $(el).attr('defer', '');
      }
    });
    $('img').each((_, im) => {
      if (!$(im).attr('decoding')) $(im).attr('decoding', 'async');
      const inHero = $(im).closest('.home-hero-section, .page-hero-section, .hero-section').length > 0;
      if (!inHero && !$(im).attr('loading')) $(im).attr('loading', 'lazy');
    });
  }

  if (!visual && $('body').length) {
    $('body').append(`
      <script data-vi-inquire-scroll="true">
        (function () {
          function scrollAndFocusInquiryForm() {
            var sec = document.getElementById('business-inquiry-form') || document.getElementById('inquiryFormCard');
            if (!sec) return false;
            var nav = document.querySelector('.main-nav');
            var toggle = document.querySelector('.mobile-toggle');
            if (nav) nav.classList.remove('active');
            if (toggle) {
              toggle.classList.remove('active');
              toggle.setAttribute('aria-expanded', 'false');
            }
            document.body.classList.remove('nav-open');
            if (document.body.style && document.body.style.overflow === 'hidden') {
              document.body.style.overflow = '';
            }
            var header = document.querySelector('.site-header');
            var headerOffset = header ? Math.ceil(header.getBoundingClientRect().height) + 12 : 84;
            var targetY = Math.max(0, sec.getBoundingClientRect().top + window.scrollY - headerOffset);
            window.scrollTo({ top: targetY, behavior: 'smooth' });
            var firstField = document.getElementById('viBizFullName') || sec.querySelector('input:not([type="hidden"]), textarea, select');
            if (firstField && typeof firstField.focus === 'function') {
              setTimeout(function () {
                try { firstField.focus({ preventScroll: true }); } catch (e) {}
              }, 360);
            }
            return true;
          }

          document.addEventListener('click', function (e) {
            var link = e.target && e.target.closest
              ? e.target.closest('a.btn-header-cta, a[href="#business-inquiry-form"], a[href="#inquiryFormCard"], a[href*="contact.html#business-inquiry-form"]')
              : null;
            if (!link) return;
            var sec = document.getElementById('business-inquiry-form') || document.getElementById('inquiryFormCard');
            if (sec) {
              e.preventDefault();
              scrollAndFocusInquiryForm();
              try {
                if (window.location.hash !== '#business-inquiry-form') {
                  history.replaceState(null, '', '#business-inquiry-form');
                }
              } catch (err) {}
              return;
            }
            var nav = document.querySelector('.main-nav');
            if (nav && nav.classList.contains('active')) {
              nav.classList.remove('active');
            }
          });

          window.__viScrollAndFocusInquiryForm = scrollAndFocusInquiryForm;
        })();
      </script>
    `);
  }

  if (mode === 'published' && !visual) {
    applyResponsiveImages($, { assetPrefix, pageSlug });
    applyMinifiedAssetLinks($);
    return minifyHtml($.html());
  }
  return $.html();
}

function loadCategoryAndProductHelpers(db, mode, assetPrefix) {
  const settingsRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'website_settings'").get();
  const siteSettings = settingsRow
    ? JSON.parse(mode === 'published' ? settingsRow.published_value : settingsRow.draft_value)
    : {};
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  const html = renderWebsitePage(db, { pageSlug: 'products', mode, visual: false, assetPrefix });
  const $ = cheerio.load(html);

  // Keep Organization / WebSite / LocalBusiness schemas; replace generic page-level Breadcrumb / Product list schemas
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).html() || '{}');
      if (Array.isArray(parsed) || parsed['@type'] === 'BreadcrumbList' || parsed['@type'] === 'Product') {
        $(el).remove();
      }
    } catch {
      // keep valid scripts
    }
  });

  return { $, siteSettings, baseUrl };
}

export function renderCategoryCataloguePage(db, { categorySlug, mode = 'published', assetPrefix = '/' }) {
  const categories = getPublishedCategoriesWithCounts(db, mode);
  const allProductsCombined = categories
    .flatMap((c) => c.products.map((p) => ({ ...p, category: c.slug, categoryName: c.name })))
    .sort(compareProductsAlphabetically);

  const isAllRoute = String(categorySlug || '').toLowerCase() === 'all';
  const category = isAllRoute
    ? {
        id: 'all',
        slug: 'all',
        name: 'All Products',
        description: 'Complete international B2B export portfolio of Indian spices, pulses, rice, and agricultural commodities.',
        intro: 'Browse our complete export-grade agricultural portfolio across every category, sorted cleanly and ready for global bulk inquiry.',
        image: categories[0]?.image || 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
        bannerImage: categories[0]?.bannerImage || categories[0]?.image || 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
        productCount: allProductsCombined.length,
        products: allProductsCombined,
        seo: {
          seoTitle: 'All Export Products Catalogue | Vedanta International',
          metaDescription: 'Explore all Indian agricultural export commodities — spices, pulses, basmati & non-basmati rice, and specialty products from Vedanta International.',
          h1Heading: 'All Products',
          keywords: 'Indian export commodities, bulk spices exporter, basmati rice, Indian pulses',
        },
      }
    : categories.find((c) => c.slug === categorySlug);

  if (!category) return null;

  const { $, siteSettings, baseUrl } = loadCategoryAndProductHelpers(db, mode, assetPrefix);
  const isAdminPreview = assetPrefix === '/preview-assets/';

  $('header.site-header').nextUntil('footer.site-footer').remove();
  $('header.site-header').after(buildCategoryPageHtmlContent(category, { assetPrefix, isAdminPreview, allCategories: categories }));
  rewriteNestedAssetUrls($, assetPrefix);

  const gCfgRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'google_integrations'").get();
  const gSeoRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'global_seo'").get();
  const catGa4Id = (() => {
    try { return JSON.parse(gCfgRow?.published_value || '{}').ga4MeasurementId || JSON.parse(gSeoRow?.published_value || '{}').googleAnalyticsId || process.env.GA4_MEASUREMENT_ID || ''; }
    catch { return process.env.GA4_MEASUREMENT_ID || ''; }
  })();

  const seo = category.seo || {};
  const canonicalUrl = isAllRoute ? `${baseUrl}/products/all` : (seo.canonicalUrl || `${baseUrl}/products/${category.slug}`);
  const catKeywords = [seo.focusKeyword, seo.keywords, seo.additionalKeywords].filter(Boolean).join(', ') || `${category.name}, Indian ${category.slug} exporter`;
  injectCatalogueSchemasAndMeta($, {
    ga4Snippet: mode === 'published' ? buildGa4HeadSnippet(catGa4Id) : '',
    pageTitle: seo.seoTitle || `${category.name} Exporter from India | Vedanta International`,
    metaDescription: seo.metaDescription || category.intro || category.description,
    canonicalUrl,
    keywords: catKeywords,
    ogTitle: seo.ogTitle || `${category.name} — Vedanta International`,
    ogDescription: seo.ogDescription || category.description,
    ogImage: seo.ogImage || category.image,
    robotsContent: `${seo.robotsIndex || 'index'}, ${seo.robotsFollow || 'follow'}`,
    baseUrl,
    assetPrefix,
    extraSchemas: [
      buildCatalogueBreadcrumbSchema(
        [
          { name: 'Home', url: '/index.html' },
          { name: 'Products', url: '/product.html' },
          { name: category.name, url: `/products/${category.slug}` },
        ],
        siteSettings
      ),
      seo.schemaEnabled !== false ? buildCategoryCollectionSchema(category, category.products, siteSettings) : null,
    ],
  });

  if (mode === 'published') {
    applyResponsiveImages($, { assetPrefix, pageSlug: 'category' });
    applyMinifiedAssetLinks($);
    return minifyHtml($.html());
  }
  return $.html();
}

export function renderProductCatalogueDetailPage(db, { categorySlug, productSlug, mode = 'published', assetPrefix = '/' }) {
  const categories = getPublishedCategoriesWithCounts(db, mode);
  const category = categories.find((c) => c.slug === categorySlug);
  if (!category) return null;

  const idx = category.products.findIndex((p) => (p.slug || p.id) === productSlug || p.id === productSlug);
  if (idx === -1) return null;

  const product = category.products[idx];
  const prevProduct = idx > 0 ? category.products[idx - 1] : null;
  const nextProduct = idx < category.products.length - 1 ? category.products[idx + 1] : null;
  const relatedProducts = category.products.filter((p) => p.id !== product.id).slice(0, 3);

  const { $, siteSettings, baseUrl } = loadCategoryAndProductHelpers(db, mode, assetPrefix);
  const isAdminPreview = assetPrefix === '/preview-assets/';

  $('header.site-header').nextUntil('footer.site-footer').remove();
  $('header.site-header').after(
    buildProductDetailHtmlContent(product, category, relatedProducts, {
      prevProduct,
      nextProduct,
      assetPrefix,
      isAdminPreview,
    })
  );
  rewriteNestedAssetUrls($, assetPrefix);

  const seo = product.seo || {};
  const prodSlug = product.slug || product.id;
  const canonicalUrl =
    seo.canonicalUrl && !seo.canonicalUrl.includes('product.html?')
      ? seo.canonicalUrl
      : `${baseUrl}/products/${category.slug}/${prodSlug}`;

  const gCfgRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'google_integrations'").get();
  const gSeoRow = db.prepare("SELECT published_value FROM site_configs WHERE key = 'global_seo'").get();
  const prodGa4Id = (() => {
    try { return JSON.parse(gCfgRow?.published_value || '{}').ga4MeasurementId || JSON.parse(gSeoRow?.published_value || '{}').googleAnalyticsId || process.env.GA4_MEASUREMENT_ID || ''; }
    catch { return process.env.GA4_MEASUREMENT_ID || ''; }
  })();
  const prodCountryKws = [seo.countryKeywords, ...(seo.countryTargets ? Object.values(seo.countryTargets) : [])].filter(Boolean).join(', ');
  const prodKeywords = [seo.focusKeyword, seo.keywords, seo.additionalKeywords, prodCountryKws].filter(Boolean).join(', ') || `${product.name}, ${category.name} exporter India`;
  injectCatalogueSchemasAndMeta($, {
    ga4Snippet: mode === 'published' ? buildGa4HeadSnippet(prodGa4Id) : '',
    pageTitle: seo.seoTitle || `${product.name} | ${category.name} Exporter — Vedanta International`,
    metaDescription: seo.metaDescription || product.shortDesc,
    canonicalUrl,
    keywords: prodKeywords,
    ogTitle: seo.ogTitle || `${product.name} — Vedanta International`,
    ogDescription: seo.ogDescription || product.shortDesc,
    ogImage: seo.ogImage || product.image,
    robotsContent: `${seo.robotsIndex || 'index'}, ${seo.robotsFollow || 'follow'}`,
    baseUrl,
    assetPrefix,
    extraSchemas: [
      buildCatalogueBreadcrumbSchema(
        [
          { name: 'Home', url: '/index.html' },
          { name: 'Products', url: '/product.html' },
          { name: category.name, url: `/products/${category.slug}` },
          { name: product.name, url: `/products/${category.slug}/${prodSlug}` },
        ],
        siteSettings
      ),
      seo.schemaEnabled !== false ? buildProductSchema(product, siteSettings) : null,
    ],
  });

  if (mode === 'published') {
    applyResponsiveImages($, { assetPrefix, pageSlug: 'product-detail' });
    applyMinifiedAssetLinks($);
    return minifyHtml($.html());
  }
  return $.html();
}

export function syncBlogPostSeoHtml(rawHtml, blogData, { baseUrl = 'https://vedantainternational.com', gscCode = '', bingCode = '', ga4Id = '' } = {}) {
  const cleanBase = String(baseUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  const slug = String(blogData?.slug || '').trim();
  const seo = blogData?.seo || {};
  const $ = cheerio.load(rawHtml);

  const pageTitle = seo.seoTitle || `${blogData?.title || 'Blog Article'} | Vedanta International`;
  const metaDesc = seo.metaDescription || blogData?.shortDesc || '';
  const canonicalUrl =
    seo.canonicalUrl && /^https?:\/\//i.test(seo.canonicalUrl)
      ? seo.canonicalUrl
      : `${cleanBase}/blog/${slug}.html`;
  const robotsVal = `${seo.robotsIndex || 'index'}, ${seo.robotsFollow || 'follow'}`;

  $('title').text(pageTitle);
  const upsertMeta = (attr, key, val) => {
    if (!val) return;
    let el = $(`meta[${attr}="${key}"]`);
    if (el.length) el.attr('content', val);
    else $('head').append(`  <meta ${attr}="${key}" content="${cheerio.load('<a/>')('a').attr('x', val).attr('x').replace(/"/g, '&quot;')}">\n`);
  };
  upsertMeta('name', 'description', metaDesc);
  upsertMeta('name', 'robots', robotsVal);
  upsertMeta('property', 'og:title', seo.ogTitle || pageTitle);
  upsertMeta('property', 'og:description', seo.ogDescription || metaDesc);
  upsertMeta('property', 'og:url', canonicalUrl);

  $('meta[name="google-site-verification"], meta[name="msvalidate.01"]').remove();
  if (String(gscCode || '').trim()) {
    $('head').append(`  <meta name="google-site-verification" content="${String(gscCode).trim().replace(/"/g, '&quot;')}">\n`);
  }
  if (String(bingCode || '').trim()) {
    $('head').append(`  <meta name="msvalidate.01" content="${String(bingCode).trim().replace(/"/g, '&quot;')}">\n`);
  }

  const linkCan = $('link[rel="canonical"]');
  if (linkCan.length) linkCan.attr('href', canonicalUrl);
  else $('head').append(`  <link rel="canonical" href="${canonicalUrl}">\n`);

  if (ga4Id !== '__skip__') {
    $('head').append(buildGa4HeadSnippet(ga4Id));
  }
  applyResponsiveImages($, { assetPrefix: '/', pageSlug: 'blog-post' });
  applyMinifiedAssetLinks($);
  return minifyHtml($.html());
}

export function renderBlogPostPage(db, { blogSlug, mode = 'published', assetPrefix = '/' }) {
  const row = db.prepare('SELECT * FROM blogs WHERE slug = ?').get(blogSlug);
  if (!row) return null;
  if (mode === 'published' && (row.status !== 'published' || !row.published_data)) return null;

  const blogData = JSON.parse(mode === 'published' ? row.published_data : (row.draft_data || row.published_data || '{}'));
  if (!blogData || !blogData.slug) return null;

  const settingsRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'website_settings'").get();
  const siteSettings = settingsRow
    ? JSON.parse(mode === 'published' ? settingsRow.published_value : settingsRow.draft_value)
    : {};
  const googleRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'google_integrations'").get();
  const googleCfg = googleRow
    ? JSON.parse(mode === 'published' ? googleRow.published_value : googleRow.draft_value)
    : {};
  const globalRow = db.prepare("SELECT draft_value, published_value FROM site_configs WHERE key = 'global_seo'").get();
  const globalSeo = globalRow
    ? JSON.parse(mode === 'published' ? globalRow.published_value : globalRow.draft_value)
    : {};
  const gscCode = googleCfg?.gscVerificationCode || globalSeo?.googleSearchConsoleCode || '';
  const bingCode = googleCfg?.bingVerificationCode || '';
  const blogGa4Id = mode === 'published' ? (googleCfg?.ga4MeasurementId || globalSeo?.googleAnalyticsId || process.env.GA4_MEASUREMENT_ID || '') : '__skip__';
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');

  const staticBlogFile = path.join(config.referenceSiteDir, 'blog', `${blogData.slug}.html`);
  if (fs.existsSync(staticBlogFile) && blogSlug === row.slug) {
    // Preserve bespoke static layout & TOC for existing blog pages while syncing canonical/robots/meta
    const staticHtml = fs.readFileSync(staticBlogFile, 'utf8');
    return syncBlogPostSeoHtml(staticHtml, blogData, { baseUrl, gscCode, bingCode, ga4Id: blogGa4Id });
  }

  // Render dynamically created blog posts from Admin Panel using reference blog layout
  const templatePath = path.join(config.referenceSiteDir, 'blog', 'indian-cumin-seeds.html');
  const templateHtml = fs.existsSync(templatePath) ? fs.readFileSync(templatePath, 'utf8') : '';
  if (!templateHtml) return null;

  const $ = cheerio.load(templateHtml);
  $('nav[aria-label="Breadcrumb"] ol.breadcrumb-list li').eq(4).find('a')
    .attr('href', `../blog.html?category=${encodeURIComponent(blogData.category || 'Products')}`)
    .text(blogData.category || 'Products');
  $('nav[aria-label="Breadcrumb"] ol.breadcrumb-list li.active').text(blogData.title || '');

  $('.article-cat-badge').text(blogData.category || 'Products');
  $('.article-date-meta').text(blogData.dateFormatted || blogData.date || '');
  $('.article-read-meta').text(blogData.readTime || '5 min read');
  $('h1.article-main-title').text(blogData.title || '');
  $('p.article-main-lead').text(blogData.shortDesc || '');

  const imgSrc = String(blogData.image || 'assets/images/blog/indian-cumin-seeds.jpg').replace(/^\/+/, '');
  const resolvedImgSrc = assetPrefix === '/' ? `/${imgSrc}` : `${assetPrefix}${imgSrc}`;
  $('.article-featured-img-frame img')
    .attr('src', resolvedImgSrc)
    .attr('alt', blogData.imageAlt || blogData.seo?.imageAlt || blogData.title || 'Vedanta International');

  // Inject rich HTML body and rebuild Table of Contents from headings
  const $body = $('article.article-rich-text');
  const authorBox = $body.find('.article-author-box').clone();
  $body.empty().append(blogData.content || `<p>${blogData.shortDesc || ''}</p>`);
  if (authorBox.length) $body.append(authorBox);

  const $tocUl = $('nav.toc-nav ul');
  if ($tocUl.length) {
    $tocUl.empty();
    $body.find('h2, h3').each((_, el) => {
      const text = $(el).text().trim();
      if (!text || $(el).closest('.article-author-box').length) return;
      let id = $(el).attr('id');
      if (!id) {
        id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        $(el).attr('id', id);
      }
      const cls = el.tagName.toLowerCase() === 'h3' ? ' style="padding-left: 18px;"' : '';
      $tocUl.append(`<li${cls}><a href="#${id}">${text}</a></li>\n`);
    });
  }

  // Normalize ../ links when served at /blog/<slug>.html vs preview
  const canonicalUrl = blogData.seo?.canonicalUrl || `${baseUrl}/blog/${blogData.slug}.html`;
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).html() || '{}');
      if (parsed['@type'] === 'BlogPosting' || parsed['@type'] === 'Article') {
        parsed.headline = blogData.title;
        parsed.description = blogData.seo?.metaDescription || blogData.shortDesc || '';
        parsed.mainEntityOfPage = canonicalUrl;
        parsed.url = canonicalUrl;
        $(el).text(JSON.stringify(parsed, null, 2));
      } else if (parsed['@type'] === 'BreadcrumbList' && Array.isArray(parsed.itemListElement)) {
        const last = parsed.itemListElement[parsed.itemListElement.length - 1];
        if (last) {
          last.name = blogData.title;
          last.item = canonicalUrl;
        }
        $(el).text(JSON.stringify(parsed, null, 2));
      }
    } catch {}
  });

  return syncBlogPostSeoHtml($.html(), blogData, { baseUrl, gscCode, bingCode, ga4Id: blogGa4Id });
}
