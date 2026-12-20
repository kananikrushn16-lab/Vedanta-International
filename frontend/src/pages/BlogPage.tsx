import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, Search, Edit3, Trash2, Copy, Eye, Calendar, Globe, Save, X,
  BookOpen, Tag, Image as ImageIcon, RotateCcw
} from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { BlogData, BlogWrapper } from '../types';
import { RichTextEditor } from '../components/RichTextEditor';
import { MediaPickerModal } from '../components/MediaPickerModal';
import { SeoPanel } from '../components/SeoPanel';
import { ConfirmModal } from '../components/ConfirmModal';

function blankBlog(): BlogData {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: '',
    title: '',
    slug: '',
    category: 'Products',
    date: today,
    dateFormatted: today,
    readTime: '1 min read',
    author: 'Vedanta International Trade Desk',
    image: 'assets/images/blog/indian-cumin-seeds.jpg',
    imageWidth: null,
    imageHeight: null,
    imageAlt: '',
    shortDesc: '',
    content: '<h2>Introduction</h2><p>Write your trade insight article here...</p>',
    status: 'draft',
    scheduledAt: null,
    seo: {
      seoTitle: '',
      metaDescription: '',
      urlSlug: '',
      focusKeyword: '',
      additionalKeywords: '',
      imageAlt: '',
      canonicalUrl: '',
      ogTitle: '',
      ogDescription: '',
      ogImage: '',
      articleSchemaEnabled: true,
    },
  };
}

