import React, { useEffect, useRef, useState } from 'react';
import {
  Type, Palette, Layout as LayoutIcon, Image as ImageIcon, Monitor, Tablet, Smartphone,
  MousePointer2, Upload, FolderOpen, Crop, Plus, Trash2, Lock, Unlock, AlignLeft,
  AlignCenter, AlignRight, AlignJustify
} from 'lucide-react';
import { PageSection, SectionButton, SectionImageSlot, ElementStyleProps } from '../types';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { MediaPickerModal } from './MediaPickerModal';
import { ImageCropModal } from './ImageCropModal';
import { ElementStyleEditor } from './ElementStyleEditor';
import { AlignButtonsControl, SimpleColorControl, SimpleSliderControl } from './DesignControls';

export type VisualTargetType =
  | 'element'
  | 'section'
  | 'background'
  | 'badge'
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'button'
  | 'image';

type InspectorGroup = 'elementStyle' | 'content' | 'style' | 'layout' | 'images' | 'buttons' | 'responsive';

const FONT_FAMILIES = [
  { value: '', label: 'Default Site Font' },
  { value: 'Inter', label: 'Inter' },
  { value: 'Poppins', label: 'Poppins' },
  { value: 'Montserrat', label: 'Montserrat' },
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans' },
  { value: 'Playfair Display', label: 'Playfair Display' },
  { value: 'Roboto', label: 'Roboto' },
  { value: 'Open Sans', label: 'Open Sans' },
];

const SHADOW_PRESETS = [
  { label: 'None', value: '' },
  { label: 'Soft', value: '0 4px 16px rgba(18, 61, 100, 0.08)' },
  { label: 'Card', value: '0 10px 30px rgba(18, 61, 100, 0.12)' },
  { label: 'Strong', value: '0 20px 44px rgba(18, 61, 100, 0.22)' },
];

const GRADIENT_PRESETS = [
  { label: 'None', value: '' },
  { label: 'Vedant Navy -> Sky', value: 'linear-gradient(135deg, #123D64 0%, #0088C8 100%)' },
  { label: 'Soft Ice Blue', value: 'linear-gradient(180deg, #DDF3FF 0%, #FFFFFF 100%)' },
  { label: 'Deep Ocean', value: 'linear-gradient(135deg, #0B2540 0%, #123D64 55%, #0088C8 100%)' },
  { label: 'Crisp Light Mist', value: 'linear-gradient(135deg, #F8FAFC 0%, #E0F2FE 100%)' },
];

function parseNumericPx(val: string | undefined): string {
  if (!val) return '';
  const m = String(val).match(/^-?\d+(\.\d+)?/);
  return m ? m[0] : '';
}

