import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import { EmptyState, SensitiveConfirmModal } from '../components';
import { useAutofill } from '../hooks';
import { requestAutoDetectHostPermission } from '../services';
import type {
  AutofillFillItem,
  AutofillSuggestion,
  VaultData,
  VaultSettings,
} from '../types';
import { cn } from '../utils';

interface AutofillSuggestionsPageProps {
  vaultData: VaultData;
  settings: VaultSettings;
  onNotify: (msg: string, variant?: 'success' | 'error' | 'info') => void;
  onRefreshVault: () => Promise<void>;
}

export function AutofillSuggestionsPage({
  vaultData,
  settings,
  onNotify,
  onRefreshVault,
}: AutofillSuggestionsPageProps) {
  const {
    scanning,
    applying,
    scanResult,
    setScanResult,
    error,
    loadLatestScan,
    scanActiveTab,
    applyAutofill,
  } = useAutofill();

  const [pendingSensitiveConfirm, setPendingSensitiveConfirm] = useState(false);

  useEffect(() => {
    void loadLatestScan();
  }, [loadLatestScan]);

  const populatedFields = useMemo(
    () => vaultData.fields.filter((f) => f.value.trim().length > 0),
    [vaultData.fields],
  );

  const fieldMap = useMemo(
    () => new Map(vaultData.fields.map((f) => [f.id, f])),
    [vaultData.fields],
  );

  const updateSuggestion = (
    elementKey: string,
    updater: (prev: AutofillSuggestion) => AutofillSuggestion,
  ) => {
    if (!scanResult) return;
    setScanResult({
      ...scanResult,
      suggestions: scanResult.suggestions.map((s) =>
        s.elementKey === elementKey ? updater(s) : s,
      ),
    });
  };

  const approvedItems = useMemo(() => {
    if (!scanResult) return [];
    return scanResult.suggestions.filter(
      (s) => !s.isBlocked && s.approved && s.matchedFieldId && s.suggestedValue.trim().length > 0,
    );
  }, [scanResult]);

  const sensitiveApproved = useMemo(
    () => approvedItems.filter((s) => s.isSensitive),
    [approvedItems],
  );

  const executeFill = async (confirmedSensitive: boolean) => {
    if (!scanResult || approvedItems.length === 0) return;

    const payload: AutofillFillItem[] = approvedItems.map((s) => ({
      elementKey: s.elementKey,
      fieldId: s.matchedFieldId!,
      value: s.suggestedValue,
      isSensitive: s.isSensitive,
    }));

    const result = await applyAutofill(scanResult.tabId, payload, confirmedSensitive);
    if (result) {
      onNotify(
        `Autofilled ${result.filledCount} field${result.filledCount === 1 ? '' : 's'} on ${scanResult.domain}. Form was NOT submitted.`,
        'success',
      );
      await onRefreshVault();
    }
  };

  const handleApproveClick = async () => {
    if (approvedItems.length === 0) return;
    if (settings.requireSensitiveConfirmation && sensitiveApproved.length > 0) {
      setPendingSensitiveConfirm(true);
      return;
    }
    await executeFill(true);
  };

  const handleGrantPermission = async () => {
    const granted = await requestAutoDetectHostPermission();
    if (granted) {
      onNotify('Website access granted. Scanning current tab...', 'success');
      await scanActiveTab(false);
    } else {
      onNotify('Permission request was declined. You can still use Alt+Shift+F on any active tab.', 'info');
    }
  };

  const formTypeLabel = (type: string) => {
    switch (type) {
      case 'college':
        return 'College / Academic Form';
      case 'job_application':
        return 'Job Application Form';
      case 'registration':
        return 'Registration Form';
      case 'contact':
        return 'Contact Form';
      default:
        return 'Web Form';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
            Smart Autofill Suggestions
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Inspect detected website inputs, customize mappings, and approve autofill safely.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={scanning}
            onClick={() => void scanActiveTab(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg shadow-violet-950/30 transition hover:from-violet-500 hover:to-blue-500 disabled:opacity-50"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', scanning && 'animate-spin')} />
            {scanning ? 'Scanning Active Tab...' : 'Scan Active Browser Tab'}
          </button>
        </div>
      </div>

      {/* Security Guarantee Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-500/20 bg-violet-500/5 px-4 py-3 text-xs text-zinc-300">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-violet-400" />
          <span>
            Smart Autofill <strong className="text-zinc-100">never submits forms</strong> and strictly blocks
            passwords, OTPs, CVVs, and payment cards. Press{' '}
            <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-200">
              Alt+Shift+F
            </kbd>{' '}
            on any website to scan directly on the page.
          </span>
        </div>
      </div>

      {error && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-medium">Permission or Page Restriction Notice</p>
              <p className="mt-0.5 text-amber-200/80">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleGrantPermission()}
            className="shrink-0 rounded-xl border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-500/30"
          >
            Grant Site Permission
          </button>
        </div>
      )}

      {!scanResult ? (
        <EmptyState
          icon={<Wand2 className="h-5 w-5" />}
          title="No page scanned yet"
          description="Open a webpage with a form (job application, registration, college, or contact form), then click Scan Active Browser Tab or press Alt+Shift+F."
          action={
            <button
              type="button"
              onClick={() => void scanActiveTab(false)}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-medium text-white"
            >
              Scan Current Tab Now
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Scan Header */}
          <div className="pdv-card flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-300">
                <Globe className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-zinc-100">
                    {scanResult.pageTitle || scanResult.domain}
                  </p>
                  <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-300">
                    {formTypeLabel(scanResult.formType)}
                  </span>
                </div>
                <p className="truncate text-xs text-zinc-400">
                  {scanResult.domain} · {scanResult.totalDetected} fields detected ·{' '}
                  {scanResult.blockedCount} protected fields blocked
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={applying || approvedItems.length === 0}
              onClick={() => void handleApproveClick()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-medium text-white transition hover:from-violet-500 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {applying ? 'Filling...' : `Approve & Autofill (${approvedItems.length})`}
            </button>
          </div>

          {/* Suggestions Table / Cards */}
          {scanResult.suggestions.length === 0 ? (
            <EmptyState
              icon={<Globe className="h-5 w-5" />}
              title="No fillable form fields found on this page"
              description="Make sure the form inputs are visible on the webpage, then scan again."
            />
          ) : (
            <div className="space-y-2.5">
              {scanResult.suggestions.map((suggestion) => {
                const df = suggestion.detectedField;
                if (suggestion.isBlocked) {
                  return (
                    <div
                      key={suggestion.elementKey}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/20 bg-[#120d14] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Lock className="h-3.5 w-3.5 text-rose-400" />
                          <span className="text-xs font-medium text-zinc-200">
                            {df.label || df.placeholder || df.name || 'Protected Field'}
                          </span>
                          <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] text-rose-300">
                            Blocked ({suggestion.blockReason})
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          {suggestion.matchReason}
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={suggestion.elementKey}
                    className="pdv-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={suggestion.approved && Boolean(suggestion.matchedFieldId)}
                        disabled={!suggestion.matchedFieldId}
                        onChange={(e) =>
                          updateSuggestion(suggestion.elementKey, (prev) => ({
                            ...prev,
                            approved: e.target.checked,
                          }))
                        }
                        className="mt-1 h-4 w-4 rounded accent-violet-500"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-zinc-100">
                            {df.label || df.placeholder || df.name || df.id || 'Unnamed Field'}
                          </span>
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                            {df.tagName === 'select' ? 'select' : df.type}
                          </span>
                          {suggestion.confidence > 0 && (
                            <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                              {suggestion.confidence}% match
                            </span>
                          )}
                          {suggestion.isSensitive && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300">
                              <ShieldAlert className="h-3 w-3" />
                              Sensitive
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                          {suggestion.matchReason}
                          {df.placeholder ? ` · Placeholder: "${df.placeholder}"` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:w-[440px]">
                      <select
                        value={suggestion.matchedFieldId ?? ''}
                        onChange={(e) => {
                          const nextId = e.target.value || null;
                          const selectedField = nextId ? fieldMap.get(nextId) : undefined;
                          updateSuggestion(suggestion.elementKey, (prev) => ({
                            ...prev,
                            matchedFieldId: nextId,
                            matchedFieldLabel: selectedField?.label ?? null,
                            matchedCategoryId: selectedField?.categoryId ?? null,
                            suggestedValue: selectedField?.value ?? '',
                            isSensitive: selectedField?.isSensitive ?? false,
                            confidence: selectedField ? 100 : 0,
                            matchReason: selectedField ? 'Manually mapped by user' : 'Skipped',
                            approved: Boolean(selectedField),
                          }));
                        }}
                        className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none sm:w-52"
                      >
                        <option value="">-- Skip / Do not fill --</option>
                        {populatedFields.map((vf) => (
                          <option key={vf.id} value={vf.id}>
                            {vf.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={suggestion.suggestedValue}
                        disabled={!suggestion.matchedFieldId}
                        onChange={(e) =>
                          updateSuggestion(suggestion.elementKey, (prev) => ({
                            ...prev,
                            suggestedValue: e.target.value,
                          }))
                        }
                        placeholder="No value"
                        className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none disabled:opacity-50"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {pendingSensitiveConfirm && scanResult && (
        <SensitiveConfirmModal
          domain={scanResult.domain}
          sensitiveSuggestions={sensitiveApproved}
          onCancel={() => setPendingSensitiveConfirm(false)}
          onConfirm={() => {
            setPendingSensitiveConfirm(false);
            void executeFill(true);
          }}
        />
      )}
    </div>
  );
}
