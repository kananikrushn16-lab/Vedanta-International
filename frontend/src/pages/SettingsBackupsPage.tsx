import React, { useEffect, useState } from 'react';
import {
  Settings, Database, History, Shield, Download, RotateCcw, Upload,
  Plus, Trash2, Eye, Lock, Activity, Image as ImageIcon, X, Bell, Mail, Phone, Save
} from 'lucide-react';
import { apiRequest, resolveAssetUrl } from '../api/client';
import { PublishBar } from '../components/PublishBar';
import { MediaPickerModal } from '../components/MediaPickerModal';
import { ConfirmModal } from '../components/ConfirmModal';

export function SettingsBackupsPage() {
  const [tab, setTab] = useState<'settings' | 'backups' | 'versions' | 'security'>('settings');
  const [settingsState, setSettingsState] = useState<any>(null);
  const [settingsDraft, setSettingsDraft] = useState<any>({});
  const [hasUnsavedLocal, setHasUnsavedLocal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [mediaField, setMediaField] = useState<'logo' | 'favicon' | null>(null);

  // Backups & Versions
  const [backups, setBackups] = useState<any[]>([]);
  const [versions, setVersions] = useState<any[]>([]);
  const [versionFilter, setVersionFilter] = useState('all');
  const [backupLabel, setBackupLabel] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<any>(null);
  const [previewVersion, setPreviewVersion] = useState<any>(null);

  // Security & Logs
  const [logs, setLogs] = useState<any[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [inqSettings, setInqSettings] = useState<{
    receivingEmail: string;
    receivingMobile: string;
    emailNotificationsEnabled: boolean;
    mobileNotificationsEnabled: boolean;
  }>({
    receivingEmail: 'export@vedantainternational.com',
    receivingMobile: '+91 6355925557',
    emailNotificationsEnabled: true,
    mobileNotificationsEnabled: true,
  });
  const [savingInqSettings, setSavingInqSettings] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const loadSettings = async () => {
    const [res, inqRes] = await Promise.all([
      apiRequest<any>('/api/settings'),
      apiRequest<{ settings: any }>('/api/inquiries/settings').catch(() => ({ settings: null })),
    ]);
    setSettingsState(res.settings);
    setSettingsDraft(res.settings?.draft || {});
    if (inqRes?.settings) setInqSettings(inqRes.settings);
    setHasUnsavedLocal(false);
  };

  const handleSaveInquiryDestinations = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = String(inqSettings.receivingEmail || '').trim();
    const whatsapp = String(inqSettings.receivingMobile || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('Please enter a valid receiving email address.');
      return;
    }
    const digits = whatsapp.replace(/\D/g, '');
    if (!whatsapp || digits.length < 7 || digits.length > 16) {
      showToast('Please enter a valid WhatsApp number (e.g. +91 6355925557).');
      return;
    }
    setSavingInqSettings(true);
    try {
      const r = await apiRequest<{ settings: any }>('/api/inquiries/settings', {
        method: 'PUT',
        json: {
          receivingEmail: email,
          receivingMobile: whatsapp,
          receivingWhatsapp: whatsapp,
          emailNotificationsEnabled: inqSettings.emailNotificationsEnabled,
          mobileNotificationsEnabled: inqSettings.mobileNotificationsEnabled,
        },
      });
      if (r.settings) setInqSettings(r.settings);
      showToast('Inquiry WhatsApp Number & Email Address saved!');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save inquiry notification settings.');
    } finally {
      setSavingInqSettings(false);
    }
  };

  const loadBackupsAndVersions = async () => {
    const res = await apiRequest<any>(`/api/backups?entityType=${versionFilter}`);
    setBackups(res.backups || []);
    setVersions(res.versions || []);
  };

  const loadLogs = async () => {
    const res = await apiRequest<{ logs: any[] }>(`/api/settings/activity-logs?q=${encodeURIComponent(logSearch)}`);
    setLogs(res.logs);
  };

  useEffect(() => {
    loadSettings();
    loadBackupsAndVersions();
    loadLogs();
  }, []);

  useEffect(() => {
    loadBackupsAndVersions();
  }, [versionFilter]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwMsg({ type: 'err', text: 'New passwords do not match.' });
      return;
    }
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        json: { currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword },
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwMsg({ type: 'ok', text: 'Password updated securely.' });
      loadLogs();
    } catch (err: any) {
      setPwMsg({ type: 'err', text: err.message || 'Password update failed.' });
    }
  };

  if (!settingsState) return <div className="p-8 text-center text-sm text-slate-500">Loading settings &amp; backups...</div>;

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      <div>
        <h1 className="text-xl font-bold text-slate-900">Website Settings, Backups &amp; Security</h1>
        <p className="text-xs text-slate-500">Manage site identity, contact details, backups, version history, password security, and admin logs.</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'settings', label: 'Website Settings', icon: Settings },
          { id: 'backups', label: `Backups & Restore (${backups.length})`, icon: Database },
          { id: 'versions', label: `Version History (${versions.length})`, icon: History },
          { id: 'security', label: 'Security & Activity Logs', icon: Shield },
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

      {/* TAB 1: WEBSITE SETTINGS */}
      {tab === 'settings' && (
        <div className="space-y-4">
          <PublishBar
            hasUnsavedLocal={hasUnsavedLocal}
            hasUnpublishedDraft={Boolean(settingsState.hasUnpublishedChanges)}
            saving={saving}
            publishing={publishing}
            lastSavedAt={settingsState.updatedAt}
            lastPublishedAt={settingsState.publishedAt}
            onSaveDraft={async () => {
              setSaving(true);
              try {
                await apiRequest('/api/publishing-manager/save-draft', {
                  method: 'POST',
                  json: {
                    title: 'Website Settings Update',
                    targetType: 'site_configs',
                    targetId: 'website_settings',
                    pageSlug: 'contact',
                    pageName: 'Website Settings',
                    sectionId: 'website_settings',
                    sectionName: 'Brand Identity & Website Settings',
                    previewSlug: 'contact',
                    payload: { configs: { website_settings: settingsDraft } },
                  },
                });
                await loadSettings();
                showToast('Website Settings saved to Drafts!');
              } finally {
                setSaving(false);
              }
            }}
            onPreview={() => window.open('/api/preview/render/contact?mode=draft', '_blank')}
            onPublish={async () => {
              setPublishing(true);
              try {
                await apiRequest('/api/publishing-manager/submit', {
                  method: 'POST',
                  json: {
                    title: 'Website Settings Update',
                    targetType: 'site_configs',
                    targetId: 'website_settings',
                    pageSlug: 'contact',
                    pageName: 'Website Settings',
                    sectionId: 'website_settings',
                    sectionName: 'Brand Identity & Website Settings',
                    previewSlug: 'contact',
                    payload: { configs: { website_settings: settingsDraft } },
                  },
                });
                await loadSettings();
                showToast('Website Settings submitted for Approval!');
              } finally {
                setPublishing(false);
              }
            }}
            onCancelLocal={loadSettings}
            onResetToPublished={async () => {
              await apiRequest('/api/settings/discard', { method: 'POST' });
              await loadSettings();
              showToast('Reset Website Settings to published state.');
            }}
          />

          <form
            onSubmit={handleSaveInquiryDestinations}
            className="rounded-2xl border border-sky-200 bg-white p-5 space-y-4 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-[#123D64] flex items-center gap-2">
                  <Bell className="h-4 w-4 text-sky-600" />
                  Inquiry Notification Settings (WhatsApp Number &amp; Email Address)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Automatically send every customer inquiry submitted on the website to this WhatsApp number and Email address.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingInqSettings}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#078BC7] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3765] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingInqSettings ? 'Saving...' : 'Save WhatsApp & Email'}
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="settingsWhatsappNumber" className="text-xs font-bold text-[#0B3765] flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-emerald-600" /> Receiving WhatsApp Number
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inqSettings.mobileNotificationsEnabled !== false}
                      onChange={(e) => setInqSettings((s) => ({ ...s, mobileNotificationsEnabled: e.target.checked }))}
                    />
                    Active
                  </label>
                </div>
                <input
                  id="settingsWhatsappNumber"
                  type="tel"
                  required
                  value={inqSettings.receivingMobile}
                  onChange={(e) => setInqSettings((s) => ({ ...s, receivingMobile: e.target.value }))}
                  placeholder="+91 6355925557"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-semibold text-slate-900"
                />
              </div>
              <div className="rounded-xl border border-sky-200/70 bg-sky-50/40 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="settingsReceivingEmail" className="text-xs font-bold text-[#0B3765] flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-sky-600" /> Receiving Email Address
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inqSettings.emailNotificationsEnabled !== false}
                      onChange={(e) => setInqSettings((s) => ({ ...s, emailNotificationsEnabled: e.target.checked }))}
                    />
                    Active
                  </label>
                </div>
                <input
                  id="settingsReceivingEmail"
                  type="email"
                  required
                  value={inqSettings.receivingEmail}
                  onChange={(e) => setInqSettings((s) => ({ ...s, receivingEmail: e.target.value }))}
                  placeholder="export@vedantainternational.com"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                />
              </div>
            </div>
          </form>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Brand Identity &amp; Logos</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs font-semibold text-slate-700 mb-2">Website Logo</div>
                  {settingsDraft.logo && <img src={resolveAssetUrl(settingsDraft.logo)} alt="Logo" className="h-10 mb-2 object-contain" />}
                  <button
                    type="button"
                    onClick={() => setMediaField('logo')}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Change Logo
                  </button>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs font-semibold text-slate-700 mb-2">Favicon</div>
                  {settingsDraft.favicon && <img src={resolveAssetUrl(settingsDraft.favicon)} alt="Favicon" className="h-10 mb-2 object-contain" />}
                  <button
                    type="button"
                    onClick={() => setMediaField('favicon')}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Change Favicon
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ['websiteName', 'Website Name'],
                  ['tagline', 'Tagline'],
                  ['websiteUrl', 'Public Website URL'],
                  ['timeZone', 'Website Time Zone'],
                  ['defaultLanguage', 'Default Language Code'],
                ].map(([f, lbl]) => (
                  <div key={f}>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">{lbl}</label>
                    <input
                      type="text"
                      value={settingsDraft[f] || ''}
                      onChange={(e) => {
                        setSettingsDraft({ ...settingsDraft, [f]: e.target.value });
                        setHasUnsavedLocal(true);
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Contact Details &amp; Trade Desk</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ['contactEmail', 'Primary Contact Email'],
                  ['secondaryEmail', 'Secondary Trade Email'],
                  ['phoneNumber', 'Phone Number'],
                  ['whatsappNumber', 'WhatsApp Number'],
                  ['operatingHours', 'Operating Hours'],
                ].map(([f, lbl]) => (
                  <div key={f}>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">{lbl}</label>
                    <input
                      type="text"
                      value={settingsDraft[f] || ''}
                      onChange={(e) => {
                        setSettingsDraft({ ...settingsDraft, [f]: e.target.value });
                        setHasUnsavedLocal(true);
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Address</label>
                <input
                  type="text"
                  value={settingsDraft.address || ''}
                  onChange={(e) => {
                    setSettingsDraft({ ...settingsDraft, address: e.target.value });
                    setHasUnsavedLocal(true);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Primary Ports of Loading</label>
                <input
                  type="text"
                  value={settingsDraft.portsOfLoading || ''}
                  onChange={(e) => {
                    setSettingsDraft({ ...settingsDraft, portsOfLoading: e.target.value });
                    setHasUnsavedLocal(true);
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BACKUPS & RESTORE */}
      {tab === 'backups' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <input
                type="text"
                value={backupLabel}
                onChange={(e) => setBackupLabel(e.target.value)}
                placeholder="Backup label (e.g. Before festive catalog update)"
                className="flex-1 min-w-[220px] rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  await apiRequest('/api/backups/create', {
                    method: 'POST',
                    json: { label: backupLabel || 'Manual Admin Backup' },
                  });
                  setBackupLabel('');
                  await loadBackupsAndVersions();
                  showToast('Manual backup created!');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Plus className="h-4 w-4" /> Create Manual Backup
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              <Upload className="h-4 w-4 text-sky-600" />
              <span>Upload &amp; Restore Backup JSON</span>
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (!window.confirm(`Restore backup from "${file.name}"? A pre-restore safety backup will be created first.`)) return;
                  const form = new FormData();
                  form.append('file', file);
                  await apiRequest('/api/backups/restore-upload', { method: 'POST', body: form });
                  await loadBackupsAndVersions();
                  showToast('Backup uploaded and restored!');
                }}
              />
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Backup Label</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Size</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">No backups saved yet.</td>
                  </tr>
                ) : (
                  backups.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{b.label}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${b.backup_type === 'automatic' ? 'bg-slate-100 text-slate-700' : 'bg-sky-100 text-sky-800'}`}>
                          {b.backup_type}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono">{Math.round(b.file_size / 1024)} KB</td>
                      <td className="px-4 py-3 text-slate-500">{new Date(b.created_at).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <a
                            href={`/api/backups/${b.id}/download`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5" /> Download
                          </a>
                          <button
                            type="button"
                            onClick={() => setRestoreTarget(b)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Restore
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/backups/${b.id}`, { method: 'DELETE' });
                              await loadBackupsAndVersions();
                            }}
                            className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: VERSION HISTORY */}
      {tab === 'versions' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Content, Image, Design &amp; SEO Change History</h3>
            <select
              value={versionFilter}
              onChange={(e) => setVersionFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="all">All Changes</option>
              <option value="page">Page Content &amp; Sections</option>
              <option value="product">Products</option>
              <option value="blog">Blogs</option>
              <option value="design">Design, Header &amp; Footer</option>
              <option value="seo">Global SEO</option>
              <option value="settings">Website Settings</option>
            </select>
          </div>

          <div className="divide-y divide-slate-100">
            {versions.map((v) => (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600 mr-2">
                    {v.entity_type}
                  </span>
                  <span className="font-bold text-slate-900">{v.entity_label}</span>
                  <span className="text-slate-600"> — {v.changed_summary}</span>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {new Date(v.created_at).toLocaleString()} • {v.action} by {v.created_by}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{ version: any }>(`/api/backups/versions/${v.id}`);
                      setPreviewVersion(res.version);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5 text-sky-600" /> Preview
                  </button>
                  {v.entity_type !== 'system' && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Restore "${v.entity_label}" to this previous version?`)) return;
                        await apiRequest(`/api/backups/versions/${v.id}/restore`, { method: 'POST' });
                        showToast(`Restored "${v.entity_label}" into draft.`);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 font-semibold text-sky-800 hover:bg-sky-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: SECURITY & ACTIVITY LOGS */}
      {tab === 'security' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Lock className="h-4 w-4 text-sky-600" /> Change Admin Password
            </div>
            <p className="text-xs text-slate-500">
              Minimum 10 characters with uppercase, lowercase, number, and special character. Updating your password revokes other active sessions.
            </p>
            {pwMsg && (
              <div className={`rounded-xl p-3 text-xs ${pwMsg.type === 'ok' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
                {pwMsg.text}
              </div>
            )}
            <form onSubmit={handlePasswordChange} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">New Strong Password</label>
                <input
                  type="password"
                  required
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <button type="submit" className="w-full rounded-xl bg-sky-600 py-2 font-semibold text-white hover:bg-sky-700">
                Update Password
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Activity className="h-4 w-4 text-sky-600" /> Admin Security &amp; Activity Logs
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter logs..."
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={loadLogs}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Search
                </button>
              </div>
            </div>

            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 text-xs">
              {logs.map((l) => (
                <div key={l.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <span className="font-bold text-slate-900">{l.action}</span>
                    <div className="text-slate-600">{l.details}</div>
                  </div>
                  <div className="text-right shrink-0 text-[11px] text-slate-400">
                    <div>{l.user_email} • {l.ip_address}</div>
                    <div>{new Date(l.created_at).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Restore Backup Confirmation */}
      <ConfirmModal
        open={Boolean(restoreTarget)}
        title="Restore Website Backup?"
        message={`Restoring "${restoreTarget?.label}" will replace current draft and published pages, products, blogs, design, and SEO settings with this backup. An automatic safety backup will be created before restoring.`}
        confirmLabel="Restore Backup"
        danger
        onCancel={() => setRestoreTarget(null)}
        onConfirm={async () => {
          if (!restoreTarget) return;
          await apiRequest(`/api/backups/${restoreTarget.id}/restore`, { method: 'POST' });
          setRestoreTarget(null);
          await loadSettings();
          await loadBackupsAndVersions();
          showToast('Backup restored successfully!');
        }}
      />

      {/* Preview Version Modal */}
      {previewVersion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Version Snapshot Preview — {previewVersion.entity_label}
              </h3>
              <button onClick={() => setPreviewVersion(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <pre className="mt-4 flex-1 overflow-auto rounded-xl bg-slate-900 p-4 text-[11px] text-sky-200">
              {JSON.stringify(previewVersion.snapshot, null, 2)}
            </pre>
          </div>
        </div>
      )}

      <MediaPickerModal
        open={Boolean(mediaField)}
        currentImageUrl={mediaField ? settingsDraft[mediaField] : undefined}
        onClose={() => setMediaField(null)}
        onSelect={(file) => {
          if (mediaField) {
            setSettingsDraft({ ...settingsDraft, [mediaField]: file.file_path });
            setHasUnsavedLocal(true);
          }
        }}
      />
    </div>
  );
}
