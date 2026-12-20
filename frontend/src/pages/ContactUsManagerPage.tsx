import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Mail, Phone, MapPin, Clock, Globe, Save, RotateCcw, Monitor, Tablet, Smartphone,
  ExternalLink, CheckSquare, Inbox, Bell, Trash2, Eye, EyeOff, Edit3
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { ExportInquiryRecord } from '../types';
import { SimpleSectionCard } from '../components/DesignControls';
import { useUnsavedGuard } from '../context/UnsavedGuardContext';

const FIELD_ORDER = [
  { key: 'fullName', defaultLabel: 'Full Name' },
  { key: 'country', defaultLabel: 'Country' },
  { key: 'companyName', defaultLabel: 'Company Name' },
  { key: 'email', defaultLabel: 'Email Address' },
  { key: 'phone', defaultLabel: 'Contact Details' },
  { key: 'productName', defaultLabel: 'Product Name' },
  { key: 'additionalDetails', defaultLabel: 'Additional Details' },
];

const CARD_META = [
  {
    key: 'email',
    label: 'Card 1 — Email Address',
    defaultIcon: 'mail',
    icons: [
      { id: 'mail', label: 'Envelope (Mail)' },
      { id: 'mail-open', label: 'Open Mail' },
      { id: 'at-sign', label: '@ Sign' },
    ],
  },
  {
    key: 'phone',
    label: 'Card 2 — Phone Number',
    defaultIcon: 'phone',
    icons: [
      { id: 'phone', label: 'Phone Handset' },
      { id: 'phone-call', label: 'Ringing Phone' },
      { id: 'smartphone', label: 'Mobile Smartphone' },
    ],
  },
  {
    key: 'address',
    label: 'Card 3 — Office Address',
    defaultIcon: 'map-pin',
    icons: [
      { id: 'map-pin', label: 'Map Pin' },
      { id: 'building-2', label: 'Office Building' },
      { id: 'globe', label: 'Global Globe' },
    ],
  },
  {
    key: 'hours',
    label: 'Card 4 — Business Hours',
    defaultIcon: 'clock',
    icons: [
      { id: 'clock', label: 'Clock' },
      { id: 'calendar-clock', label: 'Calendar & Clock' },
      { id: 'calendar-days', label: 'Business Calendar' },
    ],
  },
];

