import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { SNIPPET_CATEGORIES } from '../snippets';
import type {
  CreateSnippetInput,
  SnippetCategoryId,
  UpdateSnippetInput,
  VaultSnippet,
} from '../types';

interface SnippetEditorModalProps {
  editingSnippet?: VaultSnippet | null;
  onClose: () => void;
  onCreate: (input: CreateSnippetInput) => Promise<void>;
  onUpdate: (snippetId: string, patch: UpdateSnippetInput) => Promise<void>;
}

export function SnippetEditorModal({
  editingSnippet,
  onClose,
  onCreate,
  onUpdate,
}: SnippetEditorModalProps) {
  const isEditing = Boolean(editingSnippet);
  const [title, setTitle] = useState(editingSnippet?.title ?? '');
  const [shortcut, setShortcut] = useState(editingSnippet?.shortcut ?? '/');
  const [category, setCategory] = useState<SnippetCategoryId>(
    editingSnippet?.category ?? 'general',
  );
  const [content, setContent] = useState(editingSnippet?.content ?? '');
  const [tagsText, setTagsText] = useState((editingSnippet?.tags ?? []).join(', '));
  const [isFavorite, setIsFavorite] = useState(editingSnippet?.isFavorite ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const tags = tagsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    try {
      if (isEditing && editingSnippet) {
        await onUpdate(editingSnippet.id, {
          title,
          shortcut,
          category,
          content,
          tags,
          isFavorite,
        });
      } else {
        await onCreate({
          title,
          shortcut,
          category,
          content,
          tags,
          isFavorite,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save snippet.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="pdv-card w-full max-w-lg rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h2 className="text-base font-semibold text-zinc-100">
            {isEditing ? `Edit "${editingSnippet?.title}"` : 'Create Smart Snippet'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Snippet Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Cold Outreach Email"
                required
                className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Slash Shortcut
              </label>
              <input
                type="text"
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value)}
                placeholder="/outreach"
                required
                className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-sm text-violet-300 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SnippetCategoryId)}
                className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none"
              >
                {SNIPPET_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Tags <span className="text-zinc-500">(comma-separated)</span>
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="email, job, pitch"
                className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Snippet Content</label>
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write reusable text, template, prompt, code, or link..."
              required
              className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={isFavorite}
              onChange={(e) => setIsFavorite(e.target.checked)}
              className="h-4 w-4 rounded accent-violet-500"
            />
            Pin to favorites
          </label>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-zinc-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Snippet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
