import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import {
  Layers, Sparkles, Search, History, Eye, EyeOff, Copy, Trash2,
  ArrowUp, ArrowDown, Plus, Edit3, Monitor, Tablet, Smartphone, X, RotateCcw
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { PageRecord, PageSection, PageSeo, PageSummary } from '../types';
import { PublishBar } from '../components/PublishBar';
import { SectionEditorDrawer } from '../components/SectionEditorDrawer';
import { VisualEditor } from '../components/VisualEditor';
import { SeoPanel } from '../components/SeoPanel';
import { ConfirmModal } from '../components/ConfirmModal';
import { clearVisualSessionStorage } from '../utils/visualSessionStorage';

export function PageEditorPage() {
  const { slug = 'home' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [page, setPage] = useState<PageRecord | null>(null);
  const [allPages, setAllPages] = useState<PageSummary[]>([]);
  const [versions, setVersions] = useState<any[]>([]);
  const [sections, setSections] = useState<PageSection[]>([]);
  const [footerConfig, setFooterConfig] = useState<any>({});
  const [footerDirty, setFooterDirty] = useState(false);
  const [undoStack, setUndoStack] = useState<PageSection[][]>([]);
  const [redoStack, setRedoStack] = useState<PageSection[][]>([]);
  const [seo, setSeo] = useState<PageSeo | null>(null);
  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'sections' | 'visual' | 'seo' | 'history'>(
    initialTabParam === 'visual' ? 'visual' : initialTabParam === 'seo' ? 'seo' : 'sections'
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [hasUnsavedLocal, setHasUnsavedLocal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState('');
  const [previewRefreshKey, setPreviewRefreshKey] = useState(0);

  // Modals
  const [deleteTarget, setDeleteTarget] = useState<PageSection | null>(null);
  const [sectionPreview, setSectionPreview] = useState<PageSection | null>(null);
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const selectedSecObj = sections.find((s) => s.id === selectedSectionId);
  const activeUpdateId = searchParams.get('updateId') || '';

  const applyLastSavedState = async (options: { showLoader: boolean; preserveActiveTab?: boolean }) => {
    const { showLoader, preserveActiveTab = false } = options;
    if (showLoader) setLoading(true);
    try {
      const [res, listRes, designRes] = await Promise.all([
        apiRequest<{ page: PageRecord; versions: any[] }>(`/api/pages/${slug}`),
        apiRequest<{ pages: PageSummary[] }>('/api/pages'),
        apiRequest<any>('/api/design'),
      ]);

      let loadedSections = [...res.page.draftSections].sort((a, b) => (a.order || 0) - (b.order || 0));
      let loadedSeo = res.page.draftSeo;
      let targetSec = searchParams.get('section') || '';

      if (activeUpdateId) {
        try {
          const updRes = await apiRequest<{ item: any }>(`/api/publishing-manager/${activeUpdateId}`);
          if (updRes.item?.payload?.sections) {
            loadedSections = [...updRes.item.payload.sections].sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
          }
          if (updRes.item?.payload?.seo) {
            loadedSeo = updRes.item.payload.seo;
          }
          if (!targetSec && updRes.item?.sectionId) {
            targetSec = updRes.item.sectionId;
          }
        } catch (err: any) {
          // Only fall back when initial-loading an expired/deleted updateId; fail loudly during explicit discard
          if (!showLoader) throw err;
        }
      }

      const loadedFooter = designRes?.footer_config?.draft || {};
      await clearVisualSessionStorage(slug);

      setPage(res.page);
      setAllPages(listRes.pages || []);
      setVersions(res.versions);
      setFooterConfig(loadedFooter);
      setFooterDirty(false);
      setUndoStack([]);
      setRedoStack([]);
      setSections(loadedSections);
      setSeo(loadedSeo);
      setSelectedSectionId(targetSec && loadedSections.some((s) => s.id === targetSec) ? targetSec : loadedSections[0]?.id || '');
      if (!preserveActiveTab && targetSec === 'seo') setActiveTab('seo');
      setHasUnsavedLocal(false);
      setPreviewRefreshKey((k) => k + 1);
      return { loadedSections, loadedSeo, loadedFooter };
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  const loadPage = () => applyLastSavedState({ showLoader: true });

  const handleDiscardUnsavedChanges = async () => {
    const hadDirty = hasUnsavedLocal || footerDirty;
    const discardedSections = sections;
    const discardedSeo = seo;
    const discardedFooter = footerConfig;
    const saved = await applyLastSavedState({ showLoader: false, preserveActiveTab: true });
    if (hadDirty && saved) {
      await apiRequest('/api/history/record-discard', {
        method: 'POST',
        json: {
          pageSlug: slug,
          prevSections: saved.loadedSections,
          discardedSections,
          prevSeo: saved.loadedSeo,
          discardedSeo,
          prevFooter: footerDirty ? saved.loadedFooter : null,
          discardedFooter: footerDirty ? discardedFooter : null,
        },
      }).catch(() => {});
    }
    showToast('Unsaved changes discarded. Restored last saved version.');
  };

  useEffect(() => {
    loadPage();
  }, [slug, activeUpdateId]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (hasUnsavedLocal) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedLocal]);

  const buildApprovalBody = () => {
    const secName = activeTab === 'seo'
      ? 'SEO Settings'
      : selectedSecObj?.name || 'Full Page Content';
    const secId = activeTab === 'seo' ? 'seo' : (selectedSecObj?.id || '');
    return {
      updateId: activeUpdateId || undefined,
      title: `${page?.title || slug} — ${secName}`,
      targetType: 'page',
      targetId: page?.slug || slug,
      pageSlug: page?.slug || slug,
      pageName: page?.title || slug,
      sectionId: secId,
      sectionName: secName,
      previewSlug: page?.slug || slug,
      payload: { sections, seo },
    };
  };

  const handleSaveDraft = async (summary = 'Saved page draft') => {
    if (!page) return;
    setSaving(true);
    try {
      await apiRequest('/api/publishing-manager/save-draft', {
        method: 'POST',
        json: buildApprovalBody(),
      });
      if (footerDirty) {
        await apiRequest('/api/publishing-manager/save-draft', {
          method: 'POST',
          json: {
            title: 'Footer Visual Styling & Content Update',
            targetType: 'site_configs',
            targetId: 'footer_config',
            pageSlug: page.slug,
            pageName: 'Footer',
            sectionId: 'footer',
            sectionName: 'Footer (Global)',
            previewSlug: page.slug,
            payload: { configs: { footer_config: footerConfig } },
          },
        });
        setFooterDirty(false);
      }
      setHasUnsavedLocal(false);
      setPage({ ...page, hasUnpublishedChanges: true, updatedAt: new Date().toISOString() });
      setPreviewRefreshKey((k) => k + 1);
      showToast(`${summary} — added to Drafts in Content Approval & Publishing Manager.`);
      const res = await apiRequest<{ versions: any[] }>(`/api/pages/${page.slug}`);
      setVersions(res.versions);
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!page) return;
    setPublishing(true);
    try {
      await apiRequest('/api/publishing-manager/submit', {
        method: 'POST',
        json: buildApprovalBody(),
      });
      if (footerDirty) {
        await apiRequest('/api/publishing-manager/submit', {
          method: 'POST',
          json: {
            title: 'Footer Visual Styling & Content Update',
            targetType: 'site_configs',
            targetId: 'footer_config',
            pageSlug: page.slug,
            pageName: 'Footer',
            sectionId: 'footer',
            sectionName: 'Footer (Global)',
            previewSlug: page.slug,
            payload: { configs: { footer_config: footerConfig } },
          },
        });
        setFooterDirty(false);
      }
      setHasUnsavedLocal(false);
      await loadPage();
      showToast(`${page.title} submitted for Approval in Content Approval & Publishing Manager!`);
    } finally {
      setPublishing(false);
    }
  };

  const handleDiscardLocal = async () => {
    if (!page) return;
    try {
      await handleDiscardUnsavedChanges();
    } catch (err: any) {
      showToast(err?.message || 'Failed to discard unsaved changes and reload last saved version.');
    }
  };

  const handleResetToPublished = async () => {
    if (!page) return;
    const res = await apiRequest<{ sections: PageSection[]; seo: PageSeo }>(`/api/pages/${page.slug}/discard`, {
      method: 'POST',
    });
    setSections([...res.sections].sort((a, b) => (a.order || 0) - (b.order || 0)));
    setSeo(res.seo);
    setHasUnsavedLocal(false);
    setPage({ ...page, hasUnpublishedChanges: false });
    setPreviewRefreshKey((k) => k + 1);
    showToast('Reset to previously published version.');
  };

  const commitSectionsChange = (nextSections: PageSection[]) => {
    setUndoStack((prev) => [...prev.slice(-39), JSON.parse(JSON.stringify(sections))]);
    setRedoStack([]);
    setSections(nextSections);
    setHasUnsavedLocal(true);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnapshot = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, JSON.parse(JSON.stringify(sections))]);
    setUndoStack((u) => u.slice(0, -1));
    setSections(prevSnapshot);
    setHasUnsavedLocal(true);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnapshot = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, JSON.parse(JSON.stringify(sections))]);
    setRedoStack((r) => r.slice(0, -1));
    setSections(nextSnapshot);
    setHasUnsavedLocal(true);
  };

  const updateSection = (updated: PageSection) => {
    commitSectionsChange(sections.map((s) => (s.id === updated.id ? updated : s)));
  };

  const reorderSections = (reordered: PageSection[]) => {
    commitSectionsChange(reordered);
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    commitSectionsChange(copy.map((s, i) => ({ ...s, order: i + 1 })));
  };

  const duplicateSection = (sec: PageSection) => {
    const clone: PageSection = {
      ...JSON.parse(JSON.stringify(sec)),
      id: `${sec.id}-copy-${Date.now().toString(36)}`,
      type: 'custom',
      selector: '',
      name: `${sec.name} (Copy)`,
      locked: false,
      order: sections.length + 1,
    };
    commitSectionsChange([...sections, clone]);
    setSelectedSectionId(clone.id);
  };

  const addNewSection = (preset: 'standard' | 'cards' | 'cta' = 'standard') => {
    const isCards = preset === 'cards';
    const isCta = preset === 'cta';
    const newSec: PageSection = {
      id: `custom-${Date.now().toString(36)}`,
      type: 'custom',
      selector: '',
      name: isCta ? 'Call To Action Banner' : isCards ? 'Feature Grid Section' : 'New Custom Section',
      visible: true,
      locked: false,
      order: sections.length + 1,
      controls: {
        hasBadge: true,
        hasHeading: true,
        hasParagraphs: true,
        hasButtons: true,
        hasImages: true,
        hasItems: isCards,
      },
      content: {
        badge: 'VEDANTA INTERNATIONAL',
        heading: isCta ? 'Partner With Us for Reliable Global Exports' : isCards ? 'Why Global Importers Trust Us' : 'New Section Heading',
        paragraphs: [
          isCta
            ? 'Request export-grade specifications, FOB/CIF quotes, and bulk container schedules directly from our team.'
            : 'Add your section description here.',
        ],
        buttons: [{ text: 'Contact Us', link: 'contact.html', style: 'primary', size: 'md' }],
        items: isCards
          ? [
              { title: 'Certified Export Quality', description: 'Strict multi-stage cleaning, grading, and moisture checks.' },
              { title: 'Worldwide Logistics', description: 'Flexible FCL/LCL shipping to 40+ international ports.' },
              { title: 'Custom Packaging', description: 'Private-label bulk bags, cartons, and retail pouches.' },
            ]
          : [],
        stats: [],
      },
      images: [],
      design: isCta
        ? { backgroundColor: '#123D64', textColor: '#FFFFFF', headingColor: '#FFFFFF', alignment: 'center' }
        : { backgroundColor: '#FFFFFF', alignment: isCards ? 'center' : 'left' },
      layout: {
        paddingTop: '64px',
        paddingBottom: '64px',
        maxWidth: '1240px',
        sectionWidth: '100%',
        ...(isCards ? { displayMode: 'grid', gridColumns: '3', gap: '24px' } : {}),
      },
      responsive: {
        desktop: { fontSize: '', imageWidth: '', imageHeight: '', sectionHeight: '', sectionWidth: '', padding: '', margin: '', alignment: '', columns: '', visible: true, imagePosition: 'center center' },
        tablet: { fontSize: '', imageWidth: '', imageHeight: '', sectionHeight: '', sectionWidth: '', padding: '', margin: '', alignment: '', columns: isCards ? '2' : '', visible: true, imagePosition: 'center center' },
        mobile: { fontSize: '', imageWidth: '', imageHeight: '', sectionHeight: '', sectionWidth: '', padding: '', margin: '', alignment: '', columns: isCards ? '1' : '', visible: true, imagePosition: 'center center' },
      },
    };
    commitSectionsChange([...sections, newSec]);
    setSelectedSectionId(newSec.id);
  };

  const deleteSectionImmediate = (sec: PageSection) => {
    const next = sections.filter((s) => s.id !== sec.id);
    commitSectionsChange(next);
    if (selectedSectionId === sec.id) setSelectedSectionId(next[0]?.id || '');
  };

  if (loading || !page || !seo) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading {slug} page editor...</div>;
  }

  const activeSection = sections.find((s) => s.id === selectedSectionId) || sections[0];

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Page Title & Quick Switcher between the 5 Pages */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Page Editor</span>
            <span>/</span>
            <span className="font-mono">{page.fileName}</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">{page.title} Editor</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          {(allPages.length > 0 ? allPages : [
            { slug: 'home', title: 'Home' },
            { slug: 'about', title: 'About Us' },
            { slug: 'products', title: 'Products' },
            { slug: 'blog', title: 'Blog' },
            { slug: 'contact', title: 'Contact Us' },
          ]).map((item) => (
            <Link
              key={item.slug}
              to={`/pages/${item.slug}`}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                slug === item.slug ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {item.title}
            </Link>
          ))}
          <Link
            to="/pages"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-50"
          >
            <Plus className="h-3.5 w-3.5" /> Add New Page
          </Link>
        </div>
      </div>

      {/* Save / Preview / Publish Controls */}
      <PublishBar
        hasUnsavedLocal={hasUnsavedLocal}
        hasUnpublishedDraft={page.hasUnpublishedChanges}
        saving={saving}
        publishing={publishing}
        lastSavedAt={page.updatedAt}
        lastPublishedAt={page.publishedAt}
        onSaveDraft={() => handleSaveDraft()}
        onPreview={async () => {
          if (hasUnsavedLocal) await handleSaveDraft('Auto-saved before preview');
          setFullPreviewOpen(true);
        }}
        onPublish={handlePublish}
        onCancelLocal={handleDiscardLocal}
        onResetToPublished={handleResetToPublished}
      />

      {/* Unified Page Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'sections', label: `Sections & Content (${sections.length})`, icon: Layers },
          { id: 'visual', label: 'Live Visual Editor', icon: Sparkles },
          { id: 'seo', label: `${page.title} SEO`, icon: Search },
          { id: 'history', label: `Version History (${versions.length})`, icon: History },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as any)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active ? 'bg-[#123D64] text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SECTIONS & UNIFIED SECTION EDITOR */}
      {activeTab === 'sections' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Ordered List of Sections */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Page Sections (Website Order)</h2>
              <div className="flex items-center gap-1.5">
                {slug === 'products' && (
                  <Link
                    to="/product-sections"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    <Layers className="h-3.5 w-3.5" /> Product Page Sections
                  </Link>
                )}
                {slug === 'contact' && (
                  <Link
                    to="/contact-manager"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    <Layers className="h-3.5 w-3.5" /> Contact Form &amp; Details Manager
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => addNewSection('standard')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Plus className="h-3.5 w-3.5" /> Add New Section
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {(slug === 'contact' ? sections.filter((s) => s.id !== 'contact-main') : sections).map((sec, idx) => {
                const isSelected = activeSection?.id === sec.id;
                return (
                  <div
                    key={sec.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      isSelected
                        ? 'border-sky-500 bg-sky-50/40 ring-2 ring-sky-100'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    } ${!sec.visible ? 'opacity-65' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedSectionId(sec.id)}
                        className="text-left flex-1"
                      >
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1.5 text-[11px] font-bold text-slate-600">
                            {idx + 1}
                          </span>
                          <span className="text-sm font-bold text-slate-900">{sec.name}</span>
                          {!sec.visible && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">Hidden</span>
                          )}
                        </div>
                        {sec.content?.heading && (
                          <p className="mt-1 text-xs text-slate-500 line-clamp-1">{sec.content.heading}</p>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedSectionId(sec.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                      >
                        <Edit3 className="h-3 w-3" /> Edit
                      </button>
                    </div>

                    {/* Section Actions Bar */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => updateSection({ ...sec, visible: !sec.visible })}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        title={sec.visible ? 'Hide Section' : 'Show Section'}
                      >
                        {sec.visible ? <Eye className="h-3 w-3 text-emerald-600" /> : <EyeOff className="h-3 w-3 text-slate-400" />}
                        {sec.visible ? 'Visible' : 'Hidden'}
                      </button>

                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        title="Move Up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sections.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        title="Move Down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => duplicateSection(sec)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3 w-3" /> Duplicate
                      </button>

                      <button
                        type="button"
                        onClick={() => setSectionPreview(sec)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3 w-3 text-sky-600" /> Section Preview
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(sec)}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                  </div>
                );
              })}

              {slug === 'contact' && (
                <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-sky-800">
                    Managed Contact Us Sections
                  </div>
                  <div className="space-y-2 text-xs text-slate-700">
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2">
                      <div>
                        <span className="font-bold text-slate-900">2. Business Inquiry Form</span>
                        <div className="text-[11px] text-slate-500">Fields, country/calling-code dropdowns &amp; email alerts</div>
                      </div>
                      <Link to="/contact-manager" className="shrink-0 font-semibold text-sky-700 hover:underline">
                        Edit &rarr;
                      </Link>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2">
                      <div>
                        <span className="font-bold text-slate-900">3. Our Company Details (4 Cards)</span>
                        <div className="text-[11px] text-slate-500">Email, Phone, Office Address &amp; Business Hours</div>
                      </div>
                      <Link to="/contact-manager" className="shrink-0 font-semibold text-sky-700 hover:underline">
                        Edit &rarr;
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Complete Section Editor */}
          <div className="lg:col-span-7">
            {activeSection ? (
              <div className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-130px)] flex flex-col">
                <SectionEditorDrawer
                  key={activeSection.id}
                  section={activeSection}
                  onChange={updateSection}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                Select any section on the left to edit its content, design, layout, images, and responsive rules.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FULL-SCREEN LIVE VISUAL WEBSITE EDITOR */}
      {activeTab === 'visual' && (
        <VisualEditor
          pageSlug={page.slug}
          pageTitle={page.title}
          allPages={allPages}
          sections={sections}
          footerConfig={footerConfig}
          refreshKey={previewRefreshKey}
          hasUnsavedLocal={hasUnsavedLocal}
          saving={saving}
          submitting={publishing}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onSelectPage={(nextSlug) => {
            setUndoStack([]);
            setRedoStack([]);
            setFooterDirty(false);
            setHasUnsavedLocal(false);
            navigate(`/pages/${nextSlug}?tab=visual`);
          }}
          onUpdateSection={updateSection}
          onUpdateFooterConfig={(nextFooter) => {
            setFooterConfig(nextFooter);
            setFooterDirty(true);
            setHasUnsavedLocal(true);
          }}
          onReorderSections={reorderSections}
          onAddSection={addNewSection}
          onDuplicateSection={duplicateSection}
          onDeleteSection={deleteSectionImmediate}
          onSaveDraft={() => handleSaveDraft('Saved from Live Visual Editor')}
          onSubmitForApproval={handlePublish}
          onDiscardChanges={handleDiscardUnsavedChanges}
          onExit={() => {
            setActiveTab('sections');
            setSearchParams({});
          }}
        />
      )}

      {/* TAB 3: PAGE SEO */}
      {activeTab === 'seo' && (
        <SeoPanel
          mode="page"
          seo={seo}
          onChange={(updated) => {
            setSeo(updated);
            setHasUnsavedLocal(true);
          }}
        />
      )}

      {/* TAB 4: PAGE VERSION HISTORY */}
      {activeTab === 'history' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Saved Versions for {page.title}</h3>
            <Link
              to={`/history?tab=versions&slug=${page.slug}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
            >
              <History className="h-3.5 w-3.5" /> Open Full Change &amp; Version History
            </Link>
          </div>
          {versions.length === 0 ? (
            <p className="text-xs text-slate-500">No version snapshots recorded for this page yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {versions.map((v) => (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase mr-2 ${v.action === 'publish' ? 'bg-emerald-100 text-emerald-700' : 'bg-sky-100 text-sky-700'}`}>
                      {v.action}
                    </span>
                    <span className="font-semibold text-slate-800">{v.changed_summary}</span>
                    <div className="text-slate-400 mt-0.5">
                      {new Date(v.created_at).toLocaleString()} • by {v.created_by}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await apiRequest<{ sections: PageSection[]; seo: PageSeo }>(`/api/pages/${page.slug}/reset-version/${v.id}`, {
                          method: 'POST',
                        });
                        setSections([...res.sections].sort((a, b) => (a.order || 0) - (b.order || 0)));
                        setSeo(res.seo);
                        setHasUnsavedLocal(false);
                        setPreviewRefreshKey((k) => k + 1);
                        showToast('Loaded version into draft.');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restore to Draft
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Restore this ${page.title} version directly to the live website? An automatic backup will be created.`)) return;
                        await apiRequest(`/api/history/page-versions/${v.id}/restore`, { method: 'POST' });
                        await loadPage();
                        showToast(`Restored ${page.title} live version!`);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restore Live
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirm Delete Section */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Section?"
        message={`Remove "${deleteTarget?.name}" from this page draft? You can restore from Version History or Reset to Saved before publishing.`}
        confirmLabel="Delete Section"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const next = sections.filter((s) => s.id !== deleteTarget.id);
            setSections(next);
            if (selectedSectionId === deleteTarget.id) setSelectedSectionId(next[0]?.id || '');
            setHasUnsavedLocal(true);
            setDeleteTarget(null);
          }
        }}
      />

      {/* Section Preview Modal */}
      {sectionPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-bold uppercase text-sky-600">{sectionPreview.type}</span>
                <h3 className="text-base font-bold text-slate-900">Section Preview — {sectionPreview.name}</h3>
              </div>
              <button onClick={() => setSectionPreview(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div
              className="mt-4 rounded-xl border border-slate-200 p-6"
              style={{
                backgroundColor: sectionPreview.design.backgroundColor || '#F8F8F8',
                color: sectionPreview.design.textColor || '#243447',
                textAlign: (sectionPreview.design.alignment as any) || 'left',
              }}
            >
              {sectionPreview.content.badge && (
                <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-[#123D64] mb-2">
                  {sectionPreview.content.badge}
                </span>
              )}
              {sectionPreview.content.heading && (
                <h2 className="text-2xl font-bold text-[#123D64] mb-2">{sectionPreview.content.heading}</h2>
              )}
              {sectionPreview.content.subheading && (
                <h4 className="text-base font-semibold text-sky-700 mb-2">{sectionPreview.content.subheading}</h4>
              )}
              {(sectionPreview.content.paragraphs || []).map((p, i) => (
                <p key={i} className="text-sm text-slate-700 mb-2">{p}</p>
              ))}
              {Array.isArray(sectionPreview.content.items) && sectionPreview.content.items.length > 0 && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {sectionPreview.content.items.slice(0, 6).map((it, idx) => (
                    <div key={idx} className="rounded-xl bg-white p-3 border border-slate-200 text-xs">
                      <div className="font-bold text-slate-900">{it.title || it.label}</div>
                      {it.description && <p className="mt-1 text-slate-600 line-clamp-2">{it.description}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full Responsive Page Preview Modal */}
      {fullPreviewOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/75 p-4 backdrop-blur-xs">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between rounded-t-2xl bg-white px-5 py-3 border-b border-slate-200">
            <div className="font-bold text-sm text-slate-900">
              Draft Preview — {page.title} ({page.fileName})
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-xl bg-slate-100 p-1">
                {[
                  { id: 'desktop', icon: Monitor, label: 'Desktop' },
                  { id: 'tablet', icon: Tablet, label: 'Tablet' },
                  { id: 'mobile', icon: Smartphone, label: 'Mobile' },
                ].map((d) => {
                  const Icon = d.icon;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setPreviewDevice(d.id as any)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        previewDevice === d.id ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {d.label}
                    </button>
                  );
                })}
              </div>
              <button onClick={() => setFullPreviewOpen(false)} className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="mx-auto flex-1 w-full max-w-7xl overflow-auto bg-slate-200 p-4 rounded-b-2xl flex justify-center">
            <iframe
              key={`modal-preview-${previewRefreshKey}`}
              src={`/api/preview/render/${page.slug}?mode=draft`}
              title="Full Responsive Preview"
              style={{ width: previewDevice === 'desktop' ? '100%' : previewDevice === 'tablet' ? '768px' : '390px' }}
              className="h-full min-h-[600px] rounded-xl bg-white shadow-xl border border-slate-300 transition-all"
            />
          </div>
        </div>
      )}
    </div>
  );
}
