import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  Share2,
  Trash2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { PublishBar } from '../components/PublishBar';
import { ConfirmModal } from '../components/ConfirmModal';

type PresetKey =
  | 'instagram'
  | 'facebook'
  | 'linkedin'
  | 'youtube'
  | 'twitter'
  | 'pinterest'
  | 'whatsapp'
  | 'custom';

interface SocialAccount {
  id: string;
  platformKey: PresetKey;
  platformName: string;
  handle: string;
  url: string;
  iconKey: string;
  brandColor: string;
  enabled: boolean;
}

interface SocialMediaConfig {
  sectionTitle: string;
  accounts: SocialAccount[];
}

interface PresetMeta {
  key: PresetKey;
  label: string;
  handlePlaceholder: string;
  urlLabel: string;
  urlPlaceholder: string;
  allowedHosts: string[];
  brandColor: string;
  hoverStyle: React.CSSProperties;
  iconKey: string;
}

const PRESETS: PresetMeta[] = [
  {
    key: 'instagram',
    label: 'Instagram',
    handlePlaceholder: '@vedantainternational',
    urlLabel: 'Profile URL',
    urlPlaceholder: 'https://www.instagram.com/vedantainternational',
    allowedHosts: ['instagram.com', 'instagr.am'],
    brandColor: '#DD2A7B',
    hoverStyle: { background: 'linear-gradient(135deg, #F58529 0%, #DD2A7B 50%, #8134AF 100%)' },
    iconKey: 'instagram',
  },
  {
    key: 'facebook',
    label: 'Facebook',
    handlePlaceholder: '@vedantainternational',
    urlLabel: 'Page URL',
    urlPlaceholder: 'https://www.facebook.com/vedantainternational',
    allowedHosts: ['facebook.com', 'fb.com', 'fb.me'],
    brandColor: '#1877F2',
    hoverStyle: { backgroundColor: '#1877F2' },
    iconKey: 'facebook',
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    handlePlaceholder: 'vedantainternational',
    urlLabel: 'Company URL',
    urlPlaceholder: 'https://www.linkedin.com/company/vedantainternational',
    allowedHosts: ['linkedin.com'],
    brandColor: '#0A66C2',
    hoverStyle: { backgroundColor: '#0A66C2' },
    iconKey: 'linkedin',
  },
  {
    key: 'youtube',
    label: 'YouTube',
    handlePlaceholder: '@vedantainternational',
    urlLabel: 'Channel URL',
    urlPlaceholder: 'https://www.youtube.com/@vedantainternational',
    allowedHosts: ['youtube.com', 'youtu.be'],
    brandColor: '#FF0000',
    hoverStyle: { backgroundColor: '#FF0000' },
    iconKey: 'youtube',
  },
  {
    key: 'twitter',
    label: 'X (Twitter)',
    handlePlaceholder: '@vedantaexport',
    urlLabel: 'Profile URL',
    urlPlaceholder: 'https://x.com/vedantainternational',
    allowedHosts: ['x.com', 'twitter.com'],
    brandColor: '#0F1419',
    hoverStyle: { backgroundColor: '#0F1419' },
    iconKey: 'twitter',
  },
  {
    key: 'pinterest',
    label: 'Pinterest',
    handlePlaceholder: '@vedantainternational',
    urlLabel: 'Profile URL',
    urlPlaceholder: 'https://www.pinterest.com/vedantainternational',
    allowedHosts: ['pinterest.com', 'pin.it'],
    brandColor: '#E60023',
    hoverStyle: { backgroundColor: '#E60023' },
    iconKey: 'pinterest',
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    handlePlaceholder: '+91 98765 43210',
    urlLabel: 'WhatsApp Business Number or wa.me URL',
    urlPlaceholder: '+91 98765 43210',
    allowedHosts: ['wa.me', 'whatsapp.com', 'api.whatsapp.com'],
    brandColor: '#25D366',
    hoverStyle: { backgroundColor: '#25D366' },
    iconKey: 'whatsapp',
  },
];

const CUSTOM_ICONS = [
  { key: 'globe', label: 'Globe' },
  { key: 'share', label: 'Share' },
  { key: 'send', label: 'Telegram / Send' },
  { key: 'message', label: 'Chat / Forum' },
  { key: 'link', label: 'External Link' },
];

