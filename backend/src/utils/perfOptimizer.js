import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

let cachedManifest = null;
let cachedManifestMtime = 0;

export function getResponsiveImageManifest() {
  const manifestPath = path.join(config.referenceSiteDir, 'assets', 'images', 'responsive-manifest.json');
  try {
    if (!fs.existsSync(manifestPath)) return {};
    const stat = fs.statSync(manifestPath);
    if (!cachedManifest || stat.mtimeMs !== cachedManifestMtime) {
      cachedManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      cachedManifestMtime = stat.mtimeMs;
    }
    return cachedManifest;
  } catch {
    return {};
  }
}

export function minifyHtml(html) {
  if (!html || typeof html !== 'string') return html;
  const protectedBlocks = [];
  const protect = (match) => {
    const idx = protectedBlocks.length;
    protectedBlocks.push(match);
    return `___VI_PROTECT_${idx}___`;
  };

  let out = html
    // Preserve script, style, pre, textarea verbatim
    .replace(/<(script|style|pre|textarea)\b[^>]*>[\s\S]*?<\/\1>/gi, protect)
    // Remove standard HTML comments (keep conditional comments if any)
    .replace(/<!--(?!\[if|\s*<)[\s\S]*?-->/g, '')
    // Collapse excess inter-tag whitespace & blank lines
    .replace(/>\s+</g, '> <')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\r?\n\s*/g, '\n')
    .trim();

  // Restore protected blocks
  out = out.replace(/___VI_PROTECT_(\d+)___/g, (_, idx) => protectedBlocks[Number(idx)] || '');
  return out;
}

export function applyMinifiedAssetLinks($) {
  const refDir = config.referenceSiteDir;

  $('link[rel="stylesheet"][href]').each((_, el) => {
    const href = String($(el).attr('href') || '');
    const m = href.match(/^(\/(?:preview-assets\/)?|\.\.\/)css\/style\.css(\?.*)?$/i);
    if (m) {
      const minExists = fs.existsSync(path.join(refDir, 'css', 'style.min.css'));
      if (minExists) {
        const prefix = m[1];
        const query = m[2] || '';
        const newHref = `${prefix}css/style.min.css${query}`;
        $(el).attr('href', newHref);
        if (!$(`link[rel="preload"][href="${newHref}"]`).length) {
          $(el).before(`<link rel="preload" as="style" href="${newHref}">`);
        }
      }
    }
  });

  $('script[src]').each((_, el) => {
    const src = String($(el).attr('src') || '');
    const m = src.match(/^(\/(?:preview-assets\/)?|\.\.\/)js\/([a-z0-9_-]+)\.js(\?.*)?$/i);
    if (m) {
      const baseName = m[2];
      const minFile = `${baseName}.min.js`;
      if (fs.existsSync(path.join(refDir, 'js', minFile))) {
        $(el).attr('src', `${m[1]}js/${minFile}${m[3] || ''}`);
      }
    }
    // Ensure non-inline public scripts are deferred
    if (!$(el).attr('defer') && !$(el).attr('async') && !/googletagmanager/i.test(src)) {
      $(el).attr('defer', '');
    }
  });
}

export function applyResponsiveImages($, { assetPrefix = '/', pageSlug = '' } = {}) {
  const manifest = getResponsiveImageManifest();
  if (!manifest || Object.keys(manifest).length === 0) return;

  const cleanPrefix = assetPrefix.endsWith('/') ? assetPrefix : `${assetPrefix}/`;
  const toUrl = (rel) => `${cleanPrefix}${rel.replace(/^\//, '')}`;
  let imgIdx = 0;

  $('img').each((_, el) => {
    const rawSrc = String($(el).attr('src') || '').trim();
    if (!rawSrc || /^https?:\/\//i.test(rawSrc) || rawSrc.startsWith('data:')) return;

    const cleanRel = rawSrc
      .split('?')[0]
      .replace(/^\/preview-assets\//, '')
      .replace(/^\.\.\//, '')
      .replace(/^\//, '');
    const entry = manifest[cleanRel];

    imgIdx++;
    const isHeroImg = Boolean(
      entry?.isHero ||
      $(el).closest('.hero, .page-hero, .vi-pd-gallery-main').length > 0 ||
      (pageSlug === 'product-detail' && imgIdx === 1)
    );

    if (entry) {
      // Preserve intrinsic aspect ratio dimensions if missing or mismatched
      if (!$(el).attr('width') && entry.origWidth) $(el).attr('width', String(entry.origWidth));
      if (!$(el).attr('height') && entry.origHeight) $(el).attr('height', String(entry.origHeight));

      // Upgrade src to optimized WebP
      if (entry.default) {
        $(el).attr('src', toUrl(entry.default));
      }

      // Apply srcset & sizes when multiple responsive widths exist
      if (Array.isArray(entry.variants) && entry.variants.length > 1) {
        const srcsetStr = entry.variants.map((v) => `${toUrl(v.url)} ${v.width}w`).join(', ');
        $(el).attr('srcset', srcsetStr);
        if (!$(el).attr('sizes')) {
          const sizesVal = isHeroImg
            ? '100vw'
            : $(el).closest('.vi-prod-thumb, .product-card, .vi-cat-products-grid').length > 0
            ? '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px'
            : '(max-width: 768px) 100vw, 50vw';
          $(el).attr('sizes', sizesVal);
        }
      }
    }

    if (isHeroImg) {
      $(el).attr('loading', 'eager');
      $(el).attr('fetchpriority', 'high');
    } else {
      if (!$(el).attr('loading')) $(el).attr('loading', 'lazy');
      if (!$(el).attr('decoding')) $(el).attr('decoding', 'async');
    }
  });
}

export function buildGa4HeadSnippet(ga4Id) {
  const cleanId = String(ga4Id || '').trim();
  const validGa = /^G-[A-Z0-9]+$/i.test(cleanId);
  const helperScript = `<script>(function(){window.__viTrackedLeads=window.__viTrackedLeads||new Set();window.__viTrackConversion=function(ev,refKey,params){try{var k=refKey?String(ev+':'+refKey):'';if(k){if(window.__viTrackedLeads.has(k))return;try{if(sessionStorage.getItem('vi_conv_'+k))return;}catch(e){}}if(typeof window.gtag==='function'){window.gtag('event',ev,params||{});if(k){window.__viTrackedLeads.add(k);try{sessionStorage.setItem('vi_conv_'+k,'1');}catch(e){}}}}catch(e){}};})();</script>`;
  if (!validGa) return helperScript;
  return `${helperScript}<script async src="https://www.googletagmanager.com/gtag/js?id=${cleanId}"></script><script>(function(){if(window.__viGa4Init)return;window.__viGa4Init=true;window.dataLayer=window.dataLayer||[];function gtag(){window.dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config','${cleanId}',{anonymize_ip:true,allow_google_signals:false,allow_ad_personalization_signals:false,send_page_view:true});})();</script>`;
}
