import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus, GripVertical, Eye, EyeOff, Globe, Edit3, Trash2, ArrowUp, ArrowDown,
  Settings2, X, FilePlus2, Lock, CheckCircle2, Clock
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { PageSummary } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

function slugifyInput(val: string) {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[-\s]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function PagesManagerPage() {
  const navigate = useNavigate();
  const [pages, setPages] = useState<PageSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [toast, setToast] = useState('');

  // Add New Page Modal State
  const [addOpen, setAddOpen] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState({
    name: '',
    pageTitle: '',
    description: '',
    slug: '',
    layoutTemplate: 'standard',
    insertAfterSlug: 'about',
    showInNav: false,
    showInFooter: false,
  });
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');

  // Edit Page Settings Modal (Name, URL, Position, Publish/Unpublish)
  const [metaEdit, setMetaEdit] = useState<{
    origSlug: string;
    isCore: boolean;
    title: string;
    slug: string;
    description: string;
    insertAfterSlug: string;
    showInNav: boolean;
    showInFooter: boolean;
    isPublished: boolean;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<PageSummary | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const loadPages = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ pages: PageSummary[] }>('/api/pages');
      setPages(res.pages);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPages();
  }, []);

  const persistOrder = async (nextPages: PageSummary[]) => {
    setPages(nextPages);
    await apiRequest('/api/pages/reorder', {
      method: 'PUT',
      json: { orderedSlugs: nextPages.map((p) => p.slug) },
    });
    showToast('Page navigation order updated.');
  };

  const movePage = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    const copy = [...pages];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await persistOrder(copy);
  };

  const handleCreatePage = async (openEditorAfter: boolean, submitForApproval: boolean) => {
    setFormError('');
    setCreating(true);
    try {
      const res = await apiRequest<{ page: PageSummary }>('/api/pages', {
        method: 'POST',
        json: {
          ...form,
          pageTitle: form.pageTitle || form.name,
          publishNow: false,
        },
      });
      const fullPage = await apiRequest<{ page: any }>(`/api/pages/${res.page.slug}`);
      await apiRequest(submitForApproval ? '/api/publishing-manager/submit' : '/api/publishing-manager/save-draft', {
        method: 'POST',
        json: {
          title: `New Page — ${res.page.title}`,
          targetType: 'page',
          targetId: res.page.slug,
          pageSlug: res.page.slug,
          pageName: res.page.title,
          sectionId: 'page_settings',
          sectionName: 'Full New Page & Navigation',
          previewSlug: res.page.slug,
          payload: {
            sections: fullPage.page.draftSections,
            seo: fullPage.page.draftSeo,
            meta: {
              title: res.page.title,
              description: res.page.description,
              showInNav: form.showInNav,
              showInFooter: form.showInFooter,
              isPublished: true,
            },
          },
        },
      });
      setAddOpen(false);
      setForm({
        name: '',
        pageTitle: '',
        description: '',
        slug: '',
        layoutTemplate: 'standard',
        insertAfterSlug: 'about',
        showInNav: false,
        showInFooter: false,
      });
      setSlugTouched(false);
      await loadPages();
      showToast(
        submitForApproval
          ? `Created "${res.page.title}" and submitted for Approval!`
          : `Created "${res.page.title}" and saved to Drafts!`
      );
      if (openEditorAfter) {
        navigate(`/pages/${res.page.slug}`);
      }
    } catch (err: any) {
      setFormError(err.message || 'Failed to create page');
    } finally {
      setCreating(false);
    }
  };

  const toggleMeta = async (p: PageSummary, patch: Record<string, any>) => {
    const full = await apiRequest<{ page: any }>(`/api/pages/${p.slug}`);
    const pageRec = full.page;
    await apiRequest('/api/publishing-manager/submit', {
      method: 'POST',
      json: {
        title: `${p.title} — Page Visibility & Navigation Update`,
        targetType: 'page',
        targetId: p.slug,
        pageSlug: p.slug,
        pageName: p.title,
        sectionId: 'page_settings',
        sectionName: 'Navigation & Visibility Settings',
        previewSlug: p.slug,
        payload: {
          sections: pageRec.draftSections,
          seo: pageRec.draftSeo,
          meta: {
            title: p.title,
            description: p.description,
            showInNav: patch.showInNav !== undefined ? patch.showInNav : p.showInNav,
            showInFooter: patch.showInFooter !== undefined ? patch.showInFooter : p.showInFooter,
            isPublished: patch.isPublished !== undefined ? patch.isPublished : p.isPublished,
          },
        },
      },
    });
    showToast(`Submitted "${p.title}" visibility update for Approval!`);
  };

  // Preview of public main nav links (only published + showInNav)
  const liveNavPages = pages.filter((p) => p.isPublished && p.showInNav);

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pages &amp; Navigation Position Management</h1>
          <p className="text-xs text-slate-500">
            Manage your website pages, drag-and-drop navigation order, control header/footer visibility, or create new pages when needed.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormError('');
            setAddOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-sky-700"
        >
          <Plus className="h-4 w-4" /> Add New Page
        </button>
      </div>

      {/* Live Navigation Preview Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
          Public Main Navigation Preview (Published &amp; Visible Pages)
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#C8E0F0] px-4 py-2.5">
          {liveNavPages.map((p, i) => (
            <React.Fragment key={p.id}>
              {i > 0 && <span className="text-slate-500/60 text-xs">|</span>}
              <span className="text-xs font-bold text-[#123D64]">{p.title}</span>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Pages Table with Drag-and-Drop */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 bg-slate-50 px-5 py-3 flex items-center justify-between text-xs text-slate-600">
          <span>Drag rows using the grip handle (or use Up/Down arrows) to rearrange menu positions.</span>
          <span className="font-semibold text-slate-800">{pages.length} Total Pages</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading pages...</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pages.map((p, idx) => (
              <div
                key={p.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={async () => {
                  if (dragIdx === null || dragIdx === idx) return;
                  const copy = [...pages];
                  const [moved] = copy.splice(dragIdx, 1);
                  copy.splice(idx, 0, moved);
                  setDragIdx(null);
                  await persistOrder(copy);
                }}
                className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition ${
                  dragIdx === idx ? 'bg-sky-50' : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center gap-3 min-w-[240px]">
                  <span className="cursor-grab text-slate-400 hover:text-slate-600" title="Drag to reorder">
                    <GripVertical className="h-4 w-4" />
                  </span>
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700">
                    {idx + 1}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{p.title}</span>
                      {p.isCore ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          <Lock className="h-2.5 w-2.5" /> Core Page
                        </span>
                      ) : (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                          Custom Page
                        </span>
                      )}
                      {p.isPublished ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-2.5 w-2.5" /> Published
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                          <Clock className="h-2.5 w-2.5" /> Draft
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-400">
                      /{p.fileName} • {p.sectionCount} sections
                    </div>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleMeta(p, { showInNav: !p.showInNav })}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                      p.showInNav ? 'border-sky-200 bg-sky-50 text-sky-800' : 'border-slate-200 bg-white text-slate-500'
                    }`}
                    title="Toggle visibility in Main Header Navigation"
                  >
                    {p.showInNav ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    Header Nav
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleMeta(p, { showInFooter: !p.showInFooter })}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                      p.showInFooter ? 'border-sky-200 bg-sky-50 text-sky-800' : 'border-slate-200 bg-white text-slate-500'
                    }`}
                    title="Toggle visibility in Footer Navigation"
                  >
                    {p.showInFooter ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    Footer Nav
                  </button>

                  {!p.isCore && (
                    <button
                      type="button"
                      onClick={() => toggleMeta(p, { isPublished: !p.isPublished })}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                        p.isPublished ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      {p.isPublished ? 'Unpublish' : 'Publish'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => movePage(idx, -1)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    title="Move Up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === pages.length - 1}
                    onClick={() => movePage(idx, 1)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    title="Move Down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const prevPage = idx === 0 ? '__first__' : pages[idx - 1].slug;
                      setMetaEdit({
                        origSlug: p.slug,
                        isCore: p.isCore,
                        title: p.title,
                        slug: p.slug,
                        description: p.description,
                        insertAfterSlug: prevPage,
                        showInNav: p.showInNav,
                        showInFooter: p.showInFooter,
                        isPublished: p.isPublished,
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Settings2 className="h-3.5 w-3.5" /> Settings
                  </button>

                  <a
                    href={`/api/preview/render/${p.slug}?mode=draft`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-sky-600 hover:bg-slate-100"
                    title="Preview Page"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </a>

                  <Link
                    to={`/pages/${p.slug}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-700"
                  >
                    <Edit3 className="h-3 w-3" /> Edit Page
                  </Link>

                  {!p.isCore && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                      title="Delete Page"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ADD NEW PAGE MODAL */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <FilePlus2 className="h-5 w-5 text-sky-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Create New Website Page</h3>
                  <p className="text-xs text-slate-500">Saved as Draft by default — won’t appear publicly until you choose to show &amp; publish it.</p>
                </div>
              </div>
              <button onClick={() => setAddOpen(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700">{formError}</div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Page Name (Menu Label) *</label>
                  <input
                    type="text"
                    placeholder="e.g. Our Services"
                    value={form.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        name: val,
                        pageTitle: prev.pageTitle || val,
                        slug: slugTouched ? prev.slug : slugifyInput(val),
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Page Title (Heading &amp; SEO) *</label>
                  <input
                    type="text"
                    placeholder="e.g. Our Global Export Services"
                    value={form.pageTitle}
                    onChange={(e) => setForm({ ...form, pageTitle: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Page URL / Slug *</label>
                <div className="flex items-center rounded-xl border border-slate-200 overflow-hidden">
                  <span className="bg-slate-50 px-3 py-2 font-mono text-slate-500 border-r border-slate-200">
                    https://vedantinternational.com/
                  </span>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm({ ...form, slug: slugifyInput(e.target.value) });
                    }}
                    placeholder="our-services"
                    className="flex-1 px-3 py-2 font-mono text-slate-800 focus:outline-none"
                  />
                  <span className="bg-slate-50 px-3 py-2 font-mono text-slate-500 border-l border-slate-200">.html</span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Page Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Brief description of what this page covers..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Choose Page Layout</label>
                  <select
                    value={form.layoutTemplate}
                    onChange={(e) => setForm({ ...form, layoutTemplate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="standard">Standard Corporate (Hero + Overview + Grid)</option>
                    <option value="hero_split">Hero + Split Overview Section</option>
                    <option value="hero_grid">Hero + Capabilities Grid</option>
                    <option value="blank">Blank Section Canvas</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Where Should This Page Appear in Navigation?</label>
                  <select
                    value={form.insertAfterSlug}
                    onChange={(e) => setForm({ ...form, insertAfterSlug: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="__first__">At Beginning (Before Home Page)</option>
                    {pages.map((p) => (
                      <option key={p.id} value={p.slug}>
                        After {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="font-bold text-slate-800">Navigation Visibility (Optional)</div>
                <label className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.showInNav}
                    onChange={(e) => setForm({ ...form, showInNav: e.target.checked })}
                  />
                  Show in Main Navigation Menu (only visible publicly once published)
                </label>
                <label className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.showInFooter}
                    onChange={(e) => setForm({ ...form, showInFooter: e.target.checked })}
                  />
                  Show in Footer Navigation (only visible publicly once published)
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => handleCreatePage(false, false)}
                className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => handleCreatePage(true, false)}
                className="rounded-xl bg-[#123D64] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3765]"
              >
                Save Draft &amp; Open Full Page Editor
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => handleCreatePage(true, true)}
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Submit for Approval &amp; Open Editor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT PAGE SETTINGS MODAL */}
      {metaEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Page Settings — {metaEdit.title}</h3>
              <button onClick={() => setMetaEdit(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Page Name</label>
              <input
                type="text"
                value={metaEdit.title}
                onChange={(e) => setMetaEdit({ ...metaEdit, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Page URL Slug</label>
              <input
                type="text"
                disabled={metaEdit.isCore}
                value={metaEdit.slug}
                onChange={(e) => setMetaEdit({ ...metaEdit, slug: slugifyInput(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono disabled:bg-slate-100 disabled:text-slate-500"
              />
              {metaEdit.isCore && <span className="text-[11px] text-slate-400">Core page URLs are locked to preserve existing links.</span>}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Page Position in Navigation</label>
              <select
                value={metaEdit.insertAfterSlug}
                onChange={(e) => setMetaEdit({ ...metaEdit, insertAfterSlug: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2"
              >
                <option value="__first__">First Position</option>
                {pages.filter((p) => p.slug !== metaEdit.origSlug).map((p) => (
                  <option key={p.id} value={p.slug}>After {p.title}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={metaEdit.showInNav}
                  onChange={(e) => setMetaEdit({ ...metaEdit, showInNav: e.target.checked })}
                />
                Show in Main Navigation
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={metaEdit.showInFooter}
                  onChange={(e) => setMetaEdit({ ...metaEdit, showInFooter: e.target.checked })}
                />
                Show in Footer Navigation
              </label>
              {!metaEdit.isCore && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={metaEdit.isPublished}
                    onChange={(e) => setMetaEdit({ ...metaEdit, isPublished: e.target.checked })}
                  />
                  Published (Live publicly)
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setMetaEdit(null)} className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-700">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/api/pages/${metaEdit.origSlug}/meta`, {
                    method: 'PATCH',
                    json: {
                      title: metaEdit.title,
                      slug: metaEdit.isCore ? undefined : metaEdit.slug,
                      description: metaEdit.description,
                      insertAfterSlug: metaEdit.insertAfterSlug,
                      showInNav: metaEdit.showInNav,
                      showInFooter: metaEdit.showInFooter,
                      isPublished: metaEdit.isPublished,
                    },
                  });
                  setMetaEdit(null);
                  await loadPages();
                  showToast('Page settings saved.');
                }}
                className="rounded-xl bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700"
              >
                Save Page Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE PAGE CONFIRMATION */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Custom Page?"
        message={`Permanently delete "${deleteTarget?.title}" (/${deleteTarget?.fileName}) and remove it from navigation?`}
        confirmLabel="Delete Page"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await apiRequest(`/api/pages/${deleteTarget.slug}`, { method: 'DELETE' });
            setDeleteTarget(null);
            await loadPages();
            showToast('Custom page deleted.');
          }
        }}
      />
    </div>
  );
}
