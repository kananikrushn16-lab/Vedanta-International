import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Layers, Eye, EyeOff, Save, Globe, RotateCcw, Monitor, Tablet, Smartphone,
  Image as ImageIcon, Trash2, Upload, ArrowLeft, ExternalLink, CheckCircle2,
  Warehouse, Package, ClipboardList, PackageCheck, Globe2, Ship, Box, Tag,
  BadgeCheck, Palette, ShieldCheck, Truck, Sparkles, Lock, Unlock, History, Type, Maximize2
} from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { PageRecord, PageSection, SectionImageSlot } from '../types';
import { SimpleColorControl, SimpleSliderControl, SimpleSectionCard } from '../components/DesignControls';
import { MediaPickerModal } from '../components/MediaPickerModal';
import { useUnsavedGuard } from '../context/UnsavedGuardContext';

const EXT_SECTION_IDS = ['products-private-label'] as const;

const SECTION_META: Record<string, {
  shortTitle: string;
  anchor: string;
  bgDefault: string;
  headingDefault: string;
  textDefault: string;
  badgeBgDefault: string;
  badgeTextDefault: string;
  cardBgDefault: string;
  cardBorderDefault: string;
  iconBgDefault: string;
  iconColorDefault: string;
  buttonBgDefault: string;
  buttonTextDefault: string;
  recommendedDims: string;
  defaultPadTop: string;
  defaultPadBottom: string;
  defaultGap: string;
}> = {
  'products-bulk-supply': {
    shortTitle: '1. Bulk Supply & Export Capability',
    anchor: 'bulk-supply-export',
    bgDefault: '#DDF3FF',
    headingDefault: '#0B3765',
    textDefault: '#315777',
    badgeBgDefault: '#FFFFFF',
    badgeTextDefault: '#078BC7',
    cardBgDefault: '#FFFFFF',
    cardBorderDefault: '#65C9F2',
    iconBgDefault: '#DDF3FF',
    iconColorDefault: '#078BC7',
    buttonBgDefault: '#078BC7',
    buttonTextDefault: '#FFFFFF',
    recommendedDims: '1152 × 864 px (4:3 Commercial Card)',
    defaultPadTop: '80px',
    defaultPadBottom: '80px',
    defaultGap: '24px',
  },
  'products-private-label': {
    shortTitle: '1. Private Label & Custom Branding',
    anchor: 'private-label-branding',
    bgDefault: '#FFFFFF',
    headingDefault: '#0B3765',
    textDefault: '#315777',
    badgeBgDefault: '#DDF3FF',
    badgeTextDefault: '#078BC7',
    cardBgDefault: '#FFFFFF',
    cardBorderDefault: '#DDF3FF',
    iconBgDefault: '#DDF3FF',
    iconColorDefault: '#078BC7',
    buttonBgDefault: '#078BC7',
    buttonTextDefault: '#FFFFFF',
    recommendedDims: '1152 × 864 px (4:3 • Desktop ~450px height)',
    defaultPadTop: '80px',
    defaultPadBottom: '80px',
    defaultGap: '20px',
  },
  'products-inquiry': {
    shortTitle: '2. Request a Product Inquiry',
    anchor: 'product-inquiry',
    bgDefault: '#DDF3FF',
    headingDefault: '#0B3765',
    textDefault: '#315777',
    badgeBgDefault: '#FFFFFF',
    badgeTextDefault: '#078BC7',
    cardBgDefault: '#FFFFFF',
    cardBorderDefault: '#65C9F2',
    iconBgDefault: '#DDF3FF',
    iconColorDefault: '#078BC7',
    buttonBgDefault: '#078BC7',
    buttonTextDefault: '#FFFFFF',
    recommendedDims: '1152 × 864 px (16:9 / 4:3 Global Trade Visual)',
    defaultPadTop: '80px',
    defaultPadBottom: '88px',
    defaultGap: '32px',
  },
};

