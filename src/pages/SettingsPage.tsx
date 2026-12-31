import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  HardDrive,
  KeyRound,
  Keyboard,
  Lock,
  Plus,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import {
  getExtensionShortcuts,
  hasAutoDetectHostPermission,
  openShortcutSettingsPage,
  requestAutoDetectHostPermission,
  revokeAutoDetectHostPermission,
  type ShortcutCommandInfo,
} from '../services';
import type {
  AutoLockMinutes,
  StorageQuotaInfo,
  VaultLockState,
  VaultSettings,
} from '../types';
import { formatBytes, validatePinFormat } from '../utils';

interface SettingsPageProps {
  settings: VaultSettings;
  lockState: VaultLockState;
  quota: StorageQuotaInfo | null;
  onUpdateSettings: (patch: Partial<VaultSettings>) => Promise<VaultSettings>;
  onSetupPin: (pin: string) => Promise<void>;
  onChangePin: (currentPin: string, newPin: string) => Promise<void>;
  onRemovePin: (currentPin: string) => Promise<void>;
  onLockNow: () => Promise<void>;
  onClearActivity: () => Promise<void>;
  onResetVault: () => Promise<void>;
  onNotify: (msg: string, variant?: 'success' | 'error' | 'info') => void;
}

export function SettingsPage({
  settings,
  lockState,
  quota,
  onUpdateSettings,
  onSetupPin,
  onChangePin,
  onRemovePin,
  onLockNow,
  onClearActivity,
  onResetVault,
  onNotify,
}: SettingsPageProps) {
  const [shortcuts, setShortcuts] = useState<ShortcutCommandInfo[]>([]);
  const [hasHostPerm, setHasHostPerm] = useState(false);

  // PIN management state
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  // Excluded domain input
  const [domainInput, setDomainInput] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    void getExtensionShortcuts().then(setShortcuts);
    void hasAutoDetectHostPermission().then(setHasHostPerm);
  }, []);

  const handleEnableOrChangePin = async (e: FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const fmtErr = validatePinFormat(newPin);
    if (fmtErr) {
      setPinError(fmtErr);
      return;
    }
    if (newPin.trim() !== confirmNewPin.trim()) {
      setPinError('New PIN and confirmation do not match.');
      return;
    }

    setPinBusy(true);
    try {
      if (lockState.isPinEnabled) {
        await onChangePin(currentPin.trim(), newPin.trim());
        onNotify('Master PIN updated and vault re-encrypted.', 'success');
      } else {
        await onSetupPin(newPin.trim());
        onNotify('PIN lock enabled with local AES-256-GCM encryption.', 'success');
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Unable to update PIN.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleDisablePin = async () => {
    setPinError(null);
    if (!currentPin.trim()) {
      setPinError('Enter your current PIN to disable vault locking.');
      return;
    }
    setPinBusy(true);
    try {
      await onRemovePin(currentPin.trim());
      setCurrentPin('');
      onNotify('PIN lock disabled.', 'info');
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Incorrect current PIN.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleToggleAutoDetect = async (checked: boolean) => {
    if (checked) {
      const granted = await requestAutoDetectHostPermission();
      setHasHostPerm(granted);
      if (!granted) {
        onNotify('Website permission was not granted. Manual Alt+Shift+F remains active.', 'info');
        return;
      }
      await onUpdateSettings({ autoDetectOnVisit: true });
      onNotify('Automatic form detection enabled.', 'success');
    } else {
      await onUpdateSettings({ autoDetectOnVisit: false });
      await revokeAutoDetectHostPermission();
      setHasHostPerm(false);
      onNotify('Automatic site detection disabled and optional host permissions released.', 'info');
    }
  };

  const handleAddExcludedDomain = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = domainInput
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0];
    if (!cleaned) return;
    if (settings.excludedDomains.includes(cleaned)) {
      setDomainInput('');
      return;
    }
    await onUpdateSettings({
      excludedDomains: [...settings.excludedDomains, cleaned],
    });
    setDomainInput('');
    onNotify(`Added ${cleaned} to excluded domains.`, 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-50">Settings & Security</h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Manage PIN locking, smart autofill permissions, keyboard shortcuts, and local storage.
        </p>
      </div>

      {/* Security & PIN Lock */}
      <section className="pdv-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-violet-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">PIN-Based Vault Locking</h3>
              <p className="text-xs text-zinc-400">
                Status:{' '}
                <span className={lockState.isPinEnabled ? 'text-emerald-400' : 'text-zinc-300'}>
                  {lockState.isPinEnabled ? 'Enabled (AES-256-GCM Encrypted)' : 'Disabled'}
                </span>
              </p>
            </div>
          </div>

          {lockState.isPinEnabled && (
            <button
              type="button"
              onClick={() => void onLockNow()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/25"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock Now
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <form onSubmit={handleEnableOrChangePin} className="space-y-3">
            {lockState.isPinEnabled && (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Current PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter current PIN"
                  className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  {lockState.isPinEnabled ? 'New PIN' : 'Set Master PIN'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="4–12 digits"
                  className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Confirm New PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={confirmNewPin}
                  onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Re-enter PIN"
                  className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>

            {pinError && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {pinError}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={pinBusy}
                className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-medium text-white hover:from-violet-500 hover:to-blue-500 disabled:opacity-50"
              >
                {pinBusy
                  ? 'Processing...'
                  : lockState.isPinEnabled
                    ? 'Update PIN'
                    : 'Enable PIN Lock'}
              </button>

              {lockState.isPinEnabled && (
                <button
                  type="button"
                  disabled={pinBusy}
                  onClick={() => void handleDisablePin()}
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                >
                  Disable PIN
                </button>
              )}
            </div>
          </form>

          <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-4">
            <label className="block text-xs font-medium text-zinc-300">
              Auto-Lock Inactivity Timeout
            </label>
            <select
              value={settings.autoLockMinutes}
              onChange={(e) =>
                void onUpdateSettings({
                  autoLockMinutes: Number(e.target.value) as AutoLockMinutes,
                })
              }
              className="w-full rounded-xl border border-zinc-800 bg-[#12121e] px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none"
            >
              <option value={5}>5 minutes of inactivity</option>
              <option value={15}>15 minutes of inactivity (Recommended)</option>
              <option value={30}>30 minutes of inactivity</option>
              <option value={60}>60 minutes of inactivity</option>
              <option value={0}>On browser restart / manual lock only</option>
            </select>

            <p className="text-[11px] leading-relaxed text-zinc-400">
              Your PIN is never stored in plaintext. Only a PBKDF2-SHA256 verifier (210,000
              iterations) is saved locally; the active session key stays strictly in Chrome&apos;s
              in-memory session storage and clears automatically when locked or closed.
            </p>
          </div>
        </div>
      </section>

      {/* Smart Autofill Preferences */}
      <section className="pdv-card rounded-2xl p-5">
        <div className="flex items-center gap-2.5 border-b border-zinc-800 pb-3">
          <Shield className="h-5 w-5 text-blue-400" />
          <h3 className="text-sm font-semibold text-zinc-100">Smart Autofill & Site Permissions</h3>
        </div>

        <div className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-3.5">
            <div>
              <p className="text-xs font-medium text-zinc-100">
                Require confirmation before filling sensitive personal information
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Asks for explicit approval before filling Date of Birth, Phone, House/Street Address,
                PIN Code, or custom sensitive fields.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.requireSensitiveConfirmation}
              onChange={(e) =>
                void onUpdateSettings({ requireSensitiveConfirmation: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded accent-violet-500"
            />
          </label>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-3.5">
            <div>
              <p className="text-xs font-medium text-zinc-100">
                Enable /slash snippet suggestions while typing
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Suggests matching snippets when typing shortcuts like <code>/intro</code> or{' '}
                <code>/github</code> in safe non-sensitive webpage inputs.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.enableSlashSnippets}
              onChange={(e) =>
                void onUpdateSettings({ enableSlashSnippets: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded accent-violet-500"
            />
          </label>

          <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-3.5">
            <div>
              <p className="text-xs font-medium text-zinc-100">
                Auto-detect forms when visiting websites (optional permission)
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Host permission currently:{' '}
                <span className={hasHostPerm ? 'text-emerald-400' : 'text-zinc-300'}>
                  {hasHostPerm ? 'Granted' : 'On-demand activeTab only (Alt+Shift+F)'}
                </span>
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.autoDetectOnVisit}
              onChange={(e) => void handleToggleAutoDetect(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-violet-500"
            />
          </label>

          <div className="rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-3.5">
            <p className="text-xs font-medium text-zinc-200">Excluded Domains</p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Never show automatic form prompts on these domains.
            </p>
            <form onSubmit={handleAddExcludedDomain} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="e.g. bank.example.com"
                className="flex-1 rounded-xl border border-zinc-800 bg-[#12121e] px-3 py-1.5 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>

            {settings.excludedDomains.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {settings.excludedDomains.map((domain) => (
                  <span
                    key={domain}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#151523] px-2.5 py-1 text-xs text-zinc-300"
                  >
                    {domain}
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateSettings({
                          excludedDomains: settings.excludedDomains.filter((d) => d !== domain),
                        })
                      }
                      className="text-zinc-500 hover:text-rose-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Keyboard Shortcuts */}
      <section className="pdv-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-5 w-5 text-indigo-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Keyboard Shortcuts</h3>
              <p className="text-xs text-zinc-400">
                Chrome allows users to customize extension shortcuts on the Chrome Shortcuts page.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void openShortcutSettingsPage().then((opened) => {
                if (!opened) {
                  onNotify('Open chrome://extensions/shortcuts in Chrome to customize bindings.', 'info');
                }
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#12121e] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-violet-500/40"
          >
            Configure in Chrome
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {shortcuts.map((cmd) => (
            <div
              key={cmd.name}
              className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-[#0b0b13] px-3.5 py-2.5"
            >
              <span className="text-xs text-zinc-200">{cmd.description}</span>
              <kbd className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-violet-300">
                {cmd.shortcut || 'Unassigned / Conflict'}
              </kbd>
            </div>
          ))}
        </div>
        {shortcuts.some(
          (s) => (s.name === 'command-palette' || s.name === 'trigger-autofill') && !s.shortcut,
        ) && (
          <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            One or more default shortcuts were unassigned (likely due to another extension or OS
            shortcut conflict). Click <strong>Configure in Chrome</strong> above to set custom keys.
          </p>
        )}
      </section>

      {/* Storage Limitations & Danger Zone */}
      <section className="pdv-card rounded-2xl p-5">
        <div className="flex items-center gap-2.5 border-b border-zinc-800 pb-3">
          <HardDrive className="h-5 w-5 text-violet-400" />
          <h3 className="text-sm font-semibold text-zinc-100">
            Chrome Storage Limitations & Data Lifecycle
          </h3>
        </div>

        <div className="mt-3.5 space-y-3 text-xs leading-relaxed text-zinc-400">
          {quota && (
            <div className="rounded-xl border border-zinc-800 bg-[#0b0b13] p-3.5">
              <div className="flex justify-between text-zinc-200">
                <span>Used local storage</span>
                <span>
                  {formatBytes(quota.bytesInUse)} / {formatBytes(quota.quotaBytes)} ({quota.percentUsed}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500"
                  style={{ width: `${Math.max(2, quota.percentUsed)}%` }}
                />
              </div>
            </div>
          )}

          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong className="text-zinc-200">Not a Password Manager:</strong> Browser-local
              storage is designed for personal, academic, professional, and snippet productivity — it
              is not a replacement for a dedicated password manager.
            </li>
            <li>
              <strong className="text-zinc-200">10 MB Local Quota:</strong> Standard Chrome{' '}
              <code className="text-zinc-300">chrome.storage.local</code> stores up to ~10 MB locally.
            </li>
            <li>
              <strong className="text-zinc-200">Device-Local Persistence:</strong> Data stays on this
              browser profile only and never leaves to external servers.
            </li>
            <li>
              <strong className="text-zinc-200">Backup Recommended:</strong> Uninstalling the extension or
              clearing browser extension data deletes local vault data permanently unless backed up.
            </li>
          </ul>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                void onClearActivity().then(() =>
                  onNotify('Cleared recent copy and autofill history.', 'success'),
                );
              }}
              className="rounded-xl border border-zinc-800 bg-[#12121e] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
            >
              Clear Recent Activity Log
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Reset Entire Vault
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                <span className="text-xs text-rose-200">Confirm permanent wipe?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    void onResetVault().then(() =>
                      onNotify('Vault reset to factory defaults.', 'info'),
                    );
                  }}
                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-500"
                >
                  Yes, Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
