import React, { useRef, useState } from 'react';
import {
  Palette, Maximize, Move, Square, Sparkles, SlidersHorizontal, Type, RotateCcw,
  Upload, FolderOpen, Layers
} from 'lucide-react';
import { ElementStyleEntry, ElementStyleProps } from '../types';
import { apiRequest } from '../api/client';
import { MediaPickerModal } from './MediaPickerModal';
import {
  AlignButtonsControl,
  SimpleColorControl,
  SimpleSectionCard,
  SimpleSliderControl,
  SimpleTextInputControl,
} from './DesignControls';

const FONT_FAMILIES = [
  { value: '', label: 'Default Site Font' },
  { value: 'Inter', label: 'Inter' },
  { value: 'Poppins', label: 'Poppins' },
  { value: 'Montserrat', label: 'Montserrat' },
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans' },
  { value: 'Playfair Display', label: 'Playfair Display' },
  { value: 'Roboto', label: 'Roboto' },
];

const SHADOW_PRESETS = [
  { label: 'Default', value: '' },
  { label: 'None', value: 'none' },
  { label: 'Soft', value: '0 4px 16px rgba(18, 61, 100, 0.08)' },
  { label: 'Medium', value: '0 10px 28px rgba(18, 61, 100, 0.14)' },
  { label: 'Deep', value: '0 20px 44px rgba(18, 61, 100, 0.24)' },
];

const GRADIENT_PRESETS = [
  { label: 'Navy → Sky', value: 'linear-gradient(135deg, #123D64 0%, #0088C8 100%)' },
  { label: 'Soft Ice', value: 'linear-gradient(180deg, #DDF3FF 0%, #FFFFFF 100%)' },
  { label: 'Ocean Deep', value: 'linear-gradient(135deg, #0B2540 0%, #123D64 60%, #0088C8 100%)' },
  { label: 'Clear Frost', value: 'linear-gradient(135deg, #F8FAFC 0%, #E0F2FE 100%)' },
];

type ElementRole = 'section' | 'container' | 'card' | 'text' | 'button' | 'image';

function detectElementRole(nodeId: string, groupId: string): ElementRole {
  const n = (nodeId || '').toLowerCase();
  const g = (groupId || '').toLowerCase();
  if (n.startsWith('btn-') || n.includes('cta-btn') || n.includes('social-') || g === 'buttons' || g === 'footer-social-btns') {
    return 'button';
  }
  if (n.startsWith('img-') || n.includes('-media') || n.startsWith('media-frame-') || g === 'images' || g === 'media-boxes') {
    return 'image';
  }
  if (
    n.startsWith('heading-') || n.startsWith('p-') || n.startsWith('badge-') || n.startsWith('highlight-') ||
    n.endsWith('-title') || n.endsWith('-desc') || n.endsWith('-text') || n === 'footer-logo' ||
    n === 'footer-subtext' || n === 'footer-brand-desc' || n === 'footer-copyright' ||
    g === 'headings' || g === 'paragraphs' || g === 'badges' || g === 'card-titles' || g === 'card-descs' || g === 'point-texts'
  ) {
    return 'text';
  }
  if (
    n.startsWith('card-') || n.startsWith('point-') || n.startsWith('stat-') ||
    g === 'cards' || g === 'points' || g === 'card-icons' || g === 'point-icons' || g === 'card-bodies'
  ) {
    return 'card';
  }
  if (n === 'root' || n === 'overlay' || n === '') return 'section';
  return 'container';
}

function getBackgroundLabelForNode(nodeId: string, groupId: string, role: ElementRole): string {
  const n = (nodeId || '').toLowerCase();
  const g = (groupId || '').toLowerCase();
  if (n.includes('-icon') || g.includes('icon')) return 'Icon Background Colour';
  if (n.endsWith('-text') || g === 'point-texts' || role === 'text') return 'Text Box Background Colour';
  if (n.startsWith('point-') || g === 'points') return 'Individual Point Background Colour';
  if (n.startsWith('card-') || g === 'cards' || g === 'card-bodies') return 'Card Background Colour';
  if (role === 'button') return 'Button Background Colour';
  if (n === 'root' || role === 'section') return 'Main Section Background Colour';
  return 'Inner Container Background Colour';
}

