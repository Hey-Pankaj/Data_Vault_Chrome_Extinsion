import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  Save,
  ShieldAlert,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { VaultField } from '../types';
import { cn, formatRelativeTime, maskSensitiveValue } from '../utils';

interface FieldCardProps {
  field: VaultField;
  isCopied: boolean;
  onCopy: (field: VaultField) => void;
  onQuickSave: (fieldId: string, nextValue: string) => Promise<void>;
  onToggleFavorite: (fieldId: string) => Promise<void>;
  onEditModal: (field: VaultField) => void;
  onDelete: (field: VaultField) => Promise<void>;
  categoryLabel?: string;
}

export function FieldCard({
  field,
  isCopied,
  onCopy,
  onQuickSave,
  onToggleFavorite,
  onEditModal,
  onDelete,
  categoryLabel,
}: FieldCardProps) {
  const [inlineEditing, setInlineEditing] = useState(false);
  const [draft, setDraft] = useState(field.value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(!field.isSensitive);

  const hasValue = field.value.trim().length > 0;

  const startInlineEdit = () => {
    setDraft(field.value);
    setError(null);
    setInlineEditing(true);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onQuickSave(field.id, draft);
      setInlineEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save.');
    } finally {
      setSaving(false);
    }
  };

  const displayValue = !hasValue
    ? 'Not set'
    : field.isSensitive && !revealed
      ? maskSensitiveValue(field.value)
      : field.value;

  return (
    <div className="pdv-card pdv-card-hover flex flex-col justify-between rounded-2xl p-4">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="truncate text-sm font-medium text-zinc-100">{field.label}</h3>
              {field.isSensitive && (
                <span
                  title="Sensitive personal info — asks confirmation before autofill"
                  className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300"
                >
                  <ShieldAlert className="h-3 w-3" />
                  Sensitive
                </span>
              )}
              {!field.isBuiltIn && (
                <span className="rounded-full border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-300">
                  Custom
                </span>
              )}
            </div>
            {categoryLabel && (
              <p className="mt-0.5 text-[11px] text-zinc-500">{categoryLabel}</p>
            )}
            {(field.tags ?? []).length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {field.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-zinc-800 bg-[#0d0d17] px-1.5 py-0.5 text-[10px] text-zinc-400"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => void onToggleFavorite(field.id)}
              title={field.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              className={cn(
                'rounded-lg p-1.5 transition',
                field.isFavorite
                  ? 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25'
                  : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200',
              )}
            >
              <Star className={cn('h-3.5 w-3.5', field.isFavorite && 'fill-amber-400')} />
            </button>
            <button
              type="button"
              onClick={() => onEditModal(field)}
              title="Edit field details"
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            {(hasValue || !field.isBuiltIn) && (
              <button
                type="button"
                onClick={() => void onDelete(field)}
                title={field.isBuiltIn ? 'Clear value' : 'Delete custom field'}
                className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {inlineEditing ? (
          <div className="mt-3 space-y-2">
            {field.inputType === 'textarea' ? (
              <textarea
                rows={3}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={field.placeholder}
                autoFocus
                className="w-full rounded-xl border border-violet-500/50 bg-[#0b0b12] px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
            ) : field.inputType === 'select' && field.options?.length ? (
              <select
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                autoFocus
                className="w-full rounded-xl border border-violet-500/50 bg-[#0b0b12] px-3 py-2 text-xs text-zinc-100 focus:outline-none"
              >
                <option value="">Select {field.label}</option>
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={field.inputType === 'date' ? 'date' : 'text'}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={field.placeholder}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSave();
                  if (e.key === 'Escape') setInlineEditing(false);
                }}
                className="w-full rounded-xl border border-violet-500/50 bg-[#0b0b12] px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
            )}

            {error && <p className="text-[11px] text-rose-400">{error}</p>}

            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setInlineEditing(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                <X className="h-3 w-3" />
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
              >
                <Save className="h-3 w-3" />
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        ) : (
          <div
            onClick={startInlineEdit}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') startInlineEdit();
            }}
            className={cn(
              'mt-3 cursor-pointer rounded-xl border px-3 py-2 text-xs transition',
              hasValue
                ? 'border-zinc-800/80 bg-[#0b0b13] text-zinc-200 hover:border-violet-500/40'
                : 'border-dashed border-zinc-800 bg-[#0b0b13]/60 text-zinc-500 hover:border-violet-500/40 hover:text-zinc-300',
            )}
          >
            <p className="break-words whitespace-pre-wrap leading-relaxed">{displayValue}</p>
          </div>
        )}
      </div>

      {!inlineEditing && (
        <div className="mt-3 flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-zinc-500">
            {field.usageCount > 0
              ? `Used ${field.usageCount}x · ${formatRelativeTime(field.lastUsedAt)}`
              : hasValue
                ? 'Click value to edit'
                : 'Empty field'}
          </span>

          <div className="flex items-center gap-1.5">
            {hasValue && field.isSensitive && (
              <button
                type="button"
                onClick={() => setRevealed((v) => !v)}
                className="rounded-lg border border-zinc-800 bg-[#0d0d16] p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
                title={revealed ? 'Mask value' : 'Reveal value'}
              >
                {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            )}

            {hasValue && field.inputType === 'url' && /^https?:\/\//i.test(field.value) && (
              <a
                href={field.value}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-zinc-800 bg-[#0d0d16] p-1.5 text-zinc-400 transition hover:border-blue-500/40 hover:text-blue-300"
                title="Open link in new tab"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="button"
              disabled={!hasValue}
              onClick={() => onCopy(field)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition',
                !hasValue
                  ? 'cursor-not-allowed border border-zinc-800/60 bg-zinc-900/40 text-zinc-600'
                  : isCopied
                    ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                    : 'border border-violet-500/30 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25',
              )}
            >
              {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {isCopied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
