import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  X, Eye, Monitor, Tablet, Smartphone, Calendar, Clock, Send,
  CheckCircle2, XCircle, Edit3, ExternalLink, Plus, Minus, RefreshCw,
  Globe, AlertTriangle, FileEdit, Layers
} from 'lucide-react';
import { apiRequest } from '../api/client';

export type PublishingStatus =
  | 'pending_approval'
  | 'draft'
  | 'scheduled'
  | 'published'
  | 'rejected'
  | 'failed';

export interface QueueItemSummary {
  id: string;
  title: string;
  targetType: string;
  targetId: string;
  pageSlug: string;
  pageName: string;
  sectionId: string;
  sectionName: string;
  category: 'approval' | 'draft';
  status: PublishingStatus;
  origin: 'submitted' | 'draft';
  previewSlug: string;
  scheduledAt: string | null;
  timezone: string;
  submittedBy: string;
  submittedAt: string | null;
  approvedBy: string;
  approvedAt: string | null;
  rejectReason: string;
  failureError: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  diffCount: number;
}

export interface QueueItemDetail extends QueueItemSummary {
  previousSnapshot: any;
  payload: any;
  diffs: any[];
}

export function StatusBadge({ status }: { status: PublishingStatus }) {
  const styles: Record<PublishingStatus, { label: string; cls: string }> = {
    pending_approval: { label: 'Pending Approval', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
    draft: { label: 'Draft', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
    scheduled: { label: 'Scheduled', cls: 'bg-[#DDF3FF] text-[#123D64] border-sky-300' },
    published: { label: 'Published', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    rejected: { label: 'Rejected', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
    failed: { label: 'Failed', cls: 'bg-red-100 text-red-800 border-red-300' },
  };
  const s = styles[status] || styles.pending_approval;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${s.cls}`}>
      {s.label}
    </span>
  );
}

export function formatInTimezone(iso: string | null | undefined, timeZone = 'Asia/Kolkata'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  try {
    return (
      new Intl.DateTimeFormat('en-IN', {
        timeZone: timeZone || 'Asia/Kolkata',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(d) + ` (${timeZone || 'Asia/Kolkata'})`
    );
  } catch {
    return d.toLocaleString();
  }
}

export function getFullEditorRoute(item: {
  targetType: string;
  targetId: string;
  pageSlug: string;
  sectionId: string;
  id: string;
}): string {
  if (item.targetType === 'page') {
    const q = new URLSearchParams();
    q.set('updateId', item.id);
    if (item.sectionId) q.set('section', item.sectionId);
    return `/pages/${item.pageSlug || item.targetId}?${q.toString()}`;
  }
  if (item.targetType === 'site_configs') {
    if (item.targetId === 'social_media_config') return '/social';
    if (item.targetId === 'website_settings') return '/settings';
    if (item.targetId === 'global_seo_suite') return '/seo';
    if (item.targetId === 'footer_config') return `/design?tab=footer&updateId=${item.id}`;
    if (item.targetId === 'header_config') return `/design?tab=header&updateId=${item.id}`;
    return `/design?updateId=${item.id}`;
  }
  if (item.targetType === 'product' || item.targetType === 'category' || item.targetType === 'product_order') return '/products';
  if (item.targetType === 'blog') return '/blog';
  if (item.targetType === 'media') return '/media';
  return '/';
}

function formatDiffVal(v: any): string {
  if (v === undefined) return '(empty)';
  if (v === null) return 'null';
  if (typeof v === 'string') return v.length > 260 ? `${v.slice(0, 260)}...` : v;
  try {
    const str = JSON.stringify(v, null, 2);
    return str.length > 360 ? `${str.slice(0, 360)}...` : str;
  } catch {
    return String(v);
  }
}

function getDefaultFutureIst() {
  const future = new Date(Date.now() + 30 * 60 * 1000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(future);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}`,
  };
}

export function PreviewComparisonModal({
  itemId,
  onClose,
}: {
  itemId: string | null;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<QueueItemDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'split' | 'preview' | 'diff'>('split');
  const [compareMode, setCompareMode] = useState<'proposed' | 'baseline'>('proposed');
  const [device, setDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  useEffect(() => {
    if (!itemId) return;
    setLoading(true);
    apiRequest<{ item: QueueItemDetail }>(`/api/publishing-manager/${itemId}`)
      .then((res) => setDetail(res.item))
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [itemId]);

  if (!itemId) return null;
  const frameWidth = device === 'desktop' ? '100%' : device === 'tablet' ? '768px' : '390px';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex h-[90vh] w-full max-w-7xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Eye className="h-4 w-4 text-sky-600" />
              <h3 className="text-sm font-bold text-[#123D64]">
                {detail ? `Preview Changes — ${detail.title}` : 'Loading Preview...'}
              </h3>
              {detail && <StatusBadge status={detail.status} />}
            </div>
            {detail && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                {detail.pageName} • {detail.sectionName}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
              {[
                ['split', 'Preview + Diff'],
                ['preview', 'Visual Preview'],
                ['diff', 'Version Diff'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id as any)}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    viewMode === id ? 'bg-[#123D64] text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {loading || !detail ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
            Loading rendered preview &amp; version comparison...
          </div>
        ) : (
          <div className={`flex-1 grid min-h-0 ${viewMode === 'split' ? 'lg:grid-cols-12' : 'grid-cols-1'}`}>
            {(viewMode === 'split' || viewMode === 'preview') && (
              <div className={`${viewMode === 'split' ? 'lg:col-span-7 border-r border-slate-200' : ''} flex flex-col min-h-0 bg-slate-100`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCompareMode('proposed')}
                      className={`rounded-lg px-2.5 py-1 font-semibold ${
                        compareMode === 'proposed' ? 'bg-sky-600 text-white' : 'border border-slate-200 text-slate-600'
                      }`}
                    >
                      Proposed Version
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareMode('baseline')}
                      className={`rounded-lg px-2.5 py-1 font-semibold ${
                        compareMode === 'baseline' ? 'bg-[#123D64] text-white' : 'border border-slate-200 text-slate-600'
                      }`}
                    >
                      Current Live Website
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {[
                      ['desktop', Monitor, 'Desktop'],
                      ['tablet', Tablet, 'Tablet'],
                      ['mobile', Smartphone, 'Mobile'],
                    ].map(([dKey, Icon, label]: any) => (
                      <button
                        key={dKey}
                        type="button"
                        onClick={() => setDevice(dKey)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                          device === dKey ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" /> {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex-1 overflow-auto p-3 flex justify-center">
                  <iframe
                    key={`${detail.id}-${compareMode}`}
                    src={`/api/publishing-manager/${detail.id}/preview?compare=${compareMode}`}
                    title="Update Preview"
                    style={{ width: frameWidth, maxWidth: '100%' }}
                    className="h-full min-h-[420px] rounded-xl border border-slate-300 bg-white shadow-sm"
                  />
                </div>
              </div>
            )}

            {(viewMode === 'split' || viewMode === 'diff') && (
              <div className={`${viewMode === 'split' ? 'lg:col-span-5' : ''} flex flex-col min-h-0 overflow-y-auto p-4 space-y-3 bg-white`}>
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Previous Version vs New Version ({detail.diffs?.length || 0})
                  </h4>
                  <div className="flex items-center gap-1.5 text-[10px] font-bold">
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">ADDED</span>
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">MODIFIED</span>
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-800">REMOVED</span>
                  </div>
                </div>

                {(!detail.diffs || detail.diffs.length === 0) ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    No field-level changes against the current live website.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {detail.diffs.map((d: any, idx: number) => {
                      const cType = d.changeType || d.type || 'modified';
                      const badge =
                        cType === 'added'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : cType === 'removed'
                          ? 'bg-rose-100 text-rose-800 border-rose-200'
                          : 'bg-amber-100 text-amber-800 border-amber-200';
                      const Icon = cType === 'added' ? Plus : cType === 'removed' ? Minus : RefreshCw;
                      const beforeVal = d.before !== undefined ? d.before : d.previous;
                      const afterVal = d.after !== undefined ? d.after : d.current;

                      return (
                        <div key={`${d.field}-${idx}`} className="rounded-xl border border-slate-200 p-3 text-xs space-y-2 bg-slate-50/60">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold text-[#123D64] break-all">{d.label || d.field}</span>
                            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${badge}`}>
                              <Icon className="h-3 w-3" />
                              {cType}
                            </span>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div className="rounded-lg border border-rose-200/80 bg-rose-50/70 p-2">
                              <div className="text-[10px] font-bold uppercase text-rose-700 mb-1">Previous Version</div>
                              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-rose-950">
                                {formatDiffVal(beforeVal)}
                              </pre>
                            </div>
                            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 p-2">
                              <div className="text-[10px] font-bold uppercase text-emerald-700 mb-1">New Version</div>
                              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-emerald-950">
                                {formatDiffVal(afterVal)}
                              </pre>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ScheduleDateTimeModal({
  item,
  mode,
  onClose,
  onConfirmed,
}: {
  item: QueueItemSummary | null;
  mode: 'approve_schedule' | 'draft_schedule' | 'reschedule';
  onClose: () => void;
  onConfirmed: (msg: string) => Promise<void> | void;
}) {
  const defaults = getDefaultFutureIst();
  const [date, setDate] = useState(defaults.date);
  const [time, setTime] = useState(defaults.time);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!item) return;
    setError('');
    const d = getDefaultFutureIst();
    setDate(d.date);
    setTime(d.time);
    setTimezone(item.timezone || 'Asia/Kolkata');
  }, [item]);

  if (!item) return null;

  const titleLabel =
    mode === 'reschedule'
      ? 'Reschedule Publication'
      : mode === 'draft_schedule'
      ? 'Schedule & Publish Draft'
      : 'Approve & Schedule Publication';

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const endpoint =
        mode === 'reschedule'
          ? `/api/publishing-manager/${item.id}/reschedule`
          : mode === 'draft_schedule'
          ? `/api/publishing-manager/${item.id}/draft/schedule`
          : `/api/publishing-manager/${item.id}/approve-schedule`;

      await apiRequest(endpoint, {
        method: 'POST',
        json: { date, time, timezone },
      });

      await onConfirmed(
        mode === 'reschedule'
          ? `Rescheduled "${item.title}" successfully.`
          : mode === 'draft_schedule'
          ? `Scheduled "${item.title}" (${timezone}). Draft removed from Drafts.`
          : `Approved & scheduled "${item.title}" (${timezone}).`
      );
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to schedule update.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <form onSubmit={handleConfirm} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-600">
              <Calendar className="h-3.5 w-3.5" />
              {titleLabel}
            </div>
            <h3 className="text-base font-bold text-[#123D64] mt-1">{item.title}</h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs text-slate-600">
          Select a future date and exact publication time. The live website remains unchanged until the server scheduler publishes automatically at the confirmed time.
        </p>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Future Date</label>
            <input
              type="date"
              required
              min={defaults.date}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Exact Time</label>
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Timezone</label>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none"
          >
            <option value="Asia/Kolkata">Asia/Kolkata (IST, UTC+05:30) — Default</option>
            <option value="UTC">UTC</option>
            <option value="America/New_York">America/New_York</option>
            <option value="Europe/London">Europe/London</option>
            <option value="Asia/Dubai">Asia/Dubai</option>
          </select>
        </div>

        <div className="rounded-xl border border-sky-200 bg-[#DDF3FF]/60 p-3 flex items-center gap-2 text-xs text-[#123D64]">
          <Clock className="h-4 w-4 shrink-0 text-sky-600" />
          <span>
            Publishes at <strong>{date}</strong> • <strong>{time}</strong> ({timezone})
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {saving ? 'Scheduling...' : 'Confirm Schedule'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function EditContentModal({
  itemId,
  onClose,
  onSaved,
}: {
  itemId: string | null;
  onClose: () => void;
  onSaved: (updated: QueueItemDetail) => Promise<void> | void;
}) {
  const [detail, setDetail] = useState<QueueItemDetail | null>(null);
  const [title, setTitle] = useState('');
  const [sectionName, setSectionName] = useState('');
  const [payload, setPayload] = useState<any>({});
  const [selectedSectionIdx, setSelectedSectionIdx] = useState(0);
  const [rawJsonMode, setRawJsonMode] = useState(false);
  const [rawJsonText, setRawJsonText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!itemId) return;
    setError('');
    setRawJsonMode(false);
    apiRequest<{ item: QueueItemDetail }>(`/api/publishing-manager/${itemId}`)
      .then((res) => {
        const u = res.item;
        setDetail(u);
        setTitle(u.title);
        setSectionName(u.sectionName);
        setPayload(u.payload || {});
        setRawJsonText(JSON.stringify(u.payload || {}, null, 2));
        if (u.targetType === 'page' && Array.isArray(u.payload?.sections)) {
          const idx = u.payload.sections.findIndex((s: any) => s.id === u.sectionId);
          setSelectedSectionIdx(idx >= 0 ? idx : 0);
        }
      })
      .catch((err) => setError(err.message || 'Failed to load item details.'));
  }, [itemId]);

  if (!itemId) return null;

  const submitEdit = async (saveAsDraft: boolean) => {
    if (!detail) return;
    setSaving(true);
    setError('');
    try {
      const finalPayload = rawJsonMode ? JSON.parse(rawJsonText) : payload;
      const res = await apiRequest<{ item: QueueItemDetail }>(`/api/publishing-manager/${detail.id}`, {
        method: 'PUT',
        json: { title, sectionName, payload: finalPayload, saveAsDraft },
      });
      await onSaved(res.item);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save edits.');
    } finally {
      setSaving(false);
    }
  };

  const activeSec = detail?.targetType === 'page' && Array.isArray(payload?.sections)
    ? payload.sections[selectedSectionIdx]
    : null;

  const updateActiveSection = (patchFn: (sec: any) => any) => {
    setPayload((prev: any) => {
      const nextSecs = [...(prev.sections || [])];
      nextSecs[selectedSectionIdx] = patchFn({ ...nextSecs[selectedSectionIdx] });
      return { ...prev, sections: nextSecs };
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-[#123D64]">
              <Edit3 className="h-4 w-4 text-sky-600" />
              {detail?.status === 'draft' ? 'Edit Draft' : 'Edit Update'}
              {detail && <StatusBadge status={detail.status} />}
            </div>
            {detail && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                {detail.pageName} • {detail.sectionName}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {detail && detail.status === 'scheduled' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-800 font-medium">
              Editing a scheduled/approved update cancels its schedule and resets its status to <strong>Pending Approval</strong> so it requires approval again.
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-rose-700 font-medium">
              {error}
            </div>
          )}

          {detail && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Update / Draft Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-medium text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Section Name</label>
                  <input
                    type="text"
                    value={sectionName}
                    onChange={(e) => setSectionName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-medium text-slate-800"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="font-bold text-slate-800">Content Fields</span>
                <div className="flex items-center gap-2">
                  <Link
                    to={getFullEditorRoute(detail)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-700 hover:bg-sky-100"
                  >
                    <ExternalLink className="h-3 w-3" /> Open in Full Editor
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      if (!rawJsonMode) setRawJsonText(JSON.stringify(payload, null, 2));
                      setRawJsonMode(!rawJsonMode);
                    }}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    {rawJsonMode ? 'Visual Fields' : 'JSON Payload'}
                  </button>
                </div>
              </div>

              {rawJsonMode ? (
                <textarea
                  rows={12}
                  value={rawJsonText}
                  onChange={(e) => setRawJsonText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-3 font-mono text-[11px]"
                />
              ) : (
                <>
                  {detail.targetType === 'page' && Array.isArray(payload?.sections) && (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Section</label>
                        <select
                          value={selectedSectionIdx}
                          onChange={(e) => setSelectedSectionIdx(Number(e.target.value))}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold"
                        >
                          {payload.sections.map((s: any, idx: number) => (
                            <option key={s.id || idx} value={idx}>{s.name || s.id}</option>
                          ))}
                        </select>
                      </div>
                      {activeSec && (
                        <div className="space-y-2.5">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Heading</label>
                            <input
                              type="text"
                              value={activeSec.content?.heading || ''}
                              onChange={(e) => updateActiveSection((sec) => ({
                                ...sec,
                                content: { ...sec.content, heading: e.target.value },
                              }))}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Badge / Sub-label</label>
                            <input
                              type="text"
                              value={activeSec.content?.badge || ''}
                              onChange={(e) => updateActiveSection((sec) => ({
                                ...sec,
                                content: { ...sec.content, badge: e.target.value },
                              }))}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Primary Paragraph</label>
                            <textarea
                              rows={3}
                              value={(activeSec.content?.paragraphs && activeSec.content.paragraphs[0]) || ''}
                              onChange={(e) => updateActiveSection((sec) => {
                                const paras = [...(sec.content?.paragraphs || [])];
                                paras[0] = e.target.value;
                                return { ...sec, content: { ...sec.content, paragraphs: paras } };
                              })}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                            />
                          </div>
                        </div>
                      )}
                      {payload.seo && (
                        <div className="border-t border-slate-200 pt-2.5 space-y-2">
                          <div className="font-bold text-slate-700">Page SEO</div>
                          <input
                            type="text"
                            placeholder="SEO Title"
                            value={payload.seo.seoTitle || ''}
                            onChange={(e) => setPayload({ ...payload, seo: { ...payload.seo, seoTitle: e.target.value } })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                          />
                          <textarea
                            rows={2}
                            placeholder="Meta Description"
                            value={payload.seo.metaDescription || ''}
                            onChange={(e) => setPayload({ ...payload, seo: { ...payload.seo, metaDescription: e.target.value } })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {detail.targetType === 'site_configs' && payload?.configs && (
                    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      {payload.configs.footer_config && (
                        <div className="space-y-2">
                          <div className="font-bold text-[#123D64]">Footer Content</div>
                          <input
                            type="text"
                            placeholder="Footer Description"
                            value={payload.configs.footer_config.description || ''}
                            onChange={(e) => setPayload({
                              ...payload,
                              configs: {
                                ...payload.configs,
                                footer_config: { ...payload.configs.footer_config, description: e.target.value },
                              },
                            })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                          />
                          <input
                            type="text"
                            placeholder="Copyright Text"
                            value={payload.configs.footer_config.copyrightText || ''}
                            onChange={(e) => setPayload({
                              ...payload,
                              configs: {
                                ...payload.configs,
                                footer_config: { ...payload.configs.footer_config, copyrightText: e.target.value },
                              },
                            })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                          />
                        </div>
                      )}
                      {payload.configs.social_media_config && (
                        <div className="space-y-2">
                          <div className="font-bold text-[#123D64]">Social Media Footer Title</div>
                          <input
                            type="text"
                            value={payload.configs.social_media_config.sectionTitle || 'Follow Us'}
                            onChange={(e) => setPayload({
                              ...payload,
                              configs: {
                                ...payload.configs,
                                social_media_config: { ...payload.configs.social_media_config, sectionTitle: e.target.value },
                              },
                            })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                          />
                        </div>
                      )}
                      {payload.configs.website_settings && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            placeholder="Website Name"
                            value={payload.configs.website_settings.websiteName || ''}
                            onChange={(e) => setPayload({
                              ...payload,
                              configs: {
                                ...payload.configs,
                                website_settings: { ...payload.configs.website_settings, websiteName: e.target.value },
                              },
                            })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                          />
                          <input
                            type="text"
                            placeholder="Contact Email"
                            value={payload.configs.website_settings.contactEmail || ''}
                            onChange={(e) => setPayload({
                              ...payload,
                              configs: {
                                ...payload.configs,
                                website_settings: { ...payload.configs.website_settings, contactEmail: e.target.value },
                              },
                            })}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {detail.targetType === 'product' && payload?.product && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <input
                        type="text"
                        value={payload.product.name || ''}
                        onChange={(e) => setPayload({ ...payload, product: { ...payload.product, name: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold"
                      />
                      <textarea
                        rows={3}
                        value={payload.product.shortDesc || ''}
                        onChange={(e) => setPayload({ ...payload, product: { ...payload.product, shortDesc: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                      />
                    </div>
                  )}

                  {detail.targetType === 'blog' && payload?.blog && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <input
                        type="text"
                        value={payload.blog.title || ''}
                        onChange={(e) => setPayload({ ...payload, blog: { ...payload.blog, title: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold"
                      />
                      <textarea
                        rows={3}
                        value={payload.blog.shortDesc || ''}
                        onChange={(e) => setPayload({ ...payload, blog: { ...payload.blog, shortDesc: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                      />
                    </div>
                  )}

                  {detail.targetType === 'media' && payload?.media && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <input
                        type="text"
                        placeholder="Alt Text"
                        value={payload.media.alt_text || ''}
                        onChange={(e) => setPayload({ ...payload, media: { ...payload.media, alt_text: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                      />
                      <input
                        type="text"
                        placeholder="Title"
                        value={payload.media.title || ''}
                        onChange={(e) => setPayload({ ...payload, media: { ...payload.media, title: e.target.value } })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                      />
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          {detail?.status === 'draft' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => submitEdit(true)}
              className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Draft Changes'}
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => submitEdit(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {detail?.status === 'draft' ? 'Save & Submit for Approval' : 'Save & Require Approval'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Draft Inspector Modal — opens a Draft with all 4 publishing/editing actions
export function DraftActionModal({
  item,
  onClose,
  onPreview,
  onEdit,
  onPublishNow,
  onSchedulePublish,
  onSubmitApproval,
}: {
  item: QueueItemSummary | null;
  onClose: () => void;
  onPreview: (item: QueueItemSummary) => void;
  onEdit: (item: QueueItemSummary) => void;
  onPublishNow: (item: QueueItemSummary) => void;
  onSchedulePublish: (item: QueueItemSummary) => void;
  onSubmitApproval: (item: QueueItemSummary) => void;
}) {
  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FileEdit className="h-4 w-4 text-sky-600" />
              <span className="text-xs font-bold uppercase tracking-wider text-sky-700">Draft Options</span>
              <StatusBadge status={item.status} />
            </div>
            <h3 className="text-base font-bold text-[#123D64] mt-1">{item.title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                <Layers className="h-3.5 w-3.5 text-sky-600" /> {item.pageName}
              </span>
              <span>• Section: {item.sectionName}</span>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 space-y-1">
          <div>Created: <strong>{formatInTimezone(item.createdAt, 'Asia/Kolkata')}</strong></div>
          <div>Last Modified: <strong>{formatInTimezone(item.updatedAt, 'Asia/Kolkata')}</strong></div>
          <div>Changes vs Live Site: <strong>{item.diffCount} change(s)</strong></div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => { onClose(); onPublishNow(item); }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Globe className="h-4 w-4" /> 1. Publish Now
          </button>

          <button
            type="button"
            onClick={() => { onClose(); onSchedulePublish(item); }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0088C8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0073a9]"
          >
            <Calendar className="h-4 w-4" /> 2. Schedule &amp; Publish
          </button>

          <button
            type="button"
            onClick={() => { onClose(); onSubmitApproval(item); }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123D64] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0f3254]"
          >
            <Send className="h-4 w-4" /> 3. Submit for Approval
          </button>

          <button
            type="button"
            onClick={() => { onClose(); onEdit(item); }}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Edit3 className="h-4 w-4 text-indigo-600" /> 4. Edit Draft
          </button>
        </div>

        <div className="flex justify-between items-center pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => { onClose(); onPreview(item); }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5 text-sky-600" /> Preview Draft
          </button>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold text-slate-500 hover:text-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// Approval Inspector Modal — opens an update in Approval with all publishing/review options
export function ApprovalActionModal({
  item,
  onClose,
  onPreview,
  onApprovePublishNow,
  onApproveSchedule,
  onEdit,
  onReject,
  onReschedule,
  onCancelSchedule,
}: {
  item: QueueItemSummary | null;
  onClose: () => void;
  onPreview: (item: QueueItemSummary) => void;
  onApprovePublishNow: (item: QueueItemSummary) => void;
  onApproveSchedule: (item: QueueItemSummary) => void;
  onEdit: (item: QueueItemSummary) => void;
  onReject: (item: QueueItemSummary) => void;
  onReschedule: (item: QueueItemSummary) => void;
  onCancelSchedule: (item: QueueItemSummary) => void;
}) {
  if (!item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#0088C8]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#0088C8]">Approval Actions</span>
              <StatusBadge status={item.status} />
            </div>
            <h3 className="text-base font-bold text-[#123D64] mt-1">{item.title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                <Layers className="h-3.5 w-3.5 text-sky-600" /> {item.pageName}
              </span>
              <span>• Section: {item.sectionName}</span>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {item.failureError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-start gap-2 text-xs text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <strong>Last Publication Failed:</strong> {item.failureError}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 space-y-1">
          <div>Submitted: <strong>{formatInTimezone(item.submittedAt || item.createdAt, 'Asia/Kolkata')}</strong></div>
          {item.scheduledAt && (
            <div className="text-[#0088C8] font-semibold">
              Scheduled Release: {formatInTimezone(item.scheduledAt, item.timezone || 'Asia/Kolkata')}
            </div>
          )}
          <div>Changes vs Live Site: <strong>{item.diffCount} change(s)</strong></div>
        </div>

        {(item.status === 'pending_approval' || item.status === 'failed') && (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => { onClose(); onApprovePublishNow(item); }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" /> Approve &amp; Publish Now
            </button>

            <button
              type="button"
              onClick={() => { onClose(); onApproveSchedule(item); }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0088C8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0073a9]"
            >
              <Calendar className="h-4 w-4" /> Approve &amp; Schedule
            </button>

            <button
              type="button"
              onClick={() => { onClose(); onEdit(item); }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-4 w-4 text-indigo-600" /> Edit Update
            </button>

            <button
              type="button"
              onClick={() => { onClose(); onReject(item); }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <XCircle className="h-4 w-4" /> Reject Update
            </button>
          </div>
        )}

        {item.status === 'scheduled' && (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => { onClose(); onReschedule(item); }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0088C8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0073a9]"
            >
              <Calendar className="h-4 w-4" /> Reschedule Time
            </button>

            <button
              type="button"
              onClick={() => { onClose(); onCancelSchedule(item); }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <XCircle className="h-4 w-4" /> Cancel Schedule
            </button>

            <button
              type="button"
              onClick={() => { onClose(); onEdit(item); }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-4 w-4 text-indigo-600" /> Edit Update
            </button>

            <button
              type="button"
              onClick={() => { onClose(); onReject(item); }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
            >
              <XCircle className="h-4 w-4" /> Reject Update
            </button>
          </div>
        )}

        <div className="flex justify-between items-center pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => { onClose(); onPreview(item); }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5 text-sky-600" /> Preview Changes
          </button>
          <button type="button" onClick={onClose} className="text-xs font-semibold text-slate-500 hover:text-slate-700">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
