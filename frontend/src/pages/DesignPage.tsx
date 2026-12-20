import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Palette, Type, Layout as LayoutIcon, PanelTop, PanelBottom, Plus, Trash2, Image as ImageIcon, Share2, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { PublishBar } from '../components/PublishBar';
import { MediaPickerModal } from '../components/MediaPickerModal';
import {
  AlignButtonsControl,
  SimpleColorControl,
  SimpleSectionCard,
  SimpleSliderControl,
} from '../components/DesignControls';

const COLOR_DEFAULTS: Record<string, string> = {
  primaryColor: '#0088C8',
  secondaryColor: '#0B3765',
  hoverPrimaryColor: '#078BC7',
  backgroundColor: '#F8F8F8',
  surfaceColor: '#FFFFFF',
  cardBgColor: '#FFFFFF',
  headerColor: '#C8E0F0',
  headingColor: '#123D64',
  textColor: '#243447',
  buttonColor: '#0088C8',
  buttonTextColor: '#FFFFFF',
  borderColor: '#C8E0F0',
};

const TYPO_DEFAULTS: Record<string, string> = {
  headingFont: 'Poppins',
  bodyFont: 'Inter',
  heroSize: '52px',
  sectionHeadingSize: '36px',
  subheadingSize: '24px',
  cardTitleSize: '20px',
  bodySize: '16px',
  navSize: '15px',
  buttonSize: '15px',
  headingWeight: '700',
  bodyWeight: '400',
  lineHeight: '1.6',
  letterSpacing: '0px',
  alignment: 'left',
};

const LAYOUT_DEFAULTS: Record<string, string> = {
  containerWidth: '1240px',
  sectionPaddingTop: '80px',
  sectionPaddingBottom: '80px',
  sectionGap: '28px',
  borderRadius: '12px',
  defaultColumns: '3',
  tabletBreakpoint: '1024px',
  mobileBreakpoint: '768px',
};

const DESIGN_GRADIENT_PRESETS = [
  { label: 'Default (Solid)', value: '' },
  { label: 'Ice Blue Mist', value: 'linear-gradient(180deg, #DDF3FF 0%, #F8FAFC 100%)' },
  { label: 'Navy → Sky', value: 'linear-gradient(135deg, #123D64 0%, #0088C8 100%)' },
  { label: 'Soft Ocean', value: 'linear-gradient(135deg, #F8FAFC 0%, #DDF3FF 100%)' },
];

