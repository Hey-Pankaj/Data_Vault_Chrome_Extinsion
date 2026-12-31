import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Globe,
  HardDrive,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { requestAutoDetectHostPermission } from '../services';
import type { ScreenId, VaultLockState, VaultSettings } from '../types';
import { validatePinFormat } from '../utils';

interface WelcomePageProps {
  onboardingCompleted: boolean;
  lockState: VaultLockState;
  settings: VaultSettings;
  onSetupPin: (pin: string) => Promise<void>;
  onUpdateSettings: (patch: Partial<VaultSettings>) => Promise<VaultSettings>;
  onCompleteOnboarding: () => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function WelcomePage({
  onboardingCompleted,
  lockState,
  settings,
  onSetupPin,
  onUpdateSettings,
  onCompleteOnboarding,
  onNavigate,
}: WelcomePageProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [enableAutoDetect, setEnableAutoDetect] = useState(settings.autoDetectOnVisit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFinish = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (pin.trim() && !lockState.isPinEnabled) {
        const fmtErr = validatePinFormat(pin);
        if (fmtErr) {
          setError(fmtErr);
          setSaving(false);
          return;
        }
        if (pin.trim() !== confirmPin.trim()) {
          setError('PIN confirmation does not match.');
          setSaving(false);
          return;
        }
        await onSetupPin(pin.trim());
      }

      if (enableAutoDetect !== settings.autoDetectOnVisit) {
        let granted = true;
        if (enableAutoDetect) {
          granted = await requestAutoDetectHostPermission();
        }
        await onUpdateSettings({ autoDetectOnVisit: enableAutoDetect && granted });
      }

      await onCompleteOnboarding();
      onNavigate('dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete setup.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="pdv-card relative overflow-hidden rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              {onboardingCompleted ? 'VaultX Setup & Privacy Overview' : 'Welcome to VaultX'}
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-50">
              Save your personal info &amp; snippets once. Retrieve or autofill anywhere.
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-zinc-400">
              VaultX keeps your Personal, College, Job Application, and Freelance profiles organized
              locally inside your browser — featuring a Command Palette (<kbd className="text-zinc-200">Ctrl+Shift+Space</kbd>),
              slash-command snippets (<code className="text-violet-300">/intro</code>), and privacy-first smart autofill.
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-4">
            <ShieldCheck className="h-5 w-5 text-violet-400" />
            <h3 className="mt-2.5 text-sm font-medium text-zinc-100">Strict Field Protection</h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Never submits forms automatically and strictly blocks passwords, OTPs, CVVs, and payment cards.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-4">
            <HardDrive className="h-5 w-5 text-blue-400" />
            <h3 className="mt-2.5 text-sm font-medium text-zinc-100">100% Offline Local Storage</h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Data persists locally via Chrome Storage API (10 MB quota) with Web Crypto encryption.
              Note: browser-local storage is not a replacement for a dedicated password manager.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-4">
            <Database className="h-5 w-5 text-indigo-400" />
            <h3 className="mt-2.5 text-sm font-medium text-zinc-100">Minimal Permissions</h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Uses active-tab scanning (<code className="text-zinc-300">Alt+Shift+F</code>) without accessing your browsing history.
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleFinish} className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="pdv-card rounded-2xl p-5">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-violet-400" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Optional PIN Lock & Local AES-256 Encryption
            </h3>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Protect your vault with a 4–12 digit PIN. Your PIN is hashed with PBKDF2-SHA256
            (never stored in plaintext) and encrypts your stored vault data at rest.
          </p>

          {lockState.isPinEnabled ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              PIN Lock is already enabled. You can manage it anytime in Settings.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Set Master PIN (leave blank to skip for now)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="4–12 digits"
                  className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                />
              </div>

              {pin.trim().length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Confirm PIN</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Re-enter PIN"
                    className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pdv-card flex flex-col justify-between rounded-2xl p-5">
          <div>
            <div className="flex items-center gap-2.5">
              <Globe className="h-5 w-5 text-blue-400" />
              <h3 className="text-sm font-semibold text-zinc-100">Website Form Detection Mode</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              By default, scanning runs only when you click the extension or press{' '}
              <kbd className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-200">
                Alt+Shift+F
              </kbd>
              . Optionally enable automatic detection when visiting websites with forms.
            </p>

            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-3.5 transition hover:border-violet-500/30">
              <input
                type="checkbox"
                checked={enableAutoDetect}
                onChange={(e) => setEnableAutoDetect(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-violet-500"
              />
              <div>
                <p className="text-xs font-medium text-zinc-200">
                  Auto-detect forms when visiting websites
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Chrome will ask for optional site access permission when enabled.
                </p>
              </div>
            </label>
          </div>

          <div className="mt-5 space-y-3">
            {error && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-950/40 transition hover:from-violet-500 hover:to-blue-500 disabled:opacity-50"
            >
              {saving ? 'Saving Setup...' : onboardingCompleted ? 'Save & Go to Dashboard' : 'Get Started'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
