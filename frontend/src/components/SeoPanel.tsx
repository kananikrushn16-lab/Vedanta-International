import React, { useEffect, useState } from 'react';
import { Search, CheckCircle2, AlertTriangle, Globe, Share2, Sparkles, Link2 } from 'lucide-react';
import { MediaPickerModal } from './MediaPickerModal';
import { apiRequest, resolveAssetUrl } from '../api/client';

interface SeoPanelProps {
  mode: 'page' | 'category' | 'product' | 'blog';
  seo: any;
  onChange: (updatedSeo: any) => void;
  imageAlt?: string;
  onImageAltChange?: (alt: string) => void;
  defaultUrlBase?: string;
  contextData?: {
    id?: string;
    name?: string;
    title?: string;
    category?: string;
    content?: string;
  };
}

export function SeoPanel({ mode, seo, onChange, imageAlt, onImageAltChange, defaultUrlBase = 'https://vedantainternational.com/', contextData }: SeoPanelProps) {
  const [mediaField, setMediaField] = useState<'ogImage' | 'twitterImage' | null>(null);
  const [blogAnalysis, setBlogAnalysis] = useState<any>(null);

  useEffect(() => {
    if (mode !== 'blog' || !contextData?.content) return;
    const t = setTimeout(() => {
      apiRequest('/api/seo/analyze-blog', {
        method: 'POST',
        json: {
          id: contextData.id,
          title: contextData.title || '',
          category: contextData.category || '',
          content: contextData.content || '',
          focusKeyword: seo.focusKeyword || '',
        },
      })
        .then(setBlogAnalysis)
        .catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [mode, contextData?.content, contextData?.title, seo.focusKeyword]);

  const update = (field: string, value: any) => {
    onChange({ ...seo, [field]: value });
  };

  const titleLen = (seo.seoTitle || '').length;
  const descLen = (seo.metaDescription || '').length;

  // Actionable SEO hygiene recommendations (never claiming guaranteed Google ranking!)
  const recommendations: { ok: boolean; text: string }[] = [
    {
      ok: titleLen >= 30 && titleLen <= 65,
      text: titleLen === 0 ? 'Add an SEO Title (recommended 30–60 characters).' : `SEO Title is ${titleLen} characters (recommended 30–60 characters).`,
    },
    {
      ok: descLen >= 70 && descLen <= 165,
      text: descLen === 0 ? 'Add a Meta Description (recommended 120–160 characters).' : `Meta Description is ${descLen} characters (recommended 120–160 characters).`,
    },
    {
      ok: Boolean(seo.focusKeyword || seo.keywords),
      text: (seo.focusKeyword || seo.keywords) ? 'Primary keyword(s) configured.' : 'Set a focus keyword to keep copy aligned with search intent.',
    },
    {
      ok: Boolean(seo.canonicalUrl),
      text: seo.canonicalUrl ? 'Canonical URL is set.' : 'Add a Canonical URL to prevent duplicate-URL ambiguity.',
    },
    {
      ok: Boolean(seo.ogImage),
      text: seo.ogImage ? 'Open Graph social preview image is configured.' : 'Add an Open Graph image for clean WhatsApp/LinkedIn/X previews.',
    },
  ];

  const previewUrl = `${defaultUrlBase}${(seo.urlSlug || '').replace(/^\//, '')}`;

  return (
    <div className="space-y-6">
      {/* Google Search Live Preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
          <Search className="h-4 w-4 text-sky-600" />
          Google Search Result Preview
        </div>
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-100 text-[10px] font-bold text-sky-700">V</span>
            <span className="truncate">{previewUrl}</span>
          </div>
          <div className="mt-1 text-lg font-medium text-[#1a0dab] hover:underline truncate">
            {seo.seoTitle || 'Untitled Page — Vedanta International'}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
            {seo.metaDescription || 'No meta description provided yet. Write a concise summary describing this page for search users.'}
          </p>
        </div>
      </div>

      {/* Core Metadata */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Globe className="h-4 w-4 text-sky-600" />
            Search Metadata &amp; Indexing
          </div>

          <div>
            <label className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
              <span>SEO Title</span>
              <span className={titleLen > 65 ? 'text-amber-600' : 'text-slate-400'}>{titleLen} / 60</span>
            </label>
            <input
              type="text"
              value={seo.seoTitle || ''}
              onChange={(e) => update('seoTitle', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
              <span>Meta Description</span>
              <span className={descLen > 165 ? 'text-amber-600' : 'text-slate-400'}>{descLen} / 160</span>
            </label>
            <textarea
              rows={3}
              value={seo.metaDescription || ''}
              onChange={(e) => update('metaDescription', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">URL Slug</label>
                {mode === 'product' && contextData?.name && (
                  <button
                    type="button"
                    onClick={() => {
                      const cat = (contextData.category || 'spices').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
                      const itemSlug = contextData.name!
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-+|-+$/g, '');
                      onChange({
                        ...seo,
                        urlSlug: `products/${cat}/${itemSlug}`,
                        canonicalUrl: `https://vedantainternational.com/products/${cat}/${itemSlug}`,
                      });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 hover:underline"
                  >
                    <Sparkles className="h-3 w-3" /> Auto-Slug
                  </button>
                )}
              </div>
              <input
                type="text"
                value={seo.urlSlug || ''}
                onChange={(e) => update('urlSlug', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Canonical URL</label>
              <input
                type="text"
                value={seo.canonicalUrl || ''}
                onChange={(e) => update('canonicalUrl', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          {mode === 'product' ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Focus Keyword</label>
                  <input
                    type="text"
                    value={seo.focusKeyword ?? seo.keywords ?? ''}
                    onChange={(e) => onChange({ ...seo, focusKeyword: e.target.value, keywords: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Additional Keywords</label>
                  <input
                    type="text"
                    value={seo.additionalKeywords ?? ''}
                    onChange={(e) => update('additionalKeywords', e.target.value)}
                    placeholder="Comma-separated export terms"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Image ALT Text</label>
                  <input
                    type="text"
                    value={imageAlt ?? seo.imageAlt ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      update('imageAlt', val);
                      if (onImageAltChange) onImageAltChange(val);
                    }}
                    placeholder="Descriptive product image ALT text"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Image Title Attribute</label>
                  <input
                    type="text"
                    value={seo.imageTitle || ''}
                    onChange={(e) => update('imageTitle', e.target.value)}
                    placeholder="Product image title"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Country-Based Product Keywords (USA, UAE, UK, EU, etc.)</label>
                <input
                  type="text"
                  value={seo.countryKeywords || ''}
                  onChange={(e) => update('countryKeywords', e.target.value)}
                  placeholder="e.g. cumin seeds exporter USA, jeera supplier UAE, wholesale cumin Germany"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Focus Keyword</label>
                  <input
                    type="text"
                    value={seo.focusKeyword ?? seo.keywords ?? ''}
                    onChange={(e) => onChange({ ...seo, focusKeyword: e.target.value, ...(mode === 'category' ? { keywords: e.target.value } : {}) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Additional Keywords</label>
                  <input
                    type="text"
                    value={seo.additionalKeywords ?? ''}
                    onChange={(e) => update('additionalKeywords', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
              {(mode === 'category' || mode === 'blog') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Featured Image ALT Text</label>
                  <input
                    type="text"
                    value={imageAlt ?? seo.imageAlt ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      update('imageAlt', val);
                      if (onImageAltChange) onImageAltChange(val);
                    }}
                    placeholder="Descriptive SEO image ALT text"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Robots Indexing (Index / No-index)</label>
              <select
                value={seo.robotsIndex || 'index'}
                onChange={(e) => update('robotsIndex', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              >
                <option value="index">Index (Allow search engines)</option>
                <option value="noindex">No Index</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Robots Link Following</label>
              <select
                value={seo.robotsFollow || 'follow'}
                onChange={(e) => update('robotsFollow', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
              >
                <option value="follow">Follow</option>
                <option value="nofollow">No Follow</option>
              </select>
            </div>
          </div>
        </div>

        {/* Social Sharing / Open Graph / Twitter */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Share2 className="h-4 w-4 text-sky-600" />
            Social Sharing (Open Graph &amp; Twitter Card)
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Open Graph Title</label>
            <input
              type="text"
              value={seo.ogTitle || ''}
              onChange={(e) => update('ogTitle', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Open Graph Description</label>
            <textarea
              rows={2}
              value={seo.ogDescription || ''}
              onChange={(e) => update('ogDescription', e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Social Sharing / OG Image</label>
            <div className="flex items-center gap-3">
              {seo.ogImage && (
                <img
                  src={resolveAssetUrl(seo.ogImage)}
                  alt="OG preview"
                  className="h-14 w-24 rounded-lg border border-slate-200 object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => setMediaField('ogImage')}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {seo.ogImage ? 'Replace OG Image' : 'Select OG Image'}
              </button>
            </div>
          </div>

          {mode === 'page' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Twitter Card Type</label>
                  <select
                    value={seo.twitterCard || 'summary_large_image'}
                    onChange={(e) => update('twitterCard', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  >
                    <option value="summary_large_image">Summary Large Image</option>
                    <option value="summary">Summary</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Page H1 Heading</label>
                  <input
                    type="text"
                    value={seo.h1Heading || ''}
                    onChange={(e) => update('h1Heading', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Breadcrumb SEO Label (BreadcrumbList Schema)</label>
                <input
                  type="text"
                  value={seo.breadcrumbLabel || ''}
                  onChange={(e) => update('breadcrumbLabel', e.target.value)}
                  placeholder="Optional custom label for Google Breadcrumb schema"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                />
              </div>
              {Array.isArray(seo.h2Headings) && seo.h2Headings.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Detected H2 Headings ({seo.h2Headings.length})</label>
                  <div className="flex flex-wrap gap-1.5">
                    {seo.h2Headings.map((h: string, i: number) => (
                      <span key={i} className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700">{h}</span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {(mode === 'product' || mode === 'blog' || mode === 'category') && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
              <input
                type="checkbox"
                checked={mode === 'blog' ? seo.articleSchemaEnabled !== false : seo.schemaEnabled !== false}
                onChange={(e) => update(mode === 'blog' ? 'articleSchemaEnabled' : 'schemaEnabled', e.target.checked)}
                className="rounded border-slate-300 text-sky-600"
              />
              Enable {mode === 'product' ? 'Product' : mode === 'category' ? 'CollectionPage' : 'BlogPosting / Article'} JSON-LD Structured Data
            </label>
          )}
        </div>
      </div>

      {/* Blog Content SEO Analysis & Internal Linking Suggestions */}
      {mode === 'blog' && blogAnalysis && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Link2 className="h-4 w-4 text-sky-600" />
            Blog SEO Content Analysis &amp; Internal Linking Suggestions
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <div className="text-slate-500">Word Count</div>
              <div className="text-base font-bold text-slate-900">{blogAnalysis.wordCount}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <div className="text-slate-500">Headings</div>
              <div className="text-base font-bold text-slate-900">{blogAnalysis.h2Count} H2 / {blogAnalysis.h3Count} H3</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <div className="text-slate-500">Keyword Density</div>
              <div className="text-base font-bold text-slate-900">{blogAnalysis.keywordDensityPercent}%</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <div className="text-slate-500">Keyword in Title</div>
              <div className={`text-base font-bold ${blogAnalysis.keywordInTitle ? 'text-emerald-700' : 'text-amber-600'}`}>
                {blogAnalysis.keywordInTitle ? 'Yes' : 'No'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
              <div className="text-slate-500">Links in Body</div>
              <div className="text-base font-bold text-slate-900">{blogAnalysis.internalLinkCount}</div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
              <div className="font-bold text-slate-800">Suggested Internal Product Links</div>
              {blogAnalysis.internalLinkSuggestions?.length ? (
                blogAnalysis.internalLinkSuggestions.map((s: any, i: number) => (
                  <div key={i} className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                    <span className="font-semibold text-slate-800">{s.label}</span>
                    <code className="text-[11px] text-sky-700">{s.url}</code>
                  </div>
                ))
              ) : (
                <p className="text-slate-500">Mention spice, rice, or pulse names in the body to get matching product links.</p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
              <div className="font-bold text-slate-800">Related Blog Articles</div>
              {blogAnalysis.relatedBlogSuggestions?.length ? (
                blogAnalysis.relatedBlogSuggestions.map((r: any) => (
                  <div key={r.id} className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                    <span className="font-medium text-slate-800 truncate max-w-[200px]">{r.title}</span>
                    <code className="text-[11px] text-sky-700">{r.url}</code>
                  </div>
                ))
              ) : (
                <p className="text-slate-500">No related blogs found in this category yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SEO Recommendations */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-bold text-slate-900">Technical SEO Checklist &amp; Recommendations</h4>
          <span className="text-[11px] text-slate-400">Checklist reflects metadata hygiene, not guaranteed search rankings</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {recommendations.map((rec, i) => (
            <div key={i} className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${rec.ok ? 'border-emerald-200 bg-emerald-50/50 text-emerald-800' : 'border-amber-200 bg-amber-50/60 text-amber-800'}`}>
              {rec.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />}
              <span>{rec.text}</span>
            </div>
          ))}
        </div>
      </div>

      <MediaPickerModal
        open={Boolean(mediaField)}
        currentImageUrl={mediaField ? seo[mediaField] : undefined}
        onClose={() => setMediaField(null)}
        onSelect={(file) => {
          if (mediaField) update(mediaField, file.file_path);
        }}
      />
    </div>
  );
}
