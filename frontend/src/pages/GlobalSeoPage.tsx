import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Globe, FileCode, Bot, ArrowRightLeft, Activity, Smartphone, Gauge,
  Download, Plus, Trash2, RefreshCw, CheckCircle2, AlertTriangle, Link2Off,
  Search, ExternalLink, MapPin, ShieldAlert, Sparkles, ArrowRight,
  FileText, Package, BookOpen, Image as ImageIcon, ShoppingBag, Code2, Cpu,
  Save, Layers, BarChart3, Award, FolderTree
} from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { PublishBar } from '../components/PublishBar';
import { SeoPanel } from '../components/SeoPanel';

export type SeoGroupId =
  | 'basic'
  | 'products-blog'
  | 'intl-business'
  | 'advanced'
  | 'technical-group'
  | 'google-analytics'
  | 'reports';

export type SeoSubId =
  | 'page-seo'
  | 'on-page-seo'
  | 'keyword-seo'
  | 'content-seo'
  | 'product-seo'
  | 'product-category-seo'
  | 'ecommerce-seo'
  | 'blog-seo'
  | 'image-seo'
  | 'international-seo'
  | 'local-seo'
  | 'off-page-seo'
  | 'schema-seo'
  | 'mobile-seo'
  | 'ai-seo'
  | 'technical-seo'
  | 'xml-sitemap'
  | 'robots-txt'
  | 'redirect-management'
  | 'google-search-console'
  | 'google-analytics'
  | 'google-tag-manager'
  | 'bing-webmaster'
  | 'seo-audit'
  | 'seo-score'
  | 'seo-errors'
  | 'improvement-suggestions';

interface SeoMenuGroup {
  id: SeoGroupId;
  title: string;
  description: string;
  icon: any;
  items: { id: SeoSubId; label: string; icon: any }[];
}

export const SEO_MENU_GROUPS: SeoMenuGroup[] = [
  {
    id: 'basic',
    title: 'Basic SEO',
    description: 'Page metadata, on-page checks, keywords & content depth',
    icon: FileText,
    items: [
      { id: 'page-seo', label: 'Page SEO', icon: FileText },
      { id: 'on-page-seo', label: 'On-Page SEO', icon: Layers },
      { id: 'keyword-seo', label: 'Keyword SEO', icon: Search },
      { id: 'content-seo', label: 'Content SEO', icon: Sparkles },
    ],
  },
  {
    id: 'products-blog',
    title: 'Products & Blog SEO',
    description: 'Individual products, category pages, e-commerce, blogs & image ALTs',
    icon: Package,
    items: [
      { id: 'product-seo', label: 'Product SEO', icon: Package },
      { id: 'product-category-seo', label: 'Product Category SEO', icon: FolderTree },
      { id: 'ecommerce-seo', label: 'E-commerce SEO', icon: ShoppingBag },
      { id: 'blog-seo', label: 'Blog SEO', icon: BookOpen },
      { id: 'image-seo', label: 'Image SEO', icon: ImageIcon },
    ],
  },
  {
    id: 'intl-business',
    title: 'International & Business SEO',
    description: 'Country hreflang targeting, local NAP schema & backlinks',
    icon: Globe,
    items: [
      { id: 'international-seo', label: 'International SEO', icon: Globe },
      { id: 'local-seo', label: 'Local SEO', icon: MapPin },
      { id: 'off-page-seo', label: 'Off-Page SEO', icon: ArrowRightLeft },
    ],
  },
  {
    id: 'advanced',
    title: 'Advanced SEO',
    description: 'JSON-LD structured data, mobile readiness & AI AEO/GEO (llms.txt)',
    icon: Cpu,
    items: [
      { id: 'schema-seo', label: 'Schema SEO', icon: Code2 },
      { id: 'mobile-seo', label: 'Mobile SEO', icon: Smartphone },
      { id: 'ai-seo', label: 'AI SEO (AEO/GEO)', icon: Cpu },
    ],
  },
  {
    id: 'technical-group',
    title: 'Technical SEO',
    description: 'Crawlability, XML sitemap, robots.txt & 301/404 redirects',
    icon: FileCode,
    items: [
      { id: 'technical-seo', label: 'Technical SEO', icon: Link2Off },
      { id: 'xml-sitemap', label: 'XML Sitemap', icon: FileCode },
      { id: 'robots-txt', label: 'Robots.txt', icon: Bot },
      { id: 'redirect-management', label: 'Redirect Management', icon: ArrowRightLeft },
    ],
  },
  {
    id: 'google-analytics',
    title: 'Google & Analytics',
    description: 'Search Console, GA4, Tag Manager & Bing Webmaster verification',
    icon: Gauge,
    items: [
      { id: 'google-search-console', label: 'Google Search Console', icon: Search },
      { id: 'google-analytics', label: 'Google Analytics', icon: BarChart3 },
      { id: 'google-tag-manager', label: 'Google Tag Manager', icon: Code2 },
      { id: 'bing-webmaster', label: 'Bing Webmaster Tools', icon: Globe },
    ],
  },
  {
    id: 'reports',
    title: 'SEO Reports',
    description: 'Real-time site audit, SEO score, error detection & improvements',
    icon: Award,
    items: [
      { id: 'seo-audit', label: 'SEO Audit', icon: Activity },
      { id: 'seo-score', label: 'SEO Score', icon: Award },
      { id: 'seo-errors', label: 'SEO Errors', icon: ShieldAlert },
      { id: 'improvement-suggestions', label: 'Improvement Suggestions', icon: Sparkles },
    ],
  },
];

const CONFIG_PUBLISHABLE_SUBS = new Set<SeoSubId>([
  'ecommerce-seo',
  'international-seo',
  'local-seo',
  'schema-seo',
  'ai-seo',
  'technical-seo',
  'xml-sitemap',
  'robots-txt',
  'redirect-management',
  'google-search-console',
  'google-analytics',
  'google-tag-manager',
  'bing-webmaster',
]);

function findGroupForSub(subId: SeoSubId | null): SeoGroupId | null {
  if (!subId) return null;
  for (const g of SEO_MENU_GROUPS) {
    if (g.items.some((it) => it.id === subId)) return g.id;
  }
  return null;
}

