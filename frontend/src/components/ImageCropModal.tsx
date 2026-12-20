import React, { useEffect, useRef, useState } from 'react';
import { Crop, X, Check } from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { MediaFile } from '../types';

interface ImageCropModalProps {
  open: boolean;
  imageUrl: string;
  currentWidth: number | null;
  currentHeight: number | null;
  onClose: () => void;
  onCroppedUpload: (file: MediaFile) => void;
}

export function ImageCropModal({
  open,
  imageUrl,
  currentWidth,
  currentHeight,
  onClose,
  onCroppedUpload,
}: ImageCropModalProps) {
  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [cropW, setCropW] = useState(100);
  const [cropH, setCropH] = useState(100);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setCropX(0);
    setCropY(0);
    setCropW(100);
    setCropH(100);
    setError('');
  }, [imageUrl, open]);

  if (!open) return null;

  const handleApplyCrop = async () => {
    if (!imgRef.current) return;
    setSaving(true);
    setError('');
    try {
      const img = imgRef.current;
      const natW = img.naturalWidth || currentWidth || 800;
      const natH = img.naturalHeight || currentHeight || 600;
      const sx = Math.round((cropX / 100) * natW);
      const sy = Math.round((cropY / 100) * natH);
      const sw = Math.max(10, Math.round((cropW / 100) * natW));
      const sh = Math.max(10, Math.round((cropH / 100) * natH));

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      const blob: Blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to render cropped image'))), 'image/webp', 0.92);
      });

      const form = new FormData();
      form.append('file', blob, `cropped-${Date.now()}.webp`);
      form.append('folder', 'cropped');
      const res = await apiRequest<{ file: MediaFile }>('/api/media/upload', {
        method: 'POST',
        body: form,
      });
      onCroppedUpload(res.file);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Crop failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Crop className="h-5 w-5 text-sky-600" />
            <h3 className="text-base font-bold text-slate-900">Crop Image</h3>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center min-h-[240px]">
            <img
              ref={imgRef}
              src={resolveAssetUrl(imageUrl)}
              crossOrigin="anonymous"
              alt="Crop preview"
              className="max-h-72 object-contain"
            />
            <div
              className="pointer-events-none absolute border-2 border-sky-500 bg-sky-500/15"
              style={{
                left: `${cropX}%`,
                top: `${cropY}%`,
                width: `${Math.min(100 - cropX, cropW)}%`,
                height: `${Math.min(100 - cropY, cropH)}%`,
              }}
            />
          </div>

          <div className="space-y-3 text-sm">
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              Original Dimensions: <strong>{currentWidth && currentHeight ? `${currentWidth} × ${currentHeight} px` : 'Auto-detected on load'}</strong>
            </div>

            <div>
              <label className="flex justify-between text-xs font-medium text-slate-700">
                <span>Left Offset (X)</span><span>{cropX}%</span>
              </label>
              <input type="range" min={0} max={80} value={cropX} onChange={(e) => setCropX(Number(e.target.value))} className="w-full" />
            </div>
            <div>
              <label className="flex justify-between text-xs font-medium text-slate-700">
                <span>Top Offset (Y)</span><span>{cropY}%</span>
              </label>
              <input type="range" min={0} max={80} value={cropY} onChange={(e) => setCropY(Number(e.target.value))} className="w-full" />
            </div>
            <div>
              <label className="flex justify-between text-xs font-medium text-slate-700">
                <span>Crop Width</span><span>{Math.min(100 - cropX, cropW)}%</span>
              </label>
              <input type="range" min={10} max={100 - cropX} value={cropW} onChange={(e) => setCropW(Number(e.target.value))} className="w-full" />
            </div>
            <div>
              <label className="flex justify-between text-xs font-medium text-slate-700">
                <span>Crop Height</span><span>{Math.min(100 - cropY, cropH)}%</span>
              </label>
              <input type="range" min={10} max={100 - cropY} value={cropH} onChange={(e) => setCropH(Number(e.target.value))} className="w-full" />
            </div>

            {error && <p className="text-xs text-red-600">{error}</p>}
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button
            disabled={saving}
            onClick={handleApplyCrop}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {saving ? 'Saving Crop...' : 'Save Cropped Image'}
          </button>
        </div>
      </div>
    </div>
  );
}