const ICON_OPTIONS: { id: string; label: string; Icon: any }[] = [
  { id: 'warehouse', label: 'Warehouse', Icon: Warehouse },
  { id: 'package', label: 'Package Box', Icon: Package },
  { id: 'clipboard-list', label: 'Order Checklist', Icon: ClipboardList },
  { id: 'package-check', label: 'Verified Package', Icon: PackageCheck },
  { id: 'globe', label: 'Global Trade Globe', Icon: Globe },
  { id: 'globe-2', label: 'World Map Globe', Icon: Globe2 },
  { id: 'ship', label: 'Cargo Ship', Icon: Ship },
  { id: 'container', label: 'Shipping Container', Icon: Box },
  { id: 'tag', label: 'Brand Tag', Icon: Tag },
  { id: 'badge-check', label: 'Logo Badge Check', Icon: BadgeCheck },
  { id: 'palette', label: 'Label Design Palette', Icon: Palette },
  { id: 'shield-check', label: 'Quality Shield', Icon: ShieldCheck },
  { id: 'truck', label: 'Export Freight', Icon: Truck },
  { id: 'sparkles', label: 'Premium Branding', Icon: Sparkles },
  { id: 'layers', label: 'Packaging Layers', Icon: Layers },
  { id: 'check-circle', label: 'Check Circle', Icon: CheckCircle2 },
];

const POSITION_OPTIONS = [
  { value: 'center center', label: 'Center Center' },
  { value: 'top center', label: 'Top Center' },
  { value: 'bottom center', label: 'Bottom Center' },
  { value: 'left center', label: 'Left Center' },
  { value: 'right center', label: 'Right Center' },
  { value: 'center 25%', label: 'Upper Focus (25%)' },
  { value: 'center 75%', label: 'Lower Focus (75%)' },
];

