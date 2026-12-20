import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Search, Upload, X, CheckCircle2 } from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { MediaFile } from '../types';

interface MediaPickerModalProps {
  open: boolean;
  currentImageUrl?: string;
  currentWidth?: number | null;
  currentHeight?: number | null;
  onClose: () => void;
  onSelect: (file: MediaFile) => void;
}

export function MediaPickerModal({
  open,
  currentImageUrl,
  currentWidth,
  currentHeight,
  onClose,
  onSelect,
}: MediaPickerModalProps) {
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [folder, setFolder] = useState('all');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const loadFiles = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (folder !== 'all') params.set('folder', folder);
      const res = await apiRequest<{ files: MediaFile[]; folders: string[] }>(`/api/media?${params.toString()}`);
      setFiles(res.files.filter((f) => f.format !== 'PDF'));
      setFolders(res.folders);
    } catch (err: any) {
      setError(err.message || 'Failed to load media library');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) loadFiles();
  }, [open, folder]);

  if (!open) return null;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('folder', 'uploads');
      const res = await apiRequest<{ file: MediaFile }>('/api/media/upload', {
        method: 'POST',
        body: form,
      });
      onSelect(res.file);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const filtered = files.filter((f) =>
    !query || `${f.original_name} ${f.alt_text} ${f.folder}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex h-[85vh] w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Select or Upload Image</h3>
              {currentImageUrl && (
                <p className="text-xs text-slate-600">
                  Current Image Size:{' '}
                  <strong className="text-slate-900">
                    {currentWidth && currentHeight ? `${currentWidth} × ${currentHeight} px` : 'Vector / Unknown'}
                  </strong>
                  {' • '}
                  <span className="font-mono text-[11px]">{currentImageUrl}</span>
                </p>
              )}
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-6 py-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search images by name or alt..."
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
              />
            </div>

            <select
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="all">All Folders</option>
              {folders.map((fld) => (
                <option key={fld} value={fld}>{fld}</option>
              ))}
            </select>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700">
            <Upload className="h-4 w-4" />
            <span>{uploading ? 'Uploading...' : 'Upload New Image'}</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleUpload} disabled={uploading} />
          </label>
        </div>

        {error && (
          <div className="bg-red-50 px-6 py-2 text-xs text-red-700 border-b border-red-100">{error}</div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading media library...</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">No matching images found.</div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {filtered.map((file) => {
                const isSelected = currentImageUrl && currentImageUrl.split('?')[0] === file.file_path;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => {
                      onSelect(file);
                      onClose();
                    }}
                    className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition hover:shadow-md ${
                      isSelected ? 'border-sky-600 ring-2 ring-sky-200' : 'border-slate-200 bg-white hover:border-sky-400'
                    }`}
                  >
                    <div className="aspect-[16/10] w-full bg-slate-100 overflow-hidden flex items-center justify-center">
                      <img
                        src={resolveAssetUrl(file.file_path)}
                        alt={file.alt_text || file.original_name}
                        loading="lazy"
                        className="h-full w-full object-cover transition group-hover:scale-105"
                      />
                    </div>
                    {isSelected && (
                      <div className="absolute right-2 top-2 rounded-full bg-sky-600 p-1 text-white shadow">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </div>
                    )}
                    <div className="p-2.5">
                      <div className="truncate text-xs font-semibold text-slate-800">{file.original_name}</div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                        <span>{file.width && file.height ? `${file.width} × ${file.height} px` : file.format}</span>
                        <span>{Math.round(file.file_size / 1024)} KB</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
