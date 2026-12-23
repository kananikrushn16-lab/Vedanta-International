import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, Search, Edit3, Trash2, Copy, Eye, EyeOff, ArrowUp, ArrowDown, ArrowUpAZ,
  Package, Globe, Save, RotateCcw, X, Tag, Image as ImageIcon, Layers, Mail, ExternalLink
} from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { ExportInquiryRecord, ProductCategoryRecord, ProductData, ProductWrapper } from '../types';
import { MediaPickerModal } from '../components/MediaPickerModal';
import { SeoPanel } from '../components/SeoPanel';
import { ConfirmModal } from '../components/ConfirmModal';

function blankProduct(defaultCategory = 'spices'): ProductData {
  return {
    id: '',
    slug: '',
    name: '',
    category: defaultCategory,
    subcategory: '',
    image: 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
    additionalImages: [],
    imageWidth: null,
    imageHeight: null,
    imageAlt: '',
    shortDesc: '',
    detailedDesc: '',
    origin: 'India',
    varieties: '',
    purity: '',
    moisture: '',
    admixture: '',
    packaging: '',
    moq: '',
    hsCode: '',
    certifications: '',
    incoterms: 'FOB, CIF, CFR',
    specs: [],
    isVisible: true,
    sortOrder: 999,
    seo: {
      seoTitle: '',
      metaDescription: '',
      urlSlug: '',
      h1Heading: '',
      focusKeyword: '',
      additionalKeywords: '',
      countryKeywords: '',
      countryTargets: { malaysia: '', thailand: '', vietnam: '', indonesia: '' },
      keywords: '',
      imageAlt: '',
      canonicalUrl: '',
      ogTitle: '',
      ogDescription: '',
      ogImage: '',
      schemaEnabled: true,
    },
  };
}

function blankCategory(): ProductCategoryRecord {
  return {
    id: '',
    slug: '',
    name: '',
    description: '',
    intro: '',
    image: 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
    bannerImage: 'assets/images/03_PRODUCT_PAGE/product-spices.webp',
    imageAlt: '',
    sortOrder: 99,
    isVisible: true,
    isPublished: false,
    hasUnpublishedChanges: true,
    updatedAt: null,
    publishedAt: null,
    productCount: 0,
    seo: {
      seoTitle: '',
      metaDescription: '',
      urlSlug: '',
      h1Heading: '',
      focusKeyword: '',
      keywords: '',
      imageAlt: '',
      canonicalUrl: '',
      robotsIndex: 'index',
      robotsFollow: 'follow',
      ogTitle: '',
      ogDescription: '',
      ogImage: '',
    },
  };
}

function getSpiceSortGroup(item: ProductWrapper): 0 | 1 {
  const cat = String(item?.category || item?.draft?.category || '').trim().toLowerCase();
  if (cat && cat !== 'spices') return 0;
  const sub = String(item?.subcategory || item?.draft?.subcategory || '').trim().toLowerCase();
  const name = String(item?.draft?.name || '').trim().toLowerCase();
  if (sub.includes('powder') || sub.includes('blend') || sub.includes('masala') || sub.includes('ground')) return 1;
  if (sub.includes('whole') || sub.includes('raw') || sub.includes('seed')) return 0;
  if (/\b(powder|blend|masala|ground|dust)\b/.test(name)) return 1;
  return 0;
}

function compareProductsAlphabetically(a: ProductWrapper, b: ProductWrapper): number {
  const nameA = String(a?.draft?.name || '').trim();
  const nameB = String(b?.draft?.name || '').trim();
  const isNumA = /^[0-9]/.test(nameA) ? 1 : 0;
  const isNumB = /^[0-9]/.test(nameB) ? 1 : 0;
  if (isNumA !== isNumB) return isNumA - isNumB;
  const baseCmp = nameA.localeCompare(nameB, 'en', { sensitivity: 'base', numeric: true });
  if (baseCmp !== 0) return baseCmp;
  const exactCmp = nameA.localeCompare(nameB, 'en', { numeric: true });
  if (exactCmp !== 0) return exactCmp;
  return String(a.id || a.slug || '').localeCompare(String(b.id || b.slug || ''), 'en');
}

function compareProductsInView(a: ProductWrapper, b: ProductWrapper, activeCategory: string): number {
  if (activeCategory === 'spices') {
    const ga = getSpiceSortGroup(a);
    const gb = getSpiceSortGroup(b);
    if (ga !== gb) return ga - gb;
  }
  return compareProductsAlphabetically(a, b);
}

