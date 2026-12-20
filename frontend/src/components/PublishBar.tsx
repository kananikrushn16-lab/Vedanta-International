import React, { useState } from 'react';
import { Save, Eye, Send, RotateCcw, XCircle, AlertCircle, CheckCircle2 } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';

interface PublishBarProps {
  hasUnsavedLocal: boolean;
  hasUnpublishedDraft: boolean;
  saving?: boolean;
  publishing?: boolean;
  lastSavedAt?: string;
  lastPublishedAt?: string | null;
  onSaveDraft: () => Promise<void> | void;
  onPreview: () => void;
  onPublish: () => Promise<void> | void;
  onCancelLocal: () => void;
  onResetToPublished: () => Promise<void> | void;
  publishConfirmMessage?: string;
}

export function PublishBar({
  hasUnsavedLocal,
  hasUnpublishedDraft,
  saving = false,
  publishing = false,
  lastSavedAt,
  lastPublishedAt,
  onSaveDraft,
  onPreview,
  onPublish,
  onCancelLocal,
  onResetToPublished,
  publishConfirmMessage = 'Submit these updates to the Content Approval & Publishing Manager? Nothing goes live until approved.',
}: PublishBarProps) {
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <>
      <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {hasUnsavedLocal ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 font-semibold text-amber-700 border border-amber-200">
              <AlertCircle className="h-3.5 w-3.5" />
              Unsaved Changes
            </span>
          ) : hasUnpublishedDraft ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 font-semibold text-sky-700 border border-sky-200">
              <AlertCircle className="h-3.5 w-3.5" />
              Draft Saved (Not Yet Published)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Published &amp; Synced
            </span>
          )}

          {lastSavedAt && (
            <span className="text-slate-500 hidden sm:inline">
              Saved: {new Date(lastSavedAt).toLocaleString()}
            </span>
          )}
          {lastPublishedAt && (
            <span className="text-slate-400 hidden md:inline">
              • Live: {new Date(lastPublishedAt).toLocaleString()}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedLocal && (
            <button
              type="button"
              onClick={onCancelLocal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <XCircle className="h-3.5 w-3.5 text-slate-500" />
              Cancel Changes
            </button>
          )}

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            title="Reset draft to previously published version"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden sm:inline">Reset to Saved</span>
          </button>

          <button
            type="button"
            onClick={onPreview}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-3.5 w-3.5 text-sky-600" />
            Preview
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={onSaveDraft}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving Draft...' : 'Save as Draft'}
          </button>

          <button
            type="button"
            disabled={publishing}
            onClick={() => setConfirmPublish(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-sky-700 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {publishing ? 'Submitting...' : 'Submit for Approval'}
          </button>
        </div>
      </div>

      <ConfirmModal
        open={confirmPublish}
        title="Submit for Approval?"
        message={publishConfirmMessage}
        confirmLabel="Submit for Approval"
        loading={publishing}
        onCancel={() => setConfirmPublish(false)}
        onConfirm={async () => {
          await onPublish();
          setConfirmPublish(false);
        }}
      />

      <ConfirmModal
        open={confirmReset}
        title="Reset to Previously Saved Version?"
        message="This will discard all unpublished draft edits and revert to the last published version."
        confirmLabel="Reset Version"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={async () => {
          await onResetToPublished();
          setConfirmReset(false);
        }}
      />
    </>
  );
}