export function ElementStyleEditor({
  sectionLabel,
  nodeId,
  groupId,
  nodeLabel,
  viewport,
  isLocked,
  elementStyles,
  onSelectGroupMode,
  onChangeElementStyle,
  onResetElementStyle,
}: {
  sectionLabel: string;
  nodeId: string;
  groupId: string;
  nodeLabel: string;
  viewport: 'desktop' | 'tablet' | 'mobile';
  isLocked: boolean;
  elementStyles: Record<string, ElementStyleEntry>;
  onSelectGroupMode?: (groupKey: string) => void;
  onChangeElementStyle: (key: string, device: 'desktop' | 'tablet' | 'mobile', patch: Partial<ElementStyleProps>) => void;
  onResetElementStyle: (key: string) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [gradDir, setGradDir] = useState('135deg');
  const [grad1, setGrad1] = useState('#123D64');
  const [grad2, setGrad2] = useState('#0088C8');

  const isGroupSelection = nodeId.startsWith('group:');
  const activeKey = nodeId || 'root';
  const entry = elementStyles[activeKey] || {};
  const styleProps = entry[viewport] || {};
  const role = detectElementRole(activeKey, groupId);
  const bgColorLabel = getBackgroundLabelForNode(activeKey, groupId, role);

  const hasAnyOverride = Boolean(
    (entry.desktop && Object.values(entry.desktop).some(Boolean)) ||
    (entry.tablet && Object.values(entry.tablet).some(Boolean)) ||
    (entry.mobile && Object.values(entry.mobile).some(Boolean))
  );

  const setProp = (patch: Partial<ElementStyleProps>) => {
    if (isLocked) return;
    onChangeElementStyle(activeKey, viewport, patch);
  };

  const resetProps = (keys: (keyof ElementStyleProps)[]) => {
    const patch: Partial<ElementStyleProps> = {};
    for (const k of keys) patch[k] = '';
    setProp(patch);
  };

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isLocked) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('folder', 'uploads');
      const res = await apiRequest<{ file: { file_path: string } }>('/api/media/upload', { method: 'POST', body: fd });
      setProp({ backgroundImage: res.file.file_path });
    } finally {
      setUploading(false);
    }
  };

  const hasColorSettings = Boolean(
    styleProps.backgroundColor || styleProps.backgroundGradient || styleProps.color ||
    styleProps.headingColor || styleProps.hoverBackgroundColor || styleProps.hoverColor ||
    styleProps.backgroundImage || styleProps.overlayColor
  );
  const hasTypography = Boolean(
    styleProps.fontFamily || styleProps.fontSize || styleProps.fontWeight ||
    styleProps.textAlign || styleProps.lineHeight || styleProps.letterSpacing || styleProps.color || styleProps.headingColor
  );
  const hasSizeSpacing = Boolean(
    styleProps.width || styleProps.height || styleProps.paddingTop || styleProps.paddingRight ||
    styleProps.paddingBottom || styleProps.paddingLeft || styleProps.marginTop || styleProps.marginRight ||
    styleProps.marginBottom || styleProps.marginLeft || styleProps.gap || styleProps.borderRadius
  );
  const hasBordersEffects = Boolean(
    styleProps.borderWidth || styleProps.borderStyle || styleProps.borderColor ||
    styleProps.borderRadius || styleProps.boxShadow || styleProps.opacity
  );

  return (
    <div className="space-y-2.5">
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
        onChange={handleUploadBg}
        className="hidden"
      />

      {/* Selected Element Header + Quick Background Layer Switcher */}
      <div className="rounded-xl border border-[#0088C8]/30 bg-[#DDF3FF]/45 p-2.5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
              {sectionLabel}
            </div>
            <div className="text-xs font-bold text-[#123D64] truncate">
              {isGroupSelection ? `All ${nodeId.slice(6)}` : nodeLabel}
            </div>
            <div className="text-[10px] text-[#0088C8] font-medium">
              {role === 'section'
                ? 'Edits Main Section only'
                : role === 'card'
                ? 'Independent Card / Item styling only'
                : role === 'button'
                ? 'Button styling only'
                : role === 'text'
                ? 'Text element styling only'
                : role === 'image'
                ? 'Image frame styling'
                : 'Container box styling only'}
            </div>
          </div>

          {hasAnyOverride && !isLocked && (
            <button
              type="button"
              onClick={() => onResetElementStyle(activeKey)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-50 shrink-0"
              title="Reset all custom styling on this element to default"
            >
              <RotateCcw className="h-3 w-3" /> Reset All
            </button>
          )}
        </div>

        {/* Independent Layer Quick Switch */}
        {onSelectGroupMode && (
          <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t border-sky-200/70">
            <span className="text-[10px] font-semibold text-slate-600 mr-1">Layer:</span>
            {activeKey !== 'root' && (
              <button
                type="button"
                onClick={() => onSelectGroupMode('root')}
                className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:border-[#0088C8]"
              >
                Main Section
              </button>
            )}
            {activeKey !== 'container' && (
              <button
                type="button"
                onClick={() => onSelectGroupMode('container')}
                className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:border-[#0088C8]"
              >
                Inner Container
              </button>
            )}
            {groupId && !isGroupSelection && (
              <button
                type="button"
                onClick={() => onSelectGroupMode(`group:${groupId}`)}
                className="inline-flex items-center gap-1 rounded-md bg-[#123D64] px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-[#0B2540]"
              >
                <Layers className="h-2.5 w-2.5" /> All ({groupId})
              </button>
            )}
          </div>
        )}
      </div>

      {/* FOR TEXT ELEMENTS: Lead with Typography & Colours */}
      {role === 'text' && (
        <SimpleSectionCard
          title="Typography & Colour"
          icon={Type}
          defaultOpen
          hasReset={hasTypography}
          onResetAll={() =>
            resetProps(['color', 'headingColor', 'fontFamily', 'fontSize', 'fontWeight', 'textAlign', 'lineHeight', 'letterSpacing'])
          }
        >
          <div className="grid grid-cols-1 gap-2.5">
            <SimpleColorControl
              label="Text Colour"
              value={styleProps.color}
              disabled={isLocked}
              onChange={(v) => setProp({ color: v })}
              compact
            />
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-slate-700">Font Family</label>
                {styleProps.fontFamily && !isLocked && (
                  <button type="button" onClick={() => setProp({ fontFamily: '' })} className="text-[10px] font-semibold text-[#0088C8]">
                    Reset
                  </button>
                )}
              </div>
              <select
                disabled={isLocked}
                value={styleProps.fontFamily || ''}
                onChange={(e) => setProp({ fontFamily: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
            </div>
            <SimpleSliderControl
              label="Font Size"
              value={styleProps.fontSize}
              min={10}
              max={84}
              unit="px"
              placeholder="16px"
              disabled={isLocked}
              onChange={(v) => setProp({ fontSize: v })}
              compact
            />
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-slate-700">Font Weight</label>
                {styleProps.fontWeight && !isLocked && (
                  <button type="button" onClick={() => setProp({ fontWeight: '' })} className="text-[10px] font-semibold text-[#0088C8]">
                    Reset
                  </button>
                )}
              </div>
              <select
                disabled={isLocked}
                value={styleProps.fontWeight || ''}
                onChange={(e) => setProp({ fontWeight: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Default</option>
                <option value="300">Light (300)</option>
                <option value="400">Regular (400)</option>
                <option value="500">Medium (500)</option>
                <option value="600">Semi-Bold (600)</option>
                <option value="700">Bold (700)</option>
                <option value="800">Extra Bold (800)</option>
              </select>
            </div>
            <AlignButtonsControl
              label="Text Alignment"
              value={styleProps.textAlign}
              disabled={isLocked}
              onChange={(v) => setProp({ textAlign: v })}
            />
            <SimpleSliderControl
              label="Line Height"
              value={styleProps.lineHeight}
              min={0.9}
              max={2.6}
              step={0.05}
              unit=""
              placeholder="1.5"
              disabled={isLocked}
              onChange={(v) => setProp({ lineHeight: v })}
              compact
            />
            <SimpleSliderControl
              label="Letter Spacing"
              value={styleProps.letterSpacing}
              min={-2}
              max={12}
              step={0.5}
              unit="px"
              placeholder="0px"
              disabled={isLocked}
              onChange={(v) => setProp({ letterSpacing: v })}
              compact
            />
          </div>
        </SimpleSectionCard>
      )}

      {/* BACKGROUND & COLOURS (Always open for Section / Container / Card / Point / Icon / Button) */}
      <SimpleSectionCard
        title={role === 'text' ? 'Text Box Background & Hover' : role === 'button' ? 'Button Colours & Hover' : 'Colours & Background'}
        icon={Palette}
        defaultOpen={role !== 'text' && role !== 'image'}
        hasReset={hasColorSettings}
        onResetAll={() =>
          resetProps([
            'backgroundColor', 'backgroundOpacity', 'backgroundGradient', 'backgroundImage',
            'overlayColor', 'overlayOpacity', 'color', 'headingColor', 'hoverBackgroundColor', 'hoverColor',
          ])
        }
      >
        <div className="space-y-2.5">
          <SimpleColorControl
            label={bgColorLabel}
            value={styleProps.backgroundColor}
            disabled={isLocked}
            onChange={(v) => setProp({ backgroundColor: v })}
            compact
          />

          {role === 'button' && (
            <SimpleColorControl
              label="Button Text Colour"
              value={styleProps.color}
              disabled={isLocked}
              onChange={(v) => setProp({ color: v })}
              compact
            />
          )}

          {(role === 'section' || role === 'container' || role === 'card') && (
            <>
              <SimpleColorControl
                label="Heading Colour"
                value={styleProps.headingColor}
                disabled={isLocked}
                onChange={(v) => setProp({ headingColor: v })}
                compact
              />
              <SimpleColorControl
                label="Text Colour"
                value={styleProps.color}
                disabled={isLocked}
                onChange={(v) => setProp({ color: v })}
                compact
              />
            </>
          )}

          <div className="grid grid-cols-2 gap-2">
            <SimpleColorControl
              label="Hover Background"
              value={styleProps.hoverBackgroundColor}
              disabled={isLocked}
              onChange={(v) => setProp({ hoverBackgroundColor: v })}
              compact
            />
            <SimpleColorControl
              label="Hover Text Colour"
              value={styleProps.hoverColor}
              disabled={isLocked}
              onChange={(v) => setProp({ hoverColor: v })}
              compact
            />
          </div>

          {role !== 'image' && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#123D64]">Gradient Background</span>
                {styleProps.backgroundGradient && !isLocked && (
                  <button
                    type="button"
                    onClick={() => setProp({ backgroundGradient: '' })}
                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600"
                  >
                    <RotateCcw className="h-2.5 w-2.5" /> Reset
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {GRADIENT_PRESETS.map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setProp({ backgroundGradient: g.value })}
                    className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                      styleProps.backgroundGradient === g.value
                        ? 'border-[#0088C8] bg-[#DDF3FF] text-[#123D64]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 items-center">
                <select
                  disabled={isLocked}
                  value={gradDir}
                  onChange={(e) => {
                    setGradDir(e.target.value);
                    setProp({ backgroundGradient: `linear-gradient(${e.target.value}, ${grad1} 0%, ${grad2} 100%)` });
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-[10px]"
                >
                  <option value="135deg">Diagonal 135°</option>
                  <option value="180deg">Top → Bottom</option>
                  <option value="90deg">Left → Right</option>
                </select>
                <input
                  type="color"
                  disabled={isLocked}
                  value={grad1}
                  onChange={(e) => {
                    setGrad1(e.target.value);
                    setProp({ backgroundGradient: `linear-gradient(${gradDir}, ${e.target.value} 0%, ${grad2} 100%)` });
                  }}
                  className="h-7 w-full rounded border border-slate-200 bg-white cursor-pointer"
                  aria-label="Gradient Start Colour"
                />
                <input
                  type="color"
                  disabled={isLocked}
                  value={grad2}
                  onChange={(e) => {
                    setGrad2(e.target.value);
                    setProp({ backgroundGradient: `linear-gradient(${gradDir}, ${grad1} 0%, ${e.target.value} 100%)` });
                  }}
                  className="h-7 w-full rounded border border-slate-200 bg-white cursor-pointer"
                  aria-label="Gradient End Colour"
                />
              </div>
            </div>
          )}

          {(role === 'section' || role === 'container' || role === 'card') && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#123D64]">Background Image &amp; Overlay</span>
                {(styleProps.backgroundImage || styleProps.overlayColor) && !isLocked && (
                  <button
                    type="button"
                    onClick={() => resetProps(['backgroundImage', 'backgroundPosition', 'backgroundSize', 'overlayColor', 'overlayOpacity'])}
                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600"
                  >
                    <RotateCcw className="h-2.5 w-2.5" /> Reset
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isLocked || uploading}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#123D64] py-1.5 text-[11px] font-semibold text-white"
                >
                  <Upload className="h-3 w-3" /> {uploading ? 'Uploading...' : 'Upload'}
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-semibold text-slate-700"
                >
                  <FolderOpen className="h-3 w-3 text-[#0088C8]" /> Media Library
                </button>
              </div>
              {styleProps.backgroundImage && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Fit</label>
                    <select
                      disabled={isLocked}
                      value={styleProps.backgroundSize || 'cover'}
                      onChange={(e) => setProp({ backgroundSize: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="cover">Cover</option>
                      <option value="contain">Contain</option>
                      <option value="100% 100%">Fill</option>
                    </select>
                  </div>
                  <SimpleTextInputControl
                    label="Position"
                    value={styleProps.backgroundPosition}
                    placeholder="center center"
                    disabled={isLocked}
                    onChange={(v) => setProp({ backgroundPosition: v })}
                  />
                </div>
              )}
              <SimpleColorControl
                label="Background Overlay Colour"
                value={styleProps.overlayColor}
                disabled={isLocked}
                onChange={(v) => setProp({ overlayColor: v })}
                compact
              />
              {styleProps.overlayColor && (
                <SimpleSliderControl
                  label="Overlay Darkness / Opacity"
                  value={styleProps.overlayOpacity ?? '0.5'}
                  min={0}
                  max={1}
                  step={0.05}
                  unit=""
                  disabled={isLocked}
                  onChange={(v) => setProp({ overlayOpacity: v })}
                  compact
                />
              )}
            </div>
          )}
        </div>
      </SimpleSectionCard>

      {/* TYPOGRAPHY FOR SECTIONS / CONTAINERS / CARDS / BUTTONS */}
      {role !== 'text' && role !== 'image' && (
        <SimpleSectionCard
          title="Typography"
          icon={Type}
          hasReset={hasTypography}
          onResetAll={() => resetProps(['fontFamily', 'fontSize', 'fontWeight', 'textAlign', 'lineHeight', 'letterSpacing'])}
        >
          <div className="space-y-2.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-slate-700">Font Family</label>
                {styleProps.fontFamily && !isLocked && (
                  <button type="button" onClick={() => setProp({ fontFamily: '' })} className="text-[10px] font-semibold text-[#0088C8]">
                    Reset
                  </button>
                )}
              </div>
              <select
                disabled={isLocked}
                value={styleProps.fontFamily || ''}
                onChange={(e) => setProp({ fontFamily: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </select>
            </div>
            <SimpleSliderControl label="Font Size" value={styleProps.fontSize} min={10} max={72} unit="px" placeholder="16px" disabled={isLocked} onChange={(v) => setProp({ fontSize: v })} compact />
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Font Weight</label>
              <select
                disabled={isLocked}
                value={styleProps.fontWeight || ''}
                onChange={(e) => setProp({ fontWeight: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Default</option>
                <option value="400">Regular (400)</option>
                <option value="500">Medium (500)</option>
                <option value="600">Semi-Bold (600)</option>
                <option value="700">Bold (700)</option>
              </select>
            </div>
            <AlignButtonsControl value={styleProps.textAlign} disabled={isLocked} onChange={(v) => setProp({ textAlign: v })} />
            <SimpleSliderControl label="Line Height" value={styleProps.lineHeight} min={0.9} max={2.5} step={0.05} unit="" placeholder="1.6" disabled={isLocked} onChange={(v) => setProp({ lineHeight: v })} compact />
            <SimpleSliderControl label="Letter Spacing" value={styleProps.letterSpacing} min={-2} max={10} step={0.5} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ letterSpacing: v })} compact />
          </div>
        </SimpleSectionCard>
      )}

      {/* SIZE & SPACING */}
      <SimpleSectionCard
        title="Size & Spacing"
        icon={Move}
        defaultOpen={role === 'image'}
        hasReset={hasSizeSpacing}
        onResetAll={() =>
          resetProps([
            'width', 'height', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
            'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'gap', 'borderRadius',
          ])
        }
      >
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <SimpleTextInputControl label="Width" value={styleProps.width} placeholder="auto / 100%" disabled={isLocked} onChange={(v) => setProp({ width: v })} />
            <SimpleTextInputControl label="Height" value={styleProps.height} placeholder="auto" disabled={isLocked} onChange={(v) => setProp({ height: v })} />
          </div>

          <SimpleSliderControl label="Border Radius (Rounded Corners)" value={styleProps.borderRadius} min={0} max={48} unit="px" placeholder="12px" disabled={isLocked} onChange={(v) => setProp({ borderRadius: v })} compact />

          {(role === 'section' || role === 'container' || role === 'card') && (
            <SimpleSliderControl label="Gap Between Items" value={styleProps.gap} min={0} max={80} unit="px" placeholder="24px" disabled={isLocked} onChange={(v) => setProp({ gap: v })} compact />
          )}

          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#123D64]">Inner Padding</span>
              {(styleProps.paddingTop || styleProps.paddingRight || styleProps.paddingBottom || styleProps.paddingLeft) && !isLocked && (
                <button type="button" onClick={() => resetProps(['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'])} className="text-[10px] font-semibold text-[#0088C8]">
                  Reset Padding
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <SimpleSliderControl label="Top" value={styleProps.paddingTop} min={0} max={140} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ paddingTop: v })} compact />
              <SimpleSliderControl label="Bottom" value={styleProps.paddingBottom} min={0} max={140} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ paddingBottom: v })} compact />
              <SimpleSliderControl label="Left" value={styleProps.paddingLeft} min={0} max={100} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ paddingLeft: v })} compact />
              <SimpleSliderControl label="Right" value={styleProps.paddingRight} min={0} max={100} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ paddingRight: v })} compact />
            </div>
          </div>

          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#123D64]">Outer Margin</span>
              {(styleProps.marginTop || styleProps.marginRight || styleProps.marginBottom || styleProps.marginLeft) && !isLocked && (
                <button type="button" onClick={() => resetProps(['marginTop', 'marginRight', 'marginBottom', 'marginLeft'])} className="text-[10px] font-semibold text-[#0088C8]">
                  Reset Margin
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <SimpleSliderControl label="Top" value={styleProps.marginTop} min={0} max={120} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ marginTop: v })} compact />
              <SimpleSliderControl label="Bottom" value={styleProps.marginBottom} min={0} max={120} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ marginBottom: v })} compact />
              <SimpleSliderControl label="Left" value={styleProps.marginLeft} min={0} max={100} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ marginLeft: v })} compact />
              <SimpleSliderControl label="Right" value={styleProps.marginRight} min={0} max={100} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ marginRight: v })} compact />
            </div>
          </div>
        </div>
      </SimpleSectionCard>

      {/* BORDERS & EFFECTS */}
      <SimpleSectionCard
        title="Border & Effects"
        icon={Square}
        hasReset={hasBordersEffects}
        onResetAll={() => resetProps(['borderColor', 'borderWidth', 'borderStyle', 'borderRadius', 'boxShadow', 'opacity'])}
      >
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <SimpleColorControl label="Border Colour" value={styleProps.borderColor} disabled={isLocked} onChange={(v) => setProp({ borderColor: v })} compact />
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Border Style</label>
              <select
                disabled={isLocked}
                value={styleProps.borderStyle || ''}
                onChange={(e) => setProp({ borderStyle: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              >
                <option value="">Default</option>
                <option value="solid">Solid</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>
          <SimpleSliderControl label="Border Size" value={styleProps.borderWidth} min={0} max={16} unit="px" placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ borderWidth: v })} compact />
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-700">Box Shadow</label>
              {styleProps.boxShadow && !isLocked && (
                <button type="button" onClick={() => setProp({ boxShadow: '' })} className="text-[10px] font-semibold text-[#0088C8]">
                  Reset
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {SHADOW_PRESETS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  disabled={isLocked}
                  onClick={() => setProp({ boxShadow: s.value })}
                  className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                    (styleProps.boxShadow || '') === s.value ? 'border-[#0088C8] bg-[#DDF3FF] text-[#123D64]' : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <SimpleSliderControl label="Opacity" value={styleProps.opacity ?? '1'} min={0} max={1} step={0.05} unit="" disabled={isLocked} onChange={(v) => setProp({ opacity: v })} compact />
        </div>
      </SimpleSectionCard>

      {/* COLLAPSIBLE ADVANCED STYLING */}
      <SimpleSectionCard title="Advanced Controls (Layout, Limits & Position)" icon={SlidersHorizontal} badge="Optional">
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <SimpleTextInputControl label="Min Width" value={styleProps.minWidth} placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ minWidth: v })} />
            <SimpleTextInputControl label="Max Width" value={styleProps.maxWidth} placeholder="none" disabled={isLocked} onChange={(v) => setProp({ maxWidth: v })} />
            <SimpleTextInputControl label="Min Height" value={styleProps.minHeight} placeholder="0px" disabled={isLocked} onChange={(v) => setProp({ minHeight: v })} />
            <SimpleTextInputControl label="Max Height" value={styleProps.maxHeight} placeholder="none" disabled={isLocked} onChange={(v) => setProp({ maxHeight: v })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Display Mode</label>
              <select
                disabled={isLocked}
                value={styleProps.display || ''}
                onChange={(e) => setProp({ display: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="">Default</option>
                <option value="block">Block</option>
                <option value="flex">Flexbox</option>
                <option value="inline-flex">Inline Flex</option>
                <option value="grid">Grid</option>
                <option value="none">Hidden</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Flex Direction</label>
              <select
                disabled={isLocked}
                value={styleProps.flexDirection || ''}
                onChange={(e) => setProp({ flexDirection: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="">Default</option>
                <option value="row">Row</option>
                <option value="column">Column</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Align Items</label>
              <select
                disabled={isLocked}
                value={styleProps.alignItems || ''}
                onChange={(e) => setProp({ alignItems: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="">Default</option>
                <option value="stretch">Stretch</option>
                <option value="flex-start">Start</option>
                <option value="center">Center</option>
                <option value="flex-end">End</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Position</label>
              <select
                disabled={isLocked}
                value={styleProps.position || ''}
                onChange={(e) => setProp({ position: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="">Default</option>
                <option value="relative">Relative</option>
                <option value="absolute">Absolute</option>
                <option value="sticky">Sticky</option>
              </select>
            </div>
          </div>
          <SimpleTextInputControl label="Grid Columns" value={styleProps.gridTemplateColumns} placeholder="repeat(3, minmax(0, 1fr))" disabled={isLocked} onChange={(v) => setProp({ gridTemplateColumns: v })} />
          <div className="grid grid-cols-2 gap-2">
            <SimpleTextInputControl label="Z-Index" value={styleProps.zIndex} placeholder="auto" disabled={isLocked} onChange={(v) => setProp({ zIndex: v })} />
            <SimpleTextInputControl label="Hover Effect" value={styleProps.hoverTransform} placeholder="translateY(-4px)" disabled={isLocked} onChange={(v) => setProp({ hoverTransform: v })} />
          </div>
        </div>
      </SimpleSectionCard>

      <MediaPickerModal
        open={pickerOpen}
        currentImageUrl={styleProps.backgroundImage || ''}
        onClose={() => setPickerOpen(false)}
        onSelect={(file) => {
          setProp({ backgroundImage: file.file_path });
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