export function DesignPage() {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as any) || 'colors';
  const activeUpdateId = searchParams.get('updateId') || '';
  const [tab, setTab] = useState<'colors' | 'typography' | 'layout' | 'header' | 'footer'>(
    ['colors', 'typography', 'layout', 'header', 'footer'].includes(initialTab) ? initialTab : 'colors'
  );
  const [configs, setConfigs] = useState<any>(null);
  const [drafts, setDrafts] = useState<any>({});
  const [hasUnsavedLocal, setHasUnsavedLocal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [mediaTarget, setMediaTarget] = useState<'headerLogo' | 'footerLogo' | null>(null);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const load = async () => {
    const res = await apiRequest<any>('/api/design');
    setConfigs(res);
    const nextDrafts: any = {
      design_colors: res.design_colors?.draft || {},
      design_typography: res.design_typography?.draft || {},
      design_layout: res.design_layout?.draft || {},
      header_config: res.header_config?.draft || {},
      footer_config: res.footer_config?.draft || {},
    };
    if (activeUpdateId) {
      try {
        const upd = await apiRequest<{ item: any }>(`/api/publishing-manager/${activeUpdateId}`);
        const cfgs = upd.item?.payload?.configs || {};
        for (const [k, v] of Object.entries(cfgs)) {
          if (k in nextDrafts) nextDrafts[k] = v;
        }
        if (cfgs.footer_config) setTab('footer');
        else if (cfgs.header_config) setTab('header');
      } catch {
        // ignore missing update
      }
    }
    setDrafts(nextDrafts);
    setHasUnsavedLocal(false);
  };

  useEffect(() => {
    load();
  }, [activeUpdateId]);

  const updateKey = (cfgKey: string, field: string, value: any) => {
    setDrafts((prev: any) => ({
      ...prev,
      [cfgKey]: { ...prev[cfgKey], [field]: value },
    }));
    setHasUnsavedLocal(true);
  };

  const buildDesignUpdateBody = () => {
    const isFooter = tab === 'footer';
    const isHeader = tab === 'header';
    const keyMap: Record<string, string> = {
      colors: 'design_colors',
      typography: 'design_typography',
      layout: 'design_layout',
      header: 'header_config',
      footer: 'footer_config',
    };
    const activeKey = keyMap[tab] || 'design_colors';
    const changedConfigs: Record<string, any> = {};
    for (const k of Object.keys(drafts)) {
      const pubVal = configs?.[k]?.published;
      if (k === activeKey || JSON.stringify(drafts[k]) !== JSON.stringify(pubVal)) {
        changedConfigs[k] = drafts[k];
      }
    }
    return {
      updateId: activeUpdateId || undefined,
      title: isFooter ? 'Footer Content & Links Update' : isHeader ? 'Header Navigation Update' : 'Website Design & Appearance Update',
      targetType: 'site_configs',
      targetId: isFooter ? 'footer_config' : isHeader ? 'header_config' : 'design_suite',
      pageSlug: 'home',
      pageName: isFooter ? 'Footer' : isHeader ? 'Header' : 'Website Design',
      sectionId: tab,
      sectionName: isFooter ? 'Footer' : isHeader ? 'Header' : 'Design, Colors & Typography',
      previewSlug: 'home',
      payload: { configs: Object.keys(changedConfigs).length > 0 ? changedConfigs : drafts },
    };
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/publishing-manager/save-draft', {
        method: 'POST',
        json: buildDesignUpdateBody(),
      });
      setHasUnsavedLocal(false);
      await load();
      showToast('Saved to Drafts in Content Approval & Publishing Manager.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await apiRequest('/api/publishing-manager/submit', {
        method: 'POST',
        json: buildDesignUpdateBody(),
      });
      await load();
      showToast('Submitted for Approval in Content Approval & Publishing Manager!');
    } finally {
      setPublishing(false);
    }
  };

  if (!configs) return <div className="p-8 text-center text-sm text-slate-500">Loading design settings...</div>;

  const hasUnpublishedDraft = Object.values(configs).some((c: any) => c.hasUnpublishedChanges);

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      <div>
        <h1 className="text-xl font-bold text-slate-900">Website Design, Header &amp; Footer</h1>
        <p className="text-xs text-slate-500">
          Manage global colors, typography, layout spacing, Header navigation, and Footer content without altering original static files.
        </p>
      </div>

      <PublishBar
        hasUnsavedLocal={hasUnsavedLocal}
        hasUnpublishedDraft={hasUnpublishedDraft}
        saving={saving}
        publishing={publishing}
        lastSavedAt={configs.design_colors?.updatedAt}
        lastPublishedAt={configs.design_colors?.publishedAt}
        onSaveDraft={handleSaveDraft}
        onPreview={() => window.open('/api/preview/render/home?mode=draft', '_blank')}
        onPublish={handlePublish}
        onCancelLocal={() => load()}
        onResetToPublished={async () => {
          for (const k of Object.keys(drafts)) {
            await apiRequest(`/api/design/${k}/discard`, { method: 'POST' });
          }
          await load();
          showToast('Reset design settings to last published version.');
        }}
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'colors', label: 'Colors', icon: Palette },
          { id: 'typography', label: 'Typography', icon: Type },
          { id: 'layout', label: 'Layout & Responsive', icon: LayoutIcon },
          { id: 'header', label: 'Header Management', icon: PanelTop },
          { id: 'footer', label: 'Footer Management', icon: PanelBottom },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === t.id ? 'bg-[#123D64] text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Colors */}
      {tab === 'colors' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#123D64]">Brand, Background &amp; Text Colours</h2>
                <p className="text-[11px] text-slate-500">Pick any colour below or reset any field back to Vedanta International defaults.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrafts((prev: any) => ({ ...prev, design_colors: { ...COLOR_DEFAULTS, gradientBackground: '' } }));
                  setHasUnsavedLocal(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset All Colours
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ['headingColor', 'Heading Colour'],
                ['textColor', 'Text Colour'],
                ['backgroundColor', 'Page Background Colour'],
                ['surfaceColor', 'Section / Surface Background'],
                ['cardBgColor', 'Card Background Colour'],
                ['headerColor', 'Header Accent Colour'],
                ['buttonColor', 'Button Background Colour'],
                ['buttonTextColor', 'Button Text Colour'],
                ['hoverPrimaryColor', 'Hover Colour'],
                ['borderColor', 'Border Colour'],
                ['primaryColor', 'Brand Primary Colour'],
                ['secondaryColor', 'Brand Secondary Colour'],
              ].map(([field, label]) => (
                <SimpleColorControl
                  key={field}
                  label={label}
                  value={drafts.design_colors?.[field] || COLOR_DEFAULTS[field]}
                  defaultValue={COLOR_DEFAULTS[field]}
                  onChange={(val) => updateKey('design_colors', field, val)}
                />
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#123D64]">Gradient Background</div>
                  <div className="text-[11px] text-slate-500">Optional gradient overlay across page background.</div>
                </div>
                {drafts.design_colors?.gradientBackground && (
                  <button
                    type="button"
                    onClick={() => updateKey('design_colors', 'gradientBackground', '')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {DESIGN_GRADIENT_PRESETS.map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    onClick={() => updateKey('design_colors', 'gradientBackground', g.value)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      (drafts.design_colors?.gradientBackground || '') === g.value
                        ? 'border-[#0088C8] bg-[#DDF3FF] text-[#123D64]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Typography */}
      {tab === 'typography' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#123D64]">Typography Settings</h2>
                <p className="text-[11px] text-slate-500">Adjust website fonts, text sizes, line height, spacing, alignment, and text colour.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrafts((prev: any) => ({ ...prev, design_typography: { ...TYPO_DEFAULTS } }));
                  setHasUnsavedLocal(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Typography
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700">Heading Font Family</label>
                  {drafts.design_typography?.headingFont && drafts.design_typography.headingFont !== 'Poppins' && (
                    <button type="button" onClick={() => updateKey('design_typography', 'headingFont', 'Poppins')} className="text-[10px] font-semibold text-[#0088C8]">
                      Reset
                    </button>
                  )}
                </div>
                <select
                  value={drafts.design_typography?.headingFont || 'Poppins'}
                  onChange={(e) => updateKey('design_typography', 'headingFont', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <option value="Poppins">Poppins</option>
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                  <option value="Inter">Inter</option>
                  <option value="Roboto">Roboto</option>
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-slate-700">Body Font Family</label>
                  {drafts.design_typography?.bodyFont && drafts.design_typography.bodyFont !== 'Inter' && (
                    <button type="button" onClick={() => updateKey('design_typography', 'bodyFont', 'Inter')} className="text-[10px] font-semibold text-[#0088C8]">
                      Reset
                    </button>
                  )}
                </div>
                <select
                  value={drafts.design_typography?.bodyFont || 'Inter'}
                  onChange={(e) => updateKey('design_typography', 'bodyFont', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <option value="Inter">Inter</option>
                  <option value="Poppins">Poppins</option>
                  <option value="Roboto">Roboto</option>
                  <option value="Open Sans">Open Sans</option>
                </select>
              </div>

              <SimpleColorControl
                label="Text Colour"
                value={drafts.design_colors?.textColor || COLOR_DEFAULTS.textColor}
                defaultValue={COLOR_DEFAULTS.textColor}
                onChange={(val) => updateKey('design_colors', 'textColor', val)}
              />

              <SimpleSliderControl
                label="Hero Heading Size"
                value={drafts.design_typography?.heroSize || '52px'}
                defaultValue="52px"
                min={28}
                max={84}
                unit="px"
                onChange={(val) => updateKey('design_typography', 'heroSize', val)}
              />

              <SimpleSliderControl
                label="Section Heading Size"
                value={drafts.design_typography?.sectionHeadingSize || '36px'}
                defaultValue="36px"
                min={20}
                max={64}
                unit="px"
                onChange={(val) => updateKey('design_typography', 'sectionHeadingSize', val)}
              />

              <SimpleSliderControl
                label="Body Font Size"
                value={drafts.design_typography?.bodySize || '16px'}
                defaultValue="16px"
                min={12}
                max={24}
                unit="px"
                onChange={(val) => updateKey('design_typography', 'bodySize', val)}
              />

              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Heading Font Weight</label>
                <select
                  value={drafts.design_typography?.headingWeight || '700'}
                  onChange={(e) => updateKey('design_typography', 'headingWeight', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <option value="500">Medium (500)</option>
                  <option value="600">Semi-Bold (600)</option>
                  <option value="700">Bold (700)</option>
                  <option value="800">Extra Bold (800)</option>
                </select>
              </div>

              <SimpleSliderControl
                label="Line Height"
                value={drafts.design_typography?.lineHeight || '1.6'}
                defaultValue="1.6"
                min={1.0}
                max={2.4}
                step={0.05}
                unit=""
                onChange={(val) => updateKey('design_typography', 'lineHeight', val)}
              />

              <SimpleSliderControl
                label="Letter Spacing"
                value={drafts.design_typography?.letterSpacing || '0px'}
                defaultValue="0px"
                min={-2}
                max={8}
                step={0.5}
                unit="px"
                onChange={(val) => updateKey('design_typography', 'letterSpacing', val)}
              />

              <div className="rounded-xl border border-slate-200 bg-white p-2.5 sm:col-span-2 lg:col-span-3">
                <AlignButtonsControl
                  label="Default Text Alignment"
                  value={drafts.design_typography?.alignment || 'left'}
                  defaultValue="left"
                  onChange={(val) => updateKey('design_typography', 'alignment', val)}
                />
              </div>
            </div>

            <SimpleSectionCard title="Advanced Typography Sizes (Navigation, Cards, Buttons)" icon={SlidersHorizontal} badge="Optional">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <SimpleSliderControl label="Subheading Size" value={drafts.design_typography?.subheadingSize || '24px'} defaultValue="24px" min={16} max={42} unit="px" onChange={(v) => updateKey('design_typography', 'subheadingSize', v)} compact />
                <SimpleSliderControl label="Card Title Size" value={drafts.design_typography?.cardTitleSize || '20px'} defaultValue="20px" min={14} max={34} unit="px" onChange={(v) => updateKey('design_typography', 'cardTitleSize', v)} compact />
                <SimpleSliderControl label="Navigation Font Size" value={drafts.design_typography?.navSize || '15px'} defaultValue="15px" min={12} max={22} unit="px" onChange={(v) => updateKey('design_typography', 'navSize', v)} compact />
                <SimpleSliderControl label="Button Font Size" value={drafts.design_typography?.buttonSize || '15px'} defaultValue="15px" min={12} max={22} unit="px" onChange={(v) => updateKey('design_typography', 'buttonSize', v)} compact />
              </div>
            </SimpleSectionCard>
          </div>
        </div>
      )}

      {/* Layout */}
      {tab === 'layout' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#123D64]">Size, Spacing &amp; Corners</h2>
              <p className="text-[11px] text-slate-500">Adjust default section padding, spacing gap between cards, and rounded corners.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDrafts((prev: any) => ({ ...prev, design_layout: { ...LAYOUT_DEFAULTS } }));
                setHasUnsavedLocal(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Layout
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SimpleSliderControl label="Section Padding Top" value={drafts.design_layout?.sectionPaddingTop || '80px'} defaultValue="80px" min={20} max={160} unit="px" onChange={(v) => updateKey('design_layout', 'sectionPaddingTop', v)} />
            <SimpleSliderControl label="Section Padding Bottom" value={drafts.design_layout?.sectionPaddingBottom || '80px'} defaultValue="80px" min={20} max={160} unit="px" onChange={(v) => updateKey('design_layout', 'sectionPaddingBottom', v)} />
            <SimpleSliderControl label="Gap Between Elements" value={drafts.design_layout?.sectionGap || '28px'} defaultValue="28px" min={8} max={72} unit="px" onChange={(v) => updateKey('design_layout', 'sectionGap', v)} />
            <SimpleSliderControl label="Card Border Radius" value={drafts.design_layout?.borderRadius || '12px'} defaultValue="12px" min={0} max={36} unit="px" onChange={(v) => updateKey('design_layout', 'borderRadius', v)} />
            <SimpleSliderControl label="Container Max Width" value={drafts.design_layout?.containerWidth || '1240px'} defaultValue="1240px" min={960} max={1600} step={20} unit="px" onChange={(v) => updateKey('design_layout', 'containerWidth', v)} />
          </div>

          <SimpleSectionCard title="Advanced Breakpoints & Columns" icon={SlidersHorizontal} badge="Optional">
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['defaultColumns', 'Default Grid Columns'],
                ['tabletBreakpoint', 'Tablet Breakpoint (px)'],
                ['mobileBreakpoint', 'Mobile Breakpoint (px)'],
              ].map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                  <input
                    type="text"
                    value={drafts.design_layout?.[field] || ''}
                    onChange={(e) => updateKey('design_layout', field, e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              ))}
            </div>
          </SimpleSectionCard>
        </div>
      )}

      {/* Header Management */}
      {tab === 'header' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Header Brand, Sizing &amp; Colors</h3>
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 border border-slate-200">
              {drafts.header_config?.logoImage && (
                <img src={resolveAssetUrl(drafts.header_config.logoImage)} alt="Header Logo" className="h-10 w-10 object-contain" />
              )}
              <button
                type="button"
                onClick={() => setMediaTarget('headerLogo')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <ImageIcon className="h-3.5 w-3.5" /> Change Logo Asset
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['logoMainText', 'Logo Main Text'],
                ['logoAccentText', 'Logo Accent Text'],
                ['logoSubText', 'Logo Subtitle'],
                ['logoSize', 'Logo Size (e.g. 44px)'],
                ['headerHeight', 'Header Height (e.g. 80px)'],
                ['menuSpacing', 'Menu Spacing (e.g. 28px)'],
                ['ctaText', 'Header CTA Button Text'],
                ['ctaLink', 'Header CTA Button Link'],
              ].map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                  <input
                    type="text"
                    value={drafts.header_config?.[field] || ''}
                    onChange={(e) => updateKey('header_config', field, e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                </div>
              ))}
              {[
                ['backgroundColor', 'Header Background', '#C8E0F0'],
                ['textColor', 'Nav Link Colour', '#123D64'],
                ['ctaBgColor', 'CTA Button Background', '#0088C8'],
                ['ctaTextColor', 'CTA Button Text', '#FFFFFF'],
              ].map(([field, label, defVal]) => (
                <SimpleColorControl
                  key={field}
                  label={label}
                  value={drafts.header_config?.[field] || defVal}
                  defaultValue={defVal}
                  onChange={(val) => updateKey('header_config', field, val)}
                  compact
                />
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Main Navigation Menu Items (5 Public Pages)</h3>
            <p className="text-xs text-slate-500">
              Public website navigation strictly displays the 5 core pages: Home, About Us, Products, Blog, and Contact Us.
            </p>
            <div className="space-y-2.5">
              {(drafts.header_config?.menuItems || []).map((item: any, idx: number) => (
                <div key={item.id || idx} className="grid grid-cols-12 gap-2 items-center rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="col-span-5">
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => {
                        const next = [...drafts.header_config.menuItems];
                        next[idx] = { ...next[idx], label: e.target.value };
                        updateKey('header_config', 'menuItems', next);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold"
                    />
                  </div>
                  <div className="col-span-5">
                    <input
                      type="text"
                      value={item.link}
                      onChange={(e) => {
                        const next = [...drafts.header_config.menuItems];
                        next[idx] = { ...next[idx], link: e.target.value };
                        updateKey('header_config', 'menuItems', next);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono"
                    />
                  </div>
                  <div className="col-span-2 flex justify-end">
                    <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600">
                      <input
                        type="checkbox"
                        checked={item.visible !== false}
                        onChange={(e) => {
                          const next = [...drafts.header_config.menuItems];
                          next[idx] = { ...next[idx], visible: e.target.checked };
                          updateKey('header_config', 'menuItems', next);
                        }}
                      />
                      Show
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Footer Management */}
      {tab === 'footer' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Footer Brand, Contact &amp; Styling</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Footer Description</label>
              <textarea
                rows={3}
                value={drafts.footer_config?.description || ''}
                onChange={(e) => updateKey('footer_config', 'description', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['address', 'Office Address'],
                ['email', 'Contact Email'],
                ['phone', 'Phone Number'],
                ['copyrightText', 'Copyright Text'],
                ['newsletterTitle', 'Newsletter Heading'],
                ['newsletterButtonText', 'Newsletter Button Text'],
              ].map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                  <input
                    type="text"
                    value={drafts.footer_config?.[field] || ''}
                    onChange={(e) => updateKey('footer_config', field, e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                </div>
              ))}
              <SimpleColorControl
                label="Footer Background"
                value={drafts.footer_config?.backgroundColor || drafts.header_config?.backgroundColor || '#C8E0F0'}
                defaultValue={drafts.header_config?.backgroundColor || '#C8E0F0'}
                onChange={(val) => updateKey('footer_config', 'backgroundColor', val)}
                compact
              />
              <SimpleSliderControl
                label="Footer Spacing"
                value={drafts.footer_config?.spacing || '60px'}
                defaultValue="60px"
                min={20}
                max={120}
                unit="px"
                onChange={(val) => updateKey('footer_config', 'spacing', val)}
                compact
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Social Media &amp; Footer Columns</h3>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/60 p-3.5">
              <div>
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Share2 className="h-3.5 w-3.5 text-sky-600" />
                  Follow Us — Social Media Integration
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Manage Instagram, Facebook, LinkedIn, YouTube, and WhatsApp links in Social Media Management.
                </p>
              </div>
              <Link
                to="/social"
                className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Open Social Media Management
              </Link>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-3">
              {(drafts.footer_config?.columns || []).map((col: any, cIdx: number) => (
                <div key={cIdx} className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <input
                      type="text"
                      value={col.title}
                      onChange={(e) => {
                        const next = [...drafts.footer_config.columns];
                        next[cIdx] = { ...next[cIdx], title: e.target.value };
                        updateKey('footer_config', 'columns', next);
                      }}
                      className="text-xs font-bold text-slate-900 border-b border-slate-200 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...drafts.footer_config.columns];
                        next[cIdx].links = [...next[cIdx].links, { label: 'New Link', url: 'index.html' }];
                        updateKey('footer_config', 'columns', next);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600"
                    >
                      <Plus className="h-3 w-3" /> Link
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {col.links.map((lnk: any, lIdx: number) => (
                      <div key={lIdx} className="flex gap-2 items-center">
                        <input
                          type="text"
                          value={lnk.label}
                          onChange={(e) => {
                            const next = [...drafts.footer_config.columns];
                            next[cIdx].links[lIdx].label = e.target.value;
                            updateKey('footer_config', 'columns', next);
                          }}
                          className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={lnk.url}
                          onChange={(e) => {
                            const next = [...drafts.footer_config.columns];
                            next[cIdx].links[lIdx].url = e.target.value;
                            updateKey('footer_config', 'columns', next);
                          }}
                          className="flex-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...drafts.footer_config.columns];
                            next[cIdx].links = next[cIdx].links.filter((_: any, i: number) => i !== lIdx);
                            updateKey('footer_config', 'columns', next);
                          }}
                          className="text-red-500 p-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <MediaPickerModal
        open={Boolean(mediaTarget)}
        currentImageUrl={mediaTarget === 'headerLogo' ? drafts.header_config?.logoImage : drafts.footer_config?.logoImage}
        onClose={() => setMediaTarget(null)}
        onSelect={(file) => {
          if (mediaTarget === 'headerLogo') updateKey('header_config', 'logoImage', file.file_path);
          if (mediaTarget === 'footerLogo') updateKey('footer_config', 'logoImage', file.file_path);
        }}
      />
    </div>
  );
}
