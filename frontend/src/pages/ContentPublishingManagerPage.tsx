import React, { useEffect, useState } from 'react';
import {
  CheckSquare, FileEdit, Search, Eye, Edit3, CheckCircle2, Calendar,
  XCircle, Send, Trash2, Clock, Layers, ShieldAlert, AlertTriangle, Globe, RefreshCw
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  ApprovalActionModal,
  DraftActionModal,
  EditContentModal,
  PreviewComparisonModal,
  QueueItemSummary,
  ScheduleDateTimeModal,
  StatusBadge,
  formatInTimezone,
} from '../components/PublishingModals';

export function ContentPublishingManagerPage() {
  // ONLY TWO INTERNAL CATEGORIES: 'approval' and 'draft'
  const [category, setCategory] = useState<'approval' | 'draft'>('approval');
  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [items, setItems] = useState<QueueItemSummary[]>([]);
  const [counts, setCounts] = useState({
    approvalActiveCount: 0,
    pendingApprovalCount: 0,
    scheduledCount: 0,
    failedCount: 0,
    draftCount: 0,
    publishedCount: 0,
    rejectedCount: 0,
  });
  const [search, setSearch] = useState('');
  const [pageFilter, setPageFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ msg: string; type?: 'ok' | 'err' } | null>(null);

  // Modals
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [draftOpenItem, setDraftOpenItem] = useState<QueueItemSummary | null>(null);
  const [approvalOpenItem, setApprovalOpenItem] = useState<QueueItemSummary | null>(null);
  const [scheduleState, setScheduleState] = useState<{
    item: QueueItemSummary;
    mode: 'approve_schedule' | 'draft_schedule' | 'reschedule';
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'approve_publish' | 'draft_publish_now' | 'cancel_schedule' | 'delete_draft';
    item: QueueItemSummary;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<QueueItemSummary | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);

  const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3800);
  };

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        category,
        status: category === 'draft' ? 'draft' : statusFilter,
      });
      if (search.trim()) qs.set('q', search.trim());
      if (pageFilter !== 'all') qs.set('page', pageFilter);
      const res = await apiRequest<{
        category: 'approval' | 'draft';
        items: QueueItemSummary[];
        counts: typeof counts;
      }>(`/api/publishing-manager?${qs.toString()}`);
      setItems(res.items || []);
      if (res.counts) setCounts(res.counts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [category, statusFilter, pageFilter]);

  // Periodically refresh to keep scheduled status up to date with server scheduler
  useEffect(() => {
    const timer = setInterval(() => {
      load().catch(() => undefined);
    }, 20000);
    return () => clearInterval(timer);
  }, [category, statusFilter, pageFilter, search]);

  const executeConfirmAction = async () => {
    if (!confirmAction) return;
    const { kind, item } = confirmAction;
    setBusy(true);
    try {
      if (kind === 'approve_publish') {
        await apiRequest(`/api/publishing-manager/${item.id}/approve-publish`, { method: 'POST' });
        showToast(`"${item.title}" approved and published to the live website!`);
      } else if (kind === 'draft_publish_now') {
        await apiRequest(`/api/publishing-manager/${item.id}/draft/publish-now`, { method: 'POST' });
        showToast(`Draft "${item.title}" published immediately and moved out of Drafts!`);
      } else if (kind === 'cancel_schedule') {
        await apiRequest(`/api/publishing-manager/${item.id}/cancel-schedule`, {
          method: 'POST',
          json: { returnTo: item.origin === 'draft' ? 'draft' : 'pending_approval' },
        });
        showToast(`Cancelled scheduled publication for "${item.title}".`);
      } else if (kind === 'delete_draft') {
        await apiRequest(`/api/publishing-manager/${item.id}`, { method: 'DELETE' });
        showToast(`Deleted draft "${item.title}".`);
      }
      setConfirmAction(null);
      await load();
    } catch (err: any) {
      await load();
      showToast(err.message || 'Operation failed.', 'err');
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDraftForApproval = async (item: QueueItemSummary) => {
    setBusy(true);
    try {
      await apiRequest(`/api/publishing-manager/${item.id}/draft/submit`, { method: 'POST' });
      await load();
      showToast(`"${item.title}" submitted to Approval category!`);
    } catch (err: any) {
      showToast(err.message || 'Failed to submit draft.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/publishing-manager/${rejectTarget.id}/reject`, {
        method: 'POST',
        json: { reason: rejectReason },
      });
      setRejectTarget(null);
      setRejectReason('');
      await load();
      showToast('Update rejected and logged in Change History.');
    } catch (err: any) {
      showToast(err.message || 'Rejection failed.', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-lg ${
            toast.type === 'err' ? 'bg-rose-700' : 'bg-[#123D64]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#123D64]">Content Approval &amp; Publishing Manager</h1>
          <p className="text-xs text-slate-500">
            Centralized publishing gate for Vedant International. Review, edit, approve, publish immediately, or schedule updates with full Change History tracking.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await apiRequest('/api/publishing-manager/scheduler/run', { method: 'POST' });
            await load();
            showToast('Refreshed queue & checked due scheduled publications.');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#0088C8]" /> Refresh Queue
        </button>
      </div>

      {/* ONLY TWO CATEGORIES: A. Approval and B. Draft */}
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setCategory('approval')}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
            category === 'approval'
              ? 'border-[#0088C8] bg-[#DDF3FF]/75 shadow-sm'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              category === 'approval' ? 'bg-[#123D64] text-white' : 'bg-slate-100 text-slate-600'
            }`}>
              <CheckSquare className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#123D64]">Approval</div>
              <div className="text-[11px] text-slate-500">
                Submitted updates &amp; scheduled releases ({counts.pendingApprovalCount} pending, {counts.scheduledCount} scheduled)
              </div>
            </div>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${
            category === 'approval' ? 'bg-[#0088C8] text-white' : 'bg-slate-100 text-slate-700'
          }`}>
            {counts.approvalActiveCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCategory('draft')}
          className={`flex items-center justify-between rounded-2xl border p-4 text-left transition ${
            category === 'draft'
              ? 'border-[#0088C8] bg-[#DDF3FF]/75 shadow-sm'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              category === 'draft' ? 'bg-[#123D64] text-white' : 'bg-slate-100 text-slate-600'
            }`}>
              <FileEdit className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#123D64]">Draft</div>
              <div className="text-[11px] text-slate-500">
                Saved drafts — publish now, schedule &amp; publish, or submit for approval
              </div>
            </div>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${
            category === 'draft' ? 'bg-[#0088C8] text-white' : 'bg-slate-100 text-slate-700'
          }`}>
            {counts.draftCount}
          </span>
        </button>
      </div>

      {/* Filters & Status Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 flex-1 min-w-[220px] max-w-md">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') load();
              }}
              placeholder={`Search ${category === 'approval' ? 'updates' : 'drafts'} by title, page, or section...`}
              className="w-full bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pageFilter}
              onChange={(e) => setPageFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="all">All Website Sections</option>
              <option value="home">Home Page</option>
              <option value="about">About Us</option>
              <option value="products">Product Page</option>
              <option value="blog">Blog Page</option>
              <option value="contact">Contact Us</option>
              <option value="footer">Footer</option>
              <option value="social">Social Media</option>
              <option value="seo">SEO Settings</option>
              <option value="media">Images and Banners</option>
              <option value="website settings">Website Settings</option>
            </select>

            <button
              type="button"
              onClick={load}
              className="rounded-xl bg-[#123D64] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0f3254]"
            >
              Search
            </button>
          </div>
        </div>

        {category === 'approval' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 text-[11px]">
            <span className="font-semibold text-slate-500 mr-1">Status View:</span>
            {[
              { id: 'active', label: `Active Queue (${counts.approvalActiveCount})` },
              { id: 'pending_approval', label: `Pending Approval (${counts.pendingApprovalCount})` },
              { id: 'scheduled', label: `Scheduled (${counts.scheduledCount})` },
              { id: 'failed', label: `Failed (${counts.failedCount})` },
              { id: 'published', label: `Published (${counts.publishedCount})` },
              { id: 'rejected', label: `Rejected (${counts.rejectedCount})` },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStatusFilter(s.id)}
                className={`rounded-full px-3 py-1 font-semibold transition ${
                  statusFilter === s.id
                    ? 'bg-[#123D64] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Items List */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Loading {category === 'approval' ? 'approval queue' : 'saved drafts'}...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
            {category === 'approval' ? <CheckSquare className="h-6 w-6" /> : <FileEdit className="h-6 w-6" />}
          </div>
          <h3 className="text-sm font-bold text-[#123D64]">
            {category === 'approval' ? 'No Matching Updates in Approval' : 'No Saved Drafts'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {category === 'approval'
              ? 'Edits submitted for approval from any page, footer, social media, SEO, blog, product, or settings editor will appear here.'
              : 'Drafts saved using "Save as Draft" in any editor appear here and remain unpublished until you choose Publish Now, Schedule & Publish, or Submit for Approval.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs hover:border-sky-200 transition"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.status} />
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#123D64]">
                      <Layers className="h-3 w-3 text-[#0088C8]" />
                      {item.pageName}
                    </span>
                    <span className="rounded-full bg-slate-50 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                      Section: {item.sectionName}
                    </span>
                    <span className="text-[11px] font-semibold text-sky-700">
                      {item.diffCount} change{item.diffCount === 1 ? '' : 's'}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>

                  {item.status === 'failed' && item.failureError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] text-red-800 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span><strong>Publication Error:</strong> {item.failureError}</span>
                    </div>
                  )}

                  {item.status === 'rejected' && item.rejectReason && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] text-rose-800">
                      <strong>Rejection Note:</strong> {item.rejectReason}
                    </div>
                  )}

                  {category === 'approval' ? (
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        Submitted: <strong className="text-slate-700">{formatInTimezone(item.submittedAt || item.createdAt, 'Asia/Kolkata')}</strong>
                      </span>
                      {item.scheduledAt && item.status === 'scheduled' && (
                        <span className="inline-flex items-center gap-1 text-[#0088C8] font-semibold">
                          <Calendar className="h-3.5 w-3.5" />
                          Scheduled: {formatInTimezone(item.scheduledAt, item.timezone || 'Asia/Kolkata')}
                        </span>
                      )}
                      {item.publishedAt && item.status === 'published' && (
                        <span className="text-emerald-700 font-semibold">
                          Published: {formatInTimezone(item.publishedAt, 'Asia/Kolkata')}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        Created: <strong className="text-slate-700">{formatInTimezone(item.createdAt, 'Asia/Kolkata')}</strong>
                      </span>
                      <span>
                        Last Modified: <strong className="text-slate-700">{formatInTimezone(item.updatedAt, 'Asia/Kolkata')}</strong>
                      </span>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                {category === 'approval' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewId(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5 text-sky-600" /> Preview Changes
                    </button>

                    {(item.status === 'pending_approval' || item.status === 'failed') && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditId(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-indigo-600" /> Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => setApprovalOpenItem(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRejectReason('');
                            setRejectTarget(item);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </>
                    )}

                    {item.status === 'scheduled' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditId(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-indigo-600" /> Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => setScheduleState({ item, mode: 'reschedule' })}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0088C8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0073a9]"
                        >
                          <Calendar className="h-3.5 w-3.5" /> Reschedule
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmAction({ kind: 'cancel_schedule', item })}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel Schedule
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewId(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5 text-sky-600" /> Preview Draft
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditId(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-indigo-600" /> Edit Draft
                    </button>

                    <button
                      type="button"
                      onClick={() => setDraftOpenItem(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0088C8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0073a9]"
                    >
                      <Globe className="h-3.5 w-3.5" /> Publish / Actions
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmAction({ kind: 'delete_draft', item })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete Draft
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Modal */}
      <PreviewComparisonModal
        itemId={previewId}
        onClose={() => setPreviewId(null)}
      />

      {/* Edit Modal */}
      <EditContentModal
        itemId={editId}
        onClose={() => setEditId(null)}
        onSaved={async (updated) => {
          await load();
          showToast(
            updated.status === 'pending_approval'
              ? `"${updated.title}" saved in Approval (requires approval before publishing).`
              : `"${updated.title}" draft saved.`
          );
        }}
      />

      {/* Open Draft Publishing Options Modal (1. Publish Now, 2. Schedule & Publish, 3. Submit for Approval, 4. Edit Draft) */}
      <DraftActionModal
        item={draftOpenItem}
        onClose={() => setDraftOpenItem(null)}
        onPreview={(it) => setPreviewId(it.id)}
        onEdit={(it) => setEditId(it.id)}
        onPublishNow={(it) => setConfirmAction({ kind: 'draft_publish_now', item: it })}
        onSchedulePublish={(it) => setScheduleState({ item: it, mode: 'draft_schedule' })}
        onSubmitApproval={handleSubmitDraftForApproval}
      />

      {/* Open Approval Options Modal (Approve & Publish Now, Approve & Schedule, Edit Update, Reject Update) */}
      <ApprovalActionModal
        item={approvalOpenItem}
        onClose={() => setApprovalOpenItem(null)}
        onPreview={(it) => setPreviewId(it.id)}
        onApprovePublishNow={(it) => setConfirmAction({ kind: 'approve_publish', item: it })}
        onApproveSchedule={(it) => setScheduleState({ item: it, mode: 'approve_schedule' })}
        onEdit={(it) => setEditId(it.id)}
        onReject={(it) => { setRejectReason(''); setRejectTarget(it); }}
        onReschedule={(it) => setScheduleState({ item: it, mode: 'reschedule' })}
        onCancelSchedule={(it) => setConfirmAction({ kind: 'cancel_schedule', item: it })}
      />

      {/* Date/Time Scheduling Modal (Asia/Kolkata default) */}
      <ScheduleDateTimeModal
        item={scheduleState?.item || null}
        mode={scheduleState?.mode || 'approve_schedule'}
        onClose={() => setScheduleState(null)}
        onConfirmed={async (msg) => {
          await load();
          showToast(msg);
        }}
      />

      {/* Confirmation Dialogs */}
      <ConfirmModal
        open={Boolean(confirmAction)}
        title={
          confirmAction?.kind === 'approve_publish'
            ? 'Approve & Publish Now?'
            : confirmAction?.kind === 'draft_publish_now'
            ? 'Publish Draft Now?'
            : confirmAction?.kind === 'cancel_schedule'
            ? 'Cancel Scheduled Publication?'
            : 'Delete Draft?'
        }
        message={
          confirmAction?.kind === 'approve_publish'
            ? `Approve "${confirmAction.item.title}" and publish it immediately to the live website? Previous versions are safely preserved.`
            : confirmAction?.kind === 'draft_publish_now'
            ? `Publish draft "${confirmAction.item.title}" immediately to the live website? It will move out of Drafts and be recorded in Change History.`
            : confirmAction?.kind === 'cancel_schedule'
            ? `Cancel scheduled release for "${confirmAction.item.title}"?`
            : confirmAction
            ? `Permanently delete draft "${confirmAction.item.title}"?`
            : ''
        }
        confirmLabel={
          confirmAction?.kind === 'approve_publish'
            ? 'Approve & Publish Now'
            : confirmAction?.kind === 'draft_publish_now'
            ? 'Publish Now'
            : confirmAction?.kind === 'cancel_schedule'
            ? 'Cancel Schedule'
            : 'Delete Draft'
        }
        danger={confirmAction?.kind === 'delete_draft' || confirmAction?.kind === 'cancel_schedule'}
        loading={busy}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeConfirmAction}
      />

      {/* Reject Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-rose-100 p-2 text-rose-700">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Reject Update?</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  "{rejectTarget.title}" will be marked Rejected, will not go live, and will be logged in Change History.
                </p>
              </div>
            </div>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Optional rejection reason..."
              className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-800 focus:border-rose-400 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleReject}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busy ? 'Rejecting...' : 'Reject Update'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
