import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Inbox, Search, Filter, Eye, Trash2, Mail, Phone, Globe, Clock,
  Bell, Save, RefreshCw, X, MessageSquare, ExternalLink, RotateCcw
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { ExportInquiryRecord } from '../types';
import { ConfirmModal } from '../components/ConfirmModal';

function formatDateTime(iso: string) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

const STATUS_BADGE: Record<string, string> = {
  new: 'bg-sky-100 text-sky-800 border border-sky-200',
  reviewed: 'bg-indigo-100 text-indigo-800 border border-indigo-200',
  quoted: 'bg-amber-100 text-amber-800 border border-amber-200',
  closed: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
};

export function InquiriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<'list' | 'logs' | 'settings'>(
    initialTab === 'logs' ? 'logs' : initialTab === 'settings' ? 'settings' : 'list'
  );

  const [inquiries, setInquiries] = useState<ExportInquiryRecord[]>([]);
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [whatsappLogs, setWhatsappLogs] = useState<any[]>([]);
  const [configStatus, setConfigStatus] = useState<any>(null);
  const [retryingKey, setRetryingKey] = useState<string | null>(null);
  const [testingChannels, setTestingChannels] = useState(false);
  const [settings, setSettings] = useState<{
    receivingEmail: string;
    receivingMobile: string;
    emailNotificationsEnabled: boolean;
    mobileNotificationsEnabled: boolean;
    updatedAt?: string | null;
  }>({
    receivingEmail: 'info@vedantainternational.com',
    receivingMobile: '+91 6355925557',
    emailNotificationsEnabled: true,
    mobileNotificationsEnabled: true,
    updatedAt: null,
  });

  // Search & filters
  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // UI state
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [viewInquiry, setViewInquiry] = useState<ExportInquiryRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExportInquiryRecord | null>(null);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [inqRes, notifRes, setRes] = await Promise.all([
        apiRequest<{ inquiries: ExportInquiryRecord[]; newCount?: number }>('/api/inquiries'),
        apiRequest<{ notifications: any[]; mobileNotifications?: any[]; configStatus?: any }>('/api/inquiries/notifications'),
        apiRequest<{ settings: any }>('/api/inquiries/settings').catch(() => ({ settings: null })),
      ]);
      const rows = inqRes.inquiries || [];
      setInquiries(rows);
      setEmailLogs(notifRes.notifications || []);
      setWhatsappLogs(notifRes.mobileNotifications || []);
      if (notifRes.configStatus) setConfigStatus(notifRes.configStatus);
      if (setRes?.settings) setSettings(setRes.settings);

      const viewId = searchParams.get('view');
      if (viewId) {
        const match = rows.find((r) => r.id === viewId);
        if (match) setViewInquiry(match);
      }
      window.dispatchEvent(new Event('vi-inquiries-updated'));
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const countriesList = useMemo(() => {
    const s = new Set<string>();
    inquiries.forEach((i) => {
      if (i.country && i.country.trim()) s.add(i.country.trim());
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [inquiries]);

  const filteredInquiries = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return inquiries.filter((i) => {
      if (statusFilter !== 'all' && String(i.status || '').toLowerCase() !== statusFilter) return false;
      if (countryFilter !== 'all' && String(i.country || '').trim() !== countryFilter) return false;
      if (dateFrom && String(i.created_at || '').slice(0, 10) < dateFrom) return false;
      if (dateTo && String(i.created_at || '').slice(0, 10) > dateTo) return false;
      if (q) {
        const hay = [
          i.id,
          i.full_name,
          i.company_name,
          i.email,
          i.country,
          `${i.phone_code || ''} ${i.phone_number || ''}`,
          i.product_name,
          i.message,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inquiries, searchQ, statusFilter, countryFilter, dateFrom, dateTo]);

  const newCount = useMemo(() => inquiries.filter((i) => i.status === 'new').length, [inquiries]);

  const handleStatusChange = async (id: string, nextStatus: string) => {
    try {
      await apiRequest(`/api/inquiries/${id}/status`, {
        method: 'PATCH',
        json: { status: nextStatus },
      });
      setInquiries((prev) => prev.map((r) => (r.id === id ? { ...r, status: nextStatus as any } : r)));
      if (viewInquiry?.id === id) {
        setViewInquiry((prev) => (prev ? { ...prev, status: nextStatus as any } : prev));
      }
      window.dispatchEvent(new Event('vi-inquiries-updated'));
      showToast(`Inquiry ${id} marked as ${nextStatus}.`);
    } catch (err: any) {
      showToast(err?.message || 'Could not update status.');
    }
  };

  const handleRetryInquiryNotification = async (inquiryId: string, channel: 'email' | 'whatsapp' | 'all' = 'all') => {
    const key = `${inquiryId}:${channel}`;
    setRetryingKey(key);
    try {
      const res = await apiRequest<{ emailResult?: any; whatsappResult?: any }>(`/api/inquiries/${inquiryId}/retry-notifications`, {
        method: 'POST',
        json: { channel },
      });
      await loadAll();
      const parts: string[] = [];
      if (res.emailResult) parts.push(`Email: ${res.emailResult.status}`);
      if (res.whatsappResult) parts.push(`WhatsApp: ${res.whatsappResult.status}`);
      showToast(`Retry finished for ${inquiryId} (${parts.join(', ')})`);
    } catch (err: any) {
      showToast(err?.message || 'Retry failed.');
    } finally {
      setRetryingKey(null);
    }
  };

  const handleRetryAllFailed = async () => {
    setRetryingKey('bulk');
    try {
      const res = await apiRequest<{ summary: any }>('/api/inquiries/notifications/retry-failed', { method: 'POST' });
      await loadAll();
      showToast(`Retried failed alerts — Email sent: ${res.summary?.emailSent || 0}/${res.summary?.emailAttempted || 0}, WhatsApp sent: ${res.summary?.whatsappSent || 0}/${res.summary?.whatsappAttempted || 0}`);
    } catch (err: any) {
      showToast(err?.message || 'Bulk retry failed.');
    } finally {
      setRetryingKey(null);
    }
  };

  const handleTestChannels = async () => {
    setTestingChannels(true);
    try {
      const res = await apiRequest<{ emailResult: any; whatsappResult: any; configStatus: any }>('/api/inquiries/test-notifications', {
        method: 'POST',
      });
      if (res.configStatus) setConfigStatus(res.configStatus);
      await loadAll();
      showToast(`Test completed — Email: ${res.emailResult?.status}, WhatsApp: ${res.whatsappResult?.status}`);
    } catch (err: any) {
      showToast(err?.message || 'Test dispatch failed.');
    } finally {
      setTestingChannels(false);
    }
  };

  const handleDeleteInquiry = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    try {
      await apiRequest(`/api/inquiries/${id}`, { method: 'DELETE' });
      setInquiries((prev) => prev.filter((r) => r.id !== id));
      if (viewInquiry?.id === id) setViewInquiry(null);
      setDeleteTarget(null);
      window.dispatchEvent(new Event('vi-inquiries-updated'));
      showToast(`Inquiry ${id} deleted.`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete inquiry.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = String(settings.receivingEmail || '').trim();
    const whatsapp = String(settings.receivingMobile || '').trim();
    const digits = whatsapp.replace(/\D/g, '');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('Please enter a valid receiving email address.');
      return;
    }
    if (!whatsapp || digits.length < 7 || digits.length > 16) {
      showToast('Please enter a valid WhatsApp number with country code (e.g. +91 6355925557).');
      return;
    }
    setSavingSettings(true);
    try {
      const res = await apiRequest<{ success: boolean; settings: any }>('/api/inquiries/settings', {
        method: 'PUT',
        json: {
          receivingEmail: email,
          receivingMobile: whatsapp,
          receivingWhatsapp: whatsapp,
          emailNotificationsEnabled: settings.emailNotificationsEnabled,
          mobileNotificationsEnabled: settings.mobileNotificationsEnabled,
        },
      });
      if (res.settings) setSettings(res.settings);
      showToast('WhatsApp number & Email notification settings saved!');
    } catch (err: any) {
      showToast(err?.message || 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const clearFilters = () => {
    setSearchQ('');
    setStatusFilter('all');
    setCountryFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  const linkedEmailForView = useMemo(
    () => (viewInquiry ? emailLogs.find((e) => e.inquiry_id === viewInquiry.id) : null),
    [viewInquiry, emailLogs]
  );
  const linkedWhatsappForView = useMemo(
    () => (viewInquiry ? whatsappLogs.find((w) => w.inquiry_id === viewInquiry.id) : null),
    [viewInquiry, whatsappLogs]
  );

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-[#123D64]">Customer Inquiries</h1>
            {newCount > 0 && (
              <span className="rounded-full bg-sky-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                {newCount} New
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Every customer inquiry is automatically saved here and dispatched to your WhatsApp ({settings.receivingMobile}) and Email ({settings.receivingEmail}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('settings');
              setSearchParams({ tab: 'settings' });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#078BC7] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3765]"
          >
            <Bell className="h-3.5 w-3.5" /> WhatsApp &amp; Email Settings
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'list', label: `All Inquiries (${inquiries.length})`, Icon: Inbox },
          { id: 'logs', label: `WhatsApp (${whatsappLogs.length}) & Email (${emailLogs.length}) Delivery Logs`, Icon: MessageSquare },
          { id: 'settings', label: 'WhatsApp & Email Receiving Settings', Icon: Bell },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id as any);
              setSearchParams(id === 'list' ? {} : { tab: id });
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === id ? 'bg-[#0B3765] text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* TAB 1: INQUIRIES LIST WITH SEARCH & FILTERS */}
      {tab === 'list' && (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(240px,1.5fr)_140px_170px_145px_145px_auto] items-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search Inquiries</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    id="inqSearchInput"
                    type="text"
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder="Name, company, email, phone, product, message..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-800 focus:border-sky-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status</label>
                <select
                  id="inqStatusFilter"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="all">All Statuses</option>
                  <option value="new">New</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="quoted">Quoted</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Country</label>
                <select
                  id="inqCountryFilter"
                  value={countryFilter}
                  onChange={(e) => setCountryFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="all">All Countries</option>
                  {countriesList.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700"
                />
              </div>

              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Filter className="h-3 w-3 text-sky-600" />
                Showing <strong className="text-slate-800">{filteredInquiries.length}</strong> of {inquiries.length} saved inquiries
              </span>
              <span>Permanently stored in database</span>
            </div>
          </div>

          {/* Inquiries Table */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
            {filteredInquiries.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                {inquiries.length === 0 ? 'No customer inquiries submitted yet.' : 'No inquiries match your current search or filter.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Date &amp; Time / Ref</th>
                      <th className="px-4 py-3 font-semibold">Customer &amp; Company</th>
                      <th className="px-4 py-3 font-semibold">Email &amp; WhatsApp / Phone</th>
                      <th className="px-4 py-3 font-semibold">Country</th>
                      <th className="px-4 py-3 font-semibold">Product Name</th>
                      <th className="px-4 py-3 font-semibold">Additional Details</th>
                      <th className="px-4 py-3 font-semibold">Alerts (Email / WA)</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredInquiries.map((inq) => (
                      <tr key={inq.id} className={inq.status === 'new' ? 'bg-sky-50/35 hover:bg-sky-50/60' : 'hover:bg-slate-50/70'}>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-900">{inq.id}</div>
                          <div className="text-[11px] text-slate-500">{formatDateTime(inq.created_at)}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{inq.full_name}</div>
                          <div className="text-slate-600">{inq.company_name || '—'}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-sky-700 font-medium">{inq.email}</div>
                          <div className="text-[11px] font-mono text-slate-700 mt-0.5">
                            {inq.phone_number ? `${inq.phone_code || ''} ${inq.phone_number}`.trim() : '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800 whitespace-nowrap">{inq.country}</td>
                        <td className="px-4 py-3 font-semibold text-[#0B3765]">{inq.product_name}</td>
                        <td className="px-4 py-3 max-w-xs text-slate-600">
                          <div className="line-clamp-2">{inq.message || '—'}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex flex-col gap-1 text-[10px]">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold uppercase w-fit ${inq.email_status === 'sent' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`} title={inq.email_error || ''}>
                              Email: {inq.email_status || 'none'}
                            </span>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold uppercase w-fit ${inq.whatsapp_status === 'sent' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`} title={inq.whatsapp_error || ''}>
                              WA: {inq.whatsapp_status || 'none'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Status for ${inq.id}`}
                            value={inq.status}
                            onChange={(e) => handleStatusChange(inq.id, e.target.value)}
                            className={`rounded-lg px-2 py-1 text-[11px] font-bold capitalize ${STATUS_BADGE[inq.status] || 'border border-slate-200 bg-white'}`}
                          >
                            <option value="new">New</option>
                            <option value="reviewed">Reviewed</option>
                            <option value="quoted">Quoted</option>
                            <option value="closed">Closed</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setViewInquiry(inq)}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                            >
                              <Eye className="h-3.5 w-3.5" /> View
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(inq)}
                              className="inline-flex items-center justify-center rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                              title="Delete Inquiry"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: WHATSAPP & EMAIL DELIVERY LOGS */}
      {tab === 'logs' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            <div>
              <div className="font-bold text-[#123D64]">Notification Delivery Health &amp; Retries</div>
              <div className="text-slate-500 mt-0.5">
                SMTP Email: <strong className={configStatus?.smtpConfigured ? 'text-emerald-700' : 'text-amber-700'}>{configStatus?.smtpConfigured ? `Configured (${configStatus.smtpHost}:${configStatus.smtpPort})` : 'Not Configured in .env'}</strong>
                {' · '}
                WhatsApp API: <strong className={configStatus?.whatsappConfigured ? 'text-emerald-700' : 'text-amber-700'}>{configStatus?.whatsappConfigured ? `Configured (${configStatus.whatsappProvider})` : 'Not Configured in .env'}</strong>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={testingChannels}
                onClick={handleTestChannels}
                className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
              >
                {testingChannels ? 'Testing...' : 'Send Test Notification'}
              </button>
              <button
                type="button"
                disabled={retryingKey === 'bulk'}
                onClick={handleRetryAllFailed}
                className="rounded-xl bg-[#0B3765] px-3.5 py-2 font-semibold text-white hover:bg-[#082a4f] disabled:opacity-50"
              >
                {retryingKey === 'bulk' ? 'Retrying...' : 'Retry All Failed / Pending'}
              </button>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-[#123D64]">
                  WhatsApp Notification Log ({whatsappLogs.length})
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Active WhatsApp: <span className="font-mono text-slate-800">{settings.receivingMobile}</span>
              </span>
            </div>
            {whatsappLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No WhatsApp notifications logged yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Inquiry Ref</th>
                      <th className="px-4 py-2.5 font-semibold">WhatsApp Number</th>
                      <th className="px-4 py-2.5 font-semibold">Complete Dispatched Details</th>
                      <th className="px-4 py-2.5 font-semibold">Channel / Status</th>
                      <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                      <th className="px-4 py-2.5 font-semibold text-right">WhatsApp Web</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {whatsappLogs.map((w) => {
                      const waDigits = String(w.recipient_mobile || '').replace(/\D/g, '');
                      const waHref = waDigits
                        ? `https://wa.me/${waDigits}?text=${encodeURIComponent(w.message_text || '')}`
                        : '';
                      return (
                        <tr key={w.id}>
                          <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{w.inquiry_id}</td>
                          <td className="px-4 py-2.5 font-mono font-semibold text-emerald-700 whitespace-nowrap">{w.recipient_mobile}</td>
                          <td className="px-4 py-2.5 text-slate-700 max-w-lg whitespace-pre-line">{w.message_text}</td>
                          <td className="px-4 py-2.5">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              w.status === 'sent' ? 'bg-emerald-100 text-emerald-800' : w.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {w.channel || 'whatsapp'} · {w.status}
                            </span>
                            {w.attempt_count > 1 && <div className="text-[10px] text-slate-400 mt-0.5">Attempts: {w.attempt_count}</div>}
                            {w.error_message && <div className="text-[10px] text-red-600 mt-0.5 max-w-xs">{w.error_message}</div>}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(w.created_at)}</td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                            {w.status !== 'sent' && !String(w.inquiry_id || '').startsWith('TEST_') && (
                              <button
                                type="button"
                                disabled={retryingKey === `${w.inquiry_id}:whatsapp`}
                                onClick={() => handleRetryInquiryNotification(w.inquiry_id, 'whatsapp')}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                <RefreshCw className="h-3 w-3" /> Retry
                              </button>
                            )}
                            {waHref && (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <ExternalLink className="h-3 w-3" /> Open WhatsApp
                              </a>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-sky-600" />
                <h2 className="text-sm font-bold text-[#123D64]">
                  Email Notification Log ({emailLogs.length})
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">
                Active Email: <span className="text-slate-800">{settings.receivingEmail}</span>
              </span>
            </div>
            {emailLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No email notifications logged yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Inquiry Ref</th>
                      <th className="px-4 py-2.5 font-semibold">Recipient Email</th>
                      <th className="px-4 py-2.5 font-semibold">Subject &amp; Details</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {emailLogs.map((n) => (
                      <tr key={n.id}>
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{n.inquiry_id}</td>
                        <td className="px-4 py-2.5 text-sky-700 font-medium">{n.recipient_email}</td>
                        <td className="px-4 py-2.5 text-slate-700 max-w-lg">
                          <div className="font-semibold text-slate-900">{n.subject}</div>
                          {n.body_text && <div className="mt-1 text-[11px] text-slate-500 whitespace-pre-line">{n.body_text}</div>}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              n.status === 'sent' ? 'bg-emerald-100 text-emerald-800' : n.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {n.status}
                            </span>
                            {n.status !== 'sent' && !String(n.inquiry_id || '').startsWith('TEST_') && (
                              <button
                                type="button"
                                disabled={retryingKey === `${n.inquiry_id}:email`}
                                onClick={() => handleRetryInquiryNotification(n.inquiry_id, 'email')}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                <RefreshCw className="h-2.5 w-2.5" /> Retry
                              </button>
                            )}
                          </div>
                          {n.attempt_count > 1 && <div className="text-[10px] text-slate-400 mt-0.5">Attempts: {n.attempt_count}</div>}
                          {n.error_message && <div className="text-[10px] text-red-600 mt-0.5 max-w-xs">{n.error_message}</div>}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(n.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: WHATSAPP & EMAIL SETTINGS */}
      {tab === 'settings' && (
        <div className="grid gap-5 lg:grid-cols-[minmax(420px,1.2fr)_minmax(300px,0.8fr)] items-start">
          <form onSubmit={handleSaveSettings} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-5">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-base font-bold text-[#123D64] flex items-center gap-2">
                <Bell className="h-4 w-4 text-sky-600" />
                Inquiry Receiving WhatsApp &amp; Email Settings
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Whenever any customer submits the Inquiry Form on the website, complete inquiry details are sent automatically to the WhatsApp number and Email address below.
              </p>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="inquiriesWhatsappInput" className="text-xs font-bold text-[#0B3765] flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-emerald-600" />
                    Receiving WhatsApp Number
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.mobileNotificationsEnabled !== false}
                      onChange={(e) => setSettings((s) => ({ ...s, mobileNotificationsEnabled: e.target.checked }))}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    Auto-Send to WhatsApp
                  </label>
                </div>
                <input
                  id="inquiriesWhatsappInput"
                  type="tel"
                  required
                  value={settings.receivingMobile}
                  onChange={(e) => setSettings((s) => ({ ...s, receivingMobile: e.target.value }))}
                  placeholder="+91 6355925557"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono font-semibold text-slate-900 focus:border-sky-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  Default: <code className="font-mono">+91 6355925557</code>. Include country calling code.
                </p>
              </div>

              <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="inquiriesEmailInput" className="text-xs font-bold text-[#0B3765] flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-sky-600" />
                    Receiving Email Address
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.emailNotificationsEnabled !== false}
                      onChange={(e) => setSettings((s) => ({ ...s, emailNotificationsEnabled: e.target.checked }))}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Auto-Send to Email
                  </label>
                </div>
                <input
                  id="inquiriesEmailInput"
                  type="email"
                  required
                  value={settings.receivingEmail}
                  onChange={(e) => setSettings((s) => ({ ...s, receivingEmail: e.target.value }))}
                  placeholder="info@vedantainternational.com"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 rounded-xl bg-[#078BC7] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0B3765] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingSettings ? 'Saving...' : 'Save WhatsApp & Email Settings'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#123D64]">Active 3-Destination Sync</h3>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200/70 p-3">
              <div className="font-semibold text-emerald-900">1. WhatsApp Delivery Target</div>
              <div className="mt-1 font-mono text-sm font-bold text-[#0B3765]">{settings.receivingMobile}</div>
            </div>
            <div className="rounded-xl bg-sky-50 border border-sky-200/70 p-3">
              <div className="font-semibold text-sky-900">2. Email Delivery Target</div>
              <div className="mt-1 text-sm font-bold text-[#0B3765] break-all">{settings.receivingEmail}</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="font-semibold text-slate-800">3. Admin Panel Storage</div>
              <div className="mt-1 text-slate-600">{inquiries.length} inquiries saved permanently in SQLite</div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW INQUIRY MODAL */}
      {viewInquiry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-500">{viewInquiry.id}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[viewInquiry.status] || ''}`}>
                    {viewInquiry.status}
                  </span>
                </div>
                <h2 className="mt-0.5 text-base font-bold text-[#123D64]">{viewInquiry.product_name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setViewInquiry(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                aria-label="Close inquiry details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-semibold text-slate-500">Customer Name</div>
                  <div className="mt-1 font-bold text-slate-900 text-sm">{viewInquiry.full_name}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-semibold text-slate-500">Company Name</div>
                  <div className="mt-1 font-semibold text-slate-900 text-sm">{viewInquiry.company_name || '—'}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><Globe className="h-3 w-3" /> Country</div>
                  <div className="mt-1 font-semibold text-slate-900">{viewInquiry.country}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><Clock className="h-3 w-3" /> Submitted Date &amp; Time</div>
                  <div className="mt-1 font-semibold text-slate-900">{formatDateTime(viewInquiry.created_at)}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><Mail className="h-3 w-3" /> Email Address</div>
                  <div className="mt-1 font-semibold text-sky-700 break-all">{viewInquiry.email}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><Phone className="h-3 w-3" /> WhatsApp / Contact Number</div>
                  <div className="mt-1 font-mono font-bold text-slate-900">
                    {viewInquiry.phone_number ? `${viewInquiry.phone_code || ''} ${viewInquiry.phone_number}`.trim() : '—'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/70">
                <div className="text-[11px] font-semibold text-slate-500 mb-1">Additional Details / Requirements</div>
                <div className="text-slate-800 whitespace-pre-line leading-relaxed">{viewInquiry.message || 'No additional details provided.'}</div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3">
                  <div className="font-bold text-emerald-900">WhatsApp Dispatch Status</div>
                  {linkedWhatsappForView ? (
                    <div className="mt-1 space-y-1 text-[11px] text-slate-700">
                      <div>To: <strong className="font-mono">{linkedWhatsappForView.recipient_mobile}</strong></div>
                      <div>Status: <strong className="uppercase">{linkedWhatsappForView.status}</strong> ({linkedWhatsappForView.channel})</div>
                      {linkedWhatsappForView.error_message && <div className="text-red-600">{linkedWhatsappForView.error_message}</div>}
                      {linkedWhatsappForView.status !== 'sent' && (
                        <button
                          type="button"
                          disabled={retryingKey === `${viewInquiry.id}:whatsapp`}
                          onClick={() => handleRetryInquiryNotification(viewInquiry.id, 'whatsapp')}
                          className="mt-1 inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
                        >
                          <RefreshCw className="h-3 w-3" /> Retry WhatsApp
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-1 text-[11px] text-slate-500">No WhatsApp dispatch record linked.</div>
                  )}
                </div>
                <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-3">
                  <div className="font-bold text-sky-900">Email Dispatch Status</div>
                  {linkedEmailForView ? (
                    <div className="mt-1 space-y-1 text-[11px] text-slate-700">
                      <div>To: <strong className="break-all">{linkedEmailForView.recipient_email}</strong></div>
                      <div>Status: <strong className="uppercase">{linkedEmailForView.status}</strong></div>
                      {linkedEmailForView.error_message && <div className="text-red-600">{linkedEmailForView.error_message}</div>}
                      {linkedEmailForView.status !== 'sent' && (
                        <button
                          type="button"
                          disabled={retryingKey === `${viewInquiry.id}:email`}
                          onClick={() => handleRetryInquiryNotification(viewInquiry.id, 'email')}
                          className="mt-1 inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50"
                        >
                          <RefreshCw className="h-3 w-3" /> Retry Email
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-1 text-[11px] text-slate-500">No email dispatch record linked.</div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">Status:</span>
                  <select
                    value={viewInquiry.status}
                    onChange={(e) => handleStatusChange(viewInquiry.id, e.target.value)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="new">New</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="quoted">Quoted</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {viewInquiry.phone_number && (
                    <a
                      href={`https://wa.me/${`${viewInquiry.phone_code || ''}${viewInquiry.phone_number}`.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> Reply on WhatsApp
                    </a>
                  )}
                  <a
                    href={`mailto:${viewInquiry.email}?subject=${encodeURIComponent(`Re: Vedanta International Inquiry (${viewInquiry.id}) — ${viewInquiry.product_name}`)}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#078BC7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3765]"
                  >
                    <Mail className="h-3.5 w-3.5" /> Reply via Email
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRM MODAL */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Customer Inquiry"
        message={deleteTarget ? `Permanently delete inquiry ${deleteTarget.id} from ${deleteTarget.full_name} (${deleteTarget.product_name})?` : ''}
        confirmLabel="Delete Inquiry"
        danger
        onConfirm={handleDeleteInquiry}
        onCancel={() => setDeleteTarget(null)}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