export function GlobalSeoPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSection = searchParams.get('section') as SeoSubId | null;
  const initialCatParam = searchParams.get('category') as SeoGroupId | null;
  const initialValidSub = SEO_MENU_GROUPS.some((g) => g.items.some((i) => i.id === initialSection)) ? initialSection : null;
  const initialValidCat = SEO_MENU_GROUPS.find((g) => g.id === initialCatParam)?.id || findGroupForSub(initialValidSub);

  // Start with NO category selected so ONLY all SEO categories display first at the top
  const [activeGroup, setActiveGroup] = useState<SeoGroupId | null>(initialValidCat);
  const [activeSub, setActiveSub] = useState<SeoSubId | null>(() => {
    if (initialValidSub) return initialValidSub;
    if (initialValidCat) return SEO_MENU_GROUPS.find((g) => g.id === initialValidCat)?.items[0]?.id || null;
    return null;
  });

  const [seoState, setSeoState] = useState<any>(null);
  const [globalSeo, setGlobalSeo] = useState<any>({});
  const [internationalSeo, setInternationalSeo] = useState<any>({ markets: [] });
  const [localSeo, setLocalSeo] = useState<any>({});
  const [googleCfg, setGoogleCfg] = useState<any>({});
  const [redirects, setRedirects] = useState<any[]>([]);
  const [sitemapPreview, setSitemapPreview] = useState('');

  // Centralized Entities
  const [entities, setEntities] = useState<{
    pages: any[];
    categories: any[];
    products: any[];
    blogs: any[];
    images: any[];
  }>({ pages: [], categories: [], products: [], blogs: [], images: [] });

  const [selectedPageSlug, setSelectedPageSlug] = useState<string>('home');
  const [pageSeoDraft, setPageSeoDraft] = useState<any>(null);
  const [prodFilter, setProdFilter] = useState('');
  const [selectedProdTarget, setSelectedProdTarget] = useState<{ id: string; name: string; category: string; origin?: string; shortDesc?: string; detailedDesc?: string; imageAlt: string; missingFields?: string[]; intlComplete?: boolean; seo: any } | null>(null);
  const [selectedCatTarget, setSelectedCatTarget] = useState<{ id: string; name: string; slug: string; imageAlt: string; seo: any } | null>(null);
  const [selectedBlogTarget, setSelectedBlogTarget] = useState<{ id: string; title: string; category: string; imageAlt: string; seo: any } | null>(null);
  const [savingEntity, setSavingEntity] = useState(false);

  // Content Analyzer
  const [contentAnalysisTarget, setContentAnalysisTarget] = useState<any>(null);

  // Image SEO
  const [imgFilter, setImgFilter] = useState<'missing' | 'all'>('missing');
  const [imgEdits, setImgEdits] = useState<Record<string, { alt: string; title: string }>>({});
  const [savingImgKey, setSavingImgKey] = useState<string | null>(null);

  // Audit & Diagnostics
  const [audit, setAudit] = useState<any>(null);
  const [auditing, setAuditing] = useState(false);
  const [logs404, setLogs404] = useState<any[]>([]);
  const [keywords, setKeywords] = useState<any[]>([]);
  const [newKw, setNewKw] = useState({ keyword: '', group_name: 'Spices', intent: 'Commercial / Buyer', country_code: 'GLOBAL', isPrimary: false });
  const [suggestSeed, setSuggestSeed] = useState('Indian spices exporter');
  const [suggestCountry, setSuggestCountry] = useState('us');
  const [suggestions, setSuggestions] = useState<any>(null);
  const [suggesting, setSuggesting] = useState(false);

  const [backlinks, setBacklinks] = useState<any[]>([]);
  const [newBl, setNewBl] = useState({ source_url: '', target_url: 'https://vedantainternational.com', anchor_text: '', rel_type: 'dofollow' });
  const [checkingBlId, setCheckingBlId] = useState<string | null>(null);

  const [psUrl, setPsUrl] = useState('https://vedantainternational.com');
  const [psResult, setPsResult] = useState<any>(null);
  const [psError, setPsError] = useState('');
  const [psLoading, setPsLoading] = useState(false);

  const [gscResult, setGscResult] = useState<any>(null);
  const [gscError, setGscError] = useState('');
  const [gscLoading, setGscLoading] = useState(false);

  const [verifyStatus, setVerifyStatus] = useState<any>(null);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifySavingProvider, setVerifySavingProvider] = useState<'google' | 'bing' | null>(null);
  const [verifyTokenErr, setVerifyTokenErr] = useState<{ google?: string; bing?: string }>({});

  const [hasUnsavedLocal, setHasUnsavedLocal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  };

  const openSubheading = (subId: SeoSubId) => {
    const grp = findGroupForSub(subId);
    if (grp) {
      setActiveGroup(grp);
      setSearchParams({ category: grp, section: subId });
    } else {
      setSearchParams({ section: subId });
    }
    setActiveSub(subId);
  };

  const selectCategory = (grpId: SeoGroupId) => {
    const grp = SEO_MENU_GROUPS.find((g) => g.id === grpId);
    const firstSub = grp?.items[0]?.id || null;
    setActiveGroup(grpId);
    setActiveSub(firstSub);
    if (firstSub) {
      setSearchParams({ category: grpId, section: firstSub });
    } else {
      setSearchParams({ category: grpId });
    }
  };

  const loadEntities = useCallback(async () => {
    const entRes = await apiRequest<any>('/api/seo/entities');
    setEntities(entRes);

    const activePage = (entRes.pages || []).find((p: any) => p.slug === selectedPageSlug || p.id === selectedPageSlug) || entRes.pages?.[0];
    if (activePage) {
      setSelectedPageSlug(activePage.slug);
      setPageSeoDraft(JSON.parse(JSON.stringify(activePage.draftSeo || {})));
    }
    if (!selectedProdTarget && entRes.products?.[0]) {
      const p0 = entRes.products[0];
      setSelectedProdTarget({ id: p0.id, name: p0.name, category: p0.category, imageAlt: p0.imageAlt || '', seo: JSON.parse(JSON.stringify(p0.seo || {})) });
    }
    if (!selectedCatTarget && entRes.categories?.[0]) {
      const c0 = entRes.categories[0];
      setSelectedCatTarget({ id: c0.id, name: c0.name, slug: c0.slug, imageAlt: c0.imageAlt || '', seo: JSON.parse(JSON.stringify(c0.seo || {})) });
    }
    if (!selectedBlogTarget && entRes.blogs?.[0]) {
      const b0 = entRes.blogs[0];
      setSelectedBlogTarget({ id: b0.id, title: b0.title, category: b0.category, imageAlt: b0.imageAlt || '', seo: JSON.parse(JSON.stringify(b0.seo || {})) });
    }
  }, [selectedPageSlug, selectedProdTarget, selectedCatTarget, selectedBlogTarget]);

  const loadAll = async () => {
    const [res, logsRes, kwRes, blRes, entRes] = await Promise.all([
      apiRequest<any>('/api/seo'),
      apiRequest<{ logs: any[] }>('/api/seo/404-logs'),
      apiRequest<{ keywords: any[] }>('/api/seo/keywords'),
      apiRequest<{ backlinks: any[] }>('/api/seo/backlinks'),
      apiRequest<any>('/api/seo/entities'),
    ]);
    setSeoState(res);
    setGlobalSeo(res.globalSeo?.draft || {});
    setInternationalSeo(res.internationalSeo?.draft || { markets: [] });
    setLocalSeo(res.localSeo?.draft || {});
    setGoogleCfg(res.googleIntegrations?.draft || {});
    setRedirects(res.redirects?.draft || []);
    setSitemapPreview(res.sitemapPreview || '');
    setLogs404(logsRes.logs || []);
    setKeywords(kwRes.keywords || []);
    setBacklinks(blRes.backlinks || []);
    setEntities(entRes);

    const activePage = (entRes.pages || []).find((p: any) => p.slug === selectedPageSlug || p.id === selectedPageSlug) || entRes.pages?.[0];
    if (activePage) {
      setSelectedPageSlug(activePage.slug);
      setPageSeoDraft(JSON.parse(JSON.stringify(activePage.draftSeo || {})));
    }
    if (entRes.products?.[0] && !selectedProdTarget) {
      const p0 = entRes.products[0];
      setSelectedProdTarget({ id: p0.id, name: p0.name, category: p0.category, imageAlt: p0.imageAlt || '', seo: JSON.parse(JSON.stringify(p0.seo || {})) });
    }
    if (entRes.categories?.[0] && !selectedCatTarget) {
      const c0 = entRes.categories[0];
      setSelectedCatTarget({ id: c0.id, name: c0.name, slug: c0.slug, imageAlt: c0.imageAlt || '', seo: JSON.parse(JSON.stringify(c0.seo || {})) });
    }
    if (entRes.blogs?.[0] && !selectedBlogTarget) {
      const b0 = entRes.blogs[0];
      setSelectedBlogTarget({ id: b0.id, title: b0.title, category: b0.category, imageAlt: b0.imageAlt || '', seo: JSON.parse(JSON.stringify(b0.seo || {})) });
    }
    setHasUnsavedLocal(false);
  };

  const loadVerifyStatus = async () => {
    setVerifyLoading(true);
    try {
      const st = await apiRequest<any>('/api/seo/verification/status');
      setVerifyStatus(st);
    } catch {}
    finally {
      setVerifyLoading(false);
    }
  };

  const validateVerificationTokenFrontend = (provider: 'google' | 'bing', rawToken: string, requireNonEmpty: boolean): string | null => {
    const token = String(rawToken || '').trim();
    const label = provider === 'bing' ? 'Bing Webmaster (msvalidate.01)' : 'Google Search Console (google-site-verification)';
    if (!token) {
      return requireNonEmpty ? `${label} verification token cannot be empty.` : null;
    }
    if (/<meta|<|>|content\s*=|["'\s]/i.test(token)) {
      return `Paste only the verification token string inside content="...", without HTML <meta> tags, quotes, or spaces.`;
    }
    if (/^(?:placeholder|your[-_]?|example|dummy|fake|test[-_]?|sample|xxxx+|0000+|123456)/i.test(token)) {
      return `Placeholder or test values are not allowed for ${label}. Enter your actual verification token.`;
    }
    if (provider === 'google' && !/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
      return 'Invalid Google verification token format (expected 16?128 characters: letters, numbers, "-" or "_").';
    }
    if (provider === 'bing' && !/^[A-Fa-f0-9]{16,64}$/.test(token)) {
      return 'Invalid Bing verification code format (expected 16?64 hexadecimal characters).';
    }
    return null;
  };

  const handleSaveVerificationToken = async (provider: 'google' | 'bing') => {
    const rawToken = provider === 'google' ? (googleCfg.gscVerificationCode || '') : (googleCfg.bingVerificationCode || '');
    const propUrl = provider === 'google' ? (googleCfg.gscPropertyUrl || 'https://vedantainternational.com/') : (googleCfg.bingSiteUrl || 'https://vedantainternational.com');
    const err = validateVerificationTokenFrontend(provider, rawToken, true);
    if (err) {
      setVerifyTokenErr((prev) => ({ ...prev, [provider]: err }));
      return;
    }
    setVerifyTokenErr((prev) => ({ ...prev, [provider]: undefined }));
    setVerifySavingProvider(provider);
    setErrorMsg('');
    try {
      await apiRequest('/api/seo/verification/save', {
        method: 'POST',
        json: { provider, token: String(rawToken).trim(), propertyUrl: propUrl, publishNow: true },
      });
      await Promise.all([loadAll(), runAudit(), loadVerifyStatus()]);
      showToast(`${provider === 'google' ? 'Google Search Console' : 'Bing Webmaster'} token saved & published to live website HTML!`);
    } catch (e: any) {
      setVerifyTokenErr((prev) => ({ ...prev, [provider]: e.message || 'Verification save failed' }));
    } finally {
      setVerifySavingProvider(null);
    }
  };

  const handleRecordVerificationStatus = async (payload: any, successMsg: string) => {
    setVerifyLoading(true);
    setErrorMsg('');
    try {
      await apiRequest('/api/seo/verification/record-status', {
        method: 'POST',
        json: payload,
      });
      await Promise.all([loadAll(), runAudit(), loadVerifyStatus()]);
      showToast(successMsg);
    } catch (e: any) {
      setErrorMsg(e.message || 'Failed to update verification status');
    } finally {
      setVerifyLoading(false);
    }
  };

  const renderVerificationSummaryBar = () => {
    if (!verifyStatus?.statusLabels) return null;
    const s = verifyStatus.statusLabels;
    const items = [
      { key: 'gsc', label: s.googleOwnershipVerified?.label || 'Google Ownership Verified', ok: Boolean(s.googleOwnershipVerified?.verified), sub: s.googleOwnershipVerified?.method || 'Not Verified' },
      { key: 'bing', label: s.bingOwnershipVerified?.label || 'Bing Ownership Verified', ok: Boolean(s.bingOwnershipVerified?.verified), sub: s.bingOwnershipVerified?.method || 'Not Verified' },
      { key: 'sm', label: s.sitemapSubmitted?.label || 'Sitemap Submitted', ok: Boolean(s.sitemapSubmitted?.verified), sub: s.sitemapSubmitted?.verified ? `Submitted (${s.sitemapSubmitted?.urlCount || 0} URLs)` : `Valid XML (${s.sitemapSubmitted?.urlCount || 0} URLs)` },
      { key: 'rob', label: s.robotsAccessible?.label || 'Robots.txt Accessible', ok: Boolean(s.robotsAccessible?.verified), sub: s.robotsAccessible?.verified ? `HTTP ${s.robotsAccessible?.httpStatus || 200} · Sitemap Linked` : 'Check Robots.txt' },
    ];
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((it) => (
          <div
            key={it.key}
            className={`rounded-2xl border p-3.5 flex items-start gap-2.5 ${it.ok ? 'border-emerald-200 bg-emerald-50/70' : 'border-amber-200 bg-amber-50/70'}`}
          >
            {it.ok ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className={`text-xs font-bold ${it.ok ? 'text-emerald-900' : 'text-amber-900'}`}>{it.label}</div>
              <div className="text-[11px] text-slate-600 mt-0.5 truncate" title={it.sub}>{it.sub}</div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const handleClearVerificationToken = async (provider: 'google' | 'bing') => {
    setVerifySavingProvider(provider);
    setVerifyTokenErr((prev) => ({ ...prev, [provider]: undefined }));
    try {
      await apiRequest('/api/seo/verification/clear', { method: 'POST', json: { provider } });
      await Promise.all([loadAll(), runAudit(), loadVerifyStatus()]);
      showToast(`${provider === 'google' ? 'Google' : 'Bing'} verification token cleared cleanly.`);
    } catch (e: any) {
      setErrorMsg(e.message || 'Clear failed');
    } finally {
      setVerifySavingProvider(null);
    }
  };

  const runAudit = async () => {
    setAuditing(true);
    try {
      const res = await apiRequest<any>('/api/seo/audit');
      setAudit(res);
    } finally {
      setAuditing(false);
    }
  };

  useEffect(() => {
    loadAll();
    runAudit();
    loadVerifyStatus();
  }, []);

  const buildSeoUpdateBody = () => ({
    title: 'Global SEO Settings Suite Update',
    targetType: 'site_configs',
    targetId: 'global_seo_suite',
    pageSlug: 'home',
    pageName: 'SEO Management',
    sectionId: 'global_seo',
    sectionName: 'SEO Management Suite',
    previewSlug: 'home',
    payload: {
      configs: {
        global_seo: globalSeo,
        international_seo: internationalSeo,
        local_seo: localSeo,
        google_integrations: googleCfg,
        redirects,
      },
    },
  });

  const handleSaveDraft = async () => {
    const gErr = validateVerificationTokenFrontend('google', googleCfg.gscVerificationCode || '', false);
    const bErr = validateVerificationTokenFrontend('bing', googleCfg.bingVerificationCode || '', false);
    if (gErr || bErr) {
      setVerifyTokenErr({ google: gErr || undefined, bing: bErr || undefined });
      setErrorMsg(gErr || bErr || 'Invalid verification token.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const [res] = await Promise.all([
        apiRequest<{ sitemapPreview: string }>('/api/seo/global/draft', {
          method: 'PUT',
          json: { globalSeo, internationalSeo, localSeo, googleIntegrations: googleCfg, redirects },
        }),
        apiRequest('/api/publishing-manager/save-draft', {
          method: 'POST',
          json: buildSeoUpdateBody(),
        }),
      ]);
      setSitemapPreview(res.sitemapPreview);
      setHasUnsavedLocal(false);
      await Promise.all([loadAll(), runAudit()]);
      showToast('SEO settings draft saved.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    const gErr = validateVerificationTokenFrontend('google', googleCfg.gscVerificationCode || '', false);
    const bErr = validateVerificationTokenFrontend('bing', googleCfg.bingVerificationCode || '', false);
    if (gErr || bErr) {
      setVerifyTokenErr({ google: gErr || undefined, bing: bErr || undefined });
      setErrorMsg(gErr || bErr || 'Invalid verification token.');
      return;
    }
    setPublishing(true);
    setErrorMsg('');
    try {
      await apiRequest('/api/seo/global/draft', {
        method: 'PUT',
        json: { globalSeo, internationalSeo, localSeo, googleIntegrations: googleCfg, redirects },
      });
      await apiRequest('/api/seo/global/publish', { method: 'POST' });
      setHasUnsavedLocal(false);
      await Promise.all([loadAll(), runAudit()]);
      showToast('SEO settings published live!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Publish failed');
    } finally {
      setPublishing(false);
    }
  };

  const saveSyncedEntitySeo = async (
    entityType: 'page' | 'category' | 'product' | 'blog',
    id: string,
    seo: any,
    imageAlt?: string,
    publishNow = false,
    detailedDesc?: string
  ) => {
    setSavingEntity(true);
    setErrorMsg('');
    try {
      const endpoint = publishNow
        ? `/api/seo/entities/${entityType}/${encodeURIComponent(id)}/publish`
        : `/api/seo/entities/${entityType}/${encodeURIComponent(id)}`;
      await apiRequest(endpoint, {
        method: publishNow ? 'POST' : 'PUT',
        json: { seo, ...(imageAlt !== undefined ? { imageAlt } : {}), ...(detailedDesc !== undefined ? { detailedDesc } : {}) },
      });
      await Promise.all([loadEntities(), runAudit()]);
      showToast(
        publishNow
          ? `Published ${entityType} SEO live & synchronized everywhere!`
          : `Saved ${entityType} SEO draft & synchronized with related section editor.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save entity SEO.');
    } finally {
      setSavingEntity(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = prodFilter.trim().toLowerCase();
    return (entities.products || []).filter((p) => !q || `${p.name} ${p.category} ${p.slug}`.toLowerCase().includes(q));
  }, [entities.products, prodFilter]);

  const visibleImages = useMemo(() => {
    const list = entities.images || [];
    return imgFilter === 'missing' ? list.filter((i) => !String(i.alt || '').trim()) : list;
  }, [entities.images, imgFilter]);

  if (!seoState) return <div className="p-8 text-center text-sm text-slate-500">Loading SEO Management...</div>;

  const hasAnyDraftChanges = Boolean(
    seoState.globalSeo?.hasUnpublishedChanges ||
    seoState.internationalSeo?.hasUnpublishedChanges ||
    seoState.localSeo?.hasUnpublishedChanges ||
    seoState.googleIntegrations?.hasUnpublishedChanges ||
    seoState.redirects?.hasUnpublishedChanges
  );

  const activePageEntity = (entities.pages || []).find((p) => p.slug === selectedPageSlug || p.id === selectedPageSlug);
  const activeMeta = SEO_MENU_GROUPS.flatMap((g) => g.items.map((it) => ({ ...it, groupTitle: g.title }))).find((x) => x.id === activeSub);

  const currentGroup = SEO_MENU_GROUPS.find((g) => g.id === activeGroup) || null;

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-lg font-bold text-[#123D64]">SEO Management</h1>
          <p className="text-xs text-slate-500">
            Select an SEO category below to view its settings. All changes synchronize automatically with Website Pages, Products, Categories, and Blogs.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await Promise.all([loadAll(), runAudit()]);
            showToast('Centralized SEO data & audit refreshed.');
          }}
          disabled={auditing}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-sky-600 ${auditing ? 'animate-spin' : ''}`} />
          {auditing ? 'Auditing...' : 'Refresh Audit'}
        </button>
      </div>

      {/* ALWAYS AT TOP: Organized SEO Categories Navigation Bar (Desktop & Mobile) */}
      <nav
        aria-label="SEO Categories Navigation"
        className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
      >
        <div className="flex items-center justify-between px-1 pb-2.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Select SEO Category ({SEO_MENU_GROUPS.length})
          </span>
          {activeGroup && (
            <button
              type="button"
              onClick={() => {
                setActiveGroup(null);
                setActiveSub(null);
                setSearchParams({});
              }}
              className="text-[11px] font-semibold text-sky-600 hover:underline"
            >
              Show Category Overview Only
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2">
          {SEO_MENU_GROUPS.map((grp) => {
            const GIcon = grp.icon;
            const isSelected = activeGroup === grp.id;
            return (
              <button
                key={grp.id}
                type="button"
                aria-pressed={isSelected}
                data-seo-heading={grp.id}
                onClick={() => selectCategory(grp.id)}
                className={`flex flex-col items-start justify-between gap-2 rounded-xl border p-3 text-left transition ${
                  isSelected
                    ? 'bg-[#0B3765] border-[#0B3765] text-white shadow-sm ring-2 ring-sky-400/40'
                    : 'bg-slate-50/70 border-slate-200 text-[#123D64] hover:border-sky-300 hover:bg-sky-50/50'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <div className={`rounded-lg p-1.5 ${isSelected ? 'bg-white/15 text-sky-200' : 'bg-white border border-slate-200 text-[#078BC7]'}`}>
                    <GIcon className="h-4 w-4" />
                  </div>
                  <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-600'
                  }`}>
                    {grp.items.length}
                  </span>
                </div>
                <div className="w-full">
                  <div className="text-xs font-bold leading-snug">{grp.title}</div>
                </div>
              </button>
            );
          })}
        </div>
      </nav>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{errorMsg}</div>
      )}

      {/* WHEN NO CATEGORY IS SELECTED: Show concise selection prompt only (No SEO settings below!) */}
      {!currentGroup || !activeSub ? (
        <div className="rounded-2xl border border-dashed border-sky-200 bg-white p-8 text-center shadow-2xs">
          <div className="mx-auto max-w-md space-y-2">
            <h2 className="text-sm font-bold text-[#123D64]">Select an SEO Category Above</h2>
            <p className="text-xs text-slate-500">
              Choose any category from the navigation bar above (Basic SEO, Products &amp; Blog SEO, International &amp; Business SEO, Advanced SEO, Technical SEO, Google &amp; Analytics, or SEO Reports) to open its organized settings right here.
            </p>
          </div>
        </div>
      ) : (
        /* SELECTED CATEGORY WORKSPACE DIRECTLY BELOW TOP CATEGORIES BAR */
        <div data-seo-active-group={currentGroup.id} className="space-y-4">
          {/* Organized Category Heading + Subheadings Strip */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-[#0B3765]">
                  {currentGroup.title}
                </h2>
                <p className="text-xs text-slate-500">{currentGroup.description}</p>
              </div>
              {activeMeta && (
                <span className="rounded-full bg-sky-50 border border-sky-200 px-3 py-1 text-[11px] font-bold text-[#0B3765]">
                  {activeMeta.label}
                </span>
              )}
            </div>

            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                {currentGroup.title} Subheadings
              </h3>
              <div className="flex flex-wrap gap-2">
                {currentGroup.items.map((item) => {
                  const SIcon = item.icon;
                  const isActive = activeSub === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-seo-sub={item.id}
                      onClick={() => openSubheading(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                        isActive
                          ? 'bg-[#078BC7] text-white shadow-xs'
                          : 'bg-slate-50 border border-slate-200 text-slate-700 hover:border-sky-300 hover:bg-sky-50'
                      }`}
                    >
                      <SIcon className={`h-3.5 w-3.5 ${isActive ? 'text-white' : 'text-[#078BC7]'}`} />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* PublishBar for Global/Config subheadings */}
          {CONFIG_PUBLISHABLE_SUBS.has(activeSub) && (
            <PublishBar
              hasUnsavedLocal={hasUnsavedLocal}
              hasUnpublishedDraft={hasAnyDraftChanges}
              saving={saving}
              publishing={publishing}
              lastSavedAt={seoState.globalSeo?.updatedAt}
              lastPublishedAt={seoState.globalSeo?.publishedAt}
              onSaveDraft={handleSaveDraft}
              onPreview={() => window.open('/api/seo/sitemap.xml?mode=draft', '_blank')}
              onPublish={handlePublish}
              onCancelLocal={loadAll}
              onResetToPublished={async () => {
                await apiRequest('/api/seo/global/discard', { method: 'POST' });
                await loadAll();
                showToast('Reset SEO settings to last published version.');
              }}
            />
          )}

          <section className="min-w-0 space-y-4">

          {/* 1. BASIC SEO -> PAGE SEO */}
          {activeSub === 'page-seo' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                <span className="text-xs font-bold text-slate-500 px-2">Website Page:</span>
                {entities.pages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPageSlug(p.slug);
                      setPageSeoDraft(JSON.parse(JSON.stringify(p.draftSeo || {})));
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      selectedPageSlug === p.slug ? 'bg-[#0B3765] text-white' : 'bg-slate-100 text-slate-700 hover:bg-sky-50'
                    }`}
                  >
                    {p.title} ({p.score}%)
                  </button>
                ))}
              </div>

              {activePageEntity && pageSeoDraft && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <div>
                      <h2 className="text-base font-bold text-[#123D64]">{activePageEntity.title} — Page SEO</h2>
                      <p className="text-xs text-slate-500">Page ID: <code className="font-mono">{activePageEntity.id}</code> • Synced live with Page Editor</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/pages/${activePageEntity.slug}?tab=seo`}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Open Page Editor
                      </Link>
                      <button
                        type="button"
                        disabled={savingEntity}
                        onClick={() => saveSyncedEntitySeo('page', activePageEntity.slug, pageSeoDraft, undefined, false)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                      >
                        <Save className="h-3.5 w-3.5" /> Save SEO Draft
                      </button>
                      <button
                        type="button"
                        disabled={savingEntity}
                        onClick={() => saveSyncedEntitySeo('page', activePageEntity.slug, pageSeoDraft, undefined, true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Globe className="h-3.5 w-3.5" /> Save &amp; Publish Live
                      </button>
                    </div>
                  </div>
                  <SeoPanel mode="page" seo={pageSeoDraft} onChange={setPageSeoDraft} />
                </>
              )}
            </div>
          )}

          {/* 2. BASIC SEO -> ON-PAGE SEO */}
          {activeSub === 'on-page-seo' && audit && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
              <div>
                <h2 className="text-base font-bold text-[#123D64]">On-Page SEO Analysis</h2>
                <p className="text-slate-500">Checks SEO Title length, Meta Description, Focus Keyword, H1, Canonical, OG Image, and Indexing status across every website page.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Page</th>
                      <th className="px-3 py-2.5">Title</th>
                      <th className="px-3 py-2.5">Description</th>
                      <th className="px-3 py-2.5">Focus KW</th>
                      <th className="px-3 py-2.5">Robots</th>
                      <th className="px-3 py-2.5">Missing Fields</th>
                      <th className="px-3 py-2.5 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(audit.pagePerformance || []).map((pp: any) => (
                      <tr key={pp.slug}>
                        <td className="px-3 py-2.5 font-bold text-slate-900">{pp.title}</td>
                        <td className="px-3 py-2.5 font-mono">{pp.titleLen} chars</td>
                        <td className="px-3 py-2.5 font-mono">{pp.descLen} chars</td>
                        <td className="px-3 py-2.5">{pp.hasFocusKeyword ? 'Set' : 'Missing'}</td>
                        <td className="px-3 py-2.5 uppercase font-semibold">{pp.robotsIndex}</td>
                        <td className="px-3 py-2.5 text-amber-700">{pp.issues?.length ? pp.issues.join(', ') : 'All optimal'}</td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPageSlug(pp.slug);
                              const m = entities.pages.find((x) => x.slug === pp.slug);
                              if (m) setPageSeoDraft(JSON.parse(JSON.stringify(m.draftSeo || {})));
                              openSubheading('page-seo');
                            }}
                            className="rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 font-semibold text-sky-800"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. BASIC SEO -> KEYWORD SEO */}
          {activeSub === 'keyword-seo' && (
            <div className="grid gap-5 xl:grid-cols-12 text-xs">
              <div className="xl:col-span-7 space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#123D64]">Keyword Repository — Add Export Keyword</h2>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      placeholder="e.g. Indian cumin seeds exporter"
                      value={newKw.keyword}
                      onChange={(e) => setNewKw({ ...newKw, keyword: e.target.value })}
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    />
                    <select
                      value={newKw.group_name}
                      onChange={(e) => setNewKw({ ...newKw, group_name: e.target.value })}
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    >
                      <option value="Spices">Spices</option>
                      <option value="Rice">Rice</option>
                      <option value="Pulses">Pulses</option>
                      <option value="Global Trade">Global Trade</option>
                      <option value="Compliance & Trust">Compliance &amp; Trust</option>
                    </select>
                    <select
                      value={newKw.intent}
                      onChange={(e) => setNewKw({ ...newKw, intent: e.target.value })}
                      className="rounded-xl border border-slate-200 px-3 py-2"
                    >
                      <option value="Commercial / Buyer">Commercial / Buyer Intent</option>
                      <option value="Transactional / Bulk Quote">Transactional / Bulk Quote</option>
                      <option value="Informational">Informational</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Market (GLOBAL, US, AE, GB...)"
                      value={newKw.country_code}
                      onChange={(e) => setNewKw({ ...newKw, country_code: e.target.value.toUpperCase() })}
                      className="rounded-xl border border-slate-200 px-3 py-2 font-mono"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2 font-semibold text-slate-700">
                      <input type="checkbox" checked={newKw.isPrimary} onChange={(e) => setNewKw({ ...newKw, isPrimary: e.target.checked })} />
                      Primary Target Keyword
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newKw.keyword.trim()) return;
                        await apiRequest('/api/seo/keywords', { method: 'POST', json: newKw });
                        setNewKw({ ...newKw, keyword: '' });
                        await loadAll();
                        showToast('Keyword saved.');
                      }}
                      className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700"
                    >
                      Add Keyword
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5">Keyword</th>
                        <th className="px-4 py-2.5">Group &amp; Intent</th>
                        <th className="px-4 py-2.5">Site Matches</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {keywords.map((kw) => (
                        <tr key={kw.id}>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            {kw.keyword} {kw.isPrimary && <span className="ml-1 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] text-sky-800">Primary</span>}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">{kw.group_name} • {kw.country_code}</td>
                          <td className="px-4 py-2.5 font-bold text-sky-700">{kw.siteMatchesCount}</td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/seo/keywords/${kw.id}`, { method: 'DELETE' });
                                await loadAll();
                              }}
                              className="text-red-500 p-1 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-3 h-fit">
                <h3 className="text-sm font-bold text-[#123D64]">Google Autocomplete Keyword Finder</h3>
                <p className="text-slate-500">Fetches live search suggestions without fabricating monthly search volume metrics.</p>
                <div className="flex gap-2">
                  <input type="text" value={suggestSeed} onChange={(e) => setSuggestSeed(e.target.value)} className="flex-1 rounded-xl border border-slate-200 px-3 py-2" />
                  <select value={suggestCountry} onChange={(e) => setSuggestCountry(e.target.value)} className="rounded-xl border border-slate-200 px-2.5 py-2 uppercase font-mono">
                    {['us', 'gb', 'ae', 'au', 'ca', 'de', 'fr', 'nl', 'sa', 'sg', 'in'].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <button
                    type="button"
                    disabled={suggesting}
                    onClick={async () => {
                      setSuggesting(true);
                      try {
                        setSuggestions(await apiRequest(`/api/seo/keywords/suggest?q=${encodeURIComponent(suggestSeed)}&country=${suggestCountry}`));
                      } finally { setSuggesting(false); }
                    }}
                    className="rounded-xl bg-[#0B3765] px-3.5 py-2 font-semibold text-white"
                  >
                    {suggesting ? '...' : 'Find'}
                  </button>
                </div>
                {suggestions?.googleSuggestions?.length > 0 && (
                  <div className="space-y-1 pt-2">
                    {suggestions.googleSuggestions.map((s: string, i: number) => (
                      <div key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                        <span>{s}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest('/api/seo/keywords', { method: 'POST', json: { keyword: s, group_name: 'Global Trade', intent: 'Commercial / Buyer', country_code: suggestions.country } });
                            await loadAll();
                            showToast(`Saved "${s}"`);
                          }}
                          className="text-sky-600 font-semibold hover:underline"
                        >
                          + Save
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. BASIC SEO -> CONTENT SEO */}
          {activeSub === 'content-seo' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#123D64]">Content SEO — Word Count, Thin Content &amp; Readability</h2>
                    <p className="text-[11px] text-slate-500">Flags articles under 300 words and analyzes heading/keyword density.</p>
                  </div>
                </div>
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Blog Article</th>
                      <th className="px-4 py-2.5">Word Count</th>
                      <th className="px-4 py-2.5">Depth Status</th>
                      <th className="px-4 py-2.5 text-right">Analyze / Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {entities.blogs.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-2.5 font-bold text-slate-900">{b.title}</td>
                        <td className="px-4 py-2.5 font-mono">{b.wordCount} words</td>
                        <td className="px-4 py-2.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${b.wordCount >= 300 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {b.wordCount >= 300 ? 'Optimal Depth' : 'Thin (< 300 words)'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const full = await apiRequest<any>('/api/blogs');
                              const match = (full.blogs || []).find((x: any) => x.id === b.id)?.draft;
                              if (match) {
                                const res = await apiRequest('/api/seo/analyze-blog', {
                                  method: 'POST',
                                  json: { id: b.id, title: match.title, category: match.category, content: match.content, focusKeyword: match.seo?.focusKeyword || '' },
                                });
                                setContentAnalysisTarget({ title: match.title, ...res });
                              }
                            }}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Analyze Body
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBlogTarget({ id: b.id, title: b.title, category: b.category, imageAlt: b.imageAlt || '', seo: JSON.parse(JSON.stringify(b.seo || {})) });
                              openSubheading('blog-seo');
                            }}
                            className="rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 font-semibold text-sky-800"
                          >
                            Edit Blog SEO
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {contentAnalysisTarget && (
                <div className="rounded-2xl border border-sky-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#123D64]">Live Content Analysis: {contentAnalysisTarget.title}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3 border"><div>Words</div><div className="text-base font-bold">{contentAnalysisTarget.wordCount}</div></div>
                    <div className="rounded-xl bg-slate-50 p-3 border"><div>Headings</div><div className="text-base font-bold">{contentAnalysisTarget.h2Count} H2 / {contentAnalysisTarget.h3Count} H3</div></div>
                    <div className="rounded-xl bg-slate-50 p-3 border"><div>Keyword Density</div><div className="text-base font-bold">{contentAnalysisTarget.keywordDensityPercent}%</div></div>
                    <div className="rounded-xl bg-slate-50 p-3 border"><div>Internal Links</div><div className="text-base font-bold">{contentAnalysisTarget.internalLinkCount}</div></div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. PRODUCTS & BLOG SEO -> PRODUCT SEO */}
          {activeSub === 'product-seo' && (
            <div className="grid gap-5 xl:grid-cols-[290px_minmax(0,1fr)] items-start">
              <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2 text-xs max-h-[75vh] overflow-y-auto">
                <input
                  type="text"
                  value={prodFilter}
                  onChange={(e) => setProdFilter(e.target.value)}
                  placeholder="Search product or category..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
                {filteredProducts.map((p) => {
                  const active = selectedProdTarget?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedProdTarget({
                        id: p.id,
                        name: p.name,
                        category: p.category,
                        origin: p.origin,
                        shortDesc: p.shortDesc,
                        detailedDesc: p.detailedDesc || '',
                        imageAlt: p.imageAlt || '',
                        missingFields: p.missingFields || [],
                        intlComplete: Boolean(p.intlComplete),
                        seo: JSON.parse(JSON.stringify(p.seo || {})),
                      })}
                      className={`w-full text-left rounded-xl px-3 py-2 flex items-center justify-between ${active ? 'bg-[#0B3765] text-white' : 'hover:bg-slate-50 text-slate-800'}`}
                    >
                      <div className="truncate pr-2">
                        <div className="font-semibold truncate">{p.name}</div>
                        <div className={`text-[10px] ${active ? 'text-sky-200' : 'text-slate-400'}`}>{p.category}</div>
                      </div>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${p.intlComplete ? (active ? 'bg-emerald-500 text-white' : 'bg-emerald-100 text-emerald-800') : (active ? 'bg-amber-400 text-slate-900' : 'bg-amber-100 text-amber-800')}`}>
                        {p.intlComplete ? '100%' : `${p.missingFields?.length || 0} missing`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedProdTarget && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <div>
                      <h2 className="text-base font-bold text-[#123D64]">Product SEO: {selectedProdTarget.name}</h2>
                      <p className="text-xs text-slate-500">Product ID: <code className="font-mono">{selectedProdTarget.id}</code> • Synced with Products Management</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/products" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        Open Products Manager
                      </Link>
                      <button
                        type="button"
                        disabled={savingEntity}
                        onClick={() => saveSyncedEntitySeo('product', selectedProdTarget.id, selectedProdTarget.seo, selectedProdTarget.imageAlt, false, selectedProdTarget.detailedDesc)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800"
                      >
                        <Save className="h-3.5 w-3.5" /> Save SEO Draft
                      </button>
                      <button
                        type="button"
                        disabled={savingEntity}
                        onClick={() => saveSyncedEntitySeo('product', selectedProdTarget.id, selectedProdTarget.seo, selectedProdTarget.imageAlt, true, selectedProdTarget.detailedDesc)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Globe className="h-3.5 w-3.5" /> Save &amp; Publish Live
                      </button>
                    </div>
                  </div>
                  <SeoPanel
                    mode="product"
                    seo={selectedProdTarget.seo}
                    imageAlt={selectedProdTarget.imageAlt}
                    onImageAltChange={(alt) => setSelectedProdTarget({ ...selectedProdTarget, imageAlt: alt, seo: { ...selectedProdTarget.seo, imageAlt: alt } })}
                    productDescription={selectedProdTarget.detailedDesc}
                    onProductDescriptionChange={(desc) => setSelectedProdTarget({ ...selectedProdTarget, detailedDesc: desc })}
                    contextData={{
                      id: selectedProdTarget.id,
                      name: selectedProdTarget.name,
                      category: selectedProdTarget.category,
                      origin: selectedProdTarget.origin,
                      shortDesc: selectedProdTarget.shortDesc,
                    }}
                    onChange={(u) => setSelectedProdTarget({ ...selectedProdTarget, seo: u })}
                  />
                </div>
              )}
            </div>
          )}

          {/* 6. PRODUCTS & BLOG SEO -> PRODUCT CATEGORY SEO */}
          {activeSub === 'product-category-seo' && (
            <div className="grid gap-5 xl:grid-cols-[270px_minmax(0,1fr)] items-start">
              <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-1.5 text-xs">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Product Categories ({entities.categories.length})
                </div>
                {entities.categories.map((c) => {
                  const active = selectedCatTarget?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCatTarget({ id: c.id, name: c.name, slug: c.slug, imageAlt: c.imageAlt || '', seo: JSON.parse(JSON.stringify(c.seo || {})) })}
                      className={`w-full text-left rounded-xl px-3 py-2.5 flex items-center justify-between ${active ? 'bg-[#0B3765] text-white' : 'hover:bg-slate-50 text-slate-800'}`}
                    >
                      <div>
                        <div className="font-bold">{c.name}</div>
                        <div className={`text-[10px] font-mono ${active ? 'text-sky-200' : 'text-slate-400'}`}>/products/{c.slug}</div>
                      </div>
                      <span className="text-[10px] font-bold">{c.score}%</span>
                    </button>
                  );
                })}
              </div>

              {selectedCatTarget && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <div>
                      <h2 className="text-base font-bold text-[#123D64]">Category SEO: {selectedCatTarget.name}</h2>
                      <p className="text-xs text-slate-500">Category ID: <code className="font-mono">{selectedCatTarget.id}</code> • Synced with Products Management → Categories</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/products" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        Open Categories Manager
                      </Link>
                      <button
                        type="button"
                        disabled={savingEntity}
                        onClick={() => saveSyncedEntitySeo('category', selectedCatTarget.id, selectedCatTarget.seo, selectedCatTarget.imageAlt, false)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800"
                      >
                        <Save className="h-3.5 w-3.5" /> Save SEO Draft
                      </button>
                      <button
                        type="button"
                        disabled={savingEntity}
                        onClick={() => saveSyncedEntitySeo('category', selectedCatTarget.id, selectedCatTarget.seo, selectedCatTarget.imageAlt, true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Globe className="h-3.5 w-3.5" /> Save &amp; Publish Live
                      </button>
                    </div>
                  </div>
                  <SeoPanel
                    mode="category"
                    seo={selectedCatTarget.seo}
                    imageAlt={selectedCatTarget.imageAlt}
                    onImageAltChange={(alt) => setSelectedCatTarget({ ...selectedCatTarget, imageAlt: alt, seo: { ...selectedCatTarget.seo, imageAlt: alt } })}
                    contextData={{ id: selectedCatTarget.id, name: selectedCatTarget.name }}
                    onChange={(u) => setSelectedCatTarget({ ...selectedCatTarget, seo: u })}
                  />
                </div>
              )}
            </div>
          )}

          {/* 7. PRODUCTS & BLOG SEO -> E-COMMERCE SEO */}
          {activeSub === 'ecommerce-seo' && audit && (
            <div className="space-y-4 text-xs">
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-slate-500">Product Categories</div>
                  <div className="mt-1 text-2xl font-bold text-[#123D64]">{audit.ecommerceSeo?.totalCategories ?? entities.categories.length}</div>
                  <div className="text-[11px] text-amber-700 mt-0.5">{audit.ecommerceSeo?.categoriesMissingSeo ?? 0} missing meta</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-slate-500">Individual Products</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">{audit.ecommerceSeo?.totalProducts ?? entities.products.length}</div>
                  <div className="text-[11px] text-amber-700 mt-0.5">{audit.ecommerceSeo?.productsMissingSeo ?? 0} missing meta</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-slate-500">SEO URL Structure</div>
                  <div className="mt-1 font-mono font-bold text-emerald-700">/products/:cat/:slug</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-slate-500">Product Rich Schema</div>
                  <div className="mt-1 font-bold text-sky-700">{globalSeo.productSchemaEnabled !== false ? 'Enabled (JSON-LD)' : 'Disabled'}</div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#123D64]">B2B Catalogue &amp; E-commerce Structured Data Controls</h2>
                <label className="flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={globalSeo.productSchemaEnabled !== false}
                    onChange={(e) => { setGlobalSeo({ ...globalSeo, productSchemaEnabled: e.target.checked }); setHasUnsavedLocal(true); }}
                  />
                  Enable Product JSON-LD (Brand, Country of Origin, HS Code &amp; Clean Canonical URL) across all product pages
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={globalSeo.breadcrumbSchemaEnabled !== false}
                    onChange={(e) => { setGlobalSeo({ ...globalSeo, breadcrumbSchemaEnabled: e.target.checked }); setHasUnsavedLocal(true); }}
                  />
                  Enable CollectionPage &amp; BreadcrumbList Schema on Category URLs
                </label>
                <div className="flex gap-2 pt-2">
                  <button type="button" onClick={() => openSubheading('product-category-seo')} className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 font-semibold text-sky-800">
                    Manage Category SEO →
                  </button>
                  <button type="button" onClick={() => openSubheading('product-seo')} className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 font-semibold text-sky-800">
                    Manage Individual Product SEO →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 8. PRODUCTS & BLOG SEO -> BLOG SEO */}
          {activeSub === 'blog-seo' && (
            <div className="grid gap-5 xl:grid-cols-[290px_minmax(0,1fr)] items-start">
              <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPageSlug('blog');
                    const m = entities.pages.find((p) => p.slug === 'blog');
                    if (m) setPageSeoDraft(JSON.parse(JSON.stringify(m.draftSeo || {})));
                    openSubheading('page-seo');
                  }}
                  className="w-full rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-left font-bold text-sky-800 hover:bg-sky-100"
                >
                  Edit Blog Main Page SEO (/blog.html) →
                </button>
                <div className="px-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Blog Articles ({entities.blogs.length})
                </div>
                <div className="space-y-1 max-h-[65vh] overflow-y-auto">
                  {entities.blogs.map((b) => {
                    const active = selectedBlogTarget?.id === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBlogTarget({ id: b.id, title: b.title, category: b.category, imageAlt: b.imageAlt || '', seo: JSON.parse(JSON.stringify(b.seo || {})) })}
                        className={`w-full text-left rounded-xl px-3 py-2 flex items-center justify-between ${active ? 'bg-[#0B3765] text-white' : 'hover:bg-slate-50 text-slate-800'}`}
                      >
                        <div className="truncate pr-2">
                          <div className="font-semibold truncate">{b.title}</div>
                          <div className={`text-[10px] ${active ? 'text-sky-200' : 'text-slate-400'}`}>{b.wordCount} words</div>
                        </div>
                        <span className="text-[10px] font-bold">{b.score}%</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedBlogTarget && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <div>
                      <h2 className="text-base font-bold text-[#123D64]">Blog SEO: {selectedBlogTarget.title}</h2>
                      <p className="text-xs text-slate-500">Blog ID: <code className="font-mono">{selectedBlogTarget.id}</code> • Synced with Blog Management</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/blog" className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        Open Blog Manager
                      </Link>
                      <button
                        type="button"
                        disabled={savingEntity}
                        onClick={() => saveSyncedEntitySeo('blog', selectedBlogTarget.id, selectedBlogTarget.seo, selectedBlogTarget.imageAlt, false)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800"
                      >
                        <Save className="h-3.5 w-3.5" /> Save SEO Draft
                      </button>
                      <button
                        type="button"
                        disabled={savingEntity}
                        onClick={() => saveSyncedEntitySeo('blog', selectedBlogTarget.id, selectedBlogTarget.seo, selectedBlogTarget.imageAlt, true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Globe className="h-3.5 w-3.5" /> Save &amp; Publish Live
                      </button>
                    </div>
                  </div>
                  <SeoPanel
                    mode="blog"
                    seo={selectedBlogTarget.seo}
                    imageAlt={selectedBlogTarget.imageAlt}
                    onImageAltChange={(alt) => setSelectedBlogTarget({ ...selectedBlogTarget, imageAlt: alt, seo: { ...selectedBlogTarget.seo, imageAlt: alt } })}
                    contextData={{ id: selectedBlogTarget.id, title: selectedBlogTarget.title, category: selectedBlogTarget.category }}
                    onChange={(u) => setSelectedBlogTarget({ ...selectedBlogTarget, seo: u })}
                  />
                </div>
              )}
            </div>
          )}

          {/* 9. PRODUCTS & BLOG SEO -> IMAGE SEO */}
          {activeSub === 'image-seo' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div>
                  <h2 className="text-sm font-bold text-[#123D64]">Image SEO — Missing ALT Text &amp; Attributes</h2>
                  <p className="text-slate-500">Directly updates ALT text &amp; Image Title on Page Sections, Categories, Products, Blogs, and Media Library.</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setImgFilter('missing')}
                    className={`rounded-xl px-3 py-1.5 font-semibold ${imgFilter === 'missing' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-700'}`}
                  >
                    Missing ALT ({entities.images.filter((i) => !String(i.alt || '').trim()).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgFilter('all')}
                    className={`rounded-xl px-3 py-1.5 font-semibold ${imgFilter === 'all' ? 'bg-[#0B3765] text-white' : 'bg-slate-100 text-slate-700'}`}
                  >
                    All Images ({entities.images.length})
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                {visibleImages.length === 0 ? (
                  <div className="p-8 text-center font-semibold text-emerald-700">All website images have ALT text configured!</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5">Image &amp; Source</th>
                          <th className="px-4 py-2.5">Image ALT Text</th>
                          <th className="px-4 py-2.5">Image Title</th>
                          <th className="px-4 py-2.5 text-right">Save</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {visibleImages.slice(0, 60).map((im) => {
                          const val = imgEdits[im.key] ?? { alt: im.alt || '', title: im.title || '' };
                          return (
                            <tr key={im.key}>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-3">
                                  <img src={resolveAssetUrl(im.url)} alt="" className="h-10 w-14 rounded-lg object-cover border shrink-0" />
                                  <div>
                                    <div className="font-bold text-slate-900">{im.sourceLabel}</div>
                                    <div className="text-[10px] font-mono text-slate-400 truncate max-w-xs">{im.url}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="text"
                                  value={val.alt}
                                  onChange={(e) => setImgEdits({ ...imgEdits, [im.key]: { ...val, alt: e.target.value } })}
                                  placeholder="Enter SEO ALT text..."
                                  className="w-full min-w-[200px] rounded-lg border border-slate-200 px-2.5 py-1.5"
                                />
                              </td>
                              <td className="px-4 py-2.5">
                                <input
                                  type="text"
                                  value={val.title}
                                  onChange={(e) => setImgEdits({ ...imgEdits, [im.key]: { ...val, title: e.target.value } })}
                                  className="w-full min-w-[150px] rounded-lg border border-slate-200 px-2.5 py-1.5"
                                />
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  disabled={savingImgKey === im.key}
                                  onClick={async () => {
                                    setSavingImgKey(im.key);
                                    try {
                                      await apiRequest('/api/seo/images', {
                                        method: 'PUT',
                                        json: { sourceType: im.sourceType, entityId: im.entityId, sectionId: im.sectionId, imageIndex: im.imageIndex, alt: val.alt, title: val.title, publishNow: true },
                                      });
                                      await Promise.all([loadEntities(), runAudit()]);
                                      showToast('Image ALT synced live!');
                                    } finally { setSavingImgKey(null); }
                                  }}
                                  className="rounded-xl bg-[#078BC7] px-3 py-1.5 font-semibold text-white hover:bg-[#0B3765]"
                                >
                                  {savingImgKey === im.key ? '...' : 'Save'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 10. INTERNATIONAL & BUSINESS SEO -> INTERNATIONAL SEO */}
          {activeSub === 'international-seo' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-sky-200 bg-[#F4FAFF] p-4 text-xs text-slate-700 space-y-1.5">
                <div className="font-bold text-[#0B3765]">Primary Target Markets: Malaysia, Thailand, Vietnam, Indonesia &amp; Global Buyers</div>
                <p>
                  All public pages remain in English (<code className="font-mono">lang=&quot;en&quot;</code>) without creating duplicate country pages.
                  Hreflang tags emit clean self-referencing <code className="font-mono">en</code> and <code className="font-mono">x-default</code> links automatically unless genuine translated/regional alternate URLs are configured.
                </p>
              </div>
              {audit?.internationalAudit?.countryKeywordCoverage && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                  {Object.values(audit.internationalAudit.countryKeywordCoverage).map((cov: any) => (
                    <div key={cov.countryCode} className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#123D64]">{cov.countryName} ({cov.countryCode})</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${cov.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : cov.status === 'Pending' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-700'}`}>
                          {cov.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">Pages: {cov.pagesCovered}/{cov.totalPages} · Products: {cov.productsCovered}/{cov.totalProducts}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-[#123D64]">International Target Markets &amp; Hreflang Settings</h2>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 pt-1">
                    <input
                      type="checkbox"
                      checked={internationalSeo.hreflangEnabled !== false}
                      onChange={(e) => { setInternationalSeo({ ...internationalSeo, hreflangEnabled: e.target.checked }); setHasUnsavedLocal(true); }}
                    />
                    Emit clean self-referencing <code className="font-mono">hreflang=&quot;en&quot;</code> &amp; <code className="font-mono">x-default</code> tags
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInternationalSeo({
                      ...internationalSeo,
                      markets: [
                        ...(internationalSeo.markets || []),
                        {
                          countryCode: 'JP', countryName: 'Japan', languageCode: 'ja', hreflang: 'ja-jp', enabled: true,
                          landingPageSlug: 'products', canonicalUrl: 'https://vedantainternational.com/product.html',
                          metaTitle: 'Indian Spices & Pulses Exporter Japan | Vedanta International',
                          metaDescription: 'High-purity Indian spices and pulses exported to Japan.', keywords: 'Indian spices exporter Japan',
                        },
                      ],
                    });
                    setHasUnsavedLocal(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Country
                </button>
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                {(internationalSeo.markets || []).map((m: any, idx: number) => (
                  <div key={idx} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="font-bold text-slate-900">{m.countryName} ({m.countryCode}) — hreflang=&quot;{m.hreflang}&quot;</span>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={m.enabled !== false}
                            onChange={(e) => {
                              const next = [...internationalSeo.markets];
                              next[idx] = { ...next[idx], enabled: e.target.checked };
                              setInternationalSeo({ ...internationalSeo, markets: next });
                              setHasUnsavedLocal(true);
                            }}
                          /> Active
                        </label>
                        <button
                          type="button"
                          onClick={() => { setInternationalSeo({ ...internationalSeo, markets: internationalSeo.markets.filter((_: any, i: number) => i !== idx) }); setHasUnsavedLocal(true); }}
                          className="text-red-500 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={m.metaTitle}
                      onChange={(e) => { const n = [...internationalSeo.markets]; n[idx] = { ...n[idx], metaTitle: e.target.value }; setInternationalSeo({ ...internationalSeo, markets: n }); setHasUnsavedLocal(true); }}
                      placeholder="Localized SEO Title"
                      className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                    />
                    <textarea
                      rows={2}
                      value={m.metaDescription}
                      onChange={(e) => { const n = [...internationalSeo.markets]; n[idx] = { ...n[idx], metaDescription: e.target.value }; setInternationalSeo({ ...internationalSeo, markets: n }); setHasUnsavedLocal(true); }}
                      placeholder="Localized Meta Description"
                      className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                    />
                    <input
                      type="text"
                      value={m.keywords}
                      onChange={(e) => { const n = [...internationalSeo.markets]; n[idx] = { ...n[idx], keywords: e.target.value }; setInternationalSeo({ ...internationalSeo, markets: n }); setHasUnsavedLocal(true); }}
                      placeholder="Target Export Keywords"
                      className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 11. INTERNATIONAL & BUSINESS SEO -> LOCAL SEO */}
          {activeSub === 'local-seo' && (
            <div className="grid gap-5 xl:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#123D64]">Local Business NAP &amp; Export Office Schema</h2>
                <label className="flex items-center gap-2 font-semibold text-slate-700">
                  <input type="checkbox" checked={localSeo.schemaEnabled !== false} onChange={(e) => { setLocalSeo({ ...localSeo, schemaEnabled: e.target.checked }); setHasUnsavedLocal(true); }} />
                  Enable LocalBusiness JSON-LD Schema
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ['businessName', 'Business Name'], ['businessType', 'Business Type'],
                    ['phone', 'Business Phone'], ['email', 'Business Email'],
                    ['city', 'City / Hub'], ['state', 'State'],
                    ['postalCode', 'Postal Code'], ['country', 'Country Code'],
                    ['businessHours', 'Business Hours'], ['logo', 'Logo Path'],
                  ].map(([f, lbl]) => (
                    <div key={f}>
                      <label className="block font-semibold text-slate-600 mb-1">{lbl}</label>
                      <input type="text" value={localSeo[f] || ''} onChange={(e) => { setLocalSeo({ ...localSeo, [f]: e.target.value }); setHasUnsavedLocal(true); }} className="w-full rounded-xl border border-slate-200 px-3 py-1.5" />
                    </div>
                  ))}
                </div>
                <input type="text" placeholder="Address" value={localSeo.address || ''} onChange={(e) => { setLocalSeo({ ...localSeo, address: e.target.value }); setHasUnsavedLocal(true); }} className="w-full rounded-xl border border-slate-200 px-3 py-1.5" />
                <input type="text" placeholder="Geographic Targeting" value={localSeo.geographicTargeting || ''} onChange={(e) => { setLocalSeo({ ...localSeo, geographicTargeting: e.target.value }); setHasUnsavedLocal(true); }} className="w-full rounded-xl border border-slate-200 px-3 py-1.5" />
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#123D64]">LocalBusiness JSON-LD Preview</h3>
                <pre className="rounded-xl bg-slate-900 p-4 text-[11px] text-emerald-300 overflow-x-auto">
                  {JSON.stringify({ '@context': 'https://schema.org', '@type': 'LocalBusiness', name: localSeo.businessName, telephone: localSeo.phone, email: localSeo.email, openingHours: localSeo.businessHours, areaServed: localSeo.geographicTargeting, address: { '@type': 'PostalAddress', streetAddress: localSeo.address, addressLocality: localSeo.city, addressRegion: localSeo.state, postalCode: localSeo.postalCode, addressCountry: localSeo.country } }, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {/* 12. INTERNATIONAL & BUSINESS SEO -> OFF-PAGE SEO */}
          {activeSub === 'off-page-seo' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#123D64]">Off-Page SEO — Referring Backlinks Monitor</h2>
                <div className="grid gap-2.5 sm:grid-cols-4">
                  <input type="url" placeholder="Referring Page URL (https://...)" value={newBl.source_url} onChange={(e) => setNewBl({ ...newBl, source_url: e.target.value })} className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2" />
                  <input type="text" placeholder="Anchor Text" value={newBl.anchor_text} onChange={(e) => setNewBl({ ...newBl, anchor_text: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2" />
                  <div className="flex gap-2">
                    <select value={newBl.rel_type} onChange={(e) => setNewBl({ ...newBl, rel_type: e.target.value })} className="rounded-xl border border-slate-200 px-2 py-2">
                      <option value="dofollow">DoFollow</option>
                      <option value="nofollow">NoFollow</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiRequest('/api/seo/backlinks', { method: 'POST', json: newBl });
                          setNewBl({ ...newBl, source_url: '', anchor_text: '' });
                          await loadAll();
                          showToast('Backlink added.');
                        } catch (err: any) { setErrorMsg(err.message); }
                      }}
                      className="flex-1 rounded-xl bg-sky-600 px-3 py-2 font-semibold text-white"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr><th className="px-4 py-2.5">Domain &amp; URL</th><th className="px-4 py-2.5">Anchor</th><th className="px-4 py-2.5">Rel</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5 text-right">Actions</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {backlinks.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No backlinks tracked yet.</td></tr>
                    ) : backlinks.map((bl) => (
                      <tr key={bl.id}>
                        <td className="px-4 py-2.5 font-bold">{bl.referring_domain}</td>
                        <td className="px-4 py-2.5">{bl.anchor_text || '—'}</td>
                        <td className="px-4 py-2.5 uppercase font-semibold">{bl.rel_type}</td>
                        <td className="px-4 py-2.5">{bl.status} {bl.http_status ? `(${bl.http_status})` : ''}</td>
                        <td className="px-4 py-2.5 text-right space-x-1">
                          <button type="button" disabled={checkingBlId === bl.id} onClick={async () => { setCheckingBlId(bl.id); try { await apiRequest(`/api/seo/backlinks/${bl.id}/check`, { method: 'POST' }); await loadAll(); } finally { setCheckingBlId(null); } }} className="rounded-lg border px-2.5 py-1 font-semibold">
                            {checkingBlId === bl.id ? '...' : 'Verify Live'}
                          </button>
                          <button type="button" onClick={async () => { await apiRequest(`/api/seo/backlinks/${bl.id}`, { method: 'DELETE' }); await loadAll(); }} className="text-red-500 p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 13. ADVANCED SEO -> SCHEMA SEO */}
          {activeSub === 'schema-seo' && (
            <div className="grid gap-5 xl:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#123D64]">Schema Markup Controls (JSON-LD)</h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[['name', 'Organization Name'], ['url', 'Organization URL'], ['logo', 'Logo URL'], ['email', 'Organization Email']].map(([f, lbl]) => (
                    <div key={f}>
                      <label className="block font-semibold text-slate-600 mb-1">{lbl}</label>
                      <input
                        type="text"
                        value={globalSeo.organizationSchema?.[f] || ''}
                        onChange={(e) => { setGlobalSeo({ ...globalSeo, organizationSchema: { ...(globalSeo.organizationSchema || {}), [f]: e.target.value } }); setHasUnsavedLocal(true); }}
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                      />
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  {[
                    ['organizationSchema', 'Organization Schema', true],
                    ['websiteSchema', 'WebSite Schema (SearchAction)', true],
                    ['localBusinessSchemaEnabled', 'LocalBusiness Schema', false],
                    ['contactSchemaEnabled', 'ContactPage / ContactPoint Schema', false],
                    ['productSchemaEnabled', 'Product & CollectionPage Schema', false],
                    ['articleSchemaEnabled', 'Article / BlogPosting Schema', false],
                    ['breadcrumbSchemaEnabled', 'BreadcrumbList Schema', false],
                  ].map(([k, lbl, isObj]) => (
                    <label key={String(k)} className="flex items-center gap-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={isObj ? globalSeo[k as string]?.enabled !== false : globalSeo[k as string] !== false}
                        onChange={(e) => { setGlobalSeo({ ...globalSeo, [k as string]: isObj ? { ...(globalSeo[k as string] || {}), enabled: e.target.checked } : e.target.checked }); setHasUnsavedLocal(true); }}
                      />
                      {lbl}
                    </label>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
                <h3 className="text-sm font-bold text-[#123D64]">Structured Data Live Validator</h3>
                {audit?.schemaValidations?.map((sv: any, i: number) => (
                  <div key={i} className={`rounded-xl border p-3 ${sv.valid ? 'border-emerald-200 bg-emerald-50/50' : 'border-red-200 bg-red-50'}`}>
                    <div className="flex items-center justify-between font-bold">
                      <span>{sv.type} Schema</span>
                      <span className={sv.valid ? 'text-emerald-700' : 'text-red-700'}>{sv.valid ? 'VALID' : 'ERRORS'}</span>
                    </div>
                    {sv.errors?.length > 0 && <div className="text-red-700 mt-1">{sv.errors.join('; ')}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 14. ADVANCED SEO -> MOBILE SEO */}
          {activeSub === 'mobile-seo' && audit && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#123D64]">Mobile Readiness Audit</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {audit.mobileChecks.map((m: any) => (
                    <div key={m.page} className="rounded-xl border border-slate-200 p-3 space-y-1">
                      <div className="font-bold text-slate-900">{m.page}</div>
                      <div>Viewport Meta: <strong className={m.hasViewport ? 'text-emerald-700' : 'text-red-600'}>{m.hasViewport ? 'Present' : 'Missing'}</strong></div>
                      <div>Mobile Drawer: <strong className={m.hasResponsiveNav ? 'text-emerald-700' : 'text-amber-700'}>{m.hasResponsiveNav ? 'Present' : 'Missing'}</strong></div>
                      <div>HTML Lang: <strong className={m.langDeclared ? 'text-emerald-700' : 'text-amber-700'}>{m.langDeclared ? 'Declared' : 'Missing'}</strong></div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#123D64]">Google PageSpeed Mobile Check</h3>
                <div className="flex flex-wrap gap-2">
                  <input type="url" value={psUrl} onChange={(e) => setPsUrl(e.target.value)} className="flex-1 min-w-[220px] rounded-xl border border-slate-200 px-3 py-2 font-mono" />
                  <button
                    type="button"
                    disabled={psLoading}
                    onClick={async () => {
                      setPsLoading(true); setPsError('');
                      try { setPsResult(await apiRequest('/api/seo/google/pagespeed', { method: 'POST', json: { url: psUrl, strategy: 'mobile' } })); }
                      catch (err: any) { setPsError(err.message); }
                      finally { setPsLoading(false); }
                    }}
                    className="rounded-xl bg-[#078BC7] px-4 py-2 font-semibold text-white"
                  >
                    {psLoading ? 'Running...' : 'Run Mobile PageSpeed'}
                  </button>
                </div>
                {psError && <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-800">{psError}</div>}
                {psResult && (
                  <div className="grid gap-3 sm:grid-cols-4 pt-2">
                    <div className="rounded-xl bg-slate-50 p-3 border"><div>Performance</div><div className="text-lg font-bold">{psResult.scores.performance}/100</div></div>
                    <div className="rounded-xl bg-slate-50 p-3 border"><div>SEO</div><div className="text-lg font-bold">{psResult.scores.seo}/100</div></div>
                    <div className="rounded-xl bg-slate-50 p-3 border"><div>LCP / FCP</div><div className="font-bold">{psResult.vitals.lcp} / {psResult.vitals.fcp}</div></div>
                    <div className="rounded-xl bg-slate-50 p-3 border"><div>CLS / TBT</div><div className="font-bold">{psResult.vitals.cls} / {psResult.vitals.tbt}</div></div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 15. ADVANCED SEO -> AI SEO (AEO/GEO) */}
          {activeSub === 'ai-seo' && (
            <div className="grid gap-5 xl:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#123D64]">AI SEO (AEO / GEO) &amp; Crawler Policies</h2>
                  <a href="/llms.txt" target="_blank" rel="noreferrer" className="text-sky-600 font-semibold hover:underline inline-flex items-center gap-1">
                    View Live /llms.txt <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <label className="block font-semibold text-slate-700">Entity Summary for AI Search Engines</label>
                <textarea
                  rows={3}
                  value={globalSeo.aiSeo?.entitySummary || ''}
                  onChange={(e) => { setGlobalSeo({ ...globalSeo, aiSeo: { ...(globalSeo.aiSeo || {}), entitySummary: e.target.value } }); setHasUnsavedLocal(true); }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
                <label className="flex items-center gap-2 font-bold text-slate-800 pt-2 border-t border-slate-100">
                  <input
                    type="checkbox"
                    checked={Boolean(globalSeo.aiSeo?.applyCrawlerRulesToRobots)}
                    onChange={(e) => { setGlobalSeo({ ...globalSeo, aiSeo: { ...(globalSeo.aiSeo || {}), applyCrawlerRulesToRobots: e.target.checked } }); setHasUnsavedLocal(true); }}
                  />
                  Apply AI Crawler Rules to Published /robots.txt
                </label>
                {[
                  ['allowGptBot', 'Allow GPTBot (OpenAI)'],
                  ['allowOaiSearchBot', 'Allow OAI-SearchBot (ChatGPT Search)'],
                  ['allowClaudeBot', 'Allow ClaudeBot (Anthropic)'],
                  ['allowPerplexityBot', 'Allow PerplexityBot'],
                  ['allowGoogleExtended', 'Allow Google-Extended (Gemini)'],
                ].map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-2 text-slate-700 pl-4">
                    <input
                      type="checkbox"
                      checked={globalSeo.aiSeo?.[k] !== false}
                      onChange={(e) => { setGlobalSeo({ ...globalSeo, aiSeo: { ...(globalSeo.aiSeo || {}), [k]: e.target.checked } }); setHasUnsavedLocal(true); }}
                    />
                    {lbl}
                  </label>
                ))}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#123D64]">llms.txt Content (/llms.txt)</h3>
                <textarea
                  rows={12}
                  value={globalSeo.aiSeo?.llmsTxt || ''}
                  onChange={(e) => { setGlobalSeo({ ...globalSeo, aiSeo: { ...(globalSeo.aiSeo || {}), llmsTxt: e.target.value } }); setHasUnsavedLocal(true); }}
                  className="w-full rounded-xl border border-slate-200 p-3 font-mono text-[11px]"
                />
              </div>
            </div>
          )}

          {/* 16. TECHNICAL SEO -> TECHNICAL SEO */}
          {activeSub === 'technical-seo' && audit && (
            <div className="grid gap-5 sm:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
                <h2 className="text-sm font-bold text-[#123D64]">HTTPS, Base URL &amp; Broken Link Audit</h2>
                <div className={`rounded-xl border p-3 ${audit.summary.httpsConfigured ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                  HTTPS Status: <strong>{audit.summary.httpsConfigured ? 'Configured (HTTPS)' : 'Non-HTTPS Warning'}</strong>
                </div>
                <div>Canonical Origin: <code className="font-mono">{audit.summary.configuredUrl}</code></div>
                <div>Broken internal links/assets: <strong>{audit.brokenLinks.length}</strong></div>
                <div>Unresolved 404 Hits: <strong>{audit.summary.unresolved404Count}</strong></div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
                <h3 className="text-sm font-bold text-[#123D64]">Page Weight &amp; Speed Overview</h3>
                {audit.speedChecks.map((s: any) => (
                  <div key={s.page} className="flex justify-between border-b border-slate-100 pb-1">
                    <span>{s.page}</span>
                    <span className="font-mono font-bold">{s.estimatedPageWeightKB} KB</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 17. TECHNICAL SEO -> XML SITEMAP */}
          {activeSub === 'xml-sitemap' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#123D64]">XML Sitemap Management (/sitemap.xml)</h2>
                <div className="flex gap-2">
                  <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="rounded-xl border px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1">
                    <ExternalLink className="h-3.5 w-3.5" /> Live /sitemap.xml
                  </a>
                  <a href="/api/seo/sitemap.xml?mode=draft" className="rounded-xl bg-sky-600 px-3 py-1.5 font-semibold text-white inline-flex items-center gap-1">
                    <Download className="h-3.5 w-3.5" /> Download XML
                  </a>
                </div>
              </div>
              <div className="flex flex-wrap gap-4 border-y border-slate-100 py-3 font-semibold text-slate-700">
                {[
                  ['includePages', 'Include Website Pages'],
                  ['includeCategories', 'Include Categories'],
                  ['includeProducts', 'Include Products'],
                  ['includeBlogs', 'Include Blogs'],
                ].map(([k, lbl]) => (
                  <label key={k} className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={globalSeo.sitemapSettings?.[k] !== false}
                      onChange={(e) => { setGlobalSeo({ ...globalSeo, sitemapSettings: { ...(globalSeo.sitemapSettings || {}), [k]: e.target.checked } }); setHasUnsavedLocal(true); }}
                    />
                    {lbl}
                  </label>
                ))}
              </div>
              <textarea readOnly rows={14} value={sitemapPreview} className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px]" />
            </div>
          )}

          {/* 18. TECHNICAL SEO -> ROBOTS.TXT */}
          {activeSub === 'robots-txt' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#123D64]">Robots.txt Management (/robots.txt)</h2>
                <div className="flex gap-2">
                  <a href="/robots.txt" target="_blank" rel="noreferrer" className="rounded-xl border px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1">
                    <ExternalLink className="h-3.5 w-3.5" /> Live /robots.txt
                  </a>
                  <a href="/api/seo/robots.txt" className="rounded-xl bg-sky-600 px-3 py-1.5 font-semibold text-white inline-flex items-center gap-1">
                    <Download className="h-3.5 w-3.5" /> Download
                  </a>
                </div>
              </div>
              <textarea
                rows={13}
                value={globalSeo.robotsTxt || ''}
                onChange={(e) => { setGlobalSeo({ ...globalSeo, robotsTxt: e.target.value }); setHasUnsavedLocal(true); }}
                className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs"
              />
            </div>
          )}

          {/* 19. TECHNICAL SEO -> REDIRECT MANAGEMENT */}
          {activeSub === 'redirect-management' && (
            <div className="grid gap-5 xl:grid-cols-2 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#123D64]">301 Redirect Manager</h2>
                  <button
                    type="button"
                    onClick={() => { setRedirects([...redirects, { id: `red_${Date.now()}`, fromPath: '/old-path', toPath: '/index.html', statusCode: 301, enabled: true }]); setHasUnsavedLocal(true); }}
                    className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Redirect
                  </button>
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {redirects.map((r, idx) => (
                    <div key={r.id || idx} className="grid grid-cols-12 gap-2 items-center rounded-xl border bg-slate-50 p-2">
                      <input type="text" value={r.fromPath} onChange={(e) => { const n = [...redirects]; n[idx].fromPath = e.target.value; setRedirects(n); setHasUnsavedLocal(true); }} className="col-span-5 rounded-lg border bg-white px-2 py-1 font-mono" />
                      <input type="text" value={r.toPath} onChange={(e) => { const n = [...redirects]; n[idx].toPath = e.target.value; setRedirects(n); setHasUnsavedLocal(true); }} className="col-span-5 rounded-lg border bg-white px-2 py-1 font-mono" />
                      <button type="button" onClick={() => { setRedirects(redirects.filter((_, i) => i !== idx)); setHasUnsavedLocal(true); }} className="col-span-2 flex justify-center text-red-500"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#123D64]">404 Error Monitor ({logs404.length})</h3>
                {logs404.length === 0 ? (
                  <p className="text-slate-500">No 404 hits captured yet.</p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {logs404.map((l) => (
                      <div key={l.id} className="flex items-center justify-between gap-2 rounded-xl border p-2.5">
                        <div>
                          <div className="font-mono font-bold text-slate-900">{l.path}</div>
                          <div className="text-[11px] text-slate-500">Hits: {l.hit_count} • {l.resolved ? 'Redirected' : 'Unresolved'}</div>
                        </div>
                        <div className="flex gap-1.5">
                          {!l.resolved && (
                            <button
                              type="button"
                              onClick={async () => {
                                const dest = window.prompt(`Redirect "${l.path}" to:`, '/index.html');
                                if (!dest) return;
                                await apiRequest(`/api/seo/404-logs/${l.id}/redirect`, { method: 'POST', json: { toPath: dest } });
                                await loadAll();
                                showToast('301 redirect created.');
                              }}
                              className="rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 font-semibold text-sky-700"
                            >
                              + 301 Redirect
                            </button>
                          )}
                          <button type="button" onClick={async () => { await apiRequest(`/api/seo/404-logs/${l.id}`, { method: 'DELETE' }); await loadAll(); }} className="text-red-500 p-1"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 20. GOOGLE & ANALYTICS -> GOOGLE SEARCH CONSOLE */}
          {activeSub === 'google-search-console' && (
            <div className="space-y-5 text-xs">
              {renderVerificationSummaryBar()}
              <div className="grid gap-5 xl:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-[#123D64]">Google Search Console Verification</h2>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${verifyStatus?.google?.ownershipVerified ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : verifyStatus?.google?.htmlMetaConfigured ? 'bg-sky-50 text-[#0B3765] border border-sky-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}>
                      {verifyStatus?.google?.ownershipVerified
                        ? (verifyStatus.google.dnsTxtDetected ? 'Google Ownership Verified (DNS TXT)' : 'Google Ownership Verified (HTML Meta)')
                        : verifyStatus?.google?.htmlMetaConfigured
                        ? 'HTML Meta Tag Active — Record Ownership Status Below'
                        : 'Pending Verification'}
                    </span>
                  </div>
                  <p className="text-slate-600">{verifyStatus?.google?.ownershipNote}</p>

                  {/* Verification Method Selector */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                    <div className="font-semibold text-[#0B3765]">Verification Method</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {[
                        ['dns_txt', 'DNS TXT (Domain Property)', 'Verified via DNS TXT record — no HTML token required'],
                        ['html_meta', 'HTML Meta Tag (URL Prefix)', 'Injects <meta name="google-site-verification"> into pages'],
                      ].map(([val, title, sub]) => {
                        const active = (googleCfg.gscVerificationMethod || verifyStatus?.google?.method || (verifyStatus?.google?.dnsTxtDetected ? 'dns_txt' : 'none')) === val || (val === 'dns_txt' && googleCfg.gscVerificationMethod === 'both');
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => {
                              setGoogleCfg({ ...googleCfg, gscVerificationMethod: val });
                              setHasUnsavedLocal(true);
                            }}
                            className={`rounded-xl border p-2.5 text-left transition ${active ? 'border-[#078BC7] bg-white shadow-sm' : 'border-slate-200 bg-white/60 hover:bg-white'}`}
                          >
                            <div className="font-bold text-slate-900">{title}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Option 1: Domain Property (DNS TXT Verification) */}
                  <div className="rounded-xl border border-sky-200 bg-[#F4FAFF] p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0B3765]">1. Domain Property (DNS TXT Verification)</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${verifyStatus?.google?.dnsTxtDetected ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                        {verifyStatus?.google?.dnsTxtDetected ? 'DNS TXT Record Detected' : 'No DNS TXT Found'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Domain checked: <code className="font-mono font-semibold">{verifyStatus?.google?.dnsDomain || 'vedantainternational.com'}</code>
                    </div>
                    {verifyStatus?.google?.dnsTxtRecord && (
                      <div className="rounded-lg bg-white border border-sky-200 px-2.5 py-1.5 font-mono text-[11px] text-slate-800 break-all">
                        {verifyStatus.google.dnsTxtRecord}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={verifyLoading}
                        onClick={() => handleRecordVerificationStatus({
                          gscVerificationMethod: googleCfg.gscVerificationCode ? 'both' : 'dns_txt',
                          gscOwnershipVerified: true,
                          gscDomainProperty: verifyStatus?.google?.dnsDomain || 'vedantainternational.com',
                        }, 'Google Domain Property (DNS TXT) verification recorded!')}
                        className="rounded-xl bg-[#0B3765] px-3.5 py-2 font-semibold text-white hover:bg-[#082a4f]"
                      >
                        Verify Live DNS TXT &amp; Record Ownership
                      </button>
                      <button
                        type="button"
                        disabled={verifyLoading}
                        onClick={() => handleRecordVerificationStatus({ sitemapSubmitted: !verifyStatus?.sitemap?.submitted }, !verifyStatus?.sitemap?.submitted ? 'Sitemap marked as submitted!' : 'Sitemap submission flag cleared.')}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {verifyStatus?.sitemap?.submitted ? 'Sitemap Submitted ✓' : 'Mark Sitemap Submitted'}
                      </button>
                    </div>
                  </div>

                  {/* Option 2: Optional HTML Meta Tag (URL Prefix Property) */}
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">2. Optional HTML Meta Tag (URL Prefix Property)</span>
                      <span className="text-[11px] text-slate-500">
                        HTML Meta Tag Live: <strong>{verifyStatus?.google?.htmlMetaLive ? 'Yes' : (verifyStatus?.google?.dnsTxtDetected ? 'Optional (DNS TXT active)' : 'No')}</strong>
                      </span>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Google Verification Token (<code className="font-mono">google-site-verification</code>)</label>
                      <input
                        type="text"
                        placeholder={verifyStatus?.google?.dnsTxtDetected ? 'Optional — not needed while DNS TXT Domain Property is verified' : 'Paste token value from content="..." (16–128 chars)'}
                        value={googleCfg.gscVerificationCode || ''}
                        onChange={(e) => {
                          setGoogleCfg({ ...googleCfg, gscVerificationCode: e.target.value });
                          setVerifyTokenErr((p) => ({ ...p, google: undefined }));
                          setHasUnsavedLocal(true);
                        }}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                      />
                      {verifyTokenErr.google && (
                        <div className="mt-1.5 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-red-700 font-medium">{verifyTokenErr.google}</div>
                      )}
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Search Console Property URL</label>
                      <input
                        type="text"
                        placeholder="https://vedantainternational.com/"
                        value={googleCfg.gscPropertyUrl ?? 'https://vedantainternational.com/'}
                        onChange={(e) => { setGoogleCfg({ ...googleCfg, gscPropertyUrl: e.target.value }); setHasUnsavedLocal(true); }}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={verifySavingProvider === 'google'}
                        onClick={() => handleSaveVerificationToken('google')}
                        className="rounded-xl bg-[#078BC7] px-3.5 py-2 font-semibold text-white hover:bg-[#0677aa]"
                      >
                        {verifySavingProvider === 'google' ? 'Saving...' : 'Validate & Publish HTML Token'}
                      </button>
                      {verifyStatus?.google?.htmlMetaConfigured && (
                        <button
                          type="button"
                          disabled={verifySavingProvider === 'google'}
                          onClick={() => handleClearVerificationToken('google')}
                          className="rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Clear HTML Token
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={verifyLoading}
                        onClick={loadVerifyStatus}
                        className="rounded-xl border border-slate-200 px-3 py-2 font-semibold text-[#0B3765] hover:bg-slate-50"
                      >
                        {verifyLoading ? 'Checking...' : 'Refresh Live Checks'}
                      </button>
                    </div>
                  </div>

                  {verifyStatus && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1 text-[11px]">
                      <div className="font-semibold text-[#0B3765]">Sitemap &amp; Robots Status</div>
                      <div>Sitemap URL: <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="text-[#078BC7] underline font-mono">{verifyStatus.sitemap?.url}</a> ({verifyStatus.liveCheck?.sitemapUrlCount || verifyStatus.sitemap?.localUrlCount} URLs · Valid XML: {verifyStatus.sitemap?.validXml ? 'Yes' : 'No'} · Submitted: {verifyStatus.sitemap?.submitted ? 'Yes' : 'Not marked'})</div>
                      <div>Robots.txt: <a href="/robots.txt" target="_blank" rel="noreferrer" className="text-[#078BC7] underline font-mono">{verifyStatus.robots?.url}</a> (HTTP {verifyStatus.liveCheck?.robotsStatus || 200} · Sitemap Included: {verifyStatus.robots?.hasSitemapDirective ? 'Yes' : 'No'})</div>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-sky-200 bg-[#F4FAFF] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0B3765]">Step-by-Step Guide: Verify with Google Search Console</h3>
                  <div className="space-y-2.5 text-slate-700 leading-relaxed">
                    <div className="font-bold text-[#123D64]">Method A — Domain Property via DNS TXT (Recommended)</div>
                    <ol className="list-decimal pl-5 space-y-1.5">
                      <li>Open <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className="text-[#078BC7] underline font-semibold">Google Search Console</a>, select <strong>Domain</strong> property, and enter <code className="font-mono bg-white px-1 rounded border">vedantainternational.com</code>.</li>
                      <li>Add the <code className="font-mono">google-site-verification=...</code> TXT record at your DNS/hosting provider (Hostinger DNS Zone) and click <strong>Verify</strong> in Google Search Console.</li>
                      <li>Click <strong>Verify Live DNS TXT &amp; Record Ownership</strong> here — no HTML meta tag token is needed.</li>
                      <li>Under <strong>Sitemaps</strong> in Google Search Console, submit <code className="font-mono bg-white px-1 rounded border">https://vedantainternational.com/sitemap.xml</code> and click <strong>Mark Sitemap Submitted</strong>.</li>
                    </ol>
                    <div className="font-bold text-[#123D64] pt-2">Method B — URL Prefix Property via HTML Meta Tag</div>
                    <ol className="list-decimal pl-5 space-y-1.5">
                      <li>Select <strong>URL prefix</strong> in Search Console and choose <strong>HTML tag</strong>.</li>
                      <li>Copy only the token inside <code className="font-mono">content=&quot;...&quot;</code>, paste into Option 2 above, click <strong>Validate &amp; Publish HTML Token</strong>, then click <strong>Verify</strong> in Google Search Console.</li>
                    </ol>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#123D64]">Live Search Console Performance Data</h3>
                <p className="text-slate-500">Requires a real Google OAuth2 Access Token (scope: webmasters.readonly). Never displays fabricated search metrics.</p>
                <input
                  type="password"
                  placeholder="Paste Google OAuth2 Access Token..."
                  value={googleCfg.gscAccessToken || ''}
                  onChange={(e) => { setGoogleCfg({ ...googleCfg, gscAccessToken: e.target.value }); setHasUnsavedLocal(true); }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
                <button
                  type="button"
                  disabled={gscLoading}
                  onClick={async () => {
                    setGscLoading(true); setGscError('');
                    try { setGscResult(await apiRequest('/api/seo/google/search-console/query', { method: 'POST', json: { accessToken: googleCfg.gscAccessToken, siteUrl: googleCfg.gscPropertyUrl } })); }
                    catch (err: any) { setGscError(err.message); }
                    finally { setGscLoading(false); }
                  }}
                  className="rounded-xl bg-[#0B3765] px-4 py-2 font-semibold text-white"
                >
                  {gscLoading ? 'Fetching...' : 'Fetch Search Performance (Last 28 Days)'}
                </button>
                {gscError && <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-amber-800">{gscError}</div>}
                {gscResult && (
                  <div className="grid grid-cols-3 gap-2 pt-2">
                    <div className="rounded-xl bg-slate-50 p-2.5 border"><div>Clicks</div><div className="text-base font-bold">{gscResult.totals.clicks}</div></div>
                    <div className="rounded-xl bg-slate-50 p-2.5 border"><div>Impressions</div><div className="text-base font-bold">{gscResult.totals.impressions}</div></div>
                    <div className="rounded-xl bg-slate-50 p-2.5 border"><div>Avg Position</div><div className="text-base font-bold">{gscResult.totals.avgPosition}</div></div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 21. GOOGLE & ANALYTICS -> GOOGLE ANALYTICS */}
          {activeSub === 'google-analytics' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 max-w-2xl text-xs">
              <h2 className="text-sm font-bold text-[#123D64]">Google Analytics 4 (GA4)</h2>
              <p className="text-slate-500">Published Measurement IDs automatically inject the Google Analytics gtag script into all live website pages.</p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">GA4 Measurement ID</label>
                <input
                  type="text"
                  placeholder="G-XXXXXXXXXX"
                  value={googleCfg.ga4MeasurementId || ''}
                  onChange={(e) => { setGoogleCfg({ ...googleCfg, ga4MeasurementId: e.target.value }); setHasUnsavedLocal(true); }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">GA4 Property ID (Optional Reference)</label>
                <input
                  type="text"
                  placeholder="e.g. 123456789"
                  value={googleCfg.ga4PropertyId || ''}
                  onChange={(e) => { setGoogleCfg({ ...googleCfg, ga4PropertyId: e.target.value }); setHasUnsavedLocal(true); }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
            </div>
          )}

          {/* 22. GOOGLE & ANALYTICS -> GOOGLE TAG MANAGER */}
          {activeSub === 'google-tag-manager' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 max-w-2xl text-xs">
              <h2 className="text-sm font-bold text-[#123D64]">Google Tag Manager (GTM)</h2>
              <p className="text-slate-500">When published, your GTM Container script is automatically injected into every live public webpage &lt;head&gt;.</p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">GTM Container ID</label>
                <input
                  type="text"
                  placeholder="GTM-XXXXXXX"
                  value={googleCfg.gtmContainerId || ''}
                  onChange={(e) => { setGoogleCfg({ ...googleCfg, gtmContainerId: e.target.value }); setHasUnsavedLocal(true); }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                />
              </div>
            </div>
          )}

          {/* 23. GOOGLE & ANALYTICS -> BING WEBMASTER TOOLS */}
          {activeSub === 'bing-webmaster' && (
            <div className="space-y-5 text-xs">
              {renderVerificationSummaryBar()}
              <div className="grid gap-5 xl:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-[#123D64]">Bing Webmaster Tools Verification</h2>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${verifyStatus?.bing?.ownershipVerified ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : verifyStatus?.bing?.htmlMetaConfigured ? 'bg-sky-50 text-[#0B3765] border border-sky-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}>
                      {verifyStatus?.bing?.ownershipVerified
                        ? (verifyStatus.bing.verifiedViaGscImport ? 'Bing Ownership Verified (GSC Import)' : 'Bing Ownership Verified (HTML Meta)')
                        : verifyStatus?.bing?.htmlMetaConfigured
                        ? 'HTML Meta Tag Active — Click Verify in Bing'
                        : 'Pending Verification'}
                    </span>
                  </div>
                  <p className="text-slate-600">{verifyStatus?.bing?.ownershipNote}</p>

                  {/* Option 1: Google Search Console Import */}
                  <div className="rounded-xl border border-sky-200 bg-[#F4FAFF] p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0B3765]">1. Verified via Google Search Console Import</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${verifyStatus?.bing?.verifiedViaGscImport ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                        {verifyStatus?.bing?.verifiedViaGscImport ? 'Verified via GSC Import' : 'Not Recorded'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      When your site is imported from a verified Google Search Console property, Bing confirms ownership without needing an <code className="font-mono">msvalidate.01</code> HTML tag.
                    </p>
                    <button
                      type="button"
                      disabled={verifyLoading}
                      onClick={() => handleRecordVerificationStatus({
                        bingVerificationMethod: googleCfg.bingVerificationCode ? 'both' : 'gsc_import',
                        bingOwnershipVerified: true,
                      }, 'Bing Webmaster verification via Google Search Console Import recorded!')}
                      className="rounded-xl bg-[#0B3765] px-3.5 py-2 font-semibold text-white hover:bg-[#082a4f]"
                    >
                      Record Bing Verified (GSC Import)
                    </button>
                  </div>

                  {/* Option 2: Optional HTML Meta Tag */}
                  <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">2. Optional HTML Meta Tag (<code className="font-mono">msvalidate.01</code>)</span>
                      <span className="text-[11px] text-slate-500">
                        Bing Meta Tag Live: <strong>{verifyStatus?.bing?.htmlMetaLive ? 'Yes' : (verifyStatus?.bing?.verifiedViaGscImport ? 'Optional (GSC Import active)' : 'No')}</strong>
                      </span>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Bing Verification Code (<code className="font-mono">msvalidate.01</code>)</label>
                      <input
                        type="text"
                        placeholder={verifyStatus?.bing?.verifiedViaGscImport ? 'Optional — not required while verified via GSC Import' : 'Paste 16–64 hex code from content="..."'}
                        value={googleCfg.bingVerificationCode || ''}
                        onChange={(e) => {
                          setGoogleCfg({ ...googleCfg, bingVerificationCode: e.target.value });
                          setVerifyTokenErr((p) => ({ ...p, bing: undefined }));
                          setHasUnsavedLocal(true);
                        }}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                      />
                      {verifyTokenErr.bing && (
                        <div className="mt-1.5 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5 text-red-700 font-medium">{verifyTokenErr.bing}</div>
                      )}
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Bing Site URL</label>
                      <input
                        type="text"
                        placeholder="https://vedantainternational.com"
                        value={googleCfg.bingSiteUrl ?? 'https://vedantainternational.com'}
                        onChange={(e) => { setGoogleCfg({ ...googleCfg, bingSiteUrl: e.target.value }); setHasUnsavedLocal(true); }}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={verifySavingProvider === 'bing'}
                        onClick={() => handleSaveVerificationToken('bing')}
                        className="rounded-xl bg-[#078BC7] px-3.5 py-2 font-semibold text-white hover:bg-[#0677aa]"
                      >
                        {verifySavingProvider === 'bing' ? 'Saving...' : 'Validate & Publish HTML Token'}
                      </button>
                      {verifyStatus?.bing?.htmlMetaConfigured && (
                        <button
                          type="button"
                          disabled={verifySavingProvider === 'bing'}
                          onClick={() => handleClearVerificationToken('bing')}
                          className="rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Clear HTML Token
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={verifyLoading}
                        onClick={loadVerifyStatus}
                        className="rounded-xl border border-slate-200 px-3 py-2 font-semibold text-[#0B3765] hover:bg-slate-50"
                      >
                        {verifyLoading ? 'Checking...' : 'Refresh Live Checks'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-sky-200 bg-[#F4FAFF] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0B3765]">Step-by-Step Guide: Verify with Bing Webmaster Tools</h3>
                  <div className="space-y-2.5 text-slate-700 leading-relaxed">
                    <div className="font-bold text-[#123D64]">Method A — Import from Google Search Console (Recommended)</div>
                    <ol className="list-decimal pl-5 space-y-1.5">
                      <li>Open <a href="https://www.bing.com/webmasters" target="_blank" rel="noreferrer" className="text-[#078BC7] underline font-semibold">Bing Webmaster Tools</a> and sign in.</li>
                      <li>Click <strong>Import from Google Search Console</strong> and authorize the Google account that owns <code className="font-mono bg-white px-1 rounded border">vedantainternational.com</code>.</li>
                      <li>Select <code className="font-mono bg-white px-1 rounded border">https://vedantainternational.com</code> to verify automatically, then click <strong>Record Bing Verified (GSC Import)</strong> on the left.</li>
                    </ol>
                    <div className="font-bold text-[#123D64] pt-2">Method B — Manual HTML Meta Tag (<code className="font-mono">msvalidate.01</code>)</div>
                    <ol className="list-decimal pl-5 space-y-1.5">
                      <li>Choose <strong>Add site manually</strong> -&gt; <strong>HTML Meta Tag</strong> and copy the hex code inside <code className="font-mono">content=&quot;...&quot;</code>.</li>
                      <li>Paste into Option 2, click <strong>Validate &amp; Publish HTML Token</strong>, then click <strong>Verify</strong> in Bing Webmaster Tools and submit <code className="font-mono bg-white px-1 rounded border">https://vedantainternational.com/sitemap.xml</code>.</li>
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 24. SEO REPORTS -> SEO AUDIT */}
          {activeSub === 'seo-audit' && audit && (
            <div className="space-y-5 text-xs">
              {audit.internationalAudit && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[#123D64]">International SEO Audit Dashboard</h2>
                      <p className="text-slate-500">Real verification of public pages, product categories, individual products, target country keywords, sitemap, robots.txt &amp; webmaster integrations.</p>
                    </div>
                    <button type="button" onClick={runAudit} className="rounded-xl bg-[#078BC7] px-3.5 py-2 font-semibold text-white">Re-run Audit</button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
                    {[
                      { label: 'Total Public Pages', value: audit.internationalAudit.totalPublicPages, status: audit.internationalAudit.pagesWithMissingSeo === 0 ? 'Completed' : 'Pending' },
                      { label: 'Product Categories', value: audit.internationalAudit.totalProductCategories, status: (audit.catalogSeo?.categoriesMissingSeo ?? 0) === 0 ? 'Completed' : 'Pending' },
                      { label: 'Individual Products', value: audit.internationalAudit.totalIndividualProducts, status: audit.internationalAudit.productsMissingSeo === 0 ? 'Completed' : 'Pending' },
                      { label: 'Products Completed SEO', value: `${audit.internationalAudit.productsCompletedSeo} / ${audit.internationalAudit.totalIndividualProducts}`, status: audit.internationalAudit.productsCompletedSeo === audit.internationalAudit.totalIndividualProducts ? 'Completed' : 'Pending' },
                      { label: 'Products Missing SEO', value: audit.internationalAudit.productsMissingSeo, status: audit.internationalAudit.productsMissingSeo === 0 ? 'Completed' : 'Missing' },
                      { label: 'Pages Missing SEO', value: audit.internationalAudit.pagesWithMissingSeo, status: audit.internationalAudit.pagesWithMissingSeo === 0 ? 'Completed' : 'Missing' },
                      { label: 'Missing Image ALT Text', value: audit.internationalAudit.missingImageAltCount, status: audit.internationalAudit.missingImageAltCount === 0 ? 'Completed' : 'Missing' },
                      { label: 'Duplicate Meta Titles', value: audit.internationalAudit.duplicateMetaTitlesCount, status: audit.internationalAudit.duplicateMetaTitlesCount === 0 ? 'Completed' : 'Error' },
                      { label: 'Duplicate Descriptions', value: audit.internationalAudit.duplicateMetaDescriptionsCount, status: audit.internationalAudit.duplicateMetaDescriptionsCount === 0 ? 'Completed' : 'Error' },
                      { label: 'XML Sitemap Status', value: `${audit.internationalAudit.sitemapStatus?.urlCount || 0} URLs`, status: audit.internationalAudit.sitemapStatus?.status || 'Pending' },
                      { label: 'Robots.txt Status', value: audit.internationalAudit.robotsStatus?.hasSitemapDirective ? 'Sitemap Linked' : 'Check Robots', status: audit.internationalAudit.robotsStatus?.status || 'Missing' },
                      { label: 'Google Search Console', value: audit.internationalAudit.gscStatus?.method === 'dns_txt' ? 'DNS TXT Verified' : (audit.internationalAudit.gscStatus?.verified ? 'Verified' : 'Not Verified'), status: audit.internationalAudit.gscStatus?.status || 'Missing' },
                      { label: 'Bing Webmaster Tools', value: audit.internationalAudit.bingStatus?.method === 'gsc_import' ? 'GSC Import Verified' : (audit.internationalAudit.bingStatus?.verified ? 'Verified' : 'Not Verified'), status: audit.internationalAudit.bingStatus?.status || 'Missing' },
                    ].map((card) => (
                      <div key={card.label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold text-slate-600">{card.label}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            card.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' :
                            card.status === 'Error' ? 'bg-red-100 text-red-800' :
                            card.status === 'Missing' ? 'bg-rose-100 text-rose-800' :
                            'bg-amber-100 text-amber-800'
                          }`}>
                            {card.status}
                          </span>
                        </div>
                        <div className="text-base font-bold text-[#123D64]">{card.value}</div>
                      </div>
                    ))}
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-[#123D64] mb-2">Country-Wise Keyword Coverage (Target Markets)</h3>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {Object.values(audit.internationalAudit.countryKeywordCoverage || {}).map((cov: any) => (
                        <div key={cov.countryCode} className="rounded-xl border border-slate-200 p-3 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">{cov.countryName}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              cov.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' :
                              cov.status === 'Pending' ? 'bg-amber-100 text-amber-800' :
                              'bg-red-100 text-red-800'
                            }`}>
                              {cov.status}
                            </span>
                          </div>
                          <div>Public Pages: <strong>{cov.pagesCovered}/{cov.totalPages}</strong></div>
                          <div>Individual Products: <strong>{cov.productsCovered}/{cov.totalProducts}</strong></div>
                          <div>Target Config: <strong>{cov.marketConfigured ? 'Active' : 'Missing'}</strong></div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {Array.isArray(audit.internationalAudit.productsMissingList) && audit.internationalAudit.productsMissingList.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-1.5">
                      <div className="font-bold text-amber-900">Products with Missing / Incomplete SEO ({audit.internationalAudit.productsMissingList.length})</div>
                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {audit.internationalAudit.productsMissingList.map((pm: any) => (
                          <div key={pm.id} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-slate-800">{pm.name} ({pm.category})</span>
                            <span className="text-amber-800">{pm.missingFields.join(', ')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-[#123D64]">Page-by-Page Technical &amp; On-Page Audit</h2>
                    <p className="text-slate-500">Last audited: {new Date(audit.auditedAt).toLocaleString()}</p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                {audit.pageAudits.map((pa: any) => (
                  <div key={pa.slug} className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <div className="font-bold text-slate-900">{pa.title} (/{pa.fileName})</div>
                    {pa.passed.map((ok: string, i: number) => (
                      <div key={`p-${i}`} className="flex items-center gap-1.5 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {ok}</div>
                    ))}
                    {pa.issues.map((bad: string, i: number) => (
                      <div key={`b-${i}`} className="flex items-center gap-1.5 text-amber-700"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {bad}</div>
                    ))}
                  </div>
                ))}
                </div>
              </div>
            </div>
          )}

          {/* 25. SEO REPORTS -> SEO SCORE */}
          {activeSub === 'seo-score' && audit && (
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['Overall SEO Health', audit.scores.overall],
                  ['On-Page SEO Score', audit.scores.onPage],
                  ['Technical SEO Score', audit.scores.technical],
                  ['International SEO Score', audit.scores.international],
                  ['Image SEO Score', audit.scores.image],
                  ['Content SEO Score', audit.scores.content],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)} className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="font-semibold text-slate-500">{lbl}</div>
                    <div className="mt-1 text-2xl font-bold text-[#123D64]">{val}%</div>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-[#123D64]">Page-Wise SEO Score Overview</h3>
                  <span className="text-[11px] text-slate-400">{audit.disclaimer}</span>
                </div>
                <div className="space-y-2">
                  {(audit.pagePerformance || []).map((pp: any) => (
                    <div key={pp.slug} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                      <span className="font-bold text-slate-900">{pp.title}</span>
                      <span className="font-mono font-bold text-sky-700">{pp.score}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 26. SEO REPORTS -> SEO ERRORS */}
          {activeSub === 'seo-errors' && audit && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#123D64]">Critical Errors &amp; Duplicate Detection</h2>
                {audit.criticalErrors.length === 0 ? (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-emerald-800">Zero critical technical errors detected.</div>
                ) : audit.criticalErrors.map((err: string, i: number) => (
                  <div key={i} className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-800">{err}</div>
                ))}
                {audit.duplicateTitles.map((grp: any[], i: number) => (
                  <div key={`dt-${i}`} className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-900">
                    Duplicate Title &quot;{grp[0]?.value}&quot; found on: {grp.map((x) => x.label).join(', ')}
                  </div>
                ))}
                {audit.duplicateDescriptions.map((grp: any[], i: number) => (
                  <div key={`dd-${i}`} className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-900">
                    Duplicate Meta Description found on: {grp.map((x) => x.label).join(', ')}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 27. SEO REPORTS -> IMPROVEMENT SUGGESTIONS */}
          {activeSub === 'improvement-suggestions' && audit && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
              <h2 className="text-sm font-bold text-[#123D64]">Actionable SEO Improvement Suggestions ({audit.recommendations.length})</h2>
              {audit.recommendations.length === 0 ? (
                <p className="text-emerald-700 font-semibold">All audited checks passed!</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {audit.recommendations.map((rec: any, i: number) => (
                    <div key={i} className="py-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase mr-2 ${rec.priority === 'high' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                          {rec.priority}
                        </span>
                        <span className="font-bold text-slate-900">{rec.title}</span>
                        <span className="text-slate-400 ml-1">({rec.targetLabel})</span>
                        <div className="text-slate-600 mt-0.5">{rec.explanation}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (rec.category === 'Image SEO') openSubheading('image-seo');
                          else if (rec.category === 'On-Page SEO') openSubheading('page-seo');
                          else openSubheading('seo-errors');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-sky-50 border border-sky-200 px-3 py-1.5 font-semibold text-sky-800"
                      >
                        Fix <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
        </div>
      )}
    </div>
  );
}