function renderPlatformIcon(iconKey: string, className = 'h-4 w-4') {
  switch (iconKey) {
    case 'instagram':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      );
    case 'facebook':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
          <path d="M6.94 5a2 2 0 1 1-4-.002 2 2 0 0 1 4 .002zM7 8.48H3V21h4V8.48zm6.32 0H9.34V21h3.94v-6.57c0-3.66 4.77-4 4.77 0V21H22v-7.93c0-6.17-7.06-5.94-8.72-2.91l.04-1.68z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case 'twitter':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'pinterest':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12.017 2C6.486 2 2 6.486 2 12.017c0 4.242 2.636 7.868 6.354 9.327-.087-.793-.167-2.01.035-2.875.182-.78 1.174-4.977 1.174-4.977s-.3-.599-.3-1.485c0-1.391.806-2.43 1.81-2.43.854 0 1.266.641 1.266 1.409 0 .858-.546 2.141-.829 3.331-.236.998.501 1.812 1.485 1.812 1.783 0 3.153-1.88 3.153-4.593 0-2.401-1.725-4.08-4.189-4.08-2.853 0-4.528 2.14-4.528 4.352 0 .862.332 1.786.746 2.288.082.099.094.186.069.287-.076.316-.246.998-.279 1.137-.044.183-.146.222-.337.134-1.256-.585-2.041-2.42-2.041-3.895 0-3.172 2.304-6.084 6.643-6.084 3.488 0 6.198 2.485 6.198 5.806 0 3.465-2.185 6.254-5.219 6.254-1.019 0-1.977-.53-2.305-1.156l-.627 2.388c-.227.874-.841 1.97-1.252 2.639.942.291 1.944.449 2.984.449 5.531 0 10.017-4.486 10.017-10.017S17.548 2 12.017 2z" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor">
          <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.516.078-1.172.109-1.891-.125-.438-.141-1-.328-1.719-.641-3.016-1.297-4.984-4.328-5.141-4.531-.141-.203-1.234-1.641-1.234-3.125s.781-2.219 1.063-2.516c.281-.297.609-.375.813-.375.203 0 .406 0 .578.016.188.016.438-.078.688.516.25.609.859 2.094.938 2.25.078.156.125.344.031.547-.094.203-.141.328-.297.5-.156.172-.313.391-.453.516-.156.141-.313.297-.141.594.172.297.781 1.281 1.672 2.078 1.156 1.031 2.125 1.344 2.422 1.5.297.156.469.125.641-.078.172-.203.75-.875.953-1.172.203-.297.406-.25.672-.141.281.109 1.75.828 2.047.969.297.156.5.219.578.344.078.125.078.734-.172 1.438z" />
        </svg>
      );
    case 'send':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="22" y1="2" x2="11" y2="13" />
          <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
      );
    case 'message':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case 'share':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
          <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
        </svg>
      );
    case 'link':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      );
    default:
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      );
  }
}

function buildWhatsappHref(value: string) {
  const str = String(value || '').trim();
  if (!str) return '';
  if (/^https?:\/\//i.test(str)) {
    try {
      const p = new URL(str);
      const h = p.hostname.toLowerCase();
      if (['wa.me', 'whatsapp.com', 'api.whatsapp.com'].some((d) => h === d || h.endsWith(`.${d}`))) return p.toString();
      return '';
    } catch {
      return '';
    }
  }
  if (!/^[+\d\s().-]+$/.test(str)) return '';
  const digits = str.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? `https://wa.me/${digits}` : '';
}

function validateAccount(acc: SocialAccount): string | null {
  if (!acc.platformName.trim()) return 'Platform name is required.';
  const url = acc.url.trim();
  if (!url) return null;
  if (acc.platformKey === 'whatsapp') {
    return buildWhatsappHref(url) ? null : 'Enter a valid WhatsApp Business number (7–15 digits) or wa.me URL.';
  }
  const preset = PRESETS.find((p) => p.key === acc.platformKey);
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `${acc.platformName} URL must start with https:// or http://.`;
    }
    if (preset && !preset.allowedHosts.some((d) => host === d || host.endsWith(`.${d}`))) {
      return `Enter a valid ${preset.label} URL (e.g. ${preset.urlPlaceholder}).`;
    }
    return null;
  } catch {
    return `Enter a valid URL starting with https:// (e.g. ${preset?.urlPlaceholder || 'https://example.com/profile'}).`;
  }
}

