import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Clock,
  Eye,
  Filter,
  History,
  Layers,
  RotateCcw,
  Search,
  Trash2,
  X,
  CheckCircle2,
  PlusCircle,
  MinusCircle,
  Edit3,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { ConfirmModal } from '../components/ConfirmModal';

interface DiffItem {
  field: string;
  label: string;
  sectionName?: string;
  elementName?: string;
  fieldName?: string;
  type: 'added' | 'removed' | 'modified';
  previous: any;
  current: any;
}

interface ChangeEntry {
  id: string;
  entity_type: string;
  entity_id: string;
  page_slug: string;
  page_name: string;
  section_id: string;
  section_name: string;
  element_name?: string;
  changed_field?: string;
  change_summary: string;
  action: string;
  status?: string;
  admin_user: string;
  approved_by?: string;
  approved_at?: string | null;
  published_at?: string | null;
  queue_id?: string;
  is_live: number;
  is_final_approved?: number;
  created_at: string;
  diffs: DiffItem[];
}

interface PageVersionSummary {
  id: string;
  pageSlug: string;
  pageName: string;
  action: string;
  changed_summary: string;
  created_by: string;
  created_at: string;
}

function formatVal(val: any): string {
  if (val === null || val === undefined || val === '') return '— (empty)';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

function formatCompactVal(val: any): string {
  const s = formatVal(val).replace(/\s+/g, ' ').trim();
  return s.length > 90 ? `${s.slice(0, 87)}...` : s;
}

function formatStatusLabel(status = '', action = '') {
  const s = (status || '').toLowerCase();
  switch (s) {
    case 'published':
      return 'Published';
    case 'pending_approval':
      return 'Pending Approval';
    case 'scheduled':
      return 'Approved & Scheduled';
    case 'approved':
      return 'Approved';
    case 'draft':
      return 'Draft';
    case 'rejected':
      return 'Rejected';
    case 'discarded':
      return 'Discarded';
    case 'failed':
      return 'Failed';
    case 'restored':
      return 'Restored';
    case 'deleted':
      return 'Deleted Draft';
    default:
      return (action || s || 'Updated').replace(/_/g, ' ');
  }
}

function statusBadgeClass(status = '', action = '') {
  const s = (status || '').toLowerCase();
  switch (s) {
    case 'published':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'pending_approval':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'scheduled':
    case 'approved':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    case 'restored':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'rejected':
    case 'failed':
      return 'bg-red-100 text-red-800 border-red-200';
    case 'discarded':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'draft':
    default:
      return actionBadgeClass(action);
  }
}

function actionBadgeClass(action: string) {
  switch (action) {
    case 'publish':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'restore':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'create':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    case 'delete':
      return 'bg-red-100 text-red-800 border-red-200';
    case 'pre_publish':
    case 'pre_restore':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function ChangeHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'versions' ? 'versions' : 'changes';
  const initialCat = searchParams.get('category') === 'final_approved' ? 'final_approved' : 'all';
  const [tab, setTab] = useState<'changes' | 'versions'>(initialTab);

  // Change History state
  const [historyCategory, setHistoryCategory] = useState<'all' | 'final_approved'>(initialCat);
  const [counts, setCounts] = useState<{ allCount: number; finalApprovedCount: number }>({
    allCount: 0,
    finalApprovedCount: 0,
  });
  const [entries, setEntries] = useState<ChangeEntry[]>([]);
  const [filterPages, setFilterPages] = useState<{ slug: string; name: string }[]>([]);
  const [filterSections, setFilterSections] = useState<string[]>([]);
  const [filterAdmins, setFilterAdmins] = useState<string[]>([]);
  const [filterStatuses, setFilterStatuses] = useState<string[]>([]);
  const [pageFilter, setPageFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [adminFilter, setAdminFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQ, setSearchQ] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loadingChanges, setLoadingChanges] = useState(true);

  // Page Version History state
  const [versions, setVersions] = useState<PageVersionSummary[]>([]);
  const [versionPages, setVersionPages] = useState<{ slug: string; displayName: string }[]>([]);
  const [versionPageSlug, setVersionPageSlug] = useState(searchParams.get('slug') || 'all');
  const [loadingVersions, setLoadingVersions] = useState(false);

  // Modals & Actions
  const [inspectChange, setInspectChange] = useState<any | null>(null);
  const [restoreChangeTarget, setRestoreChangeTarget] = useState<ChangeEntry | null>(null);
  const [deleteChangeTarget, setDeleteChangeTarget] = useState<ChangeEntry | null>(null);
  const [inspectVersion, setInspectVersion] = useState<any | null>(null);
  const [restoreVersionTarget, setRestoreVersionTarget] = useState<PageVersionSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3800);
  };

  const loadChanges = async () => {
    setLoadingChanges(true);
    try {
      const qs = new URLSearchParams();
      qs.set('category', historyCategory);
      if (pageFilter !== 'all') qs.set('page', pageFilter);
      if (sectionFilter !== 'all') qs.set('section', sectionFilter);
      if (adminFilter !== 'all') qs.set('adminUser', adminFilter);
      if (historyCategory === 'all' && statusFilter !== 'all') qs.set('status', statusFilter);
      if (searchQ.trim()) qs.set('q', searchQ.trim());
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      const res = await apiRequest<{
        entries: ChangeEntry[];
        counts?: { allCount: number; finalApprovedCount: number };
        pages: { slug: string; name: string }[];
        sections: string[];
        adminUsers?: string[];
        statuses?: string[];
      }>(`/api/history?${qs.toString()}`);
      setEntries(res.entries || []);
      if (res.counts) setCounts(res.counts);
      setFilterPages(res.pages || []);
      setFilterSections(res.sections || []);
      setFilterAdmins(res.adminUsers || []);
      setFilterStatuses(res.statuses || []);
    } finally {
      setLoadingChanges(false);
    }
  };

  const loadVersions = async () => {
    setLoadingVersions(true);
    try {
      const qs = versionPageSlug !== 'all' ? `?slug=${encodeURIComponent(versionPageSlug)}` : '';
      const res = await apiRequest<{
        versions: PageVersionSummary[];
        pages: { slug: string; displayName: string }[];
      }>(`/api/history/page-versions/list${qs}`);
      setVersions(res.versions || []);
      setVersionPages(res.pages || []);
    } finally {
      setLoadingVersions(false);
    }
  };

  useEffect(() => {
    loadChanges();
  }, [historyCategory, pageFilter, sectionFilter, adminFilter, statusFilter, dateFrom, dateTo]);

  useEffect(() => {
    if (tab === 'versions') loadVersions();
  }, [tab, versionPageSlug]);

  const handleOpenChangeDetails = async (entry: ChangeEntry) => {
    const res = await apiRequest<{ entry: any }>(`/api/history/${entry.id}`);
    setInspectChange(res.entry);
  };

  const handleOpenVersionDetails = async (v: PageVersionSummary) => {
    const res = await apiRequest<any>(`/api/history/page-versions/${v.id}`);
    setInspectVersion(res);
  };

  const handleConfirmRestoreChange = async () => {
    if (!restoreChangeTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/history/${restoreChangeTarget.id}/restore`, { method: 'POST' });
      setRestoreChangeTarget(null);
      setInspectChange(null);
      await loadChanges();
      showToast('Restored previous value to live website & recorded restoration in Change History!');
    } catch (err: any) {
      showToast(err.message || 'Restore failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteChange = async () => {
    if (!deleteChangeTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/history/${deleteChangeTarget.id}`, { method: 'DELETE' });
      setDeleteChangeTarget(null);
      await loadChanges();
      showToast('Change History record deleted.');
    } catch (err: any) {
      showToast(err.message || 'Delete failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestoreVersion = async () => {
    if (!restoreVersionTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/history/page-versions/${restoreVersionTarget.id}/restore`, { method: 'POST' });
      setRestoreVersionTarget(null);
      setInspectVersion(null);
      await Promise.all([loadVersions(), loadChanges()]);
      showToast(`Restored full ${restoreVersionTarget.pageName} page version to live website!`);
    } catch (err: any) {
      showToast(err.message || 'Version restore failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <History className="h-5 w-5 text-sky-600" />
            Change History &amp; Version Restore
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track every edit across pages, sections, SEO, and Social Media, compare versions, and safely restore individual changes or full pages.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => {
              setTab('changes');
              setSearchParams({});
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'changes' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Change History
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('versions');
              setSearchParams({ tab: 'versions' });
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'versions' ? 'bg-sky-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Page Version History
          </button>
        </div>
      </div>

      {/* TAB 1: CHANGE HISTORY */}
      {tab === 'changes' && (
        <div className="space-y-4">
          {/* Category Switcher: 1. All Change History | 2. Final Approved Changes */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="inline-flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setHistoryCategory('all');
                  setSearchParams({});
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  historyCategory === 'all'
                    ? 'bg-[#123D64] text-white shadow-xs'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>All Change History</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    historyCategory === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {counts.allCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHistoryCategory('final_approved');
                  setStatusFilter('all');
                  setSearchParams({ category: 'final_approved' });
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  historyCategory === 'final_approved'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100 border border-emerald-200'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Final Approved Changes</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    historyCategory === 'final_approved' ? 'bg-white/20 text-white' : 'bg-emerald-200 text-emerald-900'
                  }`}
                >
                  {counts.finalApprovedCount}
                </span>
              </button>
            </div>

            <div className="text-[11px] text-slate-500">
              {historyCategory === 'final_approved'
                ? 'Showing ONLY changes submitted for approval, finally approved, and published to the live website.'
                : 'Complete audit log of every draft, approval submission, rejection, discard, schedule, and live publish.'}
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-8 items-end">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Search Changes</label>
              <div className="relative flex gap-1.5">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') loadChanges();
                    }}
                    placeholder="Element, field, user, section..."
                    className="w-full rounded-xl border border-slate-200 pl-8 pr-3 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={loadChanges}
                  className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Search
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Page</label>
              <select
                value={pageFilter}
                onChange={(e) => setPageFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
              >
                <option value="all">All Pages</option>
                {filterPages.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Section</label>
              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
              >
                <option value="all">All Sections</option>
                {filterSections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Admin User</label>
              <select
                value={adminFilter}
                onChange={(e) => setAdminFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
              >
                <option value="all">All Admins</option>
                {filterAdmins.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status</label>
              <select
                value={historyCategory === 'final_approved' ? 'published' : statusFilter}
                disabled={historyCategory === 'final_approved'}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="all">All Statuses</option>
                {(filterStatuses.length > 0
                  ? filterStatuses
                  : ['draft', 'pending_approval', 'scheduled', 'published', 'rejected', 'discarded', 'failed', 'restored']
                ).map((st) => (
                  <option key={st} value={st}>
                    {formatStatusLabel(st)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">From Date</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">To Date</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
              {(pageFilter !== 'all' || sectionFilter !== 'all' || adminFilter !== 'all' || statusFilter !== 'all' || searchQ || dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setPageFilter('all');
                    setSectionFilter('all');
                    setAdminFilter('all');
                    setStatusFilter('all');
                    setSearchQ('');
                    setDateFrom('');
                    setDateTo('');
                  }}
                  title="Clear filters"
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <Filter className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Change History Table / Cards */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {loadingChanges ? (
              <div className="p-8 text-center text-xs text-slate-500">Loading Change History...</div>
            ) : entries.length === 0 ? (
              <div className="p-8 text-center space-y-1">
                <p className="text-sm font-semibold text-slate-700">
                  {historyCategory === 'final_approved'
                    ? 'No Final Approved Changes match your filters yet'
                    : 'No recorded changes match your filters'}
                </p>
                <p className="text-xs text-slate-500">
                  {historyCategory === 'final_approved'
                    ? 'Only changes submitted for approval, finally approved, and published to the live website appear here.'
                    : 'Any page, section, element, style, SEO, or Social Media edits saved, submitted, discarded, or published appear here automatically.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {entries.map((entry) => {
                  const firstDiff = entry.diffs?.[0];
                  const canRestore =
                    !['discarded', 'deleted', 'failed'].includes((entry.status || '').toLowerCase()) &&
                    (entry.is_live === 1 || entry.entity_type === 'section' || entry.entity_type === 'design' || entry.entity_type === 'social' || entry.entity_type === 'settings' || entry.entity_type === 'seo');
                  return (
                    <div key={entry.id} className="p-4 flex flex-wrap items-start justify-between gap-4 hover:bg-slate-50/70">
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(entry.status, entry.action)}`}>
                            {formatStatusLabel(entry.status, entry.action)}
                          </span>
                          {entry.is_final_approved === 1 && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              <ShieldCheck className="h-3 w-3" /> Final Approved &amp; Live
                            </span>
                          )}
                          <span className="rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-semibold text-[#123D64]">
                            Page: {entry.page_name || 'Global'}
                          </span>
                          {entry.section_name && (
                            <span className="rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              Section: {entry.section_name}
                            </span>
                          )}
                          {(entry.element_name || firstDiff?.elementName) && (
                            <span className="rounded-md bg-[#DDF3FF] border border-sky-200 px-2 py-0.5 text-[11px] font-semibold text-[#123D64]">
                              Element: {entry.element_name || firstDiff?.elementName}
                            </span>
                          )}
                          {(entry.changed_field || firstDiff?.fieldName) && (
                            <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                              Field: {entry.changed_field || firstDiff?.fieldName}
                            </span>
                          )}
                        </div>

                        <div className="text-xs font-semibold text-slate-900">{entry.change_summary}</div>

                        {firstDiff && (
                          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[11px]">
                            <span className="font-bold text-slate-600">
                              {firstDiff.elementName || entry.element_name || 'Element'} ({firstDiff.fieldName || firstDiff.label}):
                            </span>
                            <span className="rounded bg-red-50 border border-red-200 px-2 py-0.5 font-mono text-[10px] text-red-800">
                              Before: {formatCompactVal(firstDiff.previous)}
                            </span>
                            <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                            <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-[10px] text-emerald-800">
                              After: {formatCompactVal(firstDiff.current)}
                            </span>
                            {entry.diffs.length > 1 && (
                              <span className="text-[10px] font-bold text-sky-700">
                                +{entry.diffs.length - 1} more field{entry.diffs.length - 1 === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          <span>
                            <strong>Changed By:</strong> {entry.admin_user}
                          </span>
                          <span>
                            <strong>Changed At:</strong> {new Date(entry.created_at).toLocaleString()}
                          </span>
                          {entry.approved_by && (
                            <span className="text-emerald-800">
                              <strong>Approved By:</strong> {entry.approved_by}
                            </span>
                          )}
                          {entry.published_at && (
                            <span className="text-emerald-800">
                              <strong>Published At:</strong> {new Date(entry.published_at).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenChangeDetails(entry)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5 text-sky-600" />
                          View Changes
                        </button>

                        {canRestore && (
                          <button
                            type="button"
                            onClick={() => setRestoreChangeTarget(entry)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore This Change
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setDeleteChangeTarget(entry)}
                          title="Delete history entry"
                          className="rounded-xl border border-red-200 p-1.5 text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FULL PAGE VERSION HISTORY */}
      {tab === 'versions' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Full Page Snapshots</h2>
              <p className="text-[11px] text-slate-500">
                Automatic full-page versions are saved before publishing changes or restoring. Older versions are never overwritten.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-700">Page:</label>
              <select
                value={versionPageSlug}
                onChange={(e) => setVersionPageSlug(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold"
              >
                <option value="all">All Pages</option>
                {versionPages.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.displayName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {loadingVersions ? (
              <div className="p-8 text-center text-xs text-slate-500">Loading Page Version History...</div>
            ) : versions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No saved page versions found for this selection.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {versions.map((v) => (
                  <div key={v.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${actionBadgeClass(v.action)}`}>
                          {v.action.replace('_', ' ')}
                        </span>
                        <span className="rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                          {v.pageName}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">{v.changed_summary}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span>
                          <strong>Admin:</strong> {v.created_by}
                        </span>
                        <span>
                          <strong>Saved At:</strong> {new Date(v.created_at).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenVersionDetails(v)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5 text-sky-600" />
                        View Version
                      </button>
                      <button
                        type="button"
                        onClick={() => setRestoreVersionTarget(v)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Restore This Version
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW CHANGES DIFF MODAL */}
      {inspectChange && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${statusBadgeClass(inspectChange.status, inspectChange.action)}`}>
                    {formatStatusLabel(inspectChange.status, inspectChange.action)}
                  </span>
                  {inspectChange.is_final_approved === 1 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                      <ShieldCheck className="h-3 w-3" /> Final Approved &amp; Published Live
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-slate-900">{inspectChange.change_summary}</h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1 text-[11px] text-slate-600">
                  <div><strong>Page:</strong> {inspectChange.page_name || 'Global'}</div>
                  <div><strong>Section:</strong> {inspectChange.section_name || '—'}</div>
                  <div><strong>Element:</strong> {inspectChange.element_name || inspectChange.diffs?.[0]?.elementName || '—'}</div>
                  <div><strong>Changed Field:</strong> {inspectChange.changed_field || inspectChange.diffs?.[0]?.fieldName || '—'}</div>
                  <div><strong>Changed By:</strong> {inspectChange.admin_user}</div>
                  <div><strong>Changed At:</strong> {new Date(inspectChange.created_at).toLocaleString()}</div>
                  {inspectChange.approved_by && (
                    <div className="text-emerald-800"><strong>Approved By:</strong> {inspectChange.approved_by}</div>
                  )}
                  {inspectChange.published_at && (
                    <div className="text-emerald-800"><strong>Published At:</strong> {new Date(inspectChange.published_at).toLocaleString()}</div>
                  )}
                </div>
              </div>
              <button type="button" onClick={() => setInspectChange(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {Array.isArray(inspectChange.diffs) && inspectChange.diffs.length > 0 ? (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Detailed Before vs After Changes ({inspectChange.diffs.length})
                  </h4>
                  {inspectChange.diffs.map((d: DiffItem, idx: number) => (
                    <div key={idx} className="rounded-xl border border-slate-200 overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3.5 py-2 border-b border-slate-200">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-[#123D64]">{d.elementName || inspectChange.element_name || 'Element'}</span>
                          <span className="text-slate-400">•</span>
                          <span className="font-semibold text-slate-700">{d.fieldName || d.label || d.field}</span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            d.type === 'added'
                              ? 'bg-emerald-100 text-emerald-800'
                              : d.type === 'removed'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {d.type === 'added' && <PlusCircle className="h-3 w-3" />}
                          {d.type === 'removed' && <MinusCircle className="h-3 w-3" />}
                          {d.type === 'modified' && <Edit3 className="h-3 w-3" />}
                          {d.type}
                        </span>
                      </div>
                      <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs">
                        <div className="p-3 bg-red-50/40">
                          <div className="text-[10px] font-bold uppercase text-red-700 mb-1">Before (Previous Version)</div>
                          <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-slate-800">
                            {formatVal(d.previous)}
                          </pre>
                        </div>
                        <div className="p-3 bg-emerald-50/40">
                          <div className="text-[10px] font-bold uppercase text-emerald-700 mb-1">After (New Version)</div>
                          <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-slate-800">
                            {formatVal(d.current)}
                          </pre>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl border border-red-200 bg-red-50/40 p-3.5">
                    <div className="text-[11px] font-bold uppercase text-red-700 mb-2">Previous Value</div>
                    <pre className="whitespace-pre-wrap break-words font-mono text-[11px] max-h-80 overflow-y-auto">
                      {formatVal(inspectChange.previousValue)}
                    </pre>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                    <div className="text-[11px] font-bold uppercase text-emerald-700 mb-2">New Value</div>
                    <pre className="whitespace-pre-wrap break-words font-mono text-[11px] max-h-80 overflow-y-auto">
                      {formatVal(inspectChange.newValue)}
                    </pre>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
              <span className="text-[11px] text-slate-500">
                Restoring creates an automatic backup and keeps all history records intact.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setInspectChange(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Close
                </button>
                {!['discarded', 'deleted', 'failed'].includes((inspectChange.status || '').toLowerCase()) &&
                  (inspectChange.is_live === 1 || ['section', 'design', 'social', 'settings', 'seo', 'site_configs', 'product', 'blog'].includes(inspectChange.entity_type)) && (
                  <button
                    type="button"
                    onClick={() => setRestoreChangeTarget(inspectChange)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore This Change
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW FULL PAGE VERSION MODAL */}
      {inspectVersion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {inspectVersion.version.pageName} — Saved Version Preview
                </h3>
                <p className="text-[11px] text-slate-500">
                  Saved by <strong>{inspectVersion.version.createdBy}</strong> at{' '}
                  {new Date(inspectVersion.version.createdAt).toLocaleString()} • {inspectVersion.version.summary}
                </p>
              </div>
              <button type="button" onClick={() => setInspectVersion(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
                <div className="font-bold text-slate-800">Saved SEO Settings</div>
                <div>
                  <strong>Title:</strong> {inspectVersion.version.snapshot?.seo?.seoTitle || '—'}
                </div>
                <div>
                  <strong>Description:</strong> {inspectVersion.version.snapshot?.seo?.metaDescription || '—'}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Sections in This Version ({inspectVersion.version.snapshot?.sections?.length || 0})
                </h4>
                {(inspectVersion.version.snapshot?.sections || []).map((sec: any, idx: number) => (
                  <div key={sec.id || idx} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">
                        {idx + 1}. {sec.name || sec.id}
                      </span>
                      <span className={`text-[10px] font-bold uppercase ${sec.visible === false ? 'text-slate-400' : 'text-emerald-700'}`}>
                        {sec.visible === false ? 'Hidden' : 'Visible'}
                      </span>
                    </div>
                    {sec.content?.heading && <div className="text-slate-700">Heading: {sec.content.heading}</div>}
                    {sec.content?.paragraphs?.[0] && (
                      <div className="text-slate-500 line-clamp-2">{sec.content.paragraphs[0]}</div>
                    )}
                  </div>
                ))}
              </div>

              {inspectVersion.diffsVsLive?.length > 0 ? (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-700">
                    Differences vs Current Live Page ({inspectVersion.diffsVsLive.length})
                  </h4>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2 max-h-60 overflow-y-auto text-xs">
                    {inspectVersion.diffsVsLive.slice(0, 20).map((d: DiffItem, i: number) => (
                      <div key={i} className="border-b border-amber-100 pb-1.5 last:border-0">
                        <span className="font-semibold text-slate-800">{d.label}</span>
                        <span className="ml-2 text-[10px] uppercase font-bold text-amber-700">({d.type})</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" /> This version matches the current live page.
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setInspectVersion(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() =>
                  setRestoreVersionTarget({
                    id: inspectVersion.version.id,
                    pageSlug: inspectVersion.version.pageSlug,
                    pageName: inspectVersion.version.pageName,
                    action: inspectVersion.version.action,
                    changed_summary: inspectVersion.version.summary,
                    created_by: inspectVersion.version.createdBy,
                    created_at: inspectVersion.version.createdAt,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore This Version Live
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODALS */}
      <ConfirmModal
        open={Boolean(restoreChangeTarget)}
        title="Restore Previous Change?"
        message={`Restore "${restoreChangeTarget?.section_name}" on ${restoreChangeTarget?.page_name} to its previous value? An automatic backup will be created, live website content will update immediately, and a new Change History record will be logged without deleting existing history.`}
        confirmLabel="Confirm & Restore"
        loading={busy}
        onCancel={() => setRestoreChangeTarget(null)}
        onConfirm={handleConfirmRestoreChange}
      />

      <ConfirmModal
        open={Boolean(deleteChangeTarget)}
        title="Delete Change History Record?"
        message={`Permanently delete this Change History record ("${deleteChangeTarget?.change_summary}")? This only removes the history log entry and will not alter live website content.`}
        confirmLabel="Delete Record"
        danger
        loading={busy}
        onCancel={() => setDeleteChangeTarget(null)}
        onConfirm={handleConfirmDeleteChange}
      />

      <ConfirmModal
        open={Boolean(restoreVersionTarget)}
        title="Restore Full Page Version?"
        message={`Restore the entire ${restoreVersionTarget?.pageName} page to the saved version from ${
          restoreVersionTarget ? new Date(restoreVersionTarget.created_at).toLocaleString() : ''
        }? An automatic backup and a snapshot of the current live version will be preserved before restoring.`}
        confirmLabel="Restore Full Page"
        loading={busy}
        onCancel={() => setRestoreVersionTarget(null)}
        onConfirm={handleConfirmRestoreVersion}
      />
    </div>
  );
}
