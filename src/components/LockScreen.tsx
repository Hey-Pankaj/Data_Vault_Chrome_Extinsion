import { useEffect, useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, Unlock } from 'lucide-react';
import type { VaultLockState } from '../types';
import { cn } from '../utils';

interface LockScreenProps {
  lockState: VaultLockState;
  onUnlock: (pin: string) => Promise<{ success: boolean; error?: string }>;
  compact?: boolean;
}

export function LockScreen({ lockState, onUnlock, compact = false }: LockScreenProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  useEffect(() => {
    const updateTimer = () => {
      if (!lockState.lockoutUntil) {
        setCooldownLeft(0);
        return;
      }
      const diff = Math.max(0, Math.ceil((lockState.lockoutUntil - Date.now()) / 1000));
      setCooldownLeft(diff);
    };

    updateTimer();
    const id = window.setInterval(updateTimer, 500);
    return () => window.clearInterval(id);
  }, [lockState.lockoutUntil]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || cooldownLeft > 0) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await onUnlock(pin);
      if (!res.success) {
        setError(res.error ?? 'Incorrect PIN.');
        setPin('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center bg-[#07070c] text-zinc-100',
        compact ? 'min-h-[520px] w-full p-6' : 'min-h-screen w-full p-6',
      )}
    >
      <div className="pdv-card w-full max-w-sm rounded-2xl p-6 shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/20 to-blue-500/20 text-violet-300">
          <Lock className="h-6 w-6" />
        </div>

        <h1 className="text-center text-lg font-semibold text-zinc-50">Vault Locked</h1>
        <p className="mt-1.5 text-center text-xs leading-relaxed text-zinc-400">
          Enter your PIN to decrypt and unlock your Personal Data Vault for this browser session.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label htmlFor="pdv-unlock-pin" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Master PIN
            </label>
            <input
              id="pdv-unlock-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Enter 4-12 digit PIN"
              disabled={submitting || cooldownLeft > 0}
              className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3.5 py-2.5 text-center text-base tracking-[0.3em] text-zinc-100 placeholder:tracking-normal placeholder:text-sm placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 disabled:opacity-60"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          {cooldownLeft > 0 && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              Cooldown active. Please wait {cooldownLeft}s before trying again.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !pin.trim() || cooldownLeft > 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-950/40 transition hover:from-violet-500 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Unlock className="h-4 w-4" />
            {submitting ? 'Decrypting Vault...' : 'Unlock Vault'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-violet-400" />
          <span>PBKDF2-SHA256 + AES-256-GCM local encryption</span>
        </div>
      </div>
    </div>
  );
}