function ColorInput({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value?: string;
  onChange: (val: string) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
      <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1">
        <input
          type="color"
          disabled={disabled}
          value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#123D64'}
          onChange={(e) => onChange(e.target.value)}
          className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
        />
        <input
          type="text"
          disabled={disabled}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Auto / #HEX"
          className="w-full bg-transparent text-[11px] font-mono text-slate-800 focus:outline-none"
        />
        {value && !disabled && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-[10px] font-bold text-slate-400 hover:text-rose-600"
            title="Clear"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}

function PxNumericInput({
  label,
  value,
  onChange,
  placeholder = 'px',
  disabled,
}: {
  label: string;
  value?: string;
  onChange: (val: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const num = parseNumericPx(value);
  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
      <div className="flex items-center rounded-lg border border-slate-200 bg-white px-2 py-1">
        <input
          type="number"
          disabled={disabled}
          value={num}
          onChange={(e) => {
            const raw = e.target.value;
            onChange(raw === '' ? '' : `${raw}px`);
          }}
          placeholder={placeholder}
          className="w-full bg-transparent text-[11px] font-mono text-slate-800 focus:outline-none"
        />
        <span className="text-[10px] text-slate-400 font-mono pl-1">px</span>
      </div>
    </div>
  );
}

export function VisualInspectorPanel({
  section,
  targetType,
  elementIndex,
  imageSlot,
  selectedNodeId = 'root',
  selectedGroupId = '',
  selectedNodeLabel = 'Element',
  isFooter = false,
  footerConfig,
  onUpdateFooterConfig,
  onSelectNodeKey,
  viewport,
  onViewportChange,
  onUpdateSection,
}: {
  section: PageSection | undefined;
  targetType: VisualTargetType;
  elementIndex: number;
  imageSlot: string;
  selectedNodeId?: string;
  selectedGroupId?: string;
  selectedNodeLabel?: string;
  isFooter?: boolean;
  footerConfig?: any;
  onUpdateFooterConfig?: (nextFooter: any) => void;
  onSelectNodeKey?: (nodeKey: string) => void;
  viewport: 'desktop' | 'tablet' | 'mobile';
  onViewportChange: (v: 'desktop' | 'tablet' | 'mobile') => void;
  onUpdateSection: (updated: PageSection) => void;
}) {
  const [group, setGroup] = useState<InspectorGroup>('elementStyle');
  const [pickerSlotIdx, setPickerSlotIdx] = useState<number | null>(null);
  const [cropSlotIdx, setCropSlotIdx] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetSlotIdxRef = useRef<number>(0);

  const [gradDir, setGradDir] = useState('135deg');
  const [gradC1, setGradC1] = useState('#123D64');
  const [gradC2, setGradC2] = useState('#0088C8');

  // Open Element Style by default for any clicked nested element/card/icon/footer/container;
  // quick-open Image or Button tab only if direct image/button slot clicked cleanly (both keep Element Style 1 click away)
  useEffect(() => {
    if (isFooter) {
      setGroup('elementStyle');
    } else if (targetType === 'image' && (!selectedNodeId || selectedNodeId === 'root' || selectedNodeId.startsWith('img-'))) {
      setGroup('images');
    } else if (targetType === 'button' && (!selectedNodeId || selectedNodeId.startsWith('btn-'))) {
      setGroup('buttons');
    } else {
      setGroup('elementStyle');
    }
  }, [targetType, elementIndex, imageSlot, section?.id, selectedNodeId, isFooter]);

  // GLOBAL FOOTER INSPECTOR (works across every page)
  if (isFooter) {
    const fCfg = footerConfig || {};
    const fStyles = fCfg.elementStyles || {};
    return (
      <div className="flex h-full flex-col bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 space-y-2">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#0088C8]">
            Global Footer (All Pages)
          </div>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setGroup('elementStyle')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                group === 'elementStyle' ? 'bg-[#123D64] text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              Element Style
            </button>
            <button
              type="button"
              onClick={() => setGroup('content')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                group === 'content' ? 'bg-[#123D64] text-white' : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              Footer Content
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 text-xs space-y-3">
          {group === 'content' ? (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Footer Brand Description</label>
                <textarea
                  rows={3}
                  value={fCfg.description || ''}
                  onChange={(e) => onUpdateFooterConfig?.({ ...fCfg, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Footer Sub-Tagline</label>
                <input
                  type="text"
                  value={fCfg.logoSubText || ''}
                  onChange={(e) => onUpdateFooterConfig?.({ ...fCfg, logoSubText: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Copyright Text</label>
                <input
                  type="text"
                  value={fCfg.copyrightText || ''}
                  onChange={(e) => onUpdateFooterConfig?.({ ...fCfg, copyrightText: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          ) : (
            <ElementStyleEditor
              sectionLabel="Footer (Global)"
              nodeId={selectedNodeId}
              groupId={selectedGroupId}
              nodeLabel={selectedNodeLabel}
              viewport={viewport}
              isLocked={false}
              elementStyles={fStyles}
              onSelectGroupMode={onSelectNodeKey}
              onChangeElementStyle={(key, dev, patch) => {
                const prevEntry = fStyles[key] || {};
                const nextEntry = { ...prevEntry, [dev]: { ...(prevEntry[dev] || {}), ...patch } };
                onUpdateFooterConfig?.({ ...fCfg, elementStyles: { ...fStyles, [key]: nextEntry } });
              }}
              onResetElementStyle={(key) => {
                const copy = { ...fStyles };
                delete copy[key];
                onUpdateFooterConfig?.({ ...fCfg, elementStyles: copy });
              }}
            />
          )}
        </div>
      </div>
    );
  }

  if (!section) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-xs text-slate-500">
        Select any section or element from the website canvas or layer panel.
      </div>
    );
  }

  const isLocked = Boolean(section.locked);
  const d = section.design || {};
  const l = section.layout || {};
  const c = section.content || {};
  const images = section.images || [];
  const buttons = c.buttons || [];

  const updateContent = (patch: Partial<PageSection['content']>) => {
    if (isLocked) return;
    onUpdateSection({ ...section, content: { ...c, ...patch } });
  };

  const updateDesign = (patch: Record<string, string>) => {
    if (isLocked) return;
    onUpdateSection({ ...section, design: { ...d, ...patch } });
  };

  const updateLayout = (patch: Record<string, string>) => {
    if (isLocked) return;
    onUpdateSection({ ...section, layout: { ...l, ...patch } });
  };

  const updateResponsive = (field: string, val: any) => {
    if (isLocked) return;
    const prevDevice = section.responsive?.[viewport] || {
      fontSize: '',
      imageWidth: '',
      imageHeight: '',
      sectionHeight: '',
      sectionWidth: '',
      padding: '',
      margin: '',
      alignment: '',
      columns: '',
      visible: true,
      imagePosition: 'center center',
    };
    onUpdateSection({
      ...section,
      responsive: {
        ...section.responsive,
        [viewport]: {
          ...prevDevice,
          [field]: val,
        },
      },
    });
  };

  const updateImageAt = (idx: number, patch: Partial<SectionImageSlot>) => {
    if (isLocked) return;
    const next = [...images];
    next[idx] = { ...next[idx], ...patch };
    onUpdateSection({ ...section, images: next });
  };

  const updateButtonAt = (idx: number, patch: Partial<SectionButton>) => {
    if (isLocked) return;
    const next = [...buttons];
    next[idx] = { ...next[idx], ...patch };
    updateContent({ buttons: next });
  };

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isLocked) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'uploads');
      const res = await apiRequest<{ file: { file_path: string; alt_text?: string; width?: number; height?: number } }>(
        '/api/media/upload',
        { method: 'POST', body: fd }
      );
      const slotIdx = uploadTargetSlotIdxRef.current;
      if (images[slotIdx]) {
        updateImageAt(slotIdx, {
          url: res.file.file_path,
          alt: images[slotIdx].alt || res.file.alt_text || '',
          width: res.file.width || null,
          height: res.file.height || null,
        });
      } else {
        onUpdateSection({
          ...section,
          images: [
            ...images,
            {
              slot: slotIdx === 0 && section.type === 'hero' ? 'background' : 'featured',
              label: section.type === 'hero' ? 'Background Banner' : 'Section Image',
              url: res.file.file_path,
              alt: res.file.alt_text || '',
              title: '',
              width: res.file.width || null,
              height: res.file.height || null,
              fit: 'cover',
              position: 'center center',
            },
          ],
        });
      }
    } finally {
      setUploading(false);
    }
  };

  const availableGroups: { id: InspectorGroup; label: string; icon: any }[] = (() => {
    const baseStylePill = { id: 'elementStyle' as InspectorGroup, label: 'Style & Colour', icon: Palette };
    if (targetType === 'heading' || targetType === 'badge' || targetType === 'subheading' || targetType === 'paragraph') {
      return [
        baseStylePill,
        { id: 'content', label: 'Edit Text', icon: Type },
        { id: 'responsive', label: 'Device View', icon: Monitor },
      ];
    }
    if (targetType === 'image') {
      return [
        { id: 'images', label: 'Image Settings', icon: ImageIcon },
        { id: 'elementStyle', label: 'Border & Effects', icon: Palette },
        { id: 'responsive', label: 'Device View', icon: Monitor },
      ];
    }
    if (targetType === 'button') {
      return [
        { id: 'buttons', label: 'Button Settings', icon: MousePointer2 },
        { id: 'elementStyle', label: 'More Styling', icon: Palette },
        { id: 'responsive', label: 'Device View', icon: Monitor },
      ];
    }
    if (targetType === 'element') {
      return [
        baseStylePill,
        { id: 'content', label: 'Edit Text', icon: Type },
        { id: 'responsive', label: 'Device View', icon: Monitor },
      ];
    }
    return [
      baseStylePill,
      { id: 'content', label: 'Text', icon: Type },
      { id: 'images', label: 'Images', icon: ImageIcon },
      { id: 'buttons', label: 'Buttons', icon: MousePointer2 },
      { id: 'layout', label: 'Layout', icon: LayoutIcon },
      { id: 'responsive', label: 'Device View', icon: Monitor },
    ];
  })();

  const activeImgIdx = Math.max(
    0,
    imageSlot
      ? images.findIndex((i) => i.slot === imageSlot)
      : targetType === 'background'
      ? images.findIndex((i) => i.slot === 'background')
      : images.findIndex((i) => i.slot !== 'background')
  );
  const resolvedImgIdx = images[activeImgIdx] ? activeImgIdx : 0;
  const activeBtnIdx = buttons[elementIndex] ? elementIndex : 0;
  const activeParagraphIdx = (c.paragraphs || [])[elementIndex] !== undefined ? elementIndex : 0;
  const rCfg = (section.responsive?.[viewport] || {}) as Record<string, any>;

  const targetFriendlyLabel =
    targetType === 'button'
      ? `Button #${activeBtnIdx + 1}`
      : targetType === 'paragraph'
      ? `Paragraph #${activeParagraphIdx + 1}`
      : targetType === 'heading'
      ? 'Main Heading'
      : targetType === 'badge'
      ? 'Badge / Tag'
      : targetType === 'image'
      ? 'Image / Banner'
      : targetType === 'background'
      ? 'Background & Overlay'
      : 'Section Container';

  return (
    <div className="flex h-full flex-col bg-white">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
        onChange={handleDirectUpload}
        className="hidden"
      />

      {/* Context Header */}
      <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0088C8] truncate">
              {section.name}
            </div>
            <div className="text-xs font-bold text-[#123D64] truncate">
              Editing: {targetFriendlyLabel}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onUpdateSection({ ...section, locked: !isLocked })}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${
              isLocked
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
            title={isLocked ? 'Unlock section for editing' : 'Lock section to prevent accidental edits'}
          >
            {isLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            {isLocked ? 'Locked' : 'Unlocked'}
          </button>
        </div>

        {/* Context Group Tabs */}
        <div className="mt-2.5 flex flex-wrap gap-1">
          {availableGroups.map((g) => {
            const Icon = g.icon;
            const active = group === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroup(g.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[#123D64] text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3 w-3" />
                {g.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLocked && (
        <div className="bg-amber-50 border-b border-amber-200 px-3.5 py-2 text-[11px] font-medium text-amber-800">
          This section is locked. Click <strong>Locked</strong> above or in Layers to make edits.
        </div>
      )}

      {/* Inspector Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {group === 'elementStyle' && (
          <ElementStyleEditor
            sectionLabel={section.name}
            nodeId={selectedNodeId}
            groupId={selectedGroupId}
            nodeLabel={selectedNodeLabel || targetFriendlyLabel}
            viewport={viewport}
            isLocked={isLocked}
            elementStyles={section.elementStyles || {}}
            onSelectGroupMode={onSelectNodeKey}
            onChangeElementStyle={(key, dev, patch: Partial<ElementStyleProps>) => {
              if (isLocked) return;
              const prevMap = section.elementStyles || {};
              const prevEntry = prevMap[key] || {};
              const nextEntry = { ...prevEntry, [dev]: { ...(prevEntry[dev] || {}), ...patch } };
              onUpdateSection({ ...section, elementStyles: { ...prevMap, [key]: nextEntry } });
            }}
            onResetElementStyle={(key) => {
              if (isLocked) return;
              const nextMap = { ...(section.elementStyles || {}) };
              delete nextMap[key];
              onUpdateSection({ ...section, elementStyles: nextMap });
            }}
          />
        )}

        {/* 1. TEXT & TYPOGRAPHY */}
        {group === 'content' && (
          <div className="space-y-3.5">
            {(targetType === 'badge' || targetType === 'section') && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Badge / Eyebrow Label</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={c.badge || ''}
                  onChange={(e) => updateContent({ badge: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            )}

            {(targetType === 'heading' || targetType === 'section') && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Main Heading</label>
                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={c.heading || ''}
                  onChange={(e) => updateContent({ heading: e.target.value, headingHtml: '' })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                />
              </div>
            )}

            {(targetType === 'subheading' || section.controls?.hasSubheading) && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Subheading</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={c.subheading || ''}
                  onChange={(e) => updateContent({ subheading: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            )}

            {(targetType === 'paragraph' || targetType === 'section') && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-slate-700">
                    Paragraphs ({(c.paragraphs || []).length})
                  </label>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => updateContent({ paragraphs: [...(c.paragraphs || []), 'New paragraph text.'] })}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0088C8]"
                  >
                    <Plus className="h-3 w-3" /> Add
                  </button>
                </div>
                {(c.paragraphs || []).map((pText, idx) => (
                  <div
                    key={idx}
                    className={`space-y-1 rounded-xl border p-2 ${
                      targetType === 'paragraph' && activeParagraphIdx === idx
                        ? 'border-[#0088C8] bg-[#DDF3FF]/40'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                      <span>Paragraph #{idx + 1}</span>
                      {(c.paragraphs || []).length > 1 && (
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => updateContent({ paragraphs: (c.paragraphs || []).filter((_, i) => i !== idx) })}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={3}
                      disabled={isLocked}
                      value={pText}
                      onChange={(e) => {
                        const next = [...(c.paragraphs || [])];
                        next[idx] = e.target.value;
                        updateContent({ paragraphs: next });
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Advanced Typography Controls */}
            <div className="border-t border-slate-200 pt-3 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#123D64]">
                {targetType === 'heading' ? 'Heading Typography' : targetType === 'paragraph' ? 'Body Typography' : 'Section Typography'}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Font Family</label>
                <select
                  disabled={isLocked}
                  value={d.fontFamily || ''}
                  onChange={(e) => updateDesign({ fontFamily: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  {FONT_FAMILIES.map((f) => (
                    <option key={f.value} value={f.value}>{f.label}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <PxNumericInput
                  label={targetType === 'heading' ? 'Heading Size' : targetType === 'paragraph' ? 'Body Size' : 'Font Size'}
                  value={
                    targetType === 'heading'
                      ? d.headingFontSize
                      : targetType === 'paragraph'
                      ? d.bodyFontSize
                      : d.fontSize
                  }
                  disabled={isLocked}
                  onChange={(val) =>
                    updateDesign(
                      targetType === 'heading'
                        ? { headingFontSize: val }
                        : targetType === 'paragraph'
                        ? { bodyFontSize: val }
                        : { fontSize: val }
                    )
                  }
                />
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Font Weight</label>
                  <select
                    disabled={isLocked}
                    value={
                      targetType === 'heading'
                        ? d.headingFontWeight || ''
                        : targetType === 'paragraph'
                        ? d.bodyFontWeight || ''
                        : d.fontWeight || ''
                    }
                    onChange={(e) =>
                      updateDesign(
                        targetType === 'heading'
                          ? { headingFontWeight: e.target.value }
                          : targetType === 'paragraph'
                          ? { bodyFontWeight: e.target.value }
                          : { fontWeight: e.target.value }
                      )
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="">Default</option>
                    {['300', '400', '500', '600', '700', '800'].map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Line Height</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.8"
                    max="3"
                    disabled={isLocked}
                    value={
                      targetType === 'heading'
                        ? d.headingLineHeight || ''
                        : targetType === 'paragraph'
                        ? d.bodyLineHeight || ''
                        : d.lineHeight || ''
                    }
                    onChange={(e) =>
                      updateDesign(
                        targetType === 'heading'
                          ? { headingLineHeight: e.target.value }
                          : targetType === 'paragraph'
                          ? { bodyLineHeight: e.target.value }
                          : { lineHeight: e.target.value }
                      )
                    }
                    placeholder="e.g. 1.5"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-mono"
                  />
                </div>
                <PxNumericInput
                  label="Letter Spacing"
                  value={targetType === 'heading' ? d.headingLetterSpacing : d.letterSpacing}
                  disabled={isLocked}
                  onChange={(val) =>
                    updateDesign(targetType === 'heading' ? { headingLetterSpacing: val } : { letterSpacing: val })
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Decoration</label>
                  <select
                    disabled={isLocked}
                    value={d.textDecoration || ''}
                    onChange={(e) => updateDesign({ textDecoration: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="">Default</option>
                    <option value="none">None</option>
                    <option value="underline">Underline</option>
                    <option value="line-through">Strikethrough</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Capitalization</label>
                  <select
                    disabled={isLocked}
                    value={targetType === 'heading' ? d.headingTextTransform || '' : d.textTransform || ''}
                    onChange={(e) =>
                      updateDesign(
                        targetType === 'heading'
                          ? { headingTextTransform: e.target.value }
                          : { textTransform: e.target.value }
                      )
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="">Default</option>
                    <option value="none">Normal</option>
                    <option value="uppercase">UPPERCASE</option>
                    <option value="capitalize">Capitalize</option>
                    <option value="lowercase">lowercase</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Text Alignment</label>
                <div className="grid grid-cols-4 gap-1">
                  {[
                    ['left', AlignLeft, 'Left'],
                    ['center', AlignCenter, 'Center'],
                    ['right', AlignRight, 'Right'],
                    ['justify', AlignJustify, 'Justify'],
                  ].map(([val, Icon, lbl]: any) => (
                    <button
                      key={val}
                      type="button"
                      disabled={isLocked}
                      onClick={() => updateDesign({ alignment: val })}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold ${
                        d.alignment === val
                          ? 'border-[#0088C8] bg-[#DDF3FF] text-[#123D64]'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                      title={lbl}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. COLORS & BACKGROUND */}
        {group === 'style' && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2">
              <ColorInput label="Background Color" value={d.backgroundColor} disabled={isLocked} onChange={(val) => updateDesign({ backgroundColor: val })} />
              <ColorInput label="Body Text Color" value={d.bodyColor || d.textColor} disabled={isLocked} onChange={(val) => updateDesign({ textColor: val, bodyColor: val })} />
              <ColorInput label="Heading Color" value={d.headingColor} disabled={isLocked} onChange={(val) => updateDesign({ headingColor: val })} />
              <ColorInput label="Border Color" value={d.borderColor} disabled={isLocked} onChange={(val) => updateDesign({ borderColor: val })} />
            </div>

            {/* Gradient Builder */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#123D64]">Gradient Background</span>
                {d.backgroundGradient && (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => updateDesign({ backgroundGradient: '' })}
                    className="text-[10px] font-bold text-rose-600"
                  >
                    Clear Gradient
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {GRADIENT_PRESETS.filter((p) => p.value).map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    disabled={isLocked}
                    onClick={() => updateDesign({ backgroundGradient: p.value })}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-sky-400"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <select
                  disabled={isLocked}
                  value={gradDir}
                  onChange={(e) => {
                    setGradDir(e.target.value);
                    updateDesign({ backgroundGradient: `linear-gradient(${e.target.value}, ${gradC1} 0%, ${gradC2} 100%)` });
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[11px]"
                >
                  <option value="135deg">135°</option>
                  <option value="180deg">Top→Bot</option>
                  <option value="90deg">Left→Right</option>
                  <option value="45deg">45°</option>
                </select>
                <input
                  type="color"
                  disabled={isLocked}
                  value={gradC1}
                  onChange={(e) => {
                    setGradC1(e.target.value);
                    updateDesign({ backgroundGradient: `linear-gradient(${gradDir}, ${e.target.value} 0%, ${gradC2} 100%)` });
                  }}
                  className="h-7 w-full rounded border border-slate-200 bg-white p-0.5 cursor-pointer"
                />
                <input
                  type="color"
                  disabled={isLocked}
                  value={gradC2}
                  onChange={(e) => {
                    setGradC2(e.target.value);
                    updateDesign({ backgroundGradient: `linear-gradient(${gradDir}, ${gradC1} 0%, ${e.target.value} 100%)` });
                  }}
                  className="h-7 w-full rounded border border-slate-200 bg-white p-0.5 cursor-pointer"
                />
              </div>
            </div>

            {/* Overlay & Section Opacity */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
              <div className="text-[11px] font-bold text-[#123D64]">Overlay &amp; Opacity Controls</div>
              <ColorInput
                label="Overlay Color / Gradient"
                value={d.overlayColor}
                disabled={isLocked}
                onChange={(val) => updateDesign({ overlayColor: val })}
              />
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                  <span>Overlay Opacity</span>
                  <span className="font-mono">{Math.round((Number(d.overlayOpacity ?? 1)) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  disabled={isLocked}
                  value={d.overlayOpacity ?? '1'}
                  onChange={(e) => updateDesign({ overlayOpacity: e.target.value })}
                  className="w-full accent-[#0088C8]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                  <span>Section Opacity</span>
                  <span className="font-mono">{Math.round((Number(d.backgroundOpacity ?? 1)) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  disabled={isLocked}
                  value={d.backgroundOpacity ?? '1'}
                  onChange={(e) => updateDesign({ backgroundOpacity: e.target.value })}
                  className="w-full accent-[#0088C8]"
                />
              </div>
            </div>

            {/* Borders & Shadows */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="text-[11px] font-bold text-[#123D64]">Borders, Radius &amp; Shadow</div>
              <div className="grid grid-cols-3 gap-2">
                <PxNumericInput label="Border Width" value={d.borderWidth} disabled={isLocked} onChange={(val) => updateDesign({ borderWidth: val })} />
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Style</label>
                  <select
                    disabled={isLocked}
                    value={d.borderStyle || 'solid'}
                    onChange={(e) => updateDesign({ borderStyle: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                    <option value="none">None</option>
                  </select>
                </div>
                <PxNumericInput label="Radius" value={d.borderRadius} disabled={isLocked} onChange={(val) => updateDesign({ borderRadius: val })} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Box Shadow</label>
                <div className="grid grid-cols-4 gap-1">
                  {SHADOW_PRESETS.map((sp) => (
                    <button
                      key={sp.label}
                      type="button"
                      disabled={isLocked}
                      onClick={() => updateDesign({ shadow: sp.value })}
                      className={`rounded-lg border py-1 text-[10px] font-semibold ${
                        (d.shadow || '') === sp.value ? 'border-[#0088C8] bg-[#DDF3FF] text-[#123D64]' : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. LAYOUT & SPACING */}
        {group === 'layout' && (
          <div className="space-y-3.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="text-[11px] font-bold text-[#123D64]">Dimensions</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Section Width</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={l.sectionWidth || ''}
                    onChange={(e) => updateLayout({ sectionWidth: e.target.value })}
                    placeholder="100%"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Container Max Width</label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={l.maxWidth || ''}
                    onChange={(e) => updateLayout({ maxWidth: e.target.value })}
                    placeholder="1240px"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono"
                  />
                </div>
                <PxNumericInput label="Section Height" value={l.sectionHeight} disabled={isLocked} onChange={(val) => updateLayout({ sectionHeight: val })} placeholder="auto" />
                <PxNumericInput label="Min Height" value={l.minHeight} disabled={isLocked} onChange={(val) => updateLayout({ minHeight: val })} />
                <PxNumericInput label="Max Height" value={l.maxHeight} disabled={isLocked} onChange={(val) => updateLayout({ maxHeight: val })} />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="text-[11px] font-bold text-[#123D64]">Padding &amp; Margins</div>
              <div className="grid grid-cols-2 gap-2">
                <PxNumericInput label="Padding Top" value={l.paddingTop} disabled={isLocked} onChange={(val) => updateLayout({ paddingTop: val })} />
                <PxNumericInput label="Padding Bottom" value={l.paddingBottom} disabled={isLocked} onChange={(val) => updateLayout({ paddingBottom: val })} />
                <PxNumericInput label="Padding Left" value={l.paddingLeft} disabled={isLocked} onChange={(val) => updateLayout({ paddingLeft: val })} />
                <PxNumericInput label="Padding Right" value={l.paddingRight} disabled={isLocked} onChange={(val) => updateLayout({ paddingRight: val })} />
                <PxNumericInput label="Margin Top" value={l.marginTop} disabled={isLocked} onChange={(val) => updateLayout({ marginTop: val })} />
                <PxNumericInput label="Margin Bottom" value={l.marginBottom} disabled={isLocked} onChange={(val) => updateLayout({ marginBottom: val })} />
              </div>
            </div>

            {/* Flexbox / Grid Layout Settings */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="text-[11px] font-bold text-[#123D64]">Flexbox, Grid &amp; Columns</div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  ['', 'Default'],
                  ['flex', 'Flexbox'],
                  ['grid', 'CSS Grid'],
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    disabled={isLocked}
                    onClick={() => updateLayout({ displayMode: val })}
                    className={`rounded-lg border py-1.5 text-[11px] font-semibold ${
                      (l.displayMode || '') === val ? 'border-[#0088C8] bg-[#DDF3FF] text-[#123D64]' : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <PxNumericInput label="Gap" value={l.gap} disabled={isLocked} onChange={(val) => updateLayout({ gap: val })} placeholder="24px" />
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Grid Columns</label>
                  <select
                    disabled={isLocked}
                    value={l.gridColumns || ''}
                    onChange={(e) => updateLayout({ gridColumns: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    <option value="">Auto</option>
                    <option value="1">1 Column</option>
                    <option value="2">2 Columns</option>
                    <option value="3">3 Columns</option>
                    <option value="4">4 Columns</option>
                  </select>
                </div>
                {l.displayMode === 'flex' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Flex Direction</label>
                      <select
                        disabled={isLocked}
                        value={l.flexDirection || 'row'}
                        onChange={(e) => updateLayout({ flexDirection: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        <option value="row">Row (Horizontal)</option>
                        <option value="column">Column (Vertical)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Justify Content</label>
                      <select
                        disabled={isLocked}
                        value={l.justifyContent || 'flex-start'}
                        onChange={(e) => updateLayout({ justifyContent: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        <option value="flex-start">Start</option>
                        <option value="center">Center</option>
                        <option value="space-between">Space Between</option>
                        <option value="flex-end">End</option>
                      </select>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4. IMAGES & BANNERS */}
        {group === 'images' && (
          <div className="space-y-3">
            {images.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center space-y-2">
                <p className="text-xs text-slate-500">No images in this section yet.</p>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    uploadTargetSlotIdxRef.current = 0;
                    fileInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0088C8] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Upload className="h-3.5 w-3.5" /> Upload Section Image
                </button>
              </div>
            ) : (
              images.map((im, idx) => (
                <div
                  key={`${im.slot}-${idx}`}
                  className={`rounded-xl border p-3 space-y-2.5 ${
                    idx === resolvedImgIdx ? 'border-[#0088C8] bg-[#DDF3FF]/25' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#123D64]">{im.label || im.slot}</span>
                    <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                      {im.width && im.height ? `${im.width} × ${im.height} px` : 'Auto size'}
                    </span>
                  </div>

                  {im.url && (
                    <div className="rounded-lg border border-slate-200 bg-white p-1.5 flex items-center justify-center">
                      <img
                        src={resolveAssetUrl(im.url)}
                        alt={im.alt}
                        onLoad={(e) => {
                          if (!im.width || !im.height) {
                            const el = e.currentTarget;
                            if (el.naturalWidth && el.naturalHeight) {
                              updateImageAt(idx, { width: el.naturalWidth, height: el.naturalHeight });
                            }
                          }
                        }}
                        className="max-h-28 object-contain rounded"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      disabled={isLocked || uploading}
                      onClick={() => {
                        uploadTargetSlotIdxRef.current = idx;
                        fileInputRef.current?.click();
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#123D64] py-1.5 text-[11px] font-semibold text-white"
                    >
                      <Upload className="h-3 w-3" /> {uploading ? '...' : 'Upload'}
                    </button>
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => setPickerSlotIdx(idx)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-semibold text-slate-700"
                    >
                      <FolderOpen className="h-3 w-3 text-[#0088C8]" /> Replace
                    </button>
                    {im.url && (
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => setCropSlotIdx(idx)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-semibold text-slate-700"
                      >
                        <Crop className="h-3 w-3 text-indigo-600" /> Crop
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] font-semibold text-slate-600">Image Width</label>
                        {im.customWidth && !isLocked && (
                          <button type="button" onClick={() => updateImageAt(idx, { customWidth: '' })} className="text-[9px] font-semibold text-[#0088C8]">
                            Reset
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={im.customWidth || ''}
                        onChange={(e) => updateImageAt(idx, { customWidth: e.target.value })}
                        placeholder="auto / 100% / 420px"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-mono"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] font-semibold text-slate-600">Image Height</label>
                        {im.customHeight && !isLocked && (
                          <button type="button" onClick={() => updateImageAt(idx, { customHeight: '' })} className="text-[9px] font-semibold text-[#0088C8]">
                            Reset
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={im.customHeight || ''}
                        onChange={(e) => updateImageAt(idx, { customHeight: e.target.value })}
                        placeholder="auto / 360px"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-mono"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] font-semibold text-slate-600">Image Fit</label>
                        {im.fit && im.fit !== 'cover' && !isLocked && (
                          <button type="button" onClick={() => updateImageAt(idx, { fit: 'cover' })} className="text-[9px] font-semibold text-[#0088C8]">
                            Reset
                          </button>
                        )}
                      </div>
                      <select
                        disabled={isLocked}
                        value={im.fit || 'cover'}
                        onChange={(e) => updateImageAt(idx, { fit: e.target.value as any })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                      >
                        <option value="cover">Cover (Fill Frame)</option>
                        <option value="contain">Contain (Show Whole)</option>
                        <option value="fill">Stretch to Fill</option>
                        <option value="none">Original Size</option>
                      </select>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] font-semibold text-slate-600">Image Position</label>
                        {im.position && im.position !== 'center center' && !isLocked && (
                          <button type="button" onClick={() => updateImageAt(idx, { position: 'center center' })} className="text-[9px] font-semibold text-[#0088C8]">
                            Reset
                          </button>
                        )}
                      </div>
                      <select
                        disabled={isLocked}
                        value={im.position || 'center center'}
                        onChange={(e) => updateImageAt(idx, { position: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                      >
                        <option value="center center">Center</option>
                        <option value="top center">Top</option>
                        <option value="bottom center">Bottom</option>
                        <option value="left center">Left</option>
                        <option value="right center">Right</option>
                        <option value="center 25%">Upper 25%</option>
                        <option value="center 75%">Lower 75%</option>
                      </select>
                    </div>
                  </div>

                  <SimpleSliderControl
                    label="Border Radius"
                    value={im.borderRadius}
                    min={0}
                    max={48}
                    unit="px"
                    placeholder="12px"
                    disabled={isLocked}
                    onChange={(val) => updateImageAt(idx, { borderRadius: val })}
                    compact
                  />

                  <AlignButtonsControl
                    label="Image Alignment"
                    value={im.alignment || 'center'}
                    defaultValue="center"
                    includeJustify={false}
                    disabled={isLocked}
                    onChange={(val) => updateImageAt(idx, { alignment: val as any })}
                  />

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Image Alt Text</label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={im.alt || ''}
                      onChange={(e) => updateImageAt(idx, { alt: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                    />
                  </div>
                  <details className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                    <summary className="cursor-pointer text-[10px] font-semibold text-slate-600">
                      Advanced Image Link (Optional)
                    </summary>
                    <div className="grid grid-cols-3 gap-1.5 pt-2">
                      <div className="col-span-2">
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Link URL</label>
                        <input
                          type="text"
                          disabled={isLocked}
                          value={im.linkUrl || ''}
                          onChange={(e) => updateImageAt(idx, { linkUrl: e.target.value })}
                          placeholder="https://... or contact.html"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Open In</label>
                        <select
                          disabled={isLocked}
                          value={im.linkTarget || '_self'}
                          onChange={(e) => updateImageAt(idx, { linkTarget: e.target.value as any })}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                        >
                          <option value="_self">Same Tab</option>
                          <option value="_blank">New Tab</option>
                        </select>
                      </div>
                    </div>
                  </details>
                </div>
              ))
            )}
          </div>
        )}

        {/* 5. BUTTONS & LINKS */}
        {group === 'buttons' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#123D64]">Buttons ({buttons.length})</span>
              <button
                type="button"
                disabled={isLocked}
                onClick={() => updateContent({ buttons: [...buttons, { text: 'Learn More', link: 'contact.html', style: 'primary', size: 'md', target: '_self' }] })}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0088C8]"
              >
                <Plus className="h-3.5 w-3.5" /> Add Button
              </button>
            </div>

            {buttons.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                No buttons in this section. Click Add Button above.
              </div>
            ) : (
              buttons.map((btn, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-3 space-y-2.5 ${
                    targetType === 'button' && activeBtnIdx === idx ? 'border-[#0088C8] bg-[#DDF3FF]/30' : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-[#123D64]">Button #{idx + 1}</span>
                    {buttons.length > 1 && (
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => updateContent({ buttons: buttons.filter((_, i) => i !== idx) })}
                        className="text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Button Text</label>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={btn.text}
                        onChange={(e) => updateButtonAt(idx, { text: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Size</label>
                      <select
                        disabled={isLocked}
                        value={btn.size || 'md'}
                        onChange={(e) => updateButtonAt(idx, { size: e.target.value as any })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        <option value="sm">Small</option>
                        <option value="md">Medium (Default)</option>
                        <option value="lg">Large</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Link URL</label>
                      <input
                        type="text"
                        disabled={isLocked}
                        value={btn.link}
                        onChange={(e) => updateButtonAt(idx, { link: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Open In</label>
                      <select
                        disabled={isLocked}
                        value={btn.target || '_self'}
                        onChange={(e) => updateButtonAt(idx, { target: e.target.value as any })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        <option value="_self">Same Tab</option>
                        <option value="_blank">New Tab</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <SimpleColorControl label="Button Background" value={btn.bgColor} disabled={isLocked} onChange={(val) => updateButtonAt(idx, { bgColor: val })} compact />
                      <SimpleColorControl label="Button Text" value={btn.textColor} disabled={isLocked} onChange={(val) => updateButtonAt(idx, { textColor: val })} compact />
                      <SimpleColorControl label="Hover Background" value={btn.hoverBgColor} disabled={isLocked} onChange={(val) => updateButtonAt(idx, { hoverBgColor: val })} compact />
                      <SimpleColorControl label="Hover Text Colour" value={btn.hoverTextColor} disabled={isLocked} onChange={(val) => updateButtonAt(idx, { hoverTextColor: val })} compact />
                    </div>
                    <SimpleColorControl label="Border Colour" value={btn.borderColor} disabled={isLocked} onChange={(val) => updateButtonAt(idx, { borderColor: val })} compact />
                    <SimpleSliderControl label="Border Radius" value={btn.borderRadius} min={0} max={40} unit="px" placeholder="8px" disabled={isLocked} onChange={(val) => updateButtonAt(idx, { borderRadius: val })} compact />
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* 6. RESPONSIVE OVERRIDES */}
        {group === 'responsive' && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
              {[
                ['desktop', Monitor, 'Desktop'],
                ['tablet', Tablet, 'Tablet'],
                ['mobile', Smartphone, 'Mobile'],
              ].map(([id, Icon, lbl]: any) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onViewportChange(id)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold ${
                    viewport === id ? 'bg-white text-[#123D64] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {lbl}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-sky-200 bg-[#DDF3FF]/50 px-3 py-2 text-[11px] text-[#123D64]">
              Editing <strong>{viewport.toUpperCase()}</strong> overrides only. Other screen sizes remain unaffected.
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="font-semibold text-slate-700">Visible on {viewport}</span>
              <input
                type="checkbox"
                disabled={isLocked}
                checked={rCfg.visible !== false}
                onChange={(e) => updateResponsive('visible', e.target.checked)}
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <PxNumericInput label="Font Size" value={rCfg.fontSize} disabled={isLocked} onChange={(val) => updateResponsive('fontSize', val)} />
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Alignment</label>
                <select
                  disabled={isLocked}
                  value={rCfg.alignment || ''}
                  onChange={(e) => updateResponsive('alignment', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                >
                  <option value="">Default</option>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
              <PxNumericInput label="Section Height" value={rCfg.sectionHeight} disabled={isLocked} onChange={(val) => updateResponsive('sectionHeight', val)} />
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Section Width</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={rCfg.sectionWidth || ''}
                  onChange={(e) => updateResponsive('sectionWidth', e.target.value)}
                  placeholder="100%"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Padding</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={rCfg.padding || ''}
                  onChange={(e) => updateResponsive('padding', e.target.value)}
                  placeholder="40px 20px"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Margin</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={rCfg.margin || ''}
                  onChange={(e) => updateResponsive('margin', e.target.value)}
                  placeholder="0px"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Image Width</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={rCfg.imageWidth || ''}
                  onChange={(e) => updateResponsive('imageWidth', e.target.value)}
                  placeholder="100%"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Image Height</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={rCfg.imageHeight || ''}
                  onChange={(e) => updateResponsive('imageHeight', e.target.value)}
                  placeholder="auto / 280px"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Image Position</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={rCfg.imagePosition || ''}
                  onChange={(e) => updateResponsive('imagePosition', e.target.value)}
                  placeholder="center center"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Grid Columns</label>
                <select
                  disabled={isLocked}
                  value={rCfg.columns || ''}
                  onChange={(e) => updateResponsive('columns', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                >
                  <option value="">Default</option>
                  <option value="1">1 Col</option>
                  <option value="2">2 Cols</option>
                  <option value="3">3 Cols</option>
                  <option value="4">4 Cols</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Media Library Picker */}
      <MediaPickerModal
        open={pickerSlotIdx !== null}
        currentImageUrl={pickerSlotIdx !== null ? images[pickerSlotIdx]?.url : ''}
        onClose={() => setPickerSlotIdx(null)}
        onSelect={(file) => {
          if (pickerSlotIdx !== null) {
            updateImageAt(pickerSlotIdx, {
              url: file.file_path,
              alt: images[pickerSlotIdx]?.alt || file.alt_text || '',
              width: file.width,
              height: file.height,
            });
          }
          setPickerSlotIdx(null);
        }}
      />

      {/* Crop Modal */}
      {cropSlotIdx !== null && images[cropSlotIdx] && (
        <ImageCropModal
          open
          imageUrl={images[cropSlotIdx].url}
          currentWidth={images[cropSlotIdx].width}
          currentHeight={images[cropSlotIdx].height}
          onClose={() => setCropSlotIdx(null)}
          onCroppedUpload={(file) => {
            updateImageAt(cropSlotIdx, {
              url: file.file_path,
              width: file.width,
              height: file.height,
            });
            setCropSlotIdx(null);
          }}
        />
      )}
    </div>
  );
}
