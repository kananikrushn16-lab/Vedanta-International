import React, { useEffect, useState } from 'react';
import {
  Upload, Search, Trash2, Replace, Info, FileText, Image as ImageIcon, X, Save, Sparkles, AlertTriangle
} from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { MediaFile } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

export function MediaLibraryPage() {
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [formats, setFormats] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('all');
  const [format, setFormat] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [selected, setSelected] = useState<MediaFile | null>(null);
  const [usages, setUsages] = useState<any[]>([]);
  const [editMeta, setEditMeta] = useState({ alt_text: '', title: '', description: '', seo_filename: '' });
  const [seoFilter, setSeoFilter] = useState<'all' | 'missing_alt' | 'large' | 'non_webp'>('all');
  const [seoAudit, setSeoAudit] = useState<any>(null);
  const [optFormat, setOptFormat] = useState<'webp' | 'avif' | 'jpeg' | 'png'>('webp');
  const [optimizing, setOptimizing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ file: MediaFile; usages: string[] } | null>(null);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (folder !== 'all') params.set('folder', folder);
      if (format !== 'ALL') params.set('format', format);
      const [res, auditRes] = await Promise.all([
        apiRequest<{ files: MediaFile[]; folders: string[]; formats: string[] }>(`/api/media?${params.toString()}`),
        apiRequest<any>('/api/media/seo-audit'),
      ]);
      setFiles(res.files);
      setFolders(res.folders);
      setFormats(res.formats);
      setSeoAudit(auditRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [folder, format]);

  const inspectFile = async (f: MediaFile & { seo_filename?: string }) => {
    setSelected(f);
    setEditMeta({ alt_text: f.alt_text || '', title: f.title || '', description: f.description || '', seo_filename: f.seo_filename || '' });
    const res = await apiRequest<{ usages: any[] }>(`/api/media/${f.id}/usage`);
    setUsages(res.usages);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('folder', 'uploads');
      await apiRequest('/api/media/upload', { method: 'POST', body: form });
      showToast(`Uploaded "${file.name}"`);
      await load();
    } catch (err: any) {
      showToast(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleReplace = async (target: MediaFile, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<{ file: MediaFile }>(`/api/media/${target.id}/replace`, { method: 'POST', body: form });
      showToast(`Replaced with "${file.name}"`);
      await load();
      await inspectFile(res.file);
    } catch (err: any) {
      showToast(err.message || 'Replace failed');
    }
  };

  const requestDelete = async (file: MediaFile) => {
    const res = await apiRequest<{ usages: any[] }>(`/api/media/${file.id}/usage`);
    const usageList = res.usages.map((u) => `${u.type}: ${u.label}`);
    setDeleteTarget({ file, usages: usageList });
  };

  const displayed = files.filter((f) => {
    const qMatch = !query || `${f.original_name} ${f.alt_text} ${f.title} ${f.folder}`.toLowerCase().includes(query.toLowerCase());
    if (!qMatch) return false;
    if (seoFilter === 'missing_alt') return !f.alt_text || !f.alt_text.trim();
    if (seoFilter === 'large') return f.file_size > 300 * 1024;
    if (seoFilter === 'non_webp') return ['JPG', 'JPEG', 'PNG'].includes(String(f.format).toUpperCase());
    return true;
  });

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Centralized Media Library</h1>
          <p className="text-xs text-slate-500">
            Browse all {files.length} images &amp; documents, inspect pixel dimensions, edit alt text, replace assets, and verify usage before deletion.
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700">
          <Upload className="h-4 w-4" />
          <span>{uploading ? 'Uploading...' : 'Upload Image / Document'}</span>
          <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleUpload} disabled={uploading} />
        </label>
      </div>

      {/* Image SEO Quick Audit Strip */}
      {seoAudit && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs">
          <span className="font-bold text-slate-700 mr-1">Image SEO Filters:</span>
          <button
            type="button"
            onClick={() => setSeoFilter('all')}
            className={`rounded-xl px-3 py-1.5 font-semibold ${seoFilter === 'all' ? 'bg-[#123D64] text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            All Images ({seoAudit.totalImages} • {seoAudit.totalSizeMB} MB)
          </button>
          <button
            type="button"
            onClick={() => setSeoFilter('missing_alt')}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold ${seoFilter === 'missing_alt' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-800 border border-amber-200'}`}
          >
            <AlertTriangle className="h-3.5 w-3.5" /> Missing Alt Text ({seoAudit.missingAltCount})
          </button>
          <button
            type="button"
            onClick={() => setSeoFilter('large')}
            className={`rounded-xl px-3 py-1.5 font-semibold ${seoFilter === 'large' ? 'bg-orange-600 text-white' : 'bg-orange-50 text-orange-800 border border-orange-200'}`}
          >
            Large Images &gt;300KB ({seoAudit.largeImagesCount})
          </button>
          <button
            type="button"
            onClick={() => setSeoFilter('non_webp')}
            className={`rounded-xl px-3 py-1.5 font-semibold ${seoFilter === 'non_webp' ? 'bg-sky-600 text-white' : 'bg-sky-50 text-sky-800 border border-sky-200'}`}
          >
            Non-WebP/AVIF ({seoAudit.nonNextGenCount})
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files by filename, alt text, or folder..."
            className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
          />
        </div>

        <select
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="all">All Folders</option>
          {folders.map((fld) => (
            <option key={fld} value={fld}>{fld}</option>
          ))}
        </select>

        <select
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
        >
          <option value="ALL">All Formats</option>
          {formats.map((fmt) => (
            <option key={fmt} value={fmt}>{fmt}</option>
          ))}
        </select>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Media Grid */}
        <div className={selected ? 'lg:col-span-8' : 'lg:col-span-12'}>
          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">Loading media assets...</div>
          ) : displayed.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              No media files match your current filters.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-4">
              {displayed.map((f) => (
                <div
                  key={f.id}
                  onClick={() => inspectFile(f)}
                  className={`group cursor-pointer rounded-2xl border bg-white overflow-hidden transition hover:shadow-md ${
                    selected?.id === f.id ? 'border-sky-600 ring-2 ring-sky-200' : 'border-slate-200'
                  }`}
                >
                  <div className="relative aspect-[16/10] bg-slate-100 flex items-center justify-center overflow-hidden">
                    {f.format === 'PDF' ? (
                      <FileText className="h-10 w-10 text-red-500" />
                    ) : (
                      <img src={resolveAssetUrl(f.file_path)} alt={f.alt_text || f.original_name} loading="lazy" className="h-full w-full object-cover" />
                    )}
                    <span className="absolute top-2 left-2 rounded-md bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {f.format}
                    </span>
                    <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-mono text-white">
                      {f.width && f.height ? `${f.width}×${f.height}` : f.format}
                    </span>
                  </div>
                  <div className="p-2.5">
                    <div className="truncate text-xs font-semibold text-slate-800">{f.original_name}</div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate">{f.folder}</span>
                      <span>{Math.round(f.file_size / 1024)} KB</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Media Inspector Sidebar */}
        {selected && (
          <div className="lg:col-span-4">
            <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-sky-600" />
                  <h3 className="text-sm font-bold text-slate-900 truncate max-w-[200px]">{selected.original_name}</h3>
                </div>
                <button onClick={() => setSelected(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                  <X className="h-4 w-4" />
                </button>
              </div>

              {selected.format !== 'PDF' && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img src={resolveAssetUrl(selected.file_path)} alt={selected.alt_text} className="max-h-52 w-full object-contain" />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs border border-slate-100">
                <div>
                  <div className="text-slate-400">Dimensions</div>
                  <div className="font-bold text-slate-900">
                    {selected.width && selected.height ? `${selected.width} × ${selected.height} px` : 'Vector / N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">File Size &amp; Format</div>
                  <div className="font-bold text-slate-900">
                    {Math.round(selected.file_size / 1024)} KB • {selected.format}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-slate-400">Path</div>
                  <div className="font-mono text-[11px] text-slate-700 break-all">{selected.file_path}</div>
                </div>
              </div>

              {/* Where Used */}
              <div className="rounded-xl border border-slate-200 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1.5">
                  <Info className="h-3.5 w-3.5 text-sky-600" />
                  Where Used ({usages.length})
                </div>
                {usages.length === 0 ? (
                  <p className="text-slate-500">Not currently referenced in any draft page, product, or blog.</p>
                ) : (
                  <ul className="space-y-1 max-h-28 overflow-y-auto">
                    {usages.map((u, idx) => (
                      <li key={idx} className="text-slate-700 flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-500 shrink-0" />
                        <span><strong>{u.type}:</strong> {u.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Metadata Form */}
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Alt Text</label>
                  <input
                    type="text"
                    value={editMeta.alt_text}
                    onChange={(e) => setEditMeta({ ...editMeta, alt_text: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Image Title</label>
                  <input
                    type="text"
                    value={editMeta.title}
                    onChange={(e) => setEditMeta({ ...editMeta, title: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">SEO-Friendly Filename</label>
                  <input
                    type="text"
                    value={editMeta.seo_filename}
                    onChange={(e) => setEditMeta({ ...editMeta, seo_filename: e.target.value })}
                    placeholder="e.g. indian-cumin-seeds-export.webp"
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={editMeta.description}
                    onChange={(e) => setEditMeta({ ...editMeta, description: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/api/publishing-manager/save-draft', {
                        method: 'POST',
                        json: {
                          title: `Media SEO — ${selected.original_name}`,
                          targetType: 'media',
                          targetId: selected.id,
                          pageSlug: 'media',
                          pageName: 'Images and Banners',
                          sectionId: selected.id,
                          sectionName: selected.original_name,
                          previewSlug: 'home',
                          payload: { media: { id: selected.id, original_name: selected.original_name, ...editMeta } },
                        },
                      });
                      showToast('Media SEO metadata saved to Drafts!');
                    }}
                    className="flex items-center justify-center gap-1 rounded-xl border border-sky-200 bg-sky-50 py-2 font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    <Save className="h-3.5 w-3.5" /> Save as Draft
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/api/publishing-manager/submit', {
                        method: 'POST',
                        json: {
                          title: `Media SEO — ${selected.original_name}`,
                          targetType: 'media',
                          targetId: selected.id,
                          pageSlug: 'media',
                          pageName: 'Images and Banners',
                          sectionId: selected.id,
                          sectionName: selected.original_name,
                          previewSlug: 'home',
                          payload: { media: { id: selected.id, original_name: selected.original_name, ...editMeta } },
                        },
                      });
                      showToast('Media SEO update submitted for Approval!');
                    }}
                    className="flex items-center justify-center gap-1 rounded-xl bg-sky-600 py-2 font-semibold text-white hover:bg-sky-700"
                  >
                    Submit for Approval
                  </button>
                </div>
              </div>

              {/* Compression & WebP / AVIF Optimization */}
              {['JPG', 'JPEG', 'PNG', 'WEBP', 'GIF'].includes(String(selected.format).toUpperCase()) && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <Sparkles className="h-3.5 w-3.5 text-sky-600" />
                    Compress / Convert to WebP or AVIF
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Creates an optimized copy in Uploads without modifying original website assets.
                  </p>
                  <div className="flex items-center gap-2">
                    <select
                      value={optFormat}
                      onChange={(e) => setOptFormat(e.target.value as any)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="webp">WebP (80% Quality)</option>
                      <option value="avif">AVIF (Next-Gen)</option>
                      <option value="jpeg">Compressed JPEG</option>
                      <option value="png">Compressed PNG</option>
                    </select>
                    <button
                      type="button"
                      disabled={optimizing}
                      onClick={async () => {
                        setOptimizing(true);
                        try {
                          const res = await apiRequest<{ file: MediaFile; savingsPercent: number; newBytes: number }>(
                            `/api/media/${selected.id}/optimize`,
                            {
                              method: 'POST',
                              json: { targetFormat: optFormat, quality: 80, seoFilename: editMeta.seo_filename },
                            }
                          );
                          showToast(`Optimized to ${optFormat.toUpperCase()} (${res.savingsPercent}% smaller, ${Math.round(res.newBytes / 1024)} KB)`);
                          await load();
                          await inspectFile(res.file);
                        } catch (err: any) {
                          showToast(err.message || 'Optimization failed');
                        } finally {
                          setOptimizing(false);
                        }
                      }}
                      className="flex-1 rounded-lg bg-[#123D64] px-3 py-1.5 font-semibold text-white hover:bg-[#0B3765] disabled:opacity-50"
                    >
                      {optimizing ? 'Optimizing...' : 'Optimize Copy'}
                    </button>
                  </div>
                </div>
              )}

              {/* Replace & Delete Actions */}
              <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
                <label className="flex-1 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Replace className="h-3.5 w-3.5 text-sky-600" />
                  <span>Replace File</span>
                  <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => handleReplace(selected, e)} />
                </label>

                <button
                  type="button"
                  onClick={() => requestDelete(selected)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation with Usage List */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Confirm File Deletion"
        message={
          deleteTarget?.file.source === 'reference'
            ? `Original website asset "${deleteTarget.file.original_name}" will be archived from the Media Library while keeping the original static website untouched.`
            : `Permanently delete "${deleteTarget?.file.original_name}"?`
        }
        details={
          deleteTarget && deleteTarget.usages.length > 0
            ? [`Currently used in ${deleteTarget.usages.length} location(s):`, ...deleteTarget.usages]
            : ['Not currently used in any pages, products, or blogs.']
        }
        confirmLabel="Confirm Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await apiRequest(`/api/media/${deleteTarget.file.id}?confirm=true`, { method: 'DELETE' });
          if (selected?.id === deleteTarget.file.id) setSelected(null);
          setDeleteTarget(null);
          showToast('Media item removed.');
          await load();
        }}
      />
    </div>
  );
}
