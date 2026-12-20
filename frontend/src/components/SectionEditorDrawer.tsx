import React, { useState } from 'react';
import {
  Type, Palette, Layout as LayoutIcon, Image as ImageIcon, Monitor, Tablet, Smartphone,
  Plus, Trash2, Crop, Replace, X
} from 'lucide-react';
import { PageSection, SectionImageSlot } from '../types';
import { MediaPickerModal } from './MediaPickerModal';
import { ImageCropModal } from './ImageCropModal';
import { resolveAssetUrl } from '../api/client';

interface SectionEditorDrawerProps {
  section: PageSection;
  initialTab?: 'content' | 'design' | 'layout' | 'images' | 'responsive';
  onChange: (updated: PageSection) => void;
  onClose?: () => void;
  compact?: boolean;
}

export function SectionEditorDrawer({
  section,
  initialTab = 'content',
  onChange,
  onClose,
  compact = false,
}: SectionEditorDrawerProps) {
  const [tab, setTab] = useState<'content' | 'design' | 'layout' | 'images' | 'responsive'>(initialTab);
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [pickerSlotIndex, setPickerSlotIndex] = useState<number | null>(null);
  const [cropSlotIndex, setCropSlotIndex] = useState<number | null>(null);

  const controls = section.controls || {};
  const hasImagesTab = controls.hasImages || (section.images && section.images.length > 0) || section.type === 'custom';

  const tabs = [
    { id: 'content', label: 'Content', icon: Type },
    { id: 'design', label: 'Design', icon: Palette },
    { id: 'layout', label: 'Layout', icon: LayoutIcon },
    ...(hasImagesTab ? [{ id: 'images', label: 'Images', icon: ImageIcon }] : []),
    { id: 'responsive', label: 'Responsive', icon: Monitor },
  ] as const;

  const updateContent = (patch: Partial<PageSection['content']>) => {
    onChange({ ...section, content: { ...section.content, ...patch } });
  };

  const updateDesign = (key: string, val: string) => {
    onChange({ ...section, design: { ...section.design, [key]: val } });
  };

  const updateLayout = (key: string, val: string) => {
    onChange({ ...section, layout: { ...section.layout, [key]: val } });
  };

  const updateImageSlot = (idx: number, patch: Partial<SectionImageSlot>) => {
    const next = [...(section.images || [])];
    next[idx] = { ...next[idx], ...patch };
    onChange({ ...section, images: next });
  };

  const updateResponsive = (field: string, val: any) => {
    onChange({
      ...section,
      responsive: {
        ...section.responsive,
        [device]: {
          ...section.responsive[device],
          [field]: val,
        },
      },
    });
  };

  const rCfg = (section.responsive?.[device] || {}) as Record<string, any>;

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-600">{section.type} Section</span>
          <h3 className="text-sm font-bold text-slate-900">{section.name}</h3>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto border-b border-slate-200 bg-white px-2 pt-2 gap-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-t-xl px-3 py-2 text-xs font-semibold transition border-b-2 ${
                active
                  ? 'border-sky-600 text-sky-700 bg-sky-50/50'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className={`flex-1 overflow-y-auto p-4 space-y-4 ${compact ? 'text-xs' : 'text-sm'}`}>
        {tab === 'content' && (
          <>
            {controls.hasBadge !== false && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Section Badge / Tag</label>
                <input
                  type="text"
                  value={section.content.badge || ''}
                  onChange={(e) => updateContent({ badge: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
            )}

            {controls.hasHeading !== false && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Main Heading</label>
                <input
                  type="text"
                  value={section.content.heading || ''}
                  onChange={(e) => updateContent({ heading: e.target.value, headingHtml: '' })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
            )}

            {controls.hasSubheading && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Subheading</label>
                <input
                  type="text"
                  value={section.content.subheading || ''}
                  onChange={(e) => updateContent({ subheading: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
            )}

            {(controls.hasParagraphs || (section.content.paragraphs && section.content.paragraphs.length > 0)) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Paragraphs / Descriptions</label>
                  <button
                    type="button"
                    onClick={() => updateContent({ paragraphs: [...(section.content.paragraphs || []), ''] })}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Paragraph
                  </button>
                </div>
                {(section.content.paragraphs || []).map((p, idx) => (
                  <div key={idx} className="flex gap-2">
                    <textarea
                      rows={3}
                      value={p}
                      onChange={(e) => {
                        const next = [...(section.content.paragraphs || [])];
                        next[idx] = e.target.value;
                        updateContent({ paragraphs: next });
                      }}
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                    />
                    {(section.content.paragraphs?.length || 0) > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = (section.content.paragraphs || []).filter((_, i) => i !== idx);
                          updateContent({ paragraphs: next });
                        }}
                        className="self-start rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {(controls.hasButtons || (section.content.buttons && section.content.buttons.length > 0)) && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Action Buttons</label>
                  <button
                    type="button"
                    onClick={() => updateContent({ buttons: [...(section.content.buttons || []), { text: 'Learn More', link: 'contact.html', style: 'primary' }] })}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Button
                  </button>
                </div>
                {(section.content.buttons || []).map((btn, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Button Text</label>
                      <input
                        type="text"
                        value={btn.text}
                        onChange={(e) => {
                          const next = [...(section.content.buttons || [])];
                          next[idx] = { ...next[idx], text: e.target.value };
                          updateContent({ buttons: next });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Button Link</label>
                      <input
                        type="text"
                        value={btn.link}
                        onChange={(e) => {
                          const next = [...(section.content.buttons || [])];
                          next[idx] = { ...next[idx], link: e.target.value };
                          updateContent({ buttons: next });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {controls.hasStats && Array.isArray(section.content.stats) && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700">Key Statistics</label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {section.content.stats.map((st, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                      <input
                        type="text"
                        value={st.number}
                        onChange={(e) => {
                          const next = [...(section.content.stats || [])];
                          next[idx] = { ...next[idx], number: e.target.value };
                          updateContent({ stats: next });
                        }}
                        placeholder="Number (e.g. 40+)"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold"
                      />
                      <input
                        type="text"
                        value={st.label}
                        onChange={(e) => {
                          const next = [...(section.content.stats || [])];
                          next[idx] = { ...next[idx], label: e.target.value };
                          updateContent({ stats: next });
                        }}
                        placeholder="Label"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {controls.hasItems && Array.isArray(section.content.items) && section.content.items.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700">
                  Section Cards / Items ({section.content.items.length})
                </label>
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {section.content.items.map((item, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500">
                          {item.number ? `#${item.number}` : item.step ? `Step 0${item.step}` : `Item ${idx + 1}`}
                        </span>
                      </div>
                      {item.title !== undefined && (
                        <input
                          type="text"
                          value={item.title || ''}
                          onChange={(e) => {
                            const next = [...(section.content.items || [])];
                            next[idx] = { ...next[idx], title: e.target.value };
                            updateContent({ items: next });
                          }}
                          placeholder="Title"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                        />
                      )}
                      {item.label !== undefined && (
                        <input
                          type="text"
                          value={item.label || ''}
                          onChange={(e) => {
                            const next = [...(section.content.items || [])];
                            next[idx] = { ...next[idx], label: e.target.value };
                            updateContent({ items: next });
                          }}
                          placeholder="Label"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      )}
                      {item.description !== undefined && (
                        <textarea
                          rows={2}
                          value={item.description || ''}
                          onChange={(e) => {
                            const next = [...(section.content.items || [])];
                            next[idx] = { ...next[idx], description: e.target.value };
                            updateContent({ items: next });
                          }}
                          placeholder="Description"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      )}
                      {item.buttonText !== undefined && (
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={item.buttonText || ''}
                            onChange={(e) => {
                              const next = [...(section.content.items || [])];
                              next[idx] = { ...next[idx], buttonText: e.target.value };
                              updateContent({ items: next });
                            }}
                            placeholder="Button text"
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                          />
                          <input
                            type="text"
                            value={item.buttonLink || ''}
                            onChange={(e) => {
                              const next = [...(section.content.items || [])];
                              next[idx] = { ...next[idx], buttonLink: e.target.value };
                              updateContent({ items: next });
                            }}
                            placeholder="Button link"
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'design' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Font Family</label>
              <select
                value={section.design.fontFamily || ''}
                onChange={(e) => updateDesign('fontFamily', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">Theme Default</option>
                <option value="Poppins">Poppins</option>
                <option value="Inter">Inter</option>
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="Roboto">Roboto</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Font Size</label>
              <input
                type="text"
                placeholder="e.g. 16px"
                value={section.design.fontSize || ''}
                onChange={(e) => updateDesign('fontSize', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Font Weight</label>
              <select
                value={section.design.fontWeight || ''}
                onChange={(e) => updateDesign('fontWeight', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">Default</option>
                <option value="400">Regular (400)</option>
                <option value="500">Medium (500)</option>
                <option value="600">SemiBold (600)</option>
                <option value="700">Bold (700)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Text Alignment</label>
              <select
                value={section.design.alignment || ''}
                onChange={(e) => updateDesign('alignment', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">Default</option>
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </div>
            {[
              ['textColor', 'Text Color'],
              ['headingColor', 'Heading Color'],
              ['backgroundColor', 'Background Color'],
              ['borderColor', 'Border Color'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={section.design[key] || '#ffffff'}
                    onChange={(e) => updateDesign(key, e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200"
                  />
                  <input
                    type="text"
                    placeholder="Inherit"
                    value={section.design[key] || ''}
                    onChange={(e) => updateDesign(key, e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
            ))}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Border Radius</label>
              <input
                type="text"
                placeholder="e.g. 12px"
                value={section.design.borderRadius || ''}
                onChange={(e) => updateDesign('borderRadius', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Box Shadow</label>
              <input
                type="text"
                placeholder="e.g. 0 10px 30px rgba(0,0,0,0.08)"
                value={section.design.shadow || ''}
                onChange={(e) => updateDesign('shadow', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
        )}

        {tab === 'layout' && (
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['sectionWidth', 'Section Width (e.g. 100%)'],
              ['sectionHeight', 'Section Height (e.g. auto / 620px)'],
              ['maxWidth', 'Container Max Width (e.g. 1240px)'],
              ['minHeight', 'Minimum Height (e.g. 480px)'],
              ['paddingTop', 'Padding Top (e.g. 80px)'],
              ['paddingBottom', 'Padding Bottom (e.g. 80px)'],
              ['paddingLeft', 'Padding Left'],
              ['paddingRight', 'Padding Right'],
              ['marginTop', 'Margin Top'],
              ['marginBottom', 'Margin Bottom'],
              ['gap', 'Grid / Element Gap (e.g. 28px)'],
              ['columns', 'Columns (e.g. 3)'],
              ['rows', 'Rows'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{label}</label>
                <input
                  type="text"
                  value={section.layout[key] || ''}
                  onChange={(e) => updateLayout(key, e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            ))}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Content Alignment</label>
              <select
                value={section.layout.alignment || 'center'}
                onChange={(e) => updateLayout('alignment', e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </div>
          </div>
        )}

        {tab === 'images' && (
          <div className="space-y-4">
            {(section.images || []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
                <p className="text-xs text-slate-500 mb-3">No image slots attached to this section yet.</p>
                <button
                  type="button"
                  onClick={() => {
                    const next = [...(section.images || []), {
                      slot: 'featured',
                      label: 'Section Image',
                      url: '',
                      alt: '',
                      title: '',
                      width: null,
                      height: null,
                      position: 'center center',
                      fit: 'cover' as const,
                      alignment: 'center' as const,
                    }];
                    onChange({ ...section, images: next });
                    setPickerSlotIndex(next.length - 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Section Image
                </button>
              </div>
            ) : (
              section.images.map((img, idx) => (
                <div key={img.slot + idx} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-900">{img.label || `Image ${idx + 1}`}</div>
                      <div className="text-xs text-sky-700 font-semibold mt-0.5">
                        Current Image Size:{' '}
                        {img.width && img.height ? `${img.width} × ${img.height} px` : 'Unknown / Not set'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPickerSlotIndex(idx)}
                        className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <Replace className="h-3.5 w-3.5" /> Replace / Upload
                      </button>
                      {img.url && (
                        <>
                          <button
                            type="button"
                            onClick={() => setCropSlotIndex(idx)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Crop className="h-3.5 w-3.5" /> Crop
                          </button>
                          <button
                            type="button"
                            onClick={() => updateImageSlot(idx, { url: '', width: null, height: null })}
                            className="rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                          >
                            Remove
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {img.url && (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <img
                        src={resolveAssetUrl(img.url)}
                        alt={img.alt || img.label}
                        className="max-h-44 w-full"
                        style={{ objectFit: img.fit || 'cover', objectPosition: img.position || 'center center' }}
                      />
                    </div>
                  )}

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Alt Text (SEO &amp; Accessibility)</label>
                      <input
                        type="text"
                        value={img.alt || ''}
                        onChange={(e) => updateImageSlot(idx, { alt: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Image Title Attribute</label>
                      <input
                        type="text"
                        value={img.title || ''}
                        onChange={(e) => updateImageSlot(idx, { title: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Display Width (e.g. 100% / 800px)</label>
                      <input
                        type="text"
                        value={img.customWidth || ''}
                        onChange={(e) => updateImageSlot(idx, { customWidth: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Display Height (e.g. auto / 500px)</label>
                      <input
                        type="text"
                        value={img.customHeight || ''}
                        onChange={(e) => updateImageSlot(idx, { customHeight: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Image Fit</label>
                      <select
                        value={img.fit || 'cover'}
                        onChange={(e) => updateImageSlot(idx, { fit: e.target.value as any })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="cover">Cover</option>
                        <option value="contain">Contain</option>
                        <option value="fill">Fill</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Image Position</label>
                      <select
                        value={img.position || 'center center'}
                        onChange={(e) => updateImageSlot(idx, { position: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="center center">Center</option>
                        <option value="top center">Top</option>
                        <option value="bottom center">Bottom</option>
                        <option value="left center">Left</option>
                        <option value="right center">Right</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'responsive' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-1">
              {[
                { id: 'desktop', label: 'Desktop', icon: Monitor },
                { id: 'tablet', label: 'Tablet (≤1024px)', icon: Tablet },
                { id: 'mobile', label: 'Mobile (≤768px)', icon: Smartphone },
              ].map((d) => {
                const Icon = d.icon;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDevice(d.id as any)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                      device === d.id ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {d.label}
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-sky-100 bg-sky-50/50 px-3 py-2 text-xs text-sky-800">
              Changes made under <strong>{device.toUpperCase()}</strong> apply only to {device} viewports and will not affect other screen sizes.
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={rCfg.visible !== false}
                onChange={(e) => updateResponsive('visible', e.target.checked)}
                className="rounded border-slate-300 text-sky-600"
              />
              Show this section on {device}
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['fontSize', 'Font Size (e.g. 15px)'],
                ['sectionWidth', 'Section Width'],
                ['sectionHeight', 'Section Height'],
                ['imageWidth', 'Image Width'],
                ['imageHeight', 'Image Height'],
                ['padding', 'Padding (e.g. 48px 16px)'],
                ['margin', 'Margin'],
                ['columns', 'Columns (e.g. 1 or 2)'],
                ['imagePosition', 'Image Position (e.g. center center)'],
              ].map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
                  <input
                    type="text"
                    value={rCfg[field] || ''}
                    onChange={(e) => updateResponsive(field, e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                </div>
              ))}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Alignment</label>
                <select
                  value={rCfg.alignment || ''}
                  onChange={(e) => updateResponsive('alignment', e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                >
                  <option value="">Inherit</option>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Media Picker for Image Slot */}
      <MediaPickerModal
        open={pickerSlotIndex !== null}
        currentImageUrl={pickerSlotIndex !== null ? section.images[pickerSlotIndex]?.url : undefined}
        currentWidth={pickerSlotIndex !== null ? section.images[pickerSlotIndex]?.width : null}
        currentHeight={pickerSlotIndex !== null ? section.images[pickerSlotIndex]?.height : null}
        onClose={() => setPickerSlotIndex(null)}
        onSelect={(file) => {
          if (pickerSlotIndex !== null) {
            updateImageSlot(pickerSlotIndex, {
              url: file.file_path,
              width: file.width,
              height: file.height,
              alt: section.images[pickerSlotIndex]?.alt || file.alt_text,
              title: section.images[pickerSlotIndex]?.title || file.title,
            });
          }
        }}
      />

      {/* Image Crop Modal */}
      {cropSlotIndex !== null && section.images[cropSlotIndex] && (
        <ImageCropModal
          open={true}
          imageUrl={section.images[cropSlotIndex].url}
          currentWidth={section.images[cropSlotIndex].width}
          currentHeight={section.images[cropSlotIndex].height}
          onClose={() => setCropSlotIndex(null)}
          onCroppedUpload={(file) => {
            updateImageSlot(cropSlotIndex, {
              url: file.file_path,
              width: file.width,
              height: file.height,
            });
          }}
        />
      )}
    </div>
  );
}