function ImageSlotManagerCard({
  slot,
  recommendedDims,
  onReplaceClick,
  onUpdateSlot,
  onRemove,
}: {
  slot: SectionImageSlot;
  recommendedDims: string;
  onReplaceClick: () => void;
  onUpdateSlot: (patch: Partial<SectionImageSlot>) => void;
  onRemove: () => void;
}) {
  const [maintainRatio, setMaintainRatio] = useState(true);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(
    slot.width && slot.height ? { w: slot.width, h: slot.height } : null
  );

  const fileName = slot.url ? slot.url.split('/').pop()?.split('?')[0] || slot.url : 'No image selected';
  const ratio = naturalSize && naturalSize.w > 0 && naturalSize.h > 0
    ? naturalSize.w / naturalSize.h
    : 4 / 3;

  const parsePxNum = (v?: string) => {
    const m = String(v || '').match(/^(\d+)/);
    return m ? Number(m[1]) : 0;
  };

  const handleDimensionChange = (dim: 'width' | 'height', val: string) => {
    const trimmed = val.trim();
    if (!maintainRatio || !trimmed) {
      onUpdateSlot(dim === 'width' ? { customWidth: trimmed } : { customHeight: trimmed });
      return;
    }
    const px = parsePxNum(trimmed);
    if (px > 0 && !trimmed.endsWith('%')) {
      if (dim === 'width') {
        const pairedH = Math.round(px / ratio);
        onUpdateSlot({ customWidth: `${px}px`, customHeight: `${pairedH}px` });
      } else {
        const pairedW = Math.round(px * ratio);
        onUpdateSlot({ customHeight: `${px}px`, customWidth: `${pairedW}px` });
      }
    } else {
      onUpdateSlot(dim === 'width' ? { customWidth: trimmed } : { customHeight: trimmed });
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-slate-900">{slot.label || slot.slot}</div>
          <div className="text-[11px] text-slate-500 font-mono truncate max-w-[260px]" title={fileName}>
            {fileName}
          </div>
        </div>
        <span className="rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold text-sky-800 whitespace-nowrap">
          Recommended: {recommendedDims}
        </span>
      </div>

      {/* Preview Thumbnail + Actions */}
      <div className="flex flex-col sm:flex-row gap-3 items-start">
        <div className="w-full sm:w-40 aspect-[4/3] rounded-xl border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center relative">
          {slot.url ? (
            <img
              src={resolveAssetUrl(slot.url)}
              alt={slot.alt || slot.label}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth && img.naturalHeight) {
                  setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                  if (slot.width !== img.naturalWidth || slot.height !== img.naturalHeight) {
                    onUpdateSlot({ width: img.naturalWidth, height: img.naturalHeight });
                  }
                }
              }}
              className="w-full h-full"
              style={{
                objectFit: (slot.fit as any) || 'cover',
                objectPosition: slot.position || 'center center',
              }}
            />
          ) : (
            <div className="text-center p-2 text-[11px] text-slate-400">
              <ImageIcon className="h-5 w-5 mx-auto mb-1 opacity-60" />
              Image Removed
            </div>
          )}
        </div>

        <div className="flex-1 w-full space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
            <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 font-mono">
              Current Size: {naturalSize ? `${naturalSize.w} × ${naturalSize.h} px` : 'Auto'}
            </span>
            <button
              type="button"
              onClick={() => setMaintainRatio((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                maintainRatio
                  ? 'border-sky-300 bg-sky-50 text-sky-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
              title="Toggle aspect ratio lock"
            >
              {maintainRatio ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              Maintain Aspect Ratio
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={onReplaceClick}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Upload className="h-3.5 w-3.5" /> {slot.url ? 'Upload / Replace Image' : 'Select Image'}
            </button>
            {slot.url && (
              <button
                type="button"
                onClick={onRemove}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove Image
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Display Width</label>
              <input
                type="text"
                value={slot.customWidth || ''}
                onChange={(e) => handleDimensionChange('width', e.target.value)}
                placeholder="e.g. 100% or 480px"
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Display Height</label>
              <input
                type="text"
                value={slot.customHeight || ''}
                onChange={(e) => handleDimensionChange('height', e.target.value)}
                placeholder="e.g. 450px or auto"
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Image Positioning</label>
              <select
                value={slot.position || 'center center'}
                onChange={(e) => onUpdateSlot({ position: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs focus:border-sky-500 focus:outline-none"
              >
                {POSITION_OPTIONS.map((op) => (
                  <option key={op.value} value={op.value}>{op.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Image Fit</label>
              <select
                value={slot.fit || 'cover'}
                onChange={(e) => onUpdateSlot({ fit: e.target.value as any })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs focus:border-sky-500 focus:outline-none"
              >
                <option value="cover">Cover (Fill Frame)</option>
                <option value="contain">Contain (Full Image)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Image Alt Text (SEO)</label>
            <input
              type="text"
              value={slot.alt || ''}
              onChange={(e) => onUpdateSlot({ alt: e.target.value })}
              placeholder="Descriptive buyer-focused alt text..."
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProductPageSectionsPage() {
  const navigate = useNavigate();
  const { setGuard, requestNavigation } = useUnsavedGuard();

  const [page, setPage] = useState<PageRecord | null>(null);
  const [sections, setSections] = useState<PageSection[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState<string>('[]');
  const [versions, setVersions] = useState<any[]>([]);
  const [activeSecId, setActiveSecId] = useState<string>('products-private-label');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<{ secId: string; slotName: string } | null>(null);
  const [versionsModalOpen, setVersionsModalOpen] = useState(false);
  const [toast, setToast] = useState('');
  const previewTimerRef = useRef<any>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState<number>(640);

  useEffect(() => {
    const el = previewStageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) setStageWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ page: PageRecord; versions: any[] }>('/api/pages/products');
      const loaded = [...(res.page?.draftSections || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
      setPage(res.page);
      setSections(loaded);
      setSavedSnapshot(JSON.stringify(loaded));
      setVersions(res.versions || []);
      if (!loaded.some((s) => s.id === activeSecId)) {
        const firstExt = loaded.find((s) => EXT_SECTION_IDS.includes(s.id as any));
        if (firstExt) setActiveSecId(firstExt.id);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isDirty = useMemo(() => JSON.stringify(sections) !== savedSnapshot, [sections, savedSnapshot]);

  // Refresh live Desktop / Tablet / Mobile preview whenever sections change
  useEffect(() => {
    if (sections.length === 0) return;
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(async () => {
      try {
        const html = await apiRequest<string>('/api/preview/render/products?mode=draft', {
          method: 'POST',
          json: { sections },
        });
        const anchorId = SECTION_META[activeSecId]?.anchor || 'private-label-branding';
        const scrollScript = `<script>(function(){function go(){var el=document.getElementById('${anchorId}');if(el){var y=el.getBoundingClientRect().top+window.scrollY-78;window.scrollTo(0,Math.max(0,y));}}window.addEventListener('DOMContentLoaded',function(){setTimeout(go,100);});window.addEventListener('load',function(){setTimeout(go,120);});})();</script>`;
        setPreviewHtml(html.replace('</body>', `${scrollScript}</body>`));
      } catch {
        // ignore transient preview failures
      }
    }, 180);
    return () => clearTimeout(previewTimerRef.current);
  }, [sections, activeSecId]);

  const handleSaveChanges = useCallback(async (): Promise<boolean> => {
    if (!page) return false;
    setSaving(true);
    try {
      await apiRequest('/api/pages/products/draft', {
        method: 'PUT',
        json: {
          sections,
          seo: page.draftSeo,
          summary: 'Updated Product Page Sections',
        },
      });
      setSavedSnapshot(JSON.stringify(sections));
      showToast('Changes saved to draft!');
      const latest = await apiRequest<{ page: PageRecord; versions: any[] }>('/api/pages/products');
      setPage(latest.page);
      setVersions(latest.versions || []);
      return true;
    } catch (e: any) {
      showToast(e?.message || 'Save failed.');
      return false;
    } finally {
      setSaving(false);
    }
  }, [page, sections]);

  const handlePublishChanges = async () => {
    if (!page) return;
    setPublishing(true);
    try {
      await apiRequest('/api/pages/products/publish', {
        method: 'POST',
        json: {
          sections,
          seo: page.draftSeo,
        },
      });
      setSavedSnapshot(JSON.stringify(sections));
      showToast('Product Page Sections published to live website!');
      await loadData();
    } catch (e: any) {
      showToast(e?.message || 'Publish failed.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDiscardUnsaved = useCallback(() => {
    try {
      const parsed = JSON.parse(savedSnapshot);
      setSections(parsed);
      showToast('Reverted to last saved state.');
    } catch {
      loadData();
    }
  }, [savedSnapshot, loadData]);

  // Register Unsaved Changes Navigation Guard + Browser beforeunload warning
  useEffect(() => {
    setGuard({
      isDirty,
      onSave: handleSaveChanges,
      onDiscard: handleDiscardUnsaved,
    });
    return () => setGuard(null);
  }, [isDirty, handleSaveChanges, handleDiscardUnsaved, setGuard]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const extSections = sections.filter((s) => EXT_SECTION_IDS.includes(s.id as any));
  const activeSec = extSections.find((s) => s.id === activeSecId) || extSections[0] || null;
  const meta = activeSec ? SECTION_META[activeSec.id] || SECTION_META['products-bulk-supply'] : SECTION_META['products-bulk-supply'];

  const updateActiveSection = (updater: (sec: PageSection) => PageSection) => {
    if (!activeSec) return;
    setSections((prev) => prev.map((s) => (s.id === activeSec.id ? updater(s) : s)));
  };

  const updateDesign = (key: string, val: string) => {
    updateActiveSection((sec) => ({
      ...sec,
      design: { ...(sec.design || {}), [key]: val },
    }));
  };

  const updateLayout = (key: string, val: string) => {
    updateActiveSection((sec) => ({
      ...sec,
      layout: { ...(sec.layout || {}), [key]: val },
    }));
  };

  const updateImageSlot = (slotName: string, patch: Partial<SectionImageSlot>) => {
    updateActiveSection((sec) => {
      const imgs = [...(sec.images || [])];
      const idx = imgs.findIndex((i) => i.slot === slotName);
      if (idx >= 0) {
        imgs[idx] = { ...imgs[idx], ...patch };
      } else {
        imgs.push({
          slot: slotName,
          label: slotName,
          url: '',
          alt: '',
          title: '',
          width: null,
          height: null,
          fit: 'cover',
          position: 'center center',
          ...patch,
        });
      }
      // Keep card item mirror synced for card-0..3
      const m = slotName.match(/^card-(\d+)$/);
      let nextItems = sec.content?.items;
      if (m && Array.isArray(sec.content?.items)) {
        const cardIdx = Number(m[1]);
        nextItems = sec.content.items.map((it, i) =>
          i === cardIdx
            ? {
                ...it,
                ...(patch.url !== undefined ? { image: patch.url } : {}),
                ...(patch.alt !== undefined ? { imageAlt: patch.alt } : {}),
              }
            : it
        );
      }
      return {
        ...sec,
        images: imgs,
        content: nextItems ? { ...sec.content, items: nextItems } : sec.content,
      };
    });
  };

  const restoreVersionToDraft = async (versionId: string) => {
    try {
      const res = await apiRequest<{ sections: PageSection[] }>(`/api/pages/products/reset-version/${versionId}`, {
        method: 'POST',
      });
      const restored = [...(res.sections || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
      setSections(restored);
      setSavedSnapshot(JSON.stringify(restored));
      setVersionsModalOpen(false);
      showToast('Restored previously saved version to draft!');
    } catch (e: any) {
      showToast(e?.message || 'Could not restore version.');
    }
  };

  const handleResetToSaved = () => {
    if (isDirty) {
      handleDiscardUnsaved();
      return;
    }
    setVersionsModalOpen(true);
  };

  const targetPreviewWidth =
    previewDevice === 'mobile' ? 390 : previewDevice === 'tablet' ? 820 : 1280;
  const previewScale = stageWidth > 0 ? Math.min(1, stageWidth / targetPreviewWidth) : 1;
  const previewContainerHeight = 660;

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading Product Page Sections manager...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => requestNavigation(() => navigate('/products'))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Exit
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-[#123D64]">Product Page Sections</h1>
              {isDirty && (
                <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  Unsaved Changes
                </span>
              )}
              {!isDirty && page?.hasUnpublishedChanges && (
                <span className="rounded-full bg-sky-100 border border-sky-200 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                  Draft Saved
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Manage the Private Label &amp; Custom Branding section on the Product Page.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetToSaved}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            title="Reset unsaved edits or choose a previously saved version"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {isDirty ? 'Reset Unsaved Changes' : 'Reset to Previously Saved Version'}
          </button>

          {isDirty && versions.length > 0 && (
            <button
              type="button"
              onClick={() => setVersionsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5" /> Version History
            </button>
          )}

          <button
            type="button"
            onClick={() => window.open('/product.html', '_blank')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-50"
          >
            <ExternalLink className="h-3.5 w-3.5" /> View Live Page
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveChanges}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
          </button>

          <button
            type="button"
            disabled={publishing}
            onClick={handlePublishChanges}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
          >
            <Globe className="h-3.5 w-3.5" /> {publishing ? 'Publishing...' : 'Publish Changes'}
          </button>
        </div>
      </div>

      {/* Section Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap gap-2">
          {extSections.map((sec) => {
            const active = sec.id === activeSec?.id;
            const label = SECTION_META[sec.id]?.shortTitle || sec.name;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSecId(sec.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0B3765] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>{label}</span>
                {!sec.visible && (
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-900">
                    Disabled
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeSec && (
          <button
            type="button"
            onClick={() => updateActiveSection((s) => ({ ...s, visible: !s.visible }))}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              activeSec.visible
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {activeSec.visible ? <Eye className="h-3.5 w-3.5 text-emerald-600" /> : <EyeOff className="h-3.5 w-3.5 text-slate-500" />}
            {activeSec.visible ? 'Section Enabled (Visible)' : 'Section Disabled (Hidden)'}
          </button>
        )}
      </div>

      {/* Main 2-Column Workspace: Controls Left | Live Device Preview Right */}
      {activeSec && (
        <div className="grid gap-5 xl:grid-cols-[minmax(420px,1fr)_minmax(420px,1.05fr)] items-start">
          {/* LEFT: Structured Editing Controls */}
          <div className="min-w-0 space-y-3">
            {/* 1. Content & Text */}
            <SimpleSectionCard title="Section Content (Heading, Label & Description)" icon={Type} defaultOpen={true}>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Small Top Label</label>
                  <input
                    type="text"
                    value={activeSec.content?.badge || ''}
                    onChange={(e) =>
                      updateActiveSection((s) => ({ ...s, content: { ...s.content, badge: e.target.value } }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Section Main Heading (H2)</label>
                  <input
                    type="text"
                    value={activeSec.content?.heading || ''}
                    onChange={(e) =>
                      updateActiveSection((s) => ({ ...s, content: { ...s.content, heading: e.target.value } }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Section Description</label>
                  <textarea
                    rows={3}
                    value={activeSec.content?.paragraphs?.[0] || ''}
                    onChange={(e) => {
                      const nextP = [...(activeSec.content?.paragraphs || [])];
                      nextP[0] = e.target.value;
                      updateActiveSection((s) => ({ ...s, content: { ...s.content, paragraphs: nextP } }));
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                  />
                </div>

                {activeSec.id === 'products-inquiry' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Left Column Heading
                      </label>
                      <input
                        type="text"
                        value={activeSec.content?.subheading || ''}
                        onChange={(e) =>
                          updateActiveSection((s) => ({ ...s, content: { ...s.content, subheading: e.target.value } }))
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Left Column Description
                      </label>
                      <textarea
                        rows={2}
                        value={activeSec.content?.paragraphs?.[1] || ''}
                        onChange={(e) => {
                          const nextP = [...(activeSec.content?.paragraphs || [])];
                          nextP[1] = e.target.value;
                          updateActiveSection((s) => ({ ...s, content: { ...s.content, paragraphs: nextP } }));
                        }}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {Array.isArray(activeSec.content?.buttons) && activeSec.content.buttons.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Action Button
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Button Text</label>
                        <input
                          type="text"
                          value={activeSec.content.buttons[0].text || ''}
                          onChange={(e) => {
                            const nextBtns = [...(activeSec.content.buttons || [])];
                            nextBtns[0] = { ...nextBtns[0], text: e.target.value };
                            updateActiveSection((s) => ({ ...s, content: { ...s.content, buttons: nextBtns } }));
                          }}
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      {activeSec.id === 'products-private-label' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Button Link URL</label>
                          <input
                            type="text"
                            value={activeSec.content.buttons[0].link || 'contact.html'}
                            onChange={(e) => {
                              const nextBtns = [...(activeSec.content.buttons || [])];
                              nextBtns[0] = { ...nextBtns[0], link: e.target.value };
                              updateActiveSection((s) => ({ ...s, content: { ...s.content, buttons: nextBtns } }));
                            }}
                            placeholder="contact.html"
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white font-mono"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </SimpleSectionCard>

            {/* 2. Card / Feature Items (Titles, Descriptions, Icons) */}
            {Array.isArray(activeSec.content?.items) && activeSec.content.items.length > 0 && (
              <SimpleSectionCard
                title={
                  activeSec.id === 'products-bulk-supply'
                    ? 'Cards (Titles, Descriptions & Icons)'
                    : 'Private Label Features (Titles, Descriptions & Icons)'
                }
                icon={Layers}
                defaultOpen={true}
              >
                <div className="space-y-3">
                  {activeSec.content.items.map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#0B3765] uppercase tracking-wide">
                          {activeSec.id === 'products-bulk-supply' ? `Card ${idx + 1}` : `Feature ${idx + 1}`}
                        </span>
                        <select
                          value={item.icon || 'package'}
                          onChange={(e) => {
                            const nextItems = [...(activeSec.content.items || [])];
                            nextItems[idx] = { ...nextItems[idx], icon: e.target.value };
                            updateActiveSection((s) => ({ ...s, content: { ...s.content, items: nextItems } }));
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none"
                          aria-label={`Select icon for item ${idx + 1}`}
                        >
                          {ICON_OPTIONS.map((ic) => (
                            <option key={ic.id} value={ic.id}>{ic.label}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Title</label>
                        <input
                          type="text"
                          value={item.title || ''}
                          onChange={(e) => {
                            const nextItems = [...(activeSec.content.items || [])];
                            nextItems[idx] = { ...nextItems[idx], title: e.target.value };
                            updateActiveSection((s) => ({ ...s, content: { ...s.content, items: nextItems } }));
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Description</label>
                        <textarea
                          rows={2}
                          value={item.description || ''}
                          onChange={(e) => {
                            const nextItems = [...(activeSec.content.items || [])];
                            nextItems[idx] = { ...nextItems[idx], description: e.target.value };
                            updateActiveSection((s) => ({ ...s, content: { ...s.content, items: nextItems } }));
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </SimpleSectionCard>
            )}

            {/* 3. Colors (Section BG, Heading, Body Text, Card/Form BG, Icon, Button) */}
            <SimpleSectionCard title="Colours (Background, Text & Elements)" icon={Palette} defaultOpen={false}>
              <div className="space-y-3">
                <SimpleColorControl
                  label="Section Background Colour"
                  value={activeSec.design?.backgroundColor || ''}
                  defaultValue={meta.bgDefault}
                  onChange={(v) => updateDesign('backgroundColor', v)}
                />
                <SimpleColorControl
                  label="Heading Colour"
                  value={activeSec.design?.headingColor || ''}
                  defaultValue={meta.headingDefault}
                  onChange={(v) => updateDesign('headingColor', v)}
                />
                <SimpleColorControl
                  label="Description & Text Colour"
                  value={activeSec.design?.textColor || ''}
                  defaultValue={meta.textDefault}
                  onChange={(v) => updateDesign('textColor', v)}
                />
                <SimpleColorControl
                  label="Top Label Background Colour"
                  value={activeSec.design?.badgeBgColor || ''}
                  defaultValue={meta.badgeBgDefault}
                  onChange={(v) => updateDesign('badgeBgColor', v)}
                />
                <SimpleColorControl
                  label="Top Label Text Colour"
                  value={activeSec.design?.badgeTextColor || ''}
                  defaultValue={meta.badgeTextDefault}
                  onChange={(v) => updateDesign('badgeTextColor', v)}
                />
                <SimpleColorControl
                  label="Icon Background Colour"
                  value={activeSec.design?.iconBgColor || ''}
                  defaultValue={meta.iconBgDefault}
                  onChange={(v) => updateDesign('iconBgColor', v)}
                />
                <SimpleColorControl
                  label="Icon Colour"
                  value={activeSec.design?.iconColor || ''}
                  defaultValue={meta.iconColorDefault}
                  onChange={(v) => updateDesign('iconColor', v)}
                />
                {activeSec.id === 'products-bulk-supply' && (
                  <>
                    <SimpleColorControl
                      label="Card Background Colour"
                      value={activeSec.design?.cardBgColor || ''}
                      defaultValue={meta.cardBgDefault}
                      onChange={(v) => updateDesign('cardBgColor', v)}
                    />
                    <SimpleColorControl
                      label="Card Border Colour"
                      value={activeSec.design?.cardBorderColor || ''}
                      defaultValue={meta.cardBorderDefault}
                      onChange={(v) => updateDesign('cardBorderColor', v)}
                    />
                  </>
                )}
                {activeSec.id === 'products-inquiry' && (
                  <>
                    <SimpleColorControl
                      label="Form & Info Card Background"
                      value={activeSec.design?.formBgColor || ''}
                      defaultValue={meta.cardBgDefault}
                      onChange={(v) => updateDesign('formBgColor', v)}
                    />
                    <SimpleColorControl
                      label="Card Border Colour"
                      value={activeSec.design?.formBorderColor || ''}
                      defaultValue={meta.cardBorderDefault}
                      onChange={(v) => updateDesign('formBorderColor', v)}
                    />
                  </>
                )}
                {(activeSec.id === 'products-private-label' || activeSec.id === 'products-inquiry') && (
                  <>
                    <SimpleColorControl
                      label="Button Background Colour"
                      value={activeSec.design?.buttonBgColor || ''}
                      defaultValue={meta.buttonBgDefault}
                      onChange={(v) => updateDesign('buttonBgColor', v)}
                    />
                    <SimpleColorControl
                      label="Button Text Colour"
                      value={activeSec.design?.buttonTextColor || ''}
                      defaultValue={meta.buttonTextDefault}
                      onChange={(v) => updateDesign('buttonTextColor', v)}
                    />
                  </>
                )}
              </div>
            </SimpleSectionCard>

            {/* 4. Spacing & Padding */}
            <SimpleSectionCard title="Spacing & Section Padding" icon={Maximize2} defaultOpen={false}>
              <div className="space-y-3">
                <SimpleSliderControl
                  label="Section Top Padding"
                  value={activeSec.layout?.paddingTop || meta.defaultPadTop}
                  defaultValue={meta.defaultPadTop}
                  min={20}
                  max={160}
                  step={4}
                  onChange={(v) => updateLayout('paddingTop', v)}
                />
                <SimpleSliderControl
                  label="Section Bottom Padding"
                  value={activeSec.layout?.paddingBottom || meta.defaultPadBottom}
                  defaultValue={meta.defaultPadBottom}
                  min={20}
                  max={160}
                  step={4}
                  onChange={(v) => updateLayout('paddingBottom', v)}
                />
                <SimpleSliderControl
                  label={activeSec.id === 'products-bulk-supply' ? 'Card Spacing (Gap)' : 'Content Spacing (Gap)'}
                  value={activeSec.layout?.gap || meta.defaultGap}
                  defaultValue={meta.defaultGap}
                  min={8}
                  max={64}
                  step={2}
                  onChange={(v) => updateLayout('gap', v)}
                />
                {activeSec.id === 'products-bulk-supply' && (
                  <SimpleSliderControl
                    label="Card Inner Padding"
                    value={activeSec.layout?.cardPadding || '22px'}
                    defaultValue="22px"
                    min={12}
                    max={44}
                    step={2}
                    onChange={(v) => updateLayout('cardPadding', v)}
                  />
                )}
              </div>
            </SimpleSectionCard>

            {/* 5. Image Management */}
            <SimpleSectionCard
              title={`Image Management (${(activeSec.images || []).length})`}
              icon={ImageIcon}
              defaultOpen={false}
            >
              <div className="space-y-3">
                {(activeSec.images || []).map((slot) => (
                  <ImageSlotManagerCard
                    key={slot.slot}
                    slot={slot}
                    recommendedDims={meta.recommendedDims}
                    onReplaceClick={() => setPickerTarget({ secId: activeSec.id, slotName: slot.slot })}
                    onUpdateSlot={(patch) => updateImageSlot(slot.slot, patch)}
                    onRemove={() => updateImageSlot(slot.slot, { url: '', width: null, height: null })}
                  />
                ))}
              </div>
            </SimpleSectionCard>
          </div>

          {/* RIGHT: Live Desktop / Tablet / Mobile Preview */}
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm xl:sticky xl:top-20">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#123D64]">Live Product Page Preview</span>
                <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                  #{meta.anchor}
                </span>
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
                {[
                  { id: 'desktop', label: 'Desktop', Icon: Monitor },
                  { id: 'tablet', label: 'Tablet', Icon: Tablet },
                  { id: 'mobile', label: 'Mobile', Icon: Smartphone },
                ].map(({ id, label, Icon }) => {
                  const active = previewDevice === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewDevice(id as any)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                        active ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-slate-100 p-3 flex justify-center overflow-hidden">
              <div ref={previewStageRef} className="w-full flex justify-center">
                <div
                  className="bg-white rounded-xl border border-slate-300 shadow-md overflow-hidden transition-all duration-200"
                  style={{
                    width: `${Math.round(targetPreviewWidth * previewScale)}px`,
                    height: `${previewContainerHeight}px`,
                  }}
                >
                  {previewHtml ? (
                    <iframe
                      title="Product Page Sections Preview"
                      srcDoc={previewHtml}
                      onLoad={(e) => {
                        try {
                          const cw = e.currentTarget.contentWindow;
                          const doc = cw?.document;
                          const el = doc?.getElementById(meta.anchor);
                          if (el && cw) {
                            cw.scrollTo({ top: Math.max(0, el.offsetTop - 24), behavior: 'instant' as ScrollBehavior });
                          }
                        } catch {}
                      }}
                      className="border-0 block"
                      style={{
                        width: `${targetPreviewWidth}px`,
                        height: `${Math.round(previewContainerHeight / previewScale)}px`,
                        transform: previewScale < 1 ? `scale(${previewScale})` : 'none',
                        transformOrigin: 'top left',
                      }}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-slate-500">
                      Rendering live preview...
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Saved Versions Modal for Reset / Restore */}
      {versionsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Reset to Previously Saved Version</h3>
                <p className="text-xs text-slate-500">Choose any previously saved draft or published snapshot.</p>
              </div>
              <button
                type="button"
                onClick={() => setVersionsModalOpen(false)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {versions.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">No saved versions available yet.</div>
              ) : (
                versions.map((v) => (
                  <div key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">{v.changed_summary || v.action}</div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(v.created_at).toLocaleString()} • {v.created_by}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => restoreVersionToDraft(v.id)}
                      className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Media Picker / Upload Modal */}
      <MediaPickerModal
        open={Boolean(pickerTarget)}
        currentImageUrl={
          pickerTarget && activeSec
            ? activeSec.images?.find((i) => i.slot === pickerTarget.slotName)?.url
            : undefined
        }
        onClose={() => setPickerTarget(null)}
        onSelect={(file) => {
          if (pickerTarget && activeSec && pickerTarget.secId === activeSec.id) {
            updateImageSlot(pickerTarget.slotName, {
              url: file.file_path,
              width: file.width,
              height: file.height,
              alt: file.alt_text || activeSec.content?.heading || '',
            });
          }
          setPickerTarget(null);
        }}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