export function SocialMediaPage() {
  const [state, setState] = useState<{
    draft: SocialMediaConfig;
    published: SocialMediaConfig;
    hasUnpublishedChanges: boolean;
    updatedAt?: string;
    publishedAt?: string | null;
  } | null>(null);
  const [draft, setDraft] = useState<SocialMediaConfig | null>(null);
  const [hasUnsavedLocal, setHasUnsavedLocal] = useState(false);
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add / Edit Modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<SocialAccount | null>(null);
  const [editorError, setEditorError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<SocialAccount | null>(null);

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const load = async () => {
    const res = await apiRequest<any>('/api/social');
    setState(res);
    setDraft(res.draft);
    setHasUnsavedLocal(false);
    setItemErrors({});
  };

  useEffect(() => {
    load();
  }, []);

  const persistAndPublish = async (nextDraft: SocialMediaConfig, autoPublish = true): Promise<void> => {
    const errs: Record<string, string> = {};
    nextDraft.accounts.forEach((acc) => {
      const e = validateAccount(acc);
      if (e) errs[acc.id] = e;
    });
    if (Object.keys(errs).length > 0) {
      setItemErrors(errs);
      showToast(Object.values(errs)[0], 'err');
      return;
    }

    if (autoPublish) setPublishing(true);
    else setSaving(true);

    try {
      const approvalPayload = {
        title: 'Social Media Handles & Footer Icons Update',
        targetType: 'site_configs',
        targetId: 'social_media_config',
        pageSlug: 'home',
        pageName: 'Social Media',
        sectionId: 'social_media',
        sectionName: 'Social Media Handles & Footer Icons',
        previewSlug: 'home',
        payload: { configs: { social_media_config: nextDraft } },
      };
      if (autoPublish) {
        await apiRequest('/api/publishing-manager/submit', { method: 'POST', json: approvalPayload });
        showToast('Social media changes submitted for Approval in Content Approval & Publishing Manager!');
      } else {
        await apiRequest('/api/publishing-manager/save-draft', { method: 'POST', json: approvalPayload });
        showToast('Social media changes saved to Drafts!');
      }
      await load();
    } catch (err: any) {
      showToast(err.message || 'Save failed.', 'err');
    } finally {
      setSaving(false);
      setPublishing(false);
    }
  };

  const openAddModal = (presetKey: PresetKey) => {
    const preset = PRESETS.find((p) => p.key === presetKey);
    setEditingAccount({
      id: `soc_${presetKey}_${Date.now().toString(36)}`,
      platformKey: presetKey,
      platformName: preset ? preset.label : '',
      handle: '',
      url: '',
      iconKey: preset ? preset.iconKey : 'globe',
      brandColor: preset ? preset.brandColor : '#0088C8',
      enabled: true,
    });
    setEditorError('');
    setEditorOpen(true);
  };

  const openEditModal = (acc: SocialAccount) => {
    setEditingAccount({ ...acc });
    setEditorError('');
    setEditorOpen(true);
  };

  const handleSaveModal = () => {
    if (!editingAccount || !draft) return;
    const cleaned: SocialAccount = {
      ...editingAccount,
      platformName: editingAccount.platformName.trim(),
      handle: editingAccount.handle.trim(),
      url: editingAccount.url.trim(),
      enabled: editingAccount.url.trim() ? editingAccount.enabled : false,
    };
    const err = validateAccount(cleaned);
    if (err) {
      setEditorError(err);
      return;
    }
    const exists = draft.accounts.some((a) => a.id === cleaned.id);
    const nextAccounts = exists
      ? draft.accounts.map((a) => (a.id === cleaned.id ? cleaned : a))
      : [...draft.accounts, cleaned];
    setDraft({ ...draft, accounts: nextAccounts });
    setHasUnsavedLocal(true);
    setEditorOpen(false);
    setEditingAccount(null);
  };

  const moveAccount = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const target = idx + dir;
    if (target < 0 || target >= draft.accounts.length) return;
    const next = [...draft.accounts];
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, accounts: next });
    setHasUnsavedLocal(true);
  };

  const activePreviewAccounts = useMemo(() => {
    if (!draft) return [];
    return draft.accounts
      .map((acc) => {
        const href = acc.platformKey === 'whatsapp' ? buildWhatsappHref(acc.url) : acc.url.trim();
        const valid = !validateAccount(acc) && Boolean(href);
        const preset = PRESETS.find((p) => p.key === acc.platformKey);
        return {
          acc,
          href,
          isShown: acc.enabled && valid,
          hoverStyle: preset?.hoverStyle || { backgroundColor: acc.brandColor || '#0088C8' },
        };
      })
      .filter((x) => x.isShown);
  }, [draft]);

  if (!state || !draft) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading Social Media Management...</div>;
  }

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-lg ${
            toast.type === 'err' ? 'bg-red-600' : 'bg-slate-900'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Share2 className="h-5 w-5 text-sky-600" />
          Social Media Management
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Add, edit, reorder, enable/disable, or delete social media handles (Instagram, Facebook, LinkedIn, YouTube, X, Pinterest, WhatsApp, or custom platforms).
        </p>
      </div>

      <PublishBar
        hasUnsavedLocal={hasUnsavedLocal}
        hasUnpublishedDraft={state.hasUnpublishedChanges}
        saving={saving}
        publishing={publishing}
        lastSavedAt={state.updatedAt}
        lastPublishedAt={state.publishedAt}
        onSaveDraft={() => persistAndPublish(draft, false)}
        onPreview={() => window.open('/api/preview/render/home?mode=draft', '_blank')}
        onPublish={() => persistAndPublish(draft, true)}
        onCancelLocal={() => {
          setDraft(state.draft);
          setHasUnsavedLocal(false);
          setItemErrors({});
          showToast('Reverted unsaved edits to last saved draft.');
        }}
        onResetToPublished={async () => {
          await apiRequest('/api/social/reset', { method: 'POST' });
          await load();
          showToast('Reset to previously saved live settings.');
        }}
        publishConfirmMessage="Submit your Social Media handle updates to the Content Approval & Publishing Manager? Nothing updates on the live footer until approved."
      />

      {/* Quick-Add Social Platform Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Add Social Media Account</h2>
            <p className="text-[11px] text-slate-500">
              Add multiple accounts or custom platforms. Only enabled entries with valid URLs appear in the live footer.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAddModal('custom')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" /> Add Custom Platform
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => openAddModal(preset.key)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 transition"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-lg text-white" style={preset.hoverStyle}>
                {renderPlatformIcon(preset.iconKey, 'h-3.5 w-3.5')}
              </span>
              + {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12 items-start">
        {/* Left: Configured Accounts List */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <label className="block text-xs font-bold text-slate-800 mb-1.5">Footer Section Heading</label>
            <input
              type="text"
              maxLength={60}
              value={draft.sectionTitle}
              onChange={(e) => {
                setDraft({ ...draft, sectionTitle: e.target.value });
                setHasUnsavedLocal(true);
              }}
              placeholder="Follow Us"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {draft.accounts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">No social media accounts configured yet</p>
              <p className="text-xs text-slate-500">
                Click any platform button above (Instagram, Facebook, LinkedIn, YouTube, X, Pinterest, WhatsApp, or Custom) to add your official handle.
              </p>
            </div>
          ) : (
            draft.accounts.map((acc, idx) => {
              const preset = PRESETS.find((p) => p.key === acc.platformKey);
              const err = itemErrors[acc.id] || validateAccount(acc);
              const href = acc.platformKey === 'whatsapp' ? buildWhatsappHref(acc.url) : acc.url.trim();
              const isLive = acc.enabled && Boolean(href) && !err;

              return (
                <div
                  key={acc.id}
                  className={`rounded-2xl border bg-white p-4 space-y-3 transition ${
                    err ? 'border-red-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                        style={preset?.hoverStyle || { backgroundColor: acc.brandColor || '#0088C8' }}
                      >
                        {renderPlatformIcon(acc.iconKey, 'h-4 w-4')}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900">{acc.platformName}</span>
                          {acc.handle && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              {acc.handle}
                            </span>
                          )}
                          {isLive ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" /> Active in Footer
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                              <EyeOff className="h-3 w-3" /> {!acc.url.trim() ? 'No URL Added (Hidden)' : 'Disabled (Hidden)'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 truncate max-w-md mt-0.5">
                          {acc.url || 'No profile URL added'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveAccount(idx, -1)}
                        title="Move Up"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.accounts.length - 1}
                        onClick={() => moveAccount(idx, 1)}
                        title="Move Down"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(acc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(acc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>

                  {err && (
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-red-600">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {err}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <label
                      className={`inline-flex items-center gap-2 text-xs font-semibold ${
                        !acc.url.trim() ? 'cursor-not-allowed text-slate-400' : 'cursor-pointer text-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!acc.url.trim()}
                        checked={acc.enabled && Boolean(acc.url.trim())}
                        onChange={(e) => {
                          const next = draft.accounts.map((a) =>
                            a.id === acc.id ? { ...a, enabled: e.target.checked } : a
                          );
                          setDraft({ ...draft, accounts: next });
                          setHasUnsavedLocal(true);
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-sky-600"
                      />
                      Enable on Live Footer
                    </label>

                    {href && !err && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 hover:underline"
                      >
                        Open Profile <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right: Live Footer Preview */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-36">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Footer “Follow Us” Preview</h3>
                <p className="text-[11px] text-slate-500">Order &amp; visibility match the live website footer.</p>
              </div>
              <button
                type="button"
                onClick={() => window.open('/api/preview/render/home?mode=draft', '_blank')}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Eye className="h-3.5 w-3.5 text-sky-600" /> Full Site
              </button>
            </div>

            <div className="rounded-2xl border border-white bg-[#C8E0F0] p-6 text-[#243447] shadow-inner">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0088C8] mb-1">
                Vedanta International Footer Preview
              </div>
              <h4 className="text-lg font-semibold text-[#123D64] mb-3">
                {draft.sectionTitle.trim() || 'Follow Us'}
              </h4>

              {activePreviewAccounts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#123D64]/25 bg-white/60 px-4 py-4 text-xs text-[#243447]">
                  No active social icons yet. Add an account with a valid URL and enable it to display here.
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5">
                  {activePreviewAccounts.map(({ acc, href, hoverStyle }) => {
                    const isHover = hoveredId === acc.id;
                    return (
                      <a
                        key={acc.id}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`${acc.platformName}${acc.handle ? ` (${acc.handle})` : ''}`}
                        onMouseEnter={() => setHoveredId(acc.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        style={{
                          ...(isHover ? hoverStyle : { backgroundColor: '#FFFFFF', color: '#123D64' }),
                          transform: isHover ? 'translateY(-3px) scale(1.06)' : 'translateY(0) scale(1)',
                          boxShadow: isHover ? `0 6px 16px ${acc.brandColor}55` : '0 2px 8px rgba(18, 61, 100, 0.08)',
                        }}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#123D64]/15 transition-all duration-200"
                      >
                        {renderPlatformIcon(acc.iconKey, 'h-4 w-4')}
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {editorOpen && editingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
                  style={
                    PRESETS.find((p) => p.key === editingAccount.platformKey)?.hoverStyle || {
                      backgroundColor: editingAccount.brandColor || '#0088C8',
                    }
                  }
                >
                  {renderPlatformIcon(editingAccount.iconKey, 'h-4 w-4')}
                </span>
                <h3 className="text-sm font-bold text-slate-900">
                  {draft.accounts.some((a) => a.id === editingAccount.id) ? 'Edit Social Media Account' : 'Add Social Media Account'}
                </h3>
              </div>
              <button type="button" onClick={() => setEditorOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Platform Name *</label>
                  <input
                    type="text"
                    value={editingAccount.platformName}
                    onChange={(e) => setEditingAccount({ ...editingAccount, platformName: e.target.value })}
                    placeholder="e.g. Instagram or Telegram"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Username / Handle</label>
                  <input
                    type="text"
                    value={editingAccount.handle}
                    onChange={(e) => setEditingAccount({ ...editingAccount, handle: e.target.value })}
                    placeholder={PRESETS.find((p) => p.key === editingAccount.platformKey)?.handlePlaceholder || '@vedanta'}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {PRESETS.find((p) => p.key === editingAccount.platformKey)?.urlLabel || 'Profile URL'}
                </label>
                <input
                  type={editingAccount.platformKey === 'whatsapp' ? 'tel' : 'url'}
                  value={editingAccount.url}
                  onChange={(e) => setEditingAccount({ ...editingAccount, url: e.target.value })}
                  placeholder={PRESETS.find((p) => p.key === editingAccount.platformKey)?.urlPlaceholder || 'https://...'}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>

              {editingAccount.platformKey === 'custom' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Platform Icon</label>
                    <select
                      value={editingAccount.iconKey}
                      onChange={(e) => setEditingAccount({ ...editingAccount, iconKey: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    >
                      {CUSTOM_ICONS.map((ic) => (
                        <option key={ic.key} value={ic.key}>
                          {ic.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Brand Hover Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={editingAccount.brandColor}
                        onChange={(e) => setEditingAccount({ ...editingAccount, brandColor: e.target.value })}
                        className="h-8 w-10 rounded border border-slate-200"
                      />
                      <input
                        type="text"
                        value={editingAccount.brandColor}
                        onChange={(e) => setEditingAccount({ ...editingAccount, brandColor: e.target.value })}
                        className="flex-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={editingAccount.enabled}
                  onChange={(e) => setEditingAccount({ ...editingAccount, enabled: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600"
                />
                Enable this account on website footer (requires valid URL)
              </label>

              {editorError && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {editorError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveModal}
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Apply Changes
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Social Media Account?"
        message={`Remove "${deleteTarget?.platformName}"${deleteTarget?.handle ? ` (${deleteTarget.handle})` : ''} from Social Media Management? Remember to Publish to update the live footer.`}
        confirmLabel="Delete Account"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          setDraft({
            ...draft,
            accounts: draft.accounts.filter((a) => a.id !== deleteTarget.id),
          });
          setHasUnsavedLocal(true);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
