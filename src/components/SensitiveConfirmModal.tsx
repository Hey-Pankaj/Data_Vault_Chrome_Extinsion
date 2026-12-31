import { ShieldAlert, X } from 'lucide-react';
import type { AutofillSuggestion } from '../types';

interface SensitiveConfirmModalProps {
  domain: string;
  sensitiveSuggestions: AutofillSuggestion[];
  onCancel: () => void;
  onConfirm: () => void;
}

export function SensitiveConfirmModal({
  domain,
  sensitiveSuggestions,
  onCancel,
  onConfirm,
}: SensitiveConfirmModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="pdv-card w-full max-w-md rounded-2xl p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Confirm Sensitive Information Autofill
              </h2>
              <p className="text-xs text-zinc-400">
                Destination: <span className="font-medium text-zinc-200">{domain || 'Current page'}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-zinc-300">
          You are about to fill the following sensitive personal fields into this webpage. The form will{' '}
          <span className="font-semibold text-zinc-100">never</span> be submitted automatically.
        </p>

        <ul className="mt-3 max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-zinc-800 bg-[#0b0b12] p-2.5">
          {sensitiveSuggestions.map((s) => (
            <li
              key={s.elementKey}
              className="flex items-center justify-between gap-2 rounded-lg bg-[#12121d] px-2.5 py-1.5 text-xs"
            >
              <span className="font-medium text-amber-200">{s.matchedFieldLabel}</span>
              <span className="truncate text-zinc-400">{s.suggestedValue}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-medium text-white hover:from-violet-500 hover:to-blue-500"
          >
            Confirm & Fill Fields
          </button>
        </div>
      </div>
    </div>
  );
}