export function BlogPage() {
  const [blogs, setBlogs] = useState<BlogWrapper[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ isNew: boolean; wrapperId?: string; data: BlogData } | null>(null);
  const [editorTab, setEditorTab] = useState<'content' | 'seo'>('content');
  const [mediaOpen, setMediaOpen] = useState(false);
  const [previewBlog, setPreviewBlog] = useState<BlogData | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BlogWrapper | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ categories: any[]; blogs: BlogWrapper[] }>('/api/blogs');
      setCategories(res.categories);
      setBlogs(res.blogs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = blogs.filter((b) => {
    const matchCat = filterCat === 'all' || b.category === filterCat;
    const matchQ = !search || `${b.draft.title} ${b.draft.shortDesc}`.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchQ;
  });

  const handleSave = async (intent: 'draft' | 'submit') => {
    if (!editing) return;
    setSaving(true);
    try {
      let wrapperId = editing.wrapperId;
      const payload = {
        ...editing.data,
        status: 'draft',
        scheduledAt: null,
      };
      if (editing.isNew) {
        const created = await apiRequest<{ id: string }>('/api/blogs', { method: 'POST', json: payload });
        wrapperId = created.id;
      } else if (wrapperId) {
        await apiRequest(`/api/blogs/${wrapperId}`, { method: 'PUT', json: payload });
      }
      if (wrapperId) {
        await apiRequest(intent === 'submit' ? '/api/publishing-manager/submit' : '/api/publishing-manager/save-draft', {
          method: 'POST',
          json: {
            title: `Blog Post — ${payload.title || 'Untitled Post'}`,
            targetType: 'blog',
            targetId: wrapperId,
            pageSlug: 'blog',
            pageName: 'Blog Page',
            sectionId: wrapperId,
            sectionName: payload.title || 'Blog Post',
            previewSlug: 'blog',
            payload: { blog: { ...payload, id: wrapperId } },
          },
        });
      }
      showToast(
        intent === 'submit'
          ? 'Blog post submitted for Approval in Content Approval & Publishing Manager!'
          : 'Blog post saved to Drafts!'
      );
      setEditing(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Blog Management</h1>
          <p className="text-xs text-slate-500">Create, edit, schedule, and publish trade insight articles with full rich-text &amp; Article SEO.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/pages/blog?tab=seo"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Globe className="h-3.5 w-3.5 text-sky-600" /> Blog Page SEO
          </Link>
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Tag className="h-3.5 w-3.5 text-sky-600" /> Categories ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setEditorTab('content');
              setEditing({ isNew: true, data: blankBlog() });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
          >
            <Plus className="h-4 w-4" /> Add New Blog
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterCat('all')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${filterCat === 'all' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
          >
            All ({blogs.length})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilterCat(c.name)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${filterCat === c.name ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search blog articles..."
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Blog Cards */}
      {loading ? (
        <div className="p-12 text-center text-sm text-slate-500">Loading blog articles...</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const b = item.draft;
            return (
              <div key={item.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white overflow-hidden hover:shadow-md transition">
                <div>
                  <div className="relative h-44 bg-slate-100">
                    <img src={resolveAssetUrl(b.image)} alt={b.imageAlt || b.title} className="h-full w-full object-cover" />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="rounded-lg bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">{b.category}</span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase text-white ${
                          item.status === 'published' ? 'bg-emerald-600' : item.status === 'scheduled' ? 'bg-indigo-600' : 'bg-amber-500'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="text-[11px] text-slate-400 mb-1">
                      {b.dateFormatted || b.date} • {b.readTime}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{b.title}</h3>
                    <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">{b.shortDesc}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 bg-slate-50/70 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditorTab('content');
                      setEditing({ isNew: false, wrapperId: item.id, data: JSON.parse(JSON.stringify(b)) });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewBlog(b)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-sky-600 hover:bg-slate-100"
                    title="Preview Blog"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/blogs/${item.id}/duplicate`, { method: 'POST' });
                      await load();
                      showToast('Blog duplicated as draft.');
                    }}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                    title="Duplicate Blog"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="ml-auto rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                    title="Delete Blog"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Blog Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex h-[92vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <BookOpen className="h-5 w-5 text-sky-600" />
                <h3 className="text-base font-bold text-slate-900">
                  {editing.isNew ? 'Create New Blog Article' : `Edit Blog: ${editing.data.title}`}
                </h3>
              </div>
              <button onClick={() => setEditing(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-2 border-b border-slate-200 bg-slate-50 px-6 pt-2">
              <button
                type="button"
                onClick={() => setEditorTab('content')}
                className={`rounded-t-xl px-4 py-2 text-xs font-semibold border-b-2 ${editorTab === 'content' ? 'border-sky-600 bg-white text-sky-700' : 'border-transparent text-slate-600'}`}
              >
                Article Content &amp; Media
              </button>
              <button
                type="button"
                onClick={() => setEditorTab('seo')}
                className={`rounded-t-xl px-4 py-2 text-xs font-semibold border-b-2 ${editorTab === 'seo' ? 'border-sky-600 bg-white text-sky-700' : 'border-transparent text-slate-600'}`}
              >
                Blog SEO &amp; Article Schema
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {editorTab === 'content' ? (
                <>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="md:col-span-2 space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Blog Title *</label>
                        <input
                          type="text"
                          value={editing.data.title}
                          onChange={(e) => setEditing({ ...editing, data: { ...editing.data, title: e.target.value } })}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">URL Slug</label>
                          <input
                            type="text"
                            value={editing.data.slug}
                            onChange={(e) => setEditing({ ...editing, data: { ...editing.data, slug: e.target.value } })}
                            placeholder="auto-generated"
                            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                          <select
                            value={editing.data.category}
                            onChange={(e) => setEditing({ ...editing, data: { ...editing.data, category: e.target.value } })}
                            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.name}>{c.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Author</label>
                          <input
                            type="text"
                            value={editing.data.author || ''}
                            onChange={(e) => setEditing({ ...editing, data: { ...editing.data, author: e.target.value } })}
                            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Publish Date</label>
                          <input
                            type="date"
                            value={editing.data.date}
                            onChange={(e) => setEditing({ ...editing, data: { ...editing.data, date: e.target.value } })}
                            className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Short Description / Excerpt</label>
                        <textarea
                          rows={2}
                          value={editing.data.shortDesc}
                          onChange={(e) => setEditing({ ...editing, data: { ...editing.data, shortDesc: e.target.value } })}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    {/* Featured Image */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <div className="text-xs font-semibold text-slate-700">Featured Blog Image</div>
                      <div className="text-[11px] font-semibold text-sky-700">
                        Current Image Size:{' '}
                        {editing.data.imageWidth && editing.data.imageHeight
                          ? `${editing.data.imageWidth} × ${editing.data.imageHeight} px`
                          : 'Unknown'}
                      </div>
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white aspect-[16/10]">
                        <img
                          src={resolveAssetUrl(editing.data.image)}
                          alt={editing.data.imageAlt || editing.data.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setMediaOpen(true)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <ImageIcon className="h-3.5 w-3.5" /> Replace / Upload
                      </button>
                      <input
                        type="text"
                        value={editing.data.imageAlt}
                        onChange={(e) => setEditing({ ...editing, data: { ...editing.data, imageAlt: e.target.value } })}
                        placeholder="Image Alt Text"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                  </div>

                  {/* Rich Text Content */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Article Body Content (Rich Text Editor)</label>
                    <RichTextEditor
                      value={editing.data.content}
                      onChange={(html) => setEditing({ ...editing, data: { ...editing.data, content: html } })}
                    />
                  </div>

                  {/* Scheduling Option */}
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <Calendar className="h-4 w-4 text-indigo-600" />
                    <span className="font-semibold text-slate-700">Schedule Publish (Optional):</span>
                    <input
                      type="datetime-local"
                      value={editing.data.scheduledAt ? editing.data.scheduledAt.slice(0, 16) : ''}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          data: {
                            ...editing.data,
                            scheduledAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                          },
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                    />
                  </div>
                </>
              ) : (
                <SeoPanel
                  mode="blog"
                  seo={editing.data.seo}
                  imageAlt={editing.data.imageAlt}
                  onImageAltChange={(alt) =>
                    setEditing({ ...editing, data: { ...editing.data, imageAlt: alt, seo: { ...editing.data.seo, imageAlt: alt } } })
                  }
                  contextData={{
                    id: editing.data.id,
                    title: editing.data.title,
                    category: editing.data.category,
                    content: editing.data.content,
                  }}
                  onChange={(updatedSeo) => setEditing({ ...editing, data: { ...editing.data, seo: updatedSeo } })}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
              <div>
                {!editing.isNew && editing.wrapperId && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ blog: BlogData }>(`/api/blogs/${editing.wrapperId}/discard`, { method: 'POST' });
                      setEditing({ ...editing, data: res.blog });
                      showToast('Reset to published blog version.');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset to Saved
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewBlog(editing.data)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Eye className="h-3.5 w-3.5 text-sky-600" /> Preview
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('draft')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                >
                  <Save className="h-3.5 w-3.5" /> Save as Draft
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('submit')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Globe className="h-3.5 w-3.5" /> Submit for Approval
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Media Picker */}
      <MediaPickerModal
        open={mediaOpen}
        currentImageUrl={editing?.data.image}
        currentWidth={editing?.data.imageWidth}
        currentHeight={editing?.data.imageHeight}
        onClose={() => setMediaOpen(false)}
        onSelect={(file) => {
          if (editing) {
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
          }
        }}
      />

      {/* Blog Preview Modal */}
      {previewBlog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-xs font-bold uppercase text-sky-600">{previewBlog.category} • {previewBlog.readTime}</span>
              <button onClick={() => setPreviewBlog(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <h2 className="mt-4 text-2xl font-bold text-[#123D64]">{previewBlog.title}</h2>
            <p className="mt-1 text-xs text-slate-500">{previewBlog.dateFormatted || previewBlog.date} • By {previewBlog.author}</p>
            <img src={resolveAssetUrl(previewBlog.image)} alt={previewBlog.title} className="mt-4 w-full max-h-72 object-cover rounded-xl border border-slate-200" />
            <div
              className="mt-5 prose prose-sm max-w-none text-slate-700 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-4 [&_h3]:text-base [&_h3]:font-semibold [&_table]:w-full [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2"
              dangerouslySetInnerHTML={{ __html: previewBlog.content }}
            />
          </div>
        </div>
      )}

      {/* Categories Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Blog Categories</h3>
              <button onClick={() => setCatModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 space-y-2 max-h-56 overflow-y-auto">
              {categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-900">{c.name}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ categories: any[] }>(`/api/blogs/categories/${c.id}`, { method: 'DELETE' });
                      setCategories(res.categories);
                    }}
                    className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-slate-100 pt-4 flex gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New Blog Category"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newCatName.trim()) return;
                  const res = await apiRequest<{ categories: any[] }>('/api/blogs/categories', {
                    method: 'POST',
                    json: { name: newCatName },
                  });
                  setCategories(res.categories);
                  setNewCatName('');
                }}
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Blog Post?"
        message={`Permanently delete "${deleteTarget?.draft.title}"?`}
        confirmLabel="Delete Blog"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await apiRequest(`/api/blogs/${deleteTarget.id}`, { method: 'DELETE' });
            setDeleteTarget(null);
            await load();
            showToast('Blog deleted.');
          }
        }}
      />
    </div>
  );
}
