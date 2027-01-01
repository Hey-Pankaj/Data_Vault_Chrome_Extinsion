import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightToLine,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  Lock,
  Shield,
  ShieldAlert,
  Star,
  Wand2,
} from 'lucide-react';
import { searchCommandPalette } from '../command-palette';
import { CategoryIcon, LockScreen, SearchBar, SensitiveConfirmModal } from '../components';
import { useAutofill, useClipboard, useDebounce, useVault } from '../hooks';
import { getProfileMetrics, sendRuntimeMessage } from '../services';
import type {
  AutofillFillItem,
  AutofillSuggestion,
  CategoryId,
  CommandPaletteItem,
  ScreenId,
  VaultField,
} from '../types';
import { cn, maskSensitiveValue } from '../utils';

export function PopupApp() {
  const {
    loading,
    vaultStore,
    activeProfile,
    vaultData,
    settings,
    lockState,
    refresh,
    switchProfile,
    recordActivity,
    recordSnippetActivity,
    unlockWithPin,
    lockNow,
  } = useVault();

  const { copiedId, copyValue } = useClipboard();
  const {
    scanning,
    applying,
    insertingId,
    scanResult,
    error: scanError,
    scanActiveTab,
    insertIntoActiveField,
    applyAutofill,
  } = useAutofill();

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 100);
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'frequent' | 'snippets'>(
    'frequent',
  );
  const [viewMode, setViewMode] = useState<'vault' | 'autofill'>('vault');
  const [pendingSensitiveModal, setPendingSensitiveModal] = useState(false);
  const [pendingSensitiveSingleField, setPendingSensitiveSingleField] = useState<VaultField | null>(
    null,
  );
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    variant: 'success' | 'error';
  } | null>(null);
  const [insertedId, setInsertedId] = useState<string | null>(null);

  const metrics = useMemo(
    () =>
      activeProfile && vaultStore
        ? getProfileMetrics(activeProfile, vaultStore.onboardingCompleted)
        : null,
    [activeProfile, vaultStore],
  );

  const searchResults: CommandPaletteItem[] = useMemo(() => {
    if (!activeProfile || !debouncedQuery.trim()) return [];
    return searchCommandPalette(activeProfile, debouncedQuery, 20);
  }, [activeProfile, debouncedQuery]);

  // Pre-warm active tab content script while activeTab is guaranteed fresh
  useEffect(() => {
    if (typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function') {
      void sendRuntimeMessage({ type: 'PREPARE_ACTIVE_TAB' });
    }
  }, []);

  const showTempStatus = (text: string, variant: 'success' | 'error' = 'success') => {
    setStatusMessage({ text, variant });
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev?.text === text ? null : prev));
    }, 2600);
  };

  const handleOpenDashboard = async (screen?: ScreenId) => {
    if (typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function') {
      const res = await sendRuntimeMessage({ type: 'OPEN_DASHBOARD', screen });
      if (!res.ok && typeof chrome.tabs?.create === 'function') {
        const base = chrome.runtime.getURL('dashboard.html');
        await chrome.tabs.create({ url: screen ? `${base}#${screen}` : base });
      }
      window.close();
      return;
    }
    window.open('dashboard.html', '_blank');
  };

  const handleCopyField = async (field: VaultField) => {
    if (!field.value.trim()) return;
    const ok = await copyValue(field.id, field.value);
    if (ok) {
      await recordActivity([field.id], 'copied');
      showTempStatus(`Copied ${field.label}`, 'success');
    }
  };

  const handleCopyItem = async (item: CommandPaletteItem) => {
    const ok = await copyValue(item.id, item.value);
    if (ok) {
      if (item.kind === 'snippet') {
        await recordSnippetActivity(item.id, 'copied');
      } else {
        await recordActivity([item.id], 'copied');
      }
      showTempStatus(`Copied ${item.title}`, 'success');
    }
  };

  const executeSingleInsert = async (
    id: string,
    label: string,
    value: string,
    isSensitive: boolean,
    itemKind: 'field' | 'snippet',
    confirmedSensitive: boolean,
  ) => {
    const res = await insertIntoActiveField(id, value, isSensitive, confirmedSensitive, itemKind);
    if (res.ok) {
      setInsertedId(id);
      window.setTimeout(() => {
        setInsertedId((prev) => (prev === id ? null : prev));
      }, 1800);
      showTempStatus(`Inserted "${label}" into ${res.data.targetLabel}`, 'success');
      await refresh();
    } else {
      showTempStatus(res.error, 'error');
    }
  };

  const handleClickSavedField = async (field: VaultField) => {
    if (!field.value.trim()) {
      showTempStatus(`"${field.label}" is empty — open Dashboard to save a value.`, 'error');
      return;
    }
    if (settings?.requireSensitiveConfirmation && field.isSensitive) {
      setPendingSensitiveSingleField(field);
      return;
    }
    await executeSingleInsert(field.id, field.label, field.value, field.isSensitive, 'field', true);
  };

  const handleClickPaletteItem = async (item: CommandPaletteItem) => {
    if (item.kind === 'field' && settings?.requireSensitiveConfirmation && item.isSensitive) {
      const targetField = activeProfile?.fields.find((f) => f.id === item.id) ?? null;
      if (targetField) {
        setPendingSensitiveSingleField(targetField);
        return;
      }
    }
    await executeSingleInsert(
      item.id,
      item.title,
      item.value,
      item.isSensitive,
      item.kind,
      true,
    );
  };

  const handleScanPage = async () => {
    setViewMode('autofill');
    await scanActiveTab(true);
  };

  const approvedSuggestions = useMemo(() => {
    if (!scanResult) return [];
    return scanResult.suggestions.filter(
      (s) => !s.isBlocked && s.approved && s.matchedFieldId && s.suggestedValue.trim().length > 0,
    );
  }, [scanResult]);

  const sensitiveApproved = useMemo(
    () => approvedSuggestions.filter((s) => s.isSensitive),
    [approvedSuggestions],
  );

  const singleFieldConfirmSuggestion: AutofillSuggestion[] = useMemo(() => {
    if (!pendingSensitiveSingleField) return [];
    return [
      {
        elementKey: 'active-input',
        detectedField: {
          elementKey: 'active-input',
          tagName: 'input',
          type: 'text',
          name: '',
          id: '',
          label: 'Active Page Input',
          placeholder: '',
          ariaLabel: '',
          autocomplete: '',
          contextText: '',
          currentValue: '',
          isBlocked: false,
        },
        matchedFieldId: pendingSensitiveSingleField.id,
        matchedFieldLabel: pendingSensitiveSingleField.label,
        matchedCategoryId: pendingSensitiveSingleField.categoryId,
        suggestedValue: pendingSensitiveSingleField.value,
        confidence: 100,
        matchReason: 'Clicked directly by user',
        isSensitive: true,
        isBlocked: false,
        approved: true,
      },
    ];
  }, [pendingSensitiveSingleField]);

  const executeAutofill = async () => {
    if (!scanResult || approvedSuggestions.length === 0) return;
    const payload: AutofillFillItem[] = approvedSuggestions.map((s) => ({
      elementKey: s.elementKey,
      fieldId: s.matchedFieldId!,
      value: s.suggestedValue,
      isSensitive: s.isSensitive,
    }));
    const res = await applyAutofill(scanResult.tabId, payload, true);
    if (res) {
      showTempStatus(`Filled ${res.filledCount} fields (not submitted)`, 'success');
      await refresh();
    }
  };

  if (loading) {
    return (
      <div className="flex h-[540px] w-[400px] items-center justify-center bg-[#09090f] text-xs text-zinc-400">
        Loading VaultX...
      </div>
    );
  }

  if (lockState.isLocked) {
    return (
      <div className="w-[400px]">
        <LockScreen lockState={lockState} onUnlock={unlockWithPin} compact />
      </div>
    );
  }

  if (!vaultStore || !activeProfile || !vaultData || !settings) {
    return (
      <div className="flex h-[540px] w-[400px] flex-col items-center justify-center bg-[#09090f] p-6 text-center text-xs text-zinc-400">
        <p>Unable to read local VaultX data.</p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="mt-3 rounded-lg bg-violet-600 px-3 py-1.5 text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const categoryFields: VaultField[] =
    activeCategory === 'frequent'
      ? metrics?.frequentlyUsedFields ?? []
      : activeCategory === 'snippets'
        ? []
        : vaultData.fields.filter((f) => f.categoryId === activeCategory);

  return (
    <div className="flex h-[560px] w-[400px] flex-col bg-[#09090f] text-zinc-100">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#0d0d16] px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-violet-500/30 bg-violet-600/20 text-violet-300">
            <Shield className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-xs font-semibold text-zinc-100">VaultX</h1>
              <select
                aria-label="Active profile"
                value={vaultStore.activeProfileId}
                onChange={(e) => void switchProfile(e.target.value)}
                className="max-w-[115px] truncate rounded-md border border-zinc-800 bg-[#131320] px-1.5 py-0.5 text-[10px] text-violet-200 focus:border-violet-500 focus:outline-none"
              >
                {vaultStore.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[10px] text-zinc-400">
              {metrics?.populatedFields ?? 0} fields · {activeProfile.snippets.length} snippets
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {lockState.isPinEnabled && (
            <button
              type="button"
              onClick={() => void lockNow()}
              title="Lock VaultX"
              className="rounded-lg border border-zinc-800 bg-[#12121e] p-1.5 text-zinc-400 hover:border-violet-500/40 hover:text-zinc-100"
            >
              <Lock className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleOpenDashboard()}
            className="inline-flex items-center gap-1 rounded-lg border border-violet-500/30 bg-violet-500/15 px-2.5 py-1.5 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/25"
          >
            Dashboard
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      </header>

      {/* Mode Switch + Autofill Action */}
      <div className="flex items-center gap-2 border-b border-zinc-800/70 bg-[#0b0b13] px-3 py-2">
        <div className="flex flex-1 rounded-xl border border-zinc-800 bg-[#11111b] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setViewMode('vault')}
            className={cn(
              'flex-1 rounded-lg py-1.5 font-medium transition',
              viewMode === 'vault' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200',
            )}
          >
            Quick Vault
          </button>
          <button
            type="button"
            onClick={() => setViewMode('autofill')}
            className={cn(
              'flex-1 rounded-lg py-1.5 font-medium transition',
              viewMode === 'autofill'
                ? 'bg-blue-600 text-white'
                : 'text-zinc-400 hover:text-zinc-200',
            )}
          >
            Page Autofill
          </button>
        </div>

        <button
          type="button"
          disabled={scanning}
          onClick={() => void handleScanPage()}
          className="inline-flex items-center gap-1 rounded-xl border border-blue-500/35 bg-blue-500/15 px-2.5 py-1.5 text-[11px] font-medium text-blue-200 transition hover:bg-blue-500/25 disabled:opacity-50"
          title="Detect form fields on active tab (Alt+Shift+F)"
        >
          <Wand2 className="h-3.5 w-3.5" />
          {scanning ? 'Scanning...' : 'Detect Form'}
        </button>
      </div>

      {statusMessage && (
        <div
          role="status"
          className={cn(
            'mx-3 mt-2 rounded-xl border px-3 py-2 text-[11px]',
            statusMessage.variant === 'error'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200',
          )}
        >
          {statusMessage.text}
        </div>
      )}

      {viewMode === 'vault' ? (
        <>
          <div className="space-y-2 border-b border-zinc-800/60 px-3 py-2.5">
            <SearchBar
              value={query}
              onChange={setQuery}
              placeholder="Search fields, /snippets, or #tags..."
              autoFocus
              compact
            />

            <p className="text-[10px] text-zinc-400">
              Click any item to insert into the focused page field ·{' '}
              <span className="text-zinc-300">Ctrl+Shift+Space</span> opens Command Palette.
            </p>

            {!query.trim() && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveCategory('frequent')}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition',
                    activeCategory === 'frequent'
                      ? 'border-violet-500/40 bg-violet-500/20 text-violet-200'
                      : 'border-zinc-800 bg-[#11111c] text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  <Star className="h-3 w-3" />
                  Frequent
                </button>
                <button
                  type="button"
                  onClick={() => setActiveCategory('snippets')}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition',
                    activeCategory === 'snippets'
                      ? 'border-violet-500/40 bg-violet-500/20 text-violet-200'
                      : 'border-zinc-800 bg-[#11111c] text-zinc-400 hover:text-zinc-200',
                  )}
                >
                  <FileCode2 className="h-3 w-3" />
                  Snippets
                </button>
                {vaultData.categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition',
                      activeCategory === cat.id
                        ? 'border-violet-500/40 bg-violet-500/20 text-violet-200'
                        : 'border-zinc-800 bg-[#11111c] text-zinc-400 hover:text-zinc-200',
                    )}
                  >
                    <CategoryIcon name={cat.icon} className="h-3 w-3" />
                    {cat.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {debouncedQuery.trim() ? (
              searchResults.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-400">
                  No fields or snippets match &ldquo;{debouncedQuery}&rdquo;.
                </p>
              ) : (
                searchResults.map((item) => {
                  const copied = copiedId === item.id;
                  const justInserted = insertedId === item.id;
                  const isInserting = insertingId === item.id;
                  return (
                    <div
                      key={`${item.kind}_${item.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-[#11111b] px-3 py-2.5 transition hover:border-violet-500/45"
                    >
                      <button
                        type="button"
                        disabled={isInserting}
                        onClick={() => void handleClickPaletteItem(item)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-medium text-zinc-100">
                              {item.title}
                            </span>
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                              {item.shortcut || item.subtitle}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                            {item.isSensitive ? maskSensitiveValue(item.value) : item.value}
                          </p>
                        </div>

                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium',
                            justInserted
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-violet-500/15 text-violet-200',
                          )}
                        >
                          {justInserted ? <Check className="h-3 w-3" /> : <ArrowRightToLine className="h-3 w-3" />}
                          {justInserted ? 'Added' : 'Insert'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCopyItem(item);
                        }}
                        aria-label={`Copy ${item.title}`}
                        className={cn(
                          'inline-flex shrink-0 items-center justify-center rounded-lg p-1.5 transition',
                          copied
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'border border-zinc-800 bg-[#171725] text-zinc-300 hover:border-blue-500/40',
                        )}
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  );
                })
              )
            ) : activeCategory === 'snippets' ? (
              activeProfile.snippets.map((snip) => {
                const copied = copiedId === snip.id;
                const justInserted = insertedId === snip.id;
                const isInserting = insertingId === snip.id;
                return (
                  <div
                    key={snip.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-[#11111b] px-3 py-2.5 transition hover:border-violet-500/45"
                  >
                    <button
                      type="button"
                      disabled={isInserting}
                      onClick={() =>
                        void executeSingleInsert(
                          snip.id,
                          snip.title,
                          snip.content,
                          false,
                          'snippet',
                          true,
                        )
                      }
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-medium text-zinc-100">
                            {snip.title}
                          </span>
                          <code className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-200">
                            {snip.shortcut}
                          </code>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-400">{snip.content}</p>
                      </div>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium',
                          justInserted
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-violet-500/15 text-violet-200',
                        )}
                      >
                        {justInserted ? <Check className="h-3 w-3" /> : <ArrowRightToLine className="h-3 w-3" />}
                        {justInserted ? 'Added' : 'Insert'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void copyValue(snip.id, snip.content).then((ok) => {
                          if (ok) {
                            void recordSnippetActivity(snip.id, 'copied');
                            showTempStatus(`Copied ${snip.shortcut}`, 'success');
                          }
                        });
                      }}
                      aria-label={`Copy ${snip.title}`}
                      className={cn(
                        'inline-flex shrink-0 items-center justify-center rounded-lg p-1.5 transition',
                        copied
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'border border-zinc-800 bg-[#171725] text-zinc-300 hover:border-blue-500/40',
                      )}
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                );
              })
            ) : categoryFields.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <p className="text-xs font-medium text-zinc-300">No saved values in this view yet</p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Open the full dashboard to populate {activeProfile.name} fields or add snippets.
                </p>
                <button
                  type="button"
                  onClick={() => void handleOpenDashboard('personal')}
                  className="mt-3 rounded-xl bg-violet-600 px-3.5 py-1.5 text-xs font-medium text-white"
                >
                  Open Full Dashboard
                </button>
              </div>
            ) : (
              categoryFields.map((field) => {
                const hasValue = field.value.trim().length > 0;
                const copied = copiedId === field.id;
                const justInserted = insertedId === field.id;
                const isInserting = insertingId === field.id;

                return (
                  <div
                    key={field.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-xl border bg-[#11111b] px-3 py-2.5 transition',
                      hasValue
                        ? 'border-zinc-800/80 hover:border-violet-500/45 hover:bg-[#151524]'
                        : 'border-zinc-800/50 opacity-75',
                    )}
                  >
                    <button
                      type="button"
                      disabled={isInserting}
                      onClick={() => void handleClickSavedField(field)}
                      className={cn(
                        'flex min-w-0 flex-1 items-center justify-between gap-2 text-left',
                        hasValue ? 'cursor-pointer' : 'cursor-pointer opacity-75',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-medium text-zinc-100">
                            {field.label}
                          </span>
                          {field.isFavorite && (
                            <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                          )}
                          {field.isSensitive && (
                            <ShieldAlert className="h-3 w-3 shrink-0 text-amber-400" />
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                          {hasValue
                            ? field.isSensitive
                              ? maskSensitiveValue(field.value)
                              : field.value
                            : 'Not set'}
                        </p>
                      </div>

                      {hasValue && (
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium',
                            justInserted
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-violet-500/15 text-violet-200',
                          )}
                        >
                          {justInserted ? (
                            <>
                              <Check className="h-3 w-3" />
                              Added
                            </>
                          ) : (
                            <>
                              <ArrowRightToLine className="h-3 w-3" />
                              {isInserting ? 'Adding...' : 'Insert'}
                            </>
                          )}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!hasValue}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopyField(field);
                      }}
                      aria-label={`Copy ${field.label}`}
                      className={cn(
                        'inline-flex shrink-0 items-center justify-center rounded-lg p-1.5 text-[11px] transition',
                        !hasValue
                          ? 'cursor-not-allowed bg-zinc-900 text-zinc-600'
                          : copied
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'border border-zinc-800 bg-[#171725] text-zinc-300 hover:border-blue-500/40 hover:text-blue-200',
                      )}
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden p-3">
          {scanError && (
            <div className="mb-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
              {scanError}
            </div>
          )}

          {!scanResult ? (
            <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
              <Wand2 className="mb-2 h-7 w-7 text-blue-400" />
              <p className="text-xs font-medium text-zinc-200">Scan this webpage for forms</p>
              <p className="mt-1 text-[11px] text-zinc-400">
                Click &ldquo;Detect Form&rdquo; above or press{' '}
                <kbd className="rounded bg-zinc-800 px-1 text-zinc-200">Alt+Shift+F</kbd> on any
                site.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between text-[11px] text-zinc-400">
                <span className="truncate font-medium text-zinc-200">{scanResult.domain}</span>
                <span>
                  {approvedSuggestions.length} ready · {scanResult.blockedCount} blocked
                </span>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto">
                {approvedSuggestions.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-400">
                    No matching saved values found for the detected inputs.
                  </p>
                ) : (
                  approvedSuggestions.map((s) => (
                    <div
                      key={s.elementKey}
                      className="rounded-xl border border-zinc-800 bg-[#11111b] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-zinc-100">
                          {s.detectedField.label || s.detectedField.name}
                        </span>
                        <span className="text-[10px] text-emerald-300">{s.confidence}%</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-violet-300">
                        {s.matchedFieldLabel}:{' '}
                        {s.isSensitive ? maskSensitiveValue(s.suggestedValue) : s.suggestedValue}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-3 flex gap-2 border-t border-zinc-800 pt-2.5">
                <button
                  type="button"
                  onClick={() => void handleOpenDashboard('autofill')}
                  className="flex-1 rounded-xl border border-zinc-800 bg-[#12121e] py-2 text-[11px] font-medium text-zinc-300 hover:border-zinc-700"
                >
                  Review All
                </button>
                <button
                  type="button"
                  disabled={applying || approvedSuggestions.length === 0}
                  onClick={() => {
                    if (settings.requireSensitiveConfirmation && sensitiveApproved.length > 0) {
                      setPendingSensitiveModal(true);
                    } else {
                      void executeAutofill();
                    }
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-violet-600 py-2 text-[11px] font-medium text-white disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {applying ? 'Filling...' : `Fill (${approvedSuggestions.length})`}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <footer className="flex items-center justify-between border-t border-zinc-800/80 bg-[#0b0b13] px-3.5 py-2 text-[10px] text-zinc-500">
        <span>Local-first · Not a password manager</span>
        <button
          type="button"
          onClick={() => void handleOpenDashboard('settings')}
          className="text-zinc-400 hover:text-zinc-200"
        >
          Settings
        </button>
      </footer>

      {pendingSensitiveModal && scanResult && (
        <SensitiveConfirmModal
          domain={scanResult.domain}
          sensitiveSuggestions={sensitiveApproved}
          onCancel={() => setPendingSensitiveModal(false)}
          onConfirm={() => {
            setPendingSensitiveModal(false);
            void executeAutofill();
          }}
        />
      )}

      {pendingSensitiveSingleField && (
        <SensitiveConfirmModal
          domain="Active Webpage Input"
          sensitiveSuggestions={singleFieldConfirmSuggestion}
          onCancel={() => setPendingSensitiveSingleField(null)}
          onConfirm={() => {
            const targetField = pendingSensitiveSingleField;
            setPendingSensitiveSingleField(null);
            if (targetField) {
              void executeSingleInsert(
                targetField.id,
                targetField.label,
                targetField.value,
                true,
                'field',
                true,
              );
            }
          }}
        />
      )}
    </div>
  );
}
