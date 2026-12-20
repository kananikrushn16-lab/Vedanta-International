import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface UnsavedGuardConfig {
  isDirty: boolean;
  onSave: () => Promise<boolean>;
  onDiscard: () => void | Promise<void>;
}

interface UnsavedGuardContextValue {
  setGuard: (cfg: UnsavedGuardConfig | null) => void;
  requestNavigation: (proceed: () => void) => void;
}

const UnsavedGuardContext = createContext<UnsavedGuardContextValue>({
  setGuard: () => {},
  requestNavigation: (proceed) => proceed(),
});

export function UnsavedGuardProvider({ children }: { children: React.ReactNode }) {
  const [guard, setGuardState] = useState<UnsavedGuardConfig | null>(null);
  const [pendingProceed, setPendingProceed] = useState<(() => void) | null>(null);
  const [busyAction, setBusyAction] = useState<'save' | 'discard' | null>(null);
  const [errMsg, setErrMsg] = useState('');

  const setGuard = useCallback((cfg: UnsavedGuardConfig | null) => {
    setGuardState(cfg);
  }, []);

  const requestNavigation = useCallback(
    (proceed: () => void) => {
      if (!guard || !guard.isDirty) {
        proceed();
        return;
      }
      setErrMsg('');
      setPendingProceed(() => proceed);
    },
    [guard]
  );

  const handleContinue = () => {
    if (busyAction) return;
    setPendingProceed(null);
    setErrMsg('');
  };

  const handleDiscard = async () => {
    if (!guard || busyAction) return;
    setBusyAction('discard');
    setErrMsg('');
    try {
      await guard.onDiscard();
      const fn = pendingProceed;
      setPendingProceed(null);
      if (fn) fn();
    } catch (e: any) {
      setErrMsg(e?.message || 'Failed to discard changes.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSave = async () => {
    if (!guard || busyAction) return;
    setBusyAction('save');
    setErrMsg('');
    try {
      const ok = await guard.onSave();
      if (ok) {
        const fn = pendingProceed;
        setPendingProceed(null);
        if (fn) fn();
      } else {
        setErrMsg('Could not save changes. Please review and try again.');
      }
    } catch (e: any) {
      setErrMsg(e?.message || 'Could not save changes.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <UnsavedGuardContext.Provider value={{ setGuard, requestNavigation }}>
      {children}

      {pendingProceed && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-guard-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="unsaved-guard-title" className="text-base font-bold text-slate-900">
                    Unsaved Changes
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    You have unsaved changes. Do you want to discard them?
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleContinue}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
                aria-label="Close confirmation dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {errMsg && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {errMsg}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleContinue}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Continue Editing
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleDiscard}
                className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-red-300"
              >
                {busyAction === 'discard' ? 'Discarding...' : 'Discard Changes'}
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleSave}
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:bg-sky-300"
              >
                {busyAction === 'save' ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </UnsavedGuardContext.Provider>
  );
}

export function useUnsavedGuard() {
  return useContext(UnsavedGuardContext);
}