export function ContactUsManagerPage({ initialTab }: { initialTab?: 'form' | 'details' | 'inquiries' | 'settings' }) {
  const { setGuard } = useUnsavedGuard();
  const [tab, setTab] = useState<'form' | 'details' | 'inquiries' | 'settings'>(initialTab || 'form');
  const [cfg, setCfg] = useState<any>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<string>('{}');
  const [inquiries, setInquiries] = useState<ExportInquiryRecord[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [mobileNotifications, setMobileNotifications] = useState<any[]>([]);
  const [inqSettings, setInqSettings] = useState<{
    receivingEmail: string;
    receivingMobile: string;
    emailNotificationsEnabled: boolean;
    mobileNotificationsEnabled: boolean;
    updatedAt?: string | null;
  }>({
    receivingEmail: 'export@vedantainternational.com',
    receivingMobile: '+91 6355925557',
    emailNotificationsEnabled: true,
    mobileNotificationsEnabled: true,
    updatedAt: null,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const previewTimerRef = useRef<any>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const previewFrameRef = useRef<HTMLIFrameElement | null>(null);
  const [stageWidth, setStageWidth] = useState<number>(640);

  const scrollPreviewTo = (section: 'top' | 'business-inquiry-form' | 'company-details' | 'footer') => {
    try {
      const cw = previewFrameRef.current?.contentWindow;
      const doc = cw?.document;
      if (!cw || !doc) return;
      if (section === 'top') {
        cw.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = section === 'footer'
        ? doc.querySelector('footer.site-footer')
        : doc.getElementById(section);
      if (el instanceof HTMLElement) {
        const y = el.getBoundingClientRect().top + cw.scrollY - 76;
        cw.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }
    } catch {}
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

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
  }, [loading, tab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, inqRes, notifRes, settingsRes] = await Promise.all([
        apiRequest<{ config: { draft: any } }>('/api/contact-config'),
        apiRequest<{ inquiries: ExportInquiryRecord[] }>('/api/inquiries'),
        apiRequest<{ notifications: any[]; mobileNotifications?: any[] }>('/api/inquiries/notifications'),
        apiRequest<{ settings: any }>('/api/inquiries/settings').catch(() => ({ settings: null })),
      ]);
      const loaded = cfgRes.config?.draft || {};
      setCfg(loaded);
      setSavedSnapshot(JSON.stringify(loaded));
      setInquiries(inqRes.inquiries || []);
      setNotifications(notifRes.notifications || []);
      setMobileNotifications(notifRes.mobileNotifications || []);
      if (settingsRes?.settings) {
        setInqSettings(settingsRes.settings);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveInquirySettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const email = String(inqSettings.receivingEmail || '').trim();
    const mobile = String(inqSettings.receivingMobile || '').trim();
    const digits = mobile.replace(/\D/g, '');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('Please enter a valid receiving email address.');
      return;
    }
    if (!mobile || digits.length < 7 || digits.length > 15) {
      showToast('Please enter a valid receiving mobile number (e.g. +91 6355925557).');
      return;
    }
    setSavingSettings(true);
    try {
      const res = await apiRequest<{ success: boolean; settings: any }>('/api/inquiries/settings', {
        method: 'PUT',
        json: {
          receivingEmail: email,
          receivingMobile: mobile,
          emailNotificationsEnabled: inqSettings.emailNotificationsEnabled,
          mobileNotificationsEnabled: inqSettings.mobileNotificationsEnabled,
        },
      });
      if (res.settings) setInqSettings(res.settings);
      // Keep Contact Form notification email synced in local draft snapshot without marking clean form dirty
      setCfg((prev: any) => {
        if (!prev) return prev;
        const nextCfg = { ...prev, form: { ...(prev.form || {}), notificationEmail: email } };
        if (JSON.stringify(prev) === savedSnapshot) {
          setSavedSnapshot(JSON.stringify(nextCfg));
        }
        return nextCfg;
      });
      showToast('Inquiry Settings saved! New inquiries will be sent to the updated email and mobile number.');
    } catch (err: any) {
      showToast(err?.message || 'Could not save Inquiry Settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const isDirty = useMemo(() => cfg !== null && JSON.stringify(cfg) !== savedSnapshot, [cfg, savedSnapshot]);

  // Live preview refresh — renders full accurate Contact Us page starting cleanly at Hero/Top
  useEffect(() => {
    if (!cfg || tab === 'inquiries' || tab === 'settings') return;
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(async () => {
      try {
        const html = await apiRequest<string>('/api/preview/render/contact?mode=draft', {
          method: 'POST',
          json: { contactConfig: cfg },
        });
        setPreviewHtml(html);
      } catch {
        // ignore transient preview error
      }
    }, 180);
    return () => clearTimeout(previewTimerRef.current);
  }, [cfg, tab]);

  const handleSaveDraft = useCallback(async (): Promise<boolean> => {
    if (!cfg) return false;
    setSaving(true);
    try {
      await apiRequest('/api/contact-config/draft', {
        method: 'PUT',
        json: { config: cfg },
      });
      setSavedSnapshot(JSON.stringify(cfg));
      showToast('Contact Us draft saved!');
      return true;
    } catch (e: any) {
      showToast(e?.message || 'Could not save draft.');
      return false;
    } finally {
      setSaving(false);
    }
  }, [cfg]);

  const handlePublish = async () => {
    if (!cfg) return;
    setPublishing(true);
    try {
      await apiRequest('/api/contact-config/publish', {
        method: 'POST',
        json: { config: cfg },
      });
      setSavedSnapshot(JSON.stringify(cfg));
      showToast('Contact Us changes published to live website!');
    } catch (e: any) {
      showToast(e?.message || 'Publish failed.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDiscard = useCallback(async () => {
    try {
      const res = await apiRequest<{ config: any }>('/api/contact-config/discard', { method: 'POST' });
      setCfg(res.config);
      setSavedSnapshot(JSON.stringify(res.config));
      showToast('Reverted to last published Contact Us configuration.');
    } catch {
      try {
        setCfg(JSON.parse(savedSnapshot));
      } catch {}
    }
  }, [savedSnapshot]);

  useEffect(() => {
    setGuard({
      isDirty,
      onSave: handleSaveDraft,
      onDiscard: handleDiscard,
    });
    return () => setGuard(null);
  }, [isDirty, handleSaveDraft, handleDiscard, setGuard]);

  if (loading || !cfg) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading Contact Us Manager...</div>;
  }

  const formCfg = cfg.form || {};
  const fieldsCfg = formCfg.fields || {};
  const countryCfg = formCfg.countrySettings || {};
  const detailsCfg = cfg.details || {};
  const cardsCfg = detailsCfg.cards || {};

  const updateForm = (patch: Record<string, any>) => {
    setCfg((prev: any) => ({ ...prev, form: { ...(prev.form || {}), ...patch } }));
  };
  const updateField = (key: string, patch: Record<string, any>) => {
    setCfg((prev: any) => ({
      ...prev,
      form: {
        ...(prev.form || {}),
        fields: {
          ...(prev.form?.fields || {}),
          [key]: { ...(prev.form?.fields?.[key] || {}), ...patch },
        },
      },
    }));
  };
  const updateCountrySettings = (patch: Record<string, any>) => {
    setCfg((prev: any) => ({
      ...prev,
      form: {
        ...(prev.form || {}),
        countrySettings: { ...(prev.form?.countrySettings || {}), ...patch },
      },
    }));
  };
  const updateDetails = (patch: Record<string, any>) => {
    setCfg((prev: any) => ({ ...prev, details: { ...(prev.details || {}), ...patch } }));
  };
  const updateCard = (key: string, patch: Record<string, any>) => {
    setCfg((prev: any) => ({
      ...prev,
      details: {
        ...(prev.details || {}),
        cards: {
          ...(prev.details?.cards || {}),
          [key]: { ...(prev.details?.cards?.[key] || {}), ...patch },
        },
      },
    }));
  };

  const targetWidth = previewDevice === 'mobile' ? 390 : previewDevice === 'tablet' ? 820 : 1440;
  const previewScale = stageWidth > 0 ? Math.min(1, stageWidth / targetWidth) : 1;

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-[#123D64]">Contact Us Page Manager</h1>
            {isDirty && (
              <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                Unsaved Changes
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Configure Business Inquiry Form fields, country &amp; calling-code dropdowns, Our Company Details cards, and review submitted inquiries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/pages/contact"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Edit3 className="h-3.5 w-3.5 text-sky-600" /> Edit Hero &amp; SEO
          </Link>
          <button
            type="button"
            onClick={handleDiscard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Revert to Published
          </button>
          <button
            type="button"
            onClick={() => window.open('/contact.html', '_blank')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-50"
          >
            <ExternalLink className="h-3.5 w-3.5" /> View Live Contact Us
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={publishing}
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Globe className="h-3.5 w-3.5" /> {publishing ? 'Publishing...' : 'Publish Changes'}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'form', label: '1. Business Inquiry Form & Country Settings', Icon: CheckSquare },
          { id: 'details', label: '2. Our Company Details (4 Cards)', Icon: MapPin },
          { id: 'inquiries', label: `Submitted Inquiries (${inquiries.length}) & Notification Logs`, Icon: Inbox },
          { id: 'settings', label: 'Inquiry Settings (Mobile & Email)', Icon: Bell },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as any)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === id ? 'bg-[#0B3765] text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* TAB 1 or TAB 2: 2-Column Workspace with Live Preview */}
      {(tab === 'form' || tab === 'details') ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(420px,1fr)_minmax(420px,1.05fr)] items-start">
          <div className="min-w-0 space-y-3">
            {tab === 'form' && (
              <>
                <SimpleSectionCard title="Form Heading, Subtitle & Email Alert Target" icon={Mail} defaultOpen={true}>
                  <div className="space-y-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formCfg.enabled !== false}
                        onChange={(e) => updateForm({ enabled: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      Show Business Inquiry Form section
                    </label>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Section Heading</label>
                      <input
                        type="text"
                        value={formCfg.heading || ''}
                        onChange={(e) => updateForm({ heading: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Subtitle</label>
                      <textarea
                        rows={2}
                        value={formCfg.subtitle || ''}
                        onChange={(e) => updateForm({ subtitle: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Submit Button Label</label>
                        <input
                          type="text"
                          value={formCfg.submitButtonText || ''}
                          onChange={(e) => updateForm({ submitButtonText: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Notification Email</label>
                        <input
                          type="email"
                          value={formCfg.notificationEmail || ''}
                          onChange={(e) => updateForm({ notificationEmail: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Success Confirmation Message</label>
                      <textarea
                        rows={2}
                        value={formCfg.successMessage || ''}
                        onChange={(e) => updateForm({ successMessage: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </SimpleSectionCard>

                <SimpleSectionCard title="Form Fields (Labels, Placeholders & Required/Optional)" icon={CheckSquare} defaultOpen={true}>
                  <div className="space-y-3">
                    {FIELD_ORDER.map((meta) => {
                      const fc = fieldsCfg[meta.key] || {};
                      return (
                        <div key={meta.key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#0B3765]">{meta.defaultLabel}</span>
                            <div className="flex items-center gap-3 text-[11px]">
                              <label className="inline-flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={fc.visible !== false}
                                  onChange={(e) => updateField(meta.key, { visible: e.target.checked })}
                                />
                                Visible
                              </label>
                              <label className="inline-flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(fc.required)}
                                  onChange={(e) => updateField(meta.key, { required: e.target.checked })}
                                />
                                Required (*)
                              </label>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Field Label</label>
                              <input
                                type="text"
                                value={fc.label || ''}
                                onChange={(e) => updateField(meta.key, { label: e.target.value })}
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Placeholder</label>
                              <input
                                type="text"
                                value={fc.placeholder || ''}
                                onChange={(e) => updateField(meta.key, { placeholder: e.target.value })}
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SimpleSectionCard>

                <SimpleSectionCard title="Country & Calling Code Dropdown Settings" icon={Globe} defaultOpen={false}>
                  <div className="space-y-3 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={countryCfg.searchable !== false}
                        onChange={(e) => updateCountrySettings({ searchable: e.target.checked })}
                      />
                      Enable Searchable Country Dropdown
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={countryCfg.autoSelectCallingCode !== false}
                        onChange={(e) => updateCountrySettings({ autoSelectCallingCode: e.target.checked })}
                      />
                      Auto-select calling code from chosen country
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={countryCfg.allowManualCallingCode !== false}
                        onChange={(e) => updateCountrySettings({ allowManualCallingCode: e.target.checked })}
                      />
                      Allow users to manually change calling code
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Default Country (Optional)</label>
                        <input
                          type="text"
                          value={countryCfg.defaultCountry || ''}
                          onChange={(e) => updateCountrySettings({ defaultCountry: e.target.value })}
                          placeholder="e.g. India"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Default Calling Code</label>
                        <input
                          type="text"
                          value={countryCfg.defaultCallingCode || '+91'}
                          onChange={(e) => updateCountrySettings({ defaultCallingCode: e.target.value })}
                          placeholder="+91"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Priority Pinned Countries (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={Array.isArray(countryCfg.priorityCountries) ? countryCfg.priorityCountries.join(', ') : ''}
                        onChange={(e) =>
                          updateCountrySettings({
                            priorityCountries: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </SimpleSectionCard>
              </>
            )}

            {tab === 'details' && (
              <>
                <SimpleSectionCard title="Our Company Details Section Settings" icon={MapPin} defaultOpen={true}>
                  <div className="space-y-3">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={detailsCfg.enabled !== false}
                        onChange={(e) => updateDetails({ enabled: e.target.checked })}
                      />
                      Show Our Company Details section
                    </label>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Section Heading</label>
                      <input
                        type="text"
                        value={detailsCfg.heading || ''}
                        onChange={(e) => updateDetails({ heading: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </SimpleSectionCard>

                {CARD_META.map((cm) => {
                  const cd = cardsCfg[cm.key] || {};
                  return (
                    <SimpleSectionCard key={cm.key} title={cm.label} icon={cm.key === 'email' ? Mail : cm.key === 'phone' ? Phone : cm.key === 'address' ? MapPin : Clock} defaultOpen={true}>
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cd.visible !== false}
                              onChange={(e) => updateCard(cm.key, { visible: e.target.checked })}
                            />
                            {cd.visible !== false ? <Eye className="h-3.5 w-3.5 text-emerald-600" /> : <EyeOff className="h-3.5 w-3.5 text-slate-400" />}
                            Card Visible
                          </label>
                          <select
                            value={cd.icon || cm.defaultIcon}
                            onChange={(e) => updateCard(cm.key, { icon: e.target.value })}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium"
                          >
                            {cm.icons.map((ic) => (
                              <option key={ic.id} value={ic.id}>{ic.label}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Card Heading</label>
                          <input
                            type="text"
                            value={cd.title || ''}
                            onChange={(e) => updateCard(cm.key, { title: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Display Value</label>
                          <input
                            type="text"
                            value={cd.value || ''}
                            onChange={(e) => updateCard(cm.key, { value: e.target.value })}
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                        </div>

                        {cm.key === 'address' && (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                              Custom Google Maps URL (Optional — auto-searches address if blank)
                            </label>
                            <input
                              type="text"
                              value={cd.mapUrl || ''}
                              onChange={(e) => updateCard(cm.key, { mapUrl: e.target.value })}
                              placeholder="https://maps.google.com/..."
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                            />
                          </div>
                        )}
                      </div>
                    </SimpleSectionCard>
                  );
                })}
              </>
            )}
          </div>

          {/* RIGHT: Live Preview */}
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm xl:sticky xl:top-20">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <span className="text-xs font-bold text-[#123D64]">Live Contact Us Preview</span>
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
                {[
                  { id: 'desktop', label: 'Desktop', Icon: Monitor },
                  { id: 'tablet', label: 'Tablet', Icon: Tablet },
                  { id: 'mobile', label: 'Mobile', Icon: Smartphone },
                ].map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPreviewDevice(id as any)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                      previewDevice === id ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-4 py-2">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">Jump to section:</span>
              {[
                { id: 'top', label: 'Hero (Top)' },
                { id: 'business-inquiry-form', label: 'Inquiry Form' },
                { id: 'company-details', label: 'Company Details' },
                { id: 'footer', label: 'Footer' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => scrollPreviewTo(s.id as any)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 transition"
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="bg-slate-100 p-3 flex justify-center overflow-hidden">
              <div ref={previewStageRef} className="w-full flex justify-center">
                <div
                  className="bg-white rounded-xl border border-slate-300 shadow-md overflow-hidden"
                  style={{ width: `${Math.round(targetWidth * previewScale)}px`, height: '650px' }}
                >
                  {previewHtml ? (
                    <iframe
                      ref={previewFrameRef}
                      title="Contact Us Preview"
                      srcDoc={previewHtml}
                      className="border-0 block"
                      style={{
                        width: `${targetWidth}px`,
                        height: `${Math.round(650 / previewScale)}px`,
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
      ) : tab === 'inquiries' ? (
        /* TAB 3: SUBMITTED INQUIRIES + EMAIL & MOBILE NOTIFICATION LOGS */
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#123D64]">Submitted Business Inquiries ({inquiries.length})</h2>
              <button
                type="button"
                onClick={loadAll}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Refresh
              </button>
            </div>
            {inquiries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No inquiries submitted yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Ref / Date &amp; Time</th>
                      <th className="px-4 py-3 font-semibold">Buyer &amp; Company</th>
                      <th className="px-4 py-3 font-semibold">Contact &amp; Country</th>
                      <th className="px-4 py-3 font-semibold">Product</th>
                      <th className="px-4 py-3 font-semibold">Additional Details</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inquiries.map((inq) => (
                      <tr key={inq.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-900">{inq.id}</div>
                          <div className="text-[11px] text-slate-500">{new Date(inq.created_at).toLocaleString()}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{inq.full_name}</div>
                          <div className="text-slate-600">{inq.company_name}</div>
                          <div className="text-sky-700">{inq.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{inq.country}</div>
                          {inq.phone_number && (
                            <div className="text-[11px] font-mono text-slate-700">
                              {inq.phone_code} {inq.phone_number}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{inq.product_name}</td>
                        <td className="px-4 py-3 max-w-xs text-slate-600">{inq.message}</td>
                        <td className="px-4 py-3">
                          <select
                            value={inq.status}
                            onChange={async (e) => {
                              await apiRequest(`/api/inquiries/${inq.id}/status`, {
                                method: 'PATCH',
                                json: { status: e.target.value },
                              });
                              await loadAll();
                            }}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold"
                          >
                            <option value="new">New</option>
                            <option value="quoted">Quoted</option>
                            <option value="closed">Closed</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/inquiries/${inq.id}`, { method: 'DELETE' });
                              await loadAll();
                            }}
                            className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                            title="Delete Inquiry"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex items-center gap-2">
              <Bell className="h-4 w-4 text-sky-600" />
              <h2 className="text-sm font-bold text-[#123D64]">Business Email Notification Dispatch Log ({notifications.length})</h2>
            </div>
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No email notifications recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Inquiry Ref</th>
                      <th className="px-4 py-2.5 font-semibold">Recipient Email</th>
                      <th className="px-4 py-2.5 font-semibold">Subject</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {notifications.map((n) => (
                      <tr key={n.id}>
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{n.inquiry_id}</td>
                        <td className="px-4 py-2.5 text-sky-700">{n.recipient_email}</td>
                        <td className="px-4 py-2.5 text-slate-700">{n.subject}</td>
                        <td className="px-4 py-2.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            n.status === 'sent'
                              ? 'bg-emerald-100 text-emerald-800'
                              : n.status === 'failed'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-sky-100 text-sky-800'
                          }`}>
                            {n.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                          {new Date(n.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex items-center gap-2">
              <Phone className="h-4 w-4 text-sky-600" />
              <h2 className="text-sm font-bold text-[#123D64]">Mobile SMS / WhatsApp Notification Log ({mobileNotifications.length})</h2>
            </div>
            {mobileNotifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No mobile notifications recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Inquiry Ref</th>
                      <th className="px-4 py-2.5 font-semibold">Recipient Mobile</th>
                      <th className="px-4 py-2.5 font-semibold">Message Summary</th>
                      <th className="px-4 py-2.5 font-semibold">Channel / Status</th>
                      <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {mobileNotifications.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{m.inquiry_id}</td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-sky-700 whitespace-nowrap">{m.recipient_mobile}</td>
                        <td className="px-4 py-2.5 text-slate-700 max-w-md whitespace-pre-line">{m.message_text || m.message}</td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            m.status === 'sent'
                              ? 'bg-emerald-100 text-emerald-800'
                              : m.status === 'failed'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-sky-100 text-sky-800'
                          }`}>
                            {m.channel ? `${m.channel} · ` : ''}{m.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                          {new Date(m.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 4: INQUIRY SETTINGS (RECEIVING EMAIL & MOBILE NUMBER) */
        <div className="grid gap-5 lg:grid-cols-[minmax(420px,1.2fr)_minmax(300px,0.8fr)] items-start">
          <form onSubmit={handleSaveInquirySettings} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-[#123D64] flex items-center gap-2">
                  <Bell className="h-4 w-4 text-sky-600" />
                  Inquiry Settings — Notification Destinations
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Every new inquiry submitted on the website is automatically delivered to the receiving email address and mobile number saved below.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="inqReceivingMobile" className="text-xs font-bold text-[#0B3765] flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-sky-600" />
                    Receiving Mobile Number
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inqSettings.mobileNotificationsEnabled !== false}
                      onChange={(e) => setInqSettings((s) => ({ ...s, mobileNotificationsEnabled: e.target.checked }))}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Enable Mobile Alerts
                  </label>
                </div>
                <input
                  id="inqReceivingMobile"
                  type="tel"
                  required
                  value={inqSettings.receivingMobile}
                  onChange={(e) => setInqSettings((s) => ({ ...s, receivingMobile: e.target.value }))}
                  placeholder="+91 6355925557"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono font-semibold text-slate-900 focus:border-sky-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Include international country calling code (for example: <code className="font-mono text-slate-700">+91 6355925557</code>).
                </p>
              </div>

              <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="inqReceivingEmail" className="text-xs font-bold text-[#0B3765] flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-sky-600" />
                    Receiving Email Address
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inqSettings.emailNotificationsEnabled !== false}
                      onChange={(e) => setInqSettings((s) => ({ ...s, emailNotificationsEnabled: e.target.checked }))}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Enable Email Alerts
                  </label>
                </div>
                <input
                  id="inqReceivingEmail"
                  type="email"
                  required
                  value={inqSettings.receivingEmail}
                  onChange={(e) => setInqSettings((s) => ({ ...s, receivingEmail: e.target.value }))}
                  placeholder="export@vedantainternational.com"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  All full inquiry details (buyer name, company, country, mobile, email, product, and message) are sent here.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setTab('inquiries')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Inbox className="h-3.5 w-3.5 text-sky-600" /> View Notification Logs
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 rounded-xl bg-[#078BC7] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0B3765] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingSettings ? 'Saving Inquiry Settings...' : 'Save Inquiry Settings'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-[#123D64]">Active Delivery Summary</h3>
            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Active Receiving Mobile</div>
                <div className="mt-1 font-mono text-sm font-bold text-[#0B3765]">{inqSettings.receivingMobile || 'Not set'}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Status: {inqSettings.mobileNotificationsEnabled !== false ? 'Enabled' : 'Disabled'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Active Receiving Email</div>
                <div className="mt-1 text-sm font-bold text-[#0B3765] break-all">{inqSettings.receivingEmail || 'Not set'}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Status: {inqSettings.emailNotificationsEnabled !== false ? 'Enabled' : 'Disabled'}
                </div>
              </div>
              {inqSettings.updatedAt && (
                <div className="text-[11px] text-slate-500">
                  Last saved: {new Date(inqSettings.updatedAt).toLocaleString()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