export function ProductsPage() {
  const [activeTab, setActiveTab] = useState<'products' | 'categories' | 'inquiries'>('products');
  const [products, setProducts] = useState<ProductWrapper[]>([]);
  const [categories, setCategories] = useState<ProductCategoryRecord[]>([]);
  const [inquiries, setInquiries] = useState<ExportInquiryRecord[]>([]);
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Product Editor state
  const [editing, setEditing] = useState<{ isNew: boolean; wrapperId?: string; data: ProductData } | null>(null);
  const [editorTab, setEditorTab] = useState<'details' | 'seo'>('details');
  const [mediaTarget, setMediaTarget] = useState<
    | null
    | { kind: 'product-main' }
    | { kind: 'product-gallery' }
    | { kind: 'category-card' }
    | { kind: 'category-banner' }
  >(null);
  const [previewProd, setPreviewProd] = useState<ProductData | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductWrapper | null>(null);

  // Category Editor state
  const [catEditing, setCatEditing] = useState<{ isNew: boolean; data: ProductCategoryRecord } | null>(null);
  const [catEditorTab, setCatEditorTab] = useState<'details' | 'seo'>('details');
  const [catDeleteTarget, setCatDeleteTarget] = useState<ProductCategoryRecord | null>(null);
  const [catReassignTo, setCatReassignTo] = useState('');

  const [saving, setSaving] = useState(false);
  const [savingLimits, setSavingLimits] = useState(false);
  const [displaySettings, setDisplaySettings] = useState<{
    categoryInitialLimits: Record<string, number>;
    defaultNewCategoryLimit: number;
  }>({
    categoryInitialLimits: { spices: 6, pulses: 3, rice: 3 },
    defaultNewCategoryLimit: 3,
  });
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  };

  const load = async () => {
    setLoading(true);
    try {
      const [prodRes, inqRes] = await Promise.all([
        apiRequest<{
          categories: ProductCategoryRecord[];
          products: ProductWrapper[];
          displaySettings?: { categoryInitialLimits: Record<string, number>; defaultNewCategoryLimit: number };
        }>('/api/products'),
        apiRequest<{ inquiries: ExportInquiryRecord[] }>('/api/inquiries'),
      ]);
      setCategories(prodRes.categories);
      setProducts([...prodRes.products].sort(compareProductsAlphabetically));
      setFilterCat((prev) =>
        prev !== 'all' && !prodRes.categories.some((c) => c.slug === prev) ? 'all' : prev
      );
      if (prodRes.displaySettings) {
        setDisplaySettings({
          categoryInitialLimits: { ...(prodRes.displaySettings.categoryInitialLimits || {}) },
          defaultNewCategoryLimit: prodRes.displaySettings.defaultNewCategoryLimit ?? 3,
        });
      }
      setInquiries(inqRes.inquiries || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = products
    .filter((p) => {
      const matchCat = filterCat === 'all' || p.category === filterCat;
      const hay = `${p.draft.name} ${p.draft.shortDesc} ${p.draft.origin} ${p.draft.hsCode || ''}`.toLowerCase();
      const matchQ = !search || hay.includes(search.toLowerCase());
      return matchCat && matchQ;
    })
    .sort((a, b) => compareProductsInView(a, b, filterCat));

  const renderProductCard = (item: ProductWrapper, seqIdx: number) => {
    const p = item.draft;
    return (
      <div
        key={item.id}
        className={`flex flex-col justify-between rounded-2xl border bg-white overflow-hidden transition hover:shadow-md ${
          !item.isVisible ? 'opacity-65 border-slate-200' : 'border-slate-200'
        }`}
      >
        <div>
          <div className="relative h-44 bg-slate-100 overflow-hidden">
            <img src={resolveAssetUrl(p.image)} alt={p.imageAlt || p.name} className="h-full w-full object-cover" />
            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
              <span className="rounded-lg bg-[#0088C8] px-2 py-0.5 text-[10px] font-bold text-white" title="Alphabetical Position (A–Z)">
                #{seqIdx + 1}
              </span>
              <span className="rounded-lg bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                {p.category}
              </span>
              {item.hasUnpublishedChanges && (
                <span className="rounded-lg bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">Draft</span>
              )}
              {!item.isVisible && (
                <span className="rounded-lg bg-slate-600 px-2 py-0.5 text-[10px] font-bold text-white">Hidden</span>
              )}
            </div>
            {p.hsCode && (
              <span className="absolute bottom-2 left-2 rounded-md bg-sky-900/85 px-2 py-0.5 text-[10px] font-mono text-white">
                HS: {p.hsCode}
              </span>
            )}
            {p.imageWidth && p.imageHeight && (
              <span className="absolute bottom-2 right-2 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-mono text-white">
                {p.imageWidth} × {p.imageHeight} px
              </span>
            )}
          </div>

          <div className="p-4">
            <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
            <p className="mt-1 text-xs text-slate-600 line-clamp-2">{p.shortDesc}</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
              {p.origin && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">{p.origin}</span>}
              {p.moisture && <span className="rounded-md bg-sky-50 px-2 py-0.5 text-sky-800">{p.moisture}</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 bg-slate-50/70 px-3 py-2.5">
          <button
            type="button"
            onClick={() => {
              setEditorTab('details');
              setEditing({ isNew: false, wrapperId: item.id, data: JSON.parse(JSON.stringify(p)) });
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
          >
            <Edit3 className="h-3 w-3" /> Edit
          </button>

          <button
            type="button"
            onClick={() => window.open(`/api/preview/product/${item.slug}?mode=draft`, '_blank')}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            title="Preview Dedicated Product Page"
          >
            <ExternalLink className="h-3.5 w-3.5 text-sky-600" />
          </button>

          <button
            type="button"
            onClick={async () => {
              await apiRequest(`/api/products/${item.id}`, {
                method: 'PUT',
                json: { isVisible: !item.isVisible },
              });
              await load();
            }}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            title={item.isVisible ? 'Hide Product' : 'Show Product'}
          >
            {item.isVisible ? <Eye className="h-3.5 w-3.5 text-emerald-600" /> : <EyeOff className="h-3.5 w-3.5 text-slate-400" />}
          </button>

          <button
            type="button"
            onClick={async () => {
              await apiRequest(`/api/products/${item.id}/duplicate`, { method: 'POST' });
              await load();
              showToast('Product duplicated as draft.');
            }}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
            title="Duplicate Product"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setDeleteTarget(item)}
            className="ml-auto rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
            title="Delete Product"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const pendingCount = products.filter((p) => p.hasUnpublishedChanges || !p.isPublished).length;
  const newInquiriesCount = inquiries.filter((i) => i.status === 'new').length;

  const moveCategory = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= categories.length) return;
    const copy = [...categories];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    setCategories(copy);
    const res = await apiRequest<{ categories: ProductCategoryRecord[] }>('/api/products/categories/reorder', {
      method: 'PUT',
      json: { orderedIds: copy.map((c) => c.id) },
    });
    setCategories(res.categories);
    showToast('Category display order updated.');
  };

  const handleSaveProduct = async (mode: 'draft' | 'approval' | 'publish') => {
    if (!editing) return;
    setSaving(true);
    try {
      const publishNow = mode === 'publish';
      let targetId = editing.wrapperId;
      if (editing.isNew) {
        const res = await apiRequest<{ id: string }>('/api/products', {
          method: 'POST',
          json: { ...editing.data, publishNow },
        });
        targetId = res.id;
      } else if (targetId) {
        await apiRequest(`/api/products/${targetId}`, {
          method: 'PUT',
          json: editing.data,
        });
        if (publishNow) {
          await apiRequest(`/api/products/${targetId}/publish`, {
            method: 'POST',
            json: { product: editing.data },
          });
        }
      }
      if (!publishNow && targetId) {
        await apiRequest(mode === 'approval' ? '/api/publishing-manager/submit' : '/api/publishing-manager/save-draft', {
          method: 'POST',
          json: {
            title: `Product — ${editing.data.name || 'Product Update'}`,
            targetType: 'product',
            targetId,
            pageSlug: 'products',
            pageName: 'Product Page',
            sectionId: targetId,
            sectionName: editing.data.name || 'Product',
            previewSlug: 'products',
            payload: { product: { ...editing.data, id: targetId } },
          },
        });
      }
      showToast(
        publishNow
          ? `Product "${editing.data.name}" published live to website!`
          : mode === 'approval'
          ? 'Product update submitted for Approval in Content Approval & Publishing Manager!'
          : 'Product saved to Drafts!'
      );
      setEditing(null);
      await load();
    } catch (err: any) {
      showToast(err?.message || 'Error saving product.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDisplayLimits = async () => {
    setSavingLimits(true);
    try {
      const res = await apiRequest<{
        displaySettings: { categoryInitialLimits: Record<string, number>; defaultNewCategoryLimit: number };
      }>('/api/products/display-settings', {
        method: 'PUT',
        json: displaySettings,
      });
      if (res.displaySettings) {
        setDisplaySettings(res.displaySettings);
      }
      showToast('All Export Commodities display limits saved & published live!');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save display limits.');
    } finally {
      setSavingLimits(false);
    }
  };

  const handleSaveCategory = async (mode: 'draft' | 'approval' | 'publish') => {
    if (!catEditing) return;
    if (!catEditing.data.name.trim()) {
      showToast('Category name is required.');
      return;
    }
    setSaving(true);
    try {
      let catId = catEditing.data.id;
      const publishNow = mode === 'publish';
      if (catEditing.isNew) {
        const res = await apiRequest<{ id?: string; category?: { id: string } }>('/api/products/categories', {
          method: 'POST',
          json: { ...catEditing.data, publishNow },
        });
        catId = res.category?.id || res.id || catId;
      } else {
        await apiRequest(`/api/products/categories/${catId}`, {
          method: 'PUT',
          json: { ...catEditing.data, publishNow },
        });
      }
      if (!publishNow && catId) {
        await apiRequest(mode === 'approval' ? '/api/publishing-manager/submit' : '/api/publishing-manager/save-draft', {
          method: 'POST',
          json: {
            title: `Category — ${catEditing.data.name}`,
            targetType: 'category',
            targetId: catId,
            pageSlug: 'products',
            pageName: 'Product Page',
            sectionId: catId,
            sectionName: `Category: ${catEditing.data.name}`,
            previewSlug: 'products',
            payload: { category: { ...catEditing.data, id: catId } },
          },
        });
      }
      showToast(
        publishNow
          ? `Category "${catEditing.data.name}" saved & published live to Public Website and Admin sidebars!`
          : mode === 'approval'
          ? 'Category update submitted for Approval!'
          : 'Category saved to Drafts!'
      );
      setCatEditing(null);
      await load();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save category.');
    } finally {
      setSaving(false);
    }
  };

  const openMediaUrl = (): string => {
    if (!mediaTarget) return '';
    if (mediaTarget.kind === 'product-main') return editing?.data.image || '';
    if (mediaTarget.kind === 'category-card') return catEditing?.data.image || '';
    if (mediaTarget.kind === 'category-banner') return catEditing?.data.bannerImage || '';
    return '';
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Header & Main Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Product Catalogue &amp; Categories</h1>
          <p className="text-xs text-slate-500">
            Manage your B2B export categories ({categories.length}), commodities ({products.length}), specifications, SEO &amp; buyer quote inquiries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/pages/products?tab=seo"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Globe className="h-3.5 w-3.5 text-sky-600" /> Product Page SEO
          </Link>
          <Link
            to="/product-sections"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
          >
            <Layers className="h-3.5 w-3.5 text-sky-600" /> Product Page Sections
          </Link>
          <a
            href="/product.html"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5 text-sky-600" /> View Live Catalogue
          </a>
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                await apiRequest('/api/products/publish-all', { method: 'POST' });
                await load();
                showToast(`Published ${pendingCount} product updates.`);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Globe className="h-3.5 w-3.5" /> Publish Pending ({pendingCount})
            </button>
          )}
          {activeTab === 'categories' ? (
            <button
              type="button"
              onClick={() => {
                setCatEditorTab('details');
                setCatEditing({ isNew: true, data: blankCategory() });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Plus className="h-4 w-4" /> Add New Category
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditorTab('details');
                setEditing({
                  isNew: true,
                  data: blankProduct(filterCat !== 'all' ? filterCat : categories[0]?.slug || 'spices'),
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Plus className="h-4 w-4" /> Add New Product
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            activeTab === 'products' ? 'bg-sky-600 text-white shadow-xs' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Package className="h-4 w-4" /> Products Catalogue ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            activeTab === 'categories' ? 'bg-sky-600 text-white shadow-xs' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Layers className="h-4 w-4" /> Category Management ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('inquiries')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            activeTab === 'inquiries' ? 'bg-sky-600 text-white shadow-xs' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Mail className="h-4 w-4" /> Export Quote Inquiries ({inquiries.length})
          {newInquiriesCount > 0 && (
            <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-900">{newInquiriesCount}</span>
          )}
        </button>
      </div>

      {/* TAB 1: PRODUCTS CATALOGUE WITH PERMANENT DYNAMIC CATEGORY SIDEBAR + DISPLAY LIMITS */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          {/* Dynamic All Export Commodities Initial Display Limits Control */}
          <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#123D64]">All Export Commodities — Initial Display Limits</h2>
                <p className="text-[11px] text-slate-500">
                  Control how many products appear initially per category on the public Product Page before clicking &ldquo;View All Products&rdquo;.
                </p>
              </div>
              <button
                type="button"
                disabled={savingLimits}
                onClick={handleSaveDisplayLimits}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#078BC7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B3765] disabled:opacity-50 transition"
              >
                <Save className="h-3.5 w-3.5" /> {savingLimits ? 'Saving...' : 'Save & Publish Limits'}
              </button>
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
              {categories.map((cat) => {
                const val = displaySettings.categoryInitialLimits[cat.slug] ?? displaySettings.defaultNewCategoryLimit;
                return (
                  <div key={cat.id} className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                    <label className="flex items-center justify-between text-[11px] font-semibold text-slate-700 mb-1">
                      <span className="truncate pr-1">{cat.name}</span>
                      <span className="text-[10px] text-slate-400">({products.filter((p) => p.category === cat.slug).length} total)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={val}
                      onChange={(e) => {
                        const n = Math.max(0, Math.min(200, parseInt(e.target.value || '0', 10) || 0));
                        setDisplaySettings((prev) => ({
                          ...prev,
                          categoryInitialLimits: { ...prev.categoryInitialLimits, [cat.slug]: n },
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
                    />
                  </div>
                );
              })}

              <div className="rounded-xl border border-sky-200 bg-sky-50/60 px-3 py-2">
                <label className="block text-[11px] font-semibold text-sky-900 mb-1">Default for New Categories</label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={displaySettings.defaultNewCategoryLimit}
                  onChange={(e) => {
                    const n = Math.max(0, Math.min(200, parseInt(e.target.value || '0', 10) || 0));
                    setDisplaySettings((prev) => ({ ...prev, defaultNewCategoryLimit: n }));
                  }}
                  className="w-full rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Mobile Horizontally Scrollable Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:hidden">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                filterCat === 'all' ? 'bg-sky-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              All Products ({products.length})
            </button>
            {categories.map((c) => {
              const count = products.filter((p) => p.category === c.slug).length;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setFilterCat(c.slug)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    filterCat === c.slug ? 'bg-sky-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {c.name} ({count})
                </button>
              );
            })}
          </div>

          {/* Desktop 2-Column Layout: Left Permanent Dynamic Category Sidebar | Right Product Listing */}
          <div className="grid gap-5 lg:grid-cols-[260px_1fr] items-start">
            {/* LEFT SIDEBAR: Dynamic Categories */}
            <aside className="hidden lg:flex flex-col rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs sticky top-20">
              <div className="flex items-center justify-between border-b border-slate-100 px-1.5 pb-2.5 mb-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Categories ({categories.length})</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCatEditorTab('details');
                    setCatEditing({ isNew: true, data: blankCategory() });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-50 border border-sky-200 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                >
                  <Plus className="h-3 w-3" /> New
                </button>
              </div>

              <div className="space-y-1 max-h-[60vh] overflow-y-auto pr-0.5">
                <button
                  type="button"
                  onClick={() => setFilterCat('all')}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                    filterCat === 'all' ? 'bg-[#078BC7] text-white shadow-xs' : 'text-slate-700 hover:bg-sky-50'
                  }`}
                >
                  <span>All Products</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${filterCat === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                    {products.length}
                  </span>
                </button>

                {categories.map((c) => {
                  const count = products.filter((p) => p.category === c.slug).length;
                  const active = filterCat === c.slug;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setFilterCat(c.slug)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                        active ? 'bg-[#078BC7] text-white shadow-xs' : 'text-slate-700 hover:bg-sky-50'
                      }`}
                    >
                      <span className="truncate">{c.name}{!c.isVisible ? ' (Hidden)' : ''}</span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveTab('categories')}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Layers className="h-3.5 w-3.5 text-sky-600" /> Manage &amp; Reorder Categories
                </button>
              </div>
            </aside>

            {/* RIGHT PANEL: Active Category Toolbar & Products Grid */}
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
                <div>
                  <h2 className="text-sm font-bold text-[#123D64]">
                    {filterCat === 'all'
                      ? `All Products (${filtered.length})`
                      : `${categories.find((c) => c.slug === filterCat)?.name || filterCat} (${filtered.length})`}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11px] font-semibold text-sky-900"
                    title="All products and categories are automatically arranged alphabetically A to Z by product name"
                  >
                    <ArrowUpAZ className="h-3.5 w-3.5 text-sky-600" /> {filterCat === 'spices' ? 'Spices: Whole A → Z, then Powders A → Z' : 'Auto-Sorted A → Z'}
                  </span>
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search commodity or HS code..."
                      className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="p-12 text-center text-sm text-slate-500">Loading products catalog...</div>
              ) : filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
                  No products found in this category yet. Click &ldquo;Add New Product&rdquo; above to add one.
                </div>
              ) : filterCat === 'spices' ? (
                <div className="space-y-6">
                  {[
                    {
                      key: 'whole',
                      title: 'Whole Spices',
                      items: filtered.filter((item) => getSpiceSortGroup(item) === 0),
                    },
                    {
                      key: 'powder',
                      title: 'Spice Powders',
                      items: filtered.filter((item) => getSpiceSortGroup(item) === 1),
                    },
                  ]
                    .filter((grp) => grp.items.length > 0)
                    .map((grp) => (
                      <div key={grp.key} data-admin-spice-group={grp.key} className="space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                          <h2 className="text-sm font-bold text-[#123D64]">{grp.title}</h2>
                          <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-900">
                            {grp.items.length} {grp.items.length === 1 ? 'Product' : 'Products'} (A &ndash; Z)
                          </span>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                          {grp.items.map((item, idx) => renderProductCard(item, idx))}
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((item, idx) => renderProductCard(item, idx))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CATEGORY MANAGEMENT */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
            <strong>Dynamic Category Pages:</strong> Every visible published category automatically appears as a large category card on the Main Products page and gets its own SEO-ready page at{' '}
            <code className="font-mono bg-white px-1.5 py-0.5 rounded">/products/&lt;slug&gt;</code>.
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat, idx) => (
              <div
                key={cat.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white overflow-hidden shadow-xs ${
                  !cat.isVisible ? 'opacity-70 border-slate-200' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="relative h-44 bg-slate-100 overflow-hidden">
                    <img
                      src={resolveAssetUrl(cat.image || 'assets/images/03_PRODUCT_PAGE/product-spices.webp')}
                      alt={cat.imageAlt || cat.name}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="rounded-lg bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        {cat.productCount} Products
                      </span>
                      {cat.isPublished ? (
                        <span className="rounded-lg bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">Published</span>
                      ) : (
                        <span className="rounded-lg bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">Draft Only</span>
                      )}
                      {!cat.isVisible && (
                        <span className="rounded-lg bg-slate-600 px-2 py-0.5 text-[10px] font-bold text-white">Disabled</span>
                      )}
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900">{cat.name}</h3>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">/products/{cat.slug}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{cat.description}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 bg-slate-50 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCatEditorTab('details');
                      setCatEditing({ isNew: false, data: JSON.parse(JSON.stringify(cat)) });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit Category
                  </button>

                  {(!cat.isPublished || cat.hasUnpublishedChanges) && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest('/api/publishing-manager/submit', {
                          method: 'POST',
                          json: {
                            title: `Category — ${cat.name}`,
                            targetType: 'category',
                            targetId: cat.id,
                            pageSlug: 'products',
                            pageName: 'Product Page',
                            sectionId: cat.id,
                            sectionName: `Category: ${cat.name}`,
                            previewSlug: 'products',
                            payload: { category: cat },
                          },
                        });
                        await load();
                        showToast(`Submitted "${cat.name}" for Approval!`);
                      }}
                      className="rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      Submit
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => window.open(`/api/preview/category/${cat.slug}?mode=draft`, '_blank')}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                    title="Preview Category Page"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-sky-600" />
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/products/categories/${cat.id}`, {
                        method: 'PUT',
                        json: { isVisible: !cat.isVisible, publishNow: true },
                      });
                      await load();
                      showToast(`Category "${cat.name}" is now ${!cat.isVisible ? 'Visible & Live' : 'Hidden'}!`);
                    }}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                    title={cat.isVisible ? 'Disable Category' : 'Enable Category'}
                  >
                    {cat.isVisible ? <Eye className="h-3.5 w-3.5 text-emerald-600" /> : <EyeOff className="h-3.5 w-3.5 text-slate-400" />}
                  </button>

                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveCategory(idx, -1)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    title="Move Earlier"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === categories.length - 1}
                    onClick={() => moveCategory(idx, 1)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    title="Move Later"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const otherCat = categories.find((c) => c.id !== cat.id);
                      setCatReassignTo(otherCat ? otherCat.slug : '');
                      setCatDeleteTarget(cat);
                    }}
                    className="ml-auto rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete Category"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: EXPORT QUOTE INQUIRIES */}
      {activeTab === 'inquiries' && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {inquiries.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No export quote inquiries have been submitted yet. Inquiries submitted from Category or Product Detail pages will appear here automatically.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ref / Date</th>
                    <th className="px-4 py-3 font-semibold">Product &amp; Category</th>
                    <th className="px-4 py-3 font-semibold">Buyer &amp; Company</th>
                    <th className="px-4 py-3 font-semibold">Port / Volume</th>
                    <th className="px-4 py-3 font-semibold">Notes</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inquiries.map((inq) => (
                    <tr key={inq.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900">{inq.id}</div>
                        <div className="text-[11px] text-slate-500">{new Date(inq.created_at).toLocaleString()}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{inq.product_name}</div>
                        <div className="text-[11px] text-sky-700 uppercase font-semibold">{inq.category_slug}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{inq.full_name}</div>
                        <div className="text-slate-600">{inq.company_name}</div>
                        <div className="text-sky-700">{inq.email}</div>
                        {inq.phone_number && (
                          <div className="text-[11px] font-mono text-slate-700">
                            {inq.phone_code} {inq.phone_number}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">
                          {inq.country}{inq.destination_port ? ` • ${inq.destination_port}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {inq.quantity || 'Unspecified qty'}
                          {inq.packaging_preference ? ` • ${inq.packaging_preference}` : ` • ${inq.incoterm}`}
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-xs text-slate-600">{inq.message}</td>
                      <td className="px-4 py-3">
                        <select
                          value={inq.status}
                          onChange={async (e) => {
                            await apiRequest(`/api/inquiries/${inq.id}/status`, {
                              method: 'PATCH',
                              json: { status: e.target.value },
                            });
                            await load();
                          }}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold"
                        >
                          <option value="new">New</option>
                          <option value="quoted">Quoted</option>
                          <option value="closed">Closed</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/inquiries/${inq.id}`, { method: 'DELETE' });
                            await load();
                          }}
                          className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                          title="Delete Inquiry"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PRODUCT EDITOR MODAL */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex h-[90vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Package className="h-5 w-5 text-sky-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {editing.isNew ? 'Add New Export Product' : `Edit Product: ${editing.data.name}`}
                </h3>
              </div>
              <button onClick={() => setEditing(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-2 border-b border-slate-200 bg-slate-50 px-6 pt-2">
              <button
                type="button"
                onClick={() => setEditorTab('details')}
                className={`rounded-t-xl px-4 py-2 text-xs font-semibold border-b-2 ${editorTab === 'details' ? 'border-sky-600 bg-white text-sky-700' : 'border-transparent text-slate-600'}`}
              >
                Product Details, Specs &amp; Gallery
              </button>
              <button
                type="button"
                onClick={() => setEditorTab('seo')}
                className={`rounded-t-xl px-4 py-2 text-xs font-semibold border-b-2 ${editorTab === 'seo' ? 'border-sky-600 bg-white text-sky-700' : 'border-transparent text-slate-600'}`}
              >
                Product SEO &amp; Schema
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {editorTab === 'details' ? (
                <div className="grid gap-5 md:grid-cols-12">
                  <div className="md:col-span-5 space-y-4">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-xs font-semibold text-slate-700 mb-1">Primary Product Image</div>
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white aspect-[4/3]">
                        <img
                          src={resolveAssetUrl(editing.data.image)}
                          alt={editing.data.imageAlt || editing.data.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setMediaTarget({ kind: 'product-main' })}
                        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <ImageIcon className="h-4 w-4" /> Replace Primary Image
                      </button>
                    </div>

                    {/* Additional Gallery Images */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-slate-700">Additional Product Images ({(editing.data.additionalImages || []).length})</span>
                        <button
                          type="button"
                          onClick={() => setMediaTarget({ kind: 'product-gallery' })}
                          className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50"
                        >
                          <Plus className="h-3 w-3" /> Add Photo
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(editing.data.additionalImages || []).map((imgPath, gIdx) => (
                          <div key={`${imgPath}-${gIdx}`} className="relative group rounded-lg overflow-hidden border border-slate-200 bg-white aspect-[4/3]">
                            <img src={resolveAssetUrl(imgPath)} alt="" className="h-full w-full object-cover" />
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...(editing.data.additionalImages || [])];
                                next.splice(gIdx, 1);
                                setEditing({ ...editing, data: { ...editing.data, additionalImages: next } });
                              }}
                              className="absolute top-1 right-1 rounded-full bg-red-600 p-0.5 text-white opacity-90 hover:opacity-100"
                              title="Remove image"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Image Alt Text</label>
                      <input
                        type="text"
                        value={editing.data.imageAlt}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, imageAlt: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={editing.data.isVisible}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, isVisible: e.target.checked } })}
                      />
                      Enable in Public Products Catalogue
                    </label>
                  </div>

                  <div className="md:col-span-7 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name *</label>
                      <input
                        type="text"
                        value={editing.data.name}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                        <select
                          value={editing.data.category}
                          onChange={(e) => setEditing({ ...editing, data: { ...editing.data, category: e.target.value } })}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.slug}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Subcategory / Filter Group</label>
                        <input
                          type="text"
                          value={editing.data.subcategory}
                          onChange={(e) => setEditing({ ...editing, data: { ...editing.data, subcategory: e.target.value } })}
                          placeholder="e.g. whole / powder / basmati / dal"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Short Description</label>
                      <textarea
                        rows={2}
                        value={editing.data.shortDesc}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, shortDesc: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Detailed Export Overview (optional)</label>
                      <textarea
                        rows={2}
                        value={editing.data.detailedDesc || ''}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, detailedDesc: e.target.value } })}
                        placeholder="Additional verified export sourcing, harvest season, or processing information..."
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2 text-[11px] text-sky-900">
                      Note: Only fields with verified values are shown on the public Product Detail page. Leave HS Code or Certifications empty if not applicable.
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      {[
                        ['origin', 'Origin'],
                        ['varieties', 'Available Varieties / Grades'],
                        ['purity', 'Purity / Quality Spec'],
                        ['moisture', 'Moisture Limit'],
                        ['admixture', 'Admixture / Mesh / Broken'],
                        ['packaging', 'Packaging Options'],
                        ['moq', 'Minimum Order Qty (MOQ)'],
                        ['hsCode', 'Verified HS Code (optional)'],
                        ['certifications', 'Quality Certifications (only when verified)'],
                        ['incoterms', 'Incoterms'],
                      ].map(([k, lbl]) => (
                        <div key={k}>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">{lbl}</label>
                          <input
                            type="text"
                            value={(editing.data as any)[k] || ''}
                            onChange={(e) => setEditing({ ...editing, data: { ...editing.data, [k]: e.target.value } })}
                            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {editing.isNew && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-[#0B3765]">
                      Click <strong>Suggest International SEO</strong> below (or save draft) to auto-generate unique Meta Title, Description, Malaysia/Thailand/Vietnam/Indonesia keywords, H1 &amp; Image ALT suggestions for review before publishing.
                    </div>
                  )}
                  <SeoPanel
                    mode="product"
                    seo={editing.data.seo}
                    imageAlt={editing.data.imageAlt}
                    onImageAltChange={(alt) =>
                      setEditing({ ...editing, data: { ...editing.data, imageAlt: alt, seo: { ...editing.data.seo, imageAlt: alt } } })
                    }
                    productDescription={editing.data.detailedDesc}
                    onProductDescriptionChange={(desc) =>
                      setEditing({ ...editing, data: { ...editing.data, detailedDesc: desc } })
                    }
                    contextData={{
                      id: editing.data.id,
                      name: editing.data.name,
                      category: editing.data.category,
                      origin: editing.data.origin,
                      shortDesc: editing.data.shortDesc,
                      packaging: editing.data.packaging,
                      varieties: editing.data.varieties,
                      purity: editing.data.purity,
                    }}
                    onChange={(updatedSeo) => setEditing({ ...editing, data: { ...editing.data, seo: updatedSeo } })}
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
              <div>
                {!editing.isNew && editing.wrapperId && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ product: ProductData }>(`/api/products/${editing.wrapperId}/discard`, { method: 'POST' });
                      setEditing({ ...editing, data: res.product });
                      showToast('Reset to published product version.');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset to Published
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {!editing.isNew && (
                  <button
                    type="button"
                    onClick={() => window.open(`/api/preview/product/${editing.data.slug}?mode=draft`, '_blank')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-sky-600" /> Full Page Preview
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveProduct('draft')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                >
                  <Save className="h-3.5 w-3.5" /> Save as Draft
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveProduct('approval')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Globe className="h-3.5 w-3.5" /> Submit for Approval
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveProduct('publish')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Globe className="h-3.5 w-3.5" /> Save &amp; Publish Live
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY EDITOR MODAL */}
      {catEditing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex h-[88vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Tag className="h-5 w-5 text-sky-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {catEditing.isNew ? 'Add New Product Category' : `Edit Category: ${catEditing.data.name}`}
                </h3>
              </div>
              <button onClick={() => setCatEditing(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-2 border-b border-slate-200 bg-slate-50 px-6 pt-2">
              <button
                type="button"
                onClick={() => setCatEditorTab('details')}
                className={`rounded-t-xl px-4 py-2 text-xs font-semibold border-b-2 ${catEditorTab === 'details' ? 'border-sky-600 bg-white text-sky-700' : 'border-transparent text-slate-600'}`}
              >
                Category Details &amp; Images
              </button>
              <button
                type="button"
                onClick={() => setCatEditorTab('seo')}
                className={`rounded-t-xl px-4 py-2 text-xs font-semibold border-b-2 ${catEditorTab === 'seo' ? 'border-sky-600 bg-white text-sky-700' : 'border-transparent text-slate-600'}`}
              >
                Category Page SEO
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {catEditorTab === 'details' ? (
                <div className="grid gap-5 md:grid-cols-12">
                  <div className="md:col-span-5 space-y-4">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-xs font-semibold text-slate-700 mb-1.5">Category Card Image</div>
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white aspect-[16/10]">
                        <img
                          src={resolveAssetUrl(catEditing.data.image)}
                          alt={catEditing.data.imageAlt || catEditing.data.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setMediaTarget({ kind: 'category-card' })}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <ImageIcon className="h-4 w-4" /> Select Card Image
                      </button>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-xs font-semibold text-slate-700 mb-1.5">Category Hero Banner Image</div>
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white aspect-[16/9]">
                        <img
                          src={resolveAssetUrl(catEditing.data.bannerImage || catEditing.data.image)}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setMediaTarget({ kind: 'category-banner' })}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <ImageIcon className="h-4 w-4 text-sky-600" /> Select Hero Banner
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-7 space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Category Name *</label>
                      <input
                        type="text"
                        value={catEditing.data.name}
                        onChange={(e) => {
                          const nextName = e.target.value;
                          const nextSlug = catEditing.isNew
                            ? nextName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
                            : catEditing.data.slug;
                          setCatEditing({ ...catEditing, data: { ...catEditing.data, name: nextName, slug: nextSlug } });
                        }}
                        placeholder="e.g. Dry Fruits & Nuts"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Category URL Slug (/products/&lt;slug&gt;)</label>
                      <input
                        type="text"
                        value={catEditing.data.slug}
                        onChange={(e) => setCatEditing({ ...catEditing, data: { ...catEditing.data, slug: e.target.value } })}
                        placeholder="spices"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Short Card Description (Main Products Page)</label>
                      <textarea
                        rows={2}
                        value={catEditing.data.description}
                        onChange={(e) => setCatEditing({ ...catEditing, data: { ...catEditing.data, description: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Category Hero Introduction (Category Page)</label>
                      <textarea
                        rows={4}
                        value={catEditing.data.intro}
                        onChange={(e) => setCatEditing({ ...catEditing, data: { ...catEditing.data, intro: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Category Image Alt Text</label>
                      <input
                        type="text"
                        value={catEditing.data.imageAlt}
                        onChange={(e) => setCatEditing({ ...catEditing, data: { ...catEditing.data, imageAlt: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-1">
                      <input
                        type="checkbox"
                        checked={catEditing.data.isVisible}
                        onChange={(e) => setCatEditing({ ...catEditing, data: { ...catEditing.data, isVisible: e.target.checked } })}
                      />
                      Enable Category on Live Products Page
                    </label>
                  </div>
                </div>
              ) : (
                <SeoPanel
                  mode="category"
                  seo={catEditing.data.seo}
                  imageAlt={catEditing.data.imageAlt}
                  onImageAltChange={(alt) =>
                    setCatEditing({
                      ...catEditing,
                      data: { ...catEditing.data, imageAlt: alt, seo: { ...catEditing.data.seo, imageAlt: alt } },
                    })
                  }
                  contextData={{
                    id: catEditing.data.id,
                    name: catEditing.data.name,
                  }}
                  onChange={(updatedSeo) =>
                    setCatEditing({
                      ...catEditing,
                      data: { ...catEditing.data, seo: updatedSeo },
                    })
                  }
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
              <div>
                {!catEditing.isNew && catEditing.data.isPublished && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/products/categories/${catEditing.data.id}/discard`, { method: 'POST' });
                      setCatEditing(null);
                      await load();
                      showToast('Reverted category draft to published version.');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset to Published
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {!catEditing.isNew && (
                  <button
                    type="button"
                    onClick={() => window.open(`/api/preview/category/${catEditing.data.slug}?mode=draft`, '_blank')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-sky-600" /> Preview Page
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveCategory('draft')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                >
                  <Save className="h-3.5 w-3.5" /> Save as Draft
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveCategory('approval')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Globe className="h-3.5 w-3.5" /> Submit for Approval
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveCategory('publish')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Globe className="h-3.5 w-3.5" /> Save &amp; Publish Live
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Media Picker (shared for Products & Categories) */}
      <MediaPickerModal
        open={Boolean(mediaTarget)}
        currentImageUrl={openMediaUrl()}
        onClose={() => setMediaTarget(null)}
        onSelect={(file) => {
          if (!mediaTarget) return;
          if (mediaTarget.kind === 'product-main' && editing) {
            setEditing({
              ...editing,
              data: {
                ...editing.data,
                image: file.file_path,
                imageWidth: file.width,
                imageHeight: file.height,
                imageAlt: editing.data.imageAlt || file.alt_text,
              },
            });
          } else if (mediaTarget.kind === 'product-gallery' && editing) {
            const existing = editing.data.additionalImages || [];
            if (!existing.includes(file.file_path)) {
              setEditing({
                ...editing,
                data: { ...editing.data, additionalImages: [...existing, file.file_path] },
              });
            }
          } else if (mediaTarget.kind === 'category-card' && catEditing) {
            setCatEditing({
              ...catEditing,
              data: {
                ...catEditing.data,
                image: file.file_path,
                imageAlt: catEditing.data.imageAlt || file.alt_text,
              },
            });
          } else if (mediaTarget.kind === 'category-banner' && catEditing) {
            setCatEditing({
              ...catEditing,
              data: { ...catEditing.data, bannerImage: file.file_path },
            });
          }
          setMediaTarget(null);
        }}
      />

      {/* Quick Product Preview Modal */}
      {previewProd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Product Quick Preview</h3>
              <button onClick={() => setPreviewProd(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <img src={resolveAssetUrl(previewProd.image)} alt={previewProd.name} className="rounded-xl border border-slate-200 object-cover aspect-[4/3] w-full" />
              <div>
                <span className="inline-block rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#123D64]">
                  {previewProd.category} {previewProd.subcategory ? `• ${previewProd.subcategory}` : ''}
                </span>
                <h4 className="mt-2 text-lg font-bold text-[#123D64]">{previewProd.name}</h4>
                <p className="mt-1.5 text-xs text-slate-600">{previewProd.shortDesc}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Product Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Product?"
        message={`Permanently remove "${deleteTarget?.draft.name}" from the product catalog?`}
        confirmLabel="Delete Product"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await apiRequest(`/api/products/${deleteTarget.id}`, { method: 'DELETE' });
            setDeleteTarget(null);
            await load();
            showToast('Product deleted.');
          }
        }}
      />

      {/* Delete Category Confirmation */}
      {catDeleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <h3 className="text-base font-bold text-slate-900">Delete Category &ldquo;{catDeleteTarget.name}&rdquo;?</h3>
            {catDeleteTarget.productCount > 0 ? (
              <div className="mt-3 space-y-3">
                <p className="text-xs text-slate-600">
                  This category currently contains <strong>{catDeleteTarget.productCount}</strong> product(s). Select another category to safely reassign them before deleting:
                </p>
                <select
                  value={catReassignTo}
                  onChange={(e) => setCatReassignTo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  {categories.filter((c) => c.id !== catDeleteTarget.id).map((c) => (
                    <option key={c.id} value={c.slug}>{c.name}</option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-600">
                Permanently remove the empty &ldquo;{catDeleteTarget.name}&rdquo; category and its route?
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCatDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={catDeleteTarget.productCount > 0 && !catReassignTo}
                onClick={async () => {
                  const q = catDeleteTarget.productCount > 0 && catReassignTo ? `?reassignTo=${encodeURIComponent(catReassignTo)}` : '';
                  await apiRequest(`/api/products/categories/${catDeleteTarget.id}${q}`, { method: 'DELETE' });
                  setCatDeleteTarget(null);
                  await load();
                  showToast('Category deleted.');
                }}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
