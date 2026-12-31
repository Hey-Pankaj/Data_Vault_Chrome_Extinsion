import { useMemo, useState } from 'react';
import {
  ArrowRightToLine,
  Check,
  Copy,
  FileCode2,
  Pencil,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { EmptyState, SearchBar, SnippetEditorModal } from '../components';
import { useAutofill, useDebounce } from '../hooks';
import { SNIPPET_CATEGORIES, searchSnippets } from '../snippets';
import type {
  CreateSnippetInput,
  SnippetCategoryId,
  UpdateSnippetInput,
  VaultSnippet,
} from '../types';
import { cn, formatRelativeTime } from '../utils';

interface SnippetsPageProps {
  snippets: VaultSnippet[];
  copiedId: string | null;
  onCopySnippet: (snippet: VaultSnippet) => void;
  onCreateSnippet: (input: CreateSnippetInput) => Promise<void>;
  onUpdateSnippet: (snippetId: string, patch: UpdateSnippetInput) => Promise<void>;
  onDeleteSnippet: (snippetId: string) => Promise<void>;
  onToggleFavorite: (snippetId: string) => Promise<void>;
  onNotify: (msg: string, variant?: 'success' | 'error' | 'info') => void;
  onRefreshVault: () => Promise<void>;
}

export function SnippetsPage({
  snippets,
  copiedId,
  onCopySnippet,
  onCreateSnippet,
  onUpdateSnippet,
  onDeleteSnippet,
  onToggleFavorite,
  onNotify,
  onRefreshVault,
}: SnippetsPageProps) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 120);
  const [categoryFilter, setCategoryFilter] = useState<SnippetCategoryId | 'all'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingSnippet, setEditingSnippet] = useState<VaultSnippet | null>(null);
  const { insertingId, insertIntoActiveField } = useAutofill();

  const filtered = useMemo(
    () => searchSnippets(snippets, debouncedQuery, categoryFilter, onlyFavorites),
    [snippets, debouncedQuery, categoryFilter, onlyFavorites],
  );

  const categoryLabelMap = useMemo(
    () => new Map(SNIPPET_CATEGORIES.map((c) => [c.id, c.label])),
    [],
  );

  const handleInsertSnippet = async (snip: VaultSnippet) => {
    const res = await insertIntoActiveField(snip.id, snip.content, false, true, 'snippet');
    if (res.ok) {
      onNotify(`Inserted "${snip.shortcut}" into ${res.data.targetLabel}`, 'success');
      await onRefreshVault();
    } else {
      onNotify(res.error, 'info');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
            Smart Snippet Manager
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Save reusable intros, email templates, job answers, AI prompts, and links. Type{' '}
            <code className="rounded bg-zinc-900 px-1 text-violet-300">/shortcut</code> on supported
            inputs or open Command Palette (<kbd className="text-zinc-200">Ctrl+Shift+Space</kbd>).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-violet-500"
        >
          <Plus className="h-4 w-4" />
          New Snippet
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={cn(
            'rounded-xl border px-3 py-1.5 text-xs font-medium transition',
            categoryFilter === 'all'
              ? 'border-violet-500/40 bg-violet-500/15 text-violet-200'
              : 'border-zinc-800 bg-[#10101a] text-zinc-400 hover:text-zinc-200',
          )}
        >
          All ({snippets.length})
        </button>
        {SNIPPET_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategoryFilter(cat.id)}
            className={cn(
              'rounded-xl border px-3 py-1.5 text-xs font-medium transition',
              categoryFilter === cat.id
                ? 'border-violet-500/40 bg-violet-500/15 text-violet-200'
                : 'border-zinc-800 bg-[#10101a] text-zinc-400 hover:text-zinc-200',
            )}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder="Search snippets by title, /shortcut, tags, or content..."
          className="flex-1"
        />
        <button
          type="button"
          onClick={() => setOnlyFavorites((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition',
            onlyFavorites
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              : 'border-zinc-800 bg-[#11111c] text-zinc-400 hover:text-zinc-200',
          )}
        >
          <Star className="h-3.5 w-3.5" />
          Favorites
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileCode2 className="h-5 w-5" />}
          title="No snippets match your filter"
          description="Create a custom snippet with a /shortcut for instant recall via Command Palette or slash typing."
          action={
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white"
            >
              Create Snippet
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filtered.map((snip) => {
            const copied = copiedId === snip.id;
            const inserting = insertingId === snip.id;
            return (
              <div
                key={snip.id}
                className="pdv-card pdv-card-hover flex flex-col justify-between rounded-2xl p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-medium text-zinc-100">{snip.title}</h3>
                        <code className="rounded-md border border-violet-500/30 bg-violet-500/15 px-1.5 py-0.5 text-[11px] font-medium text-violet-200">
                          {snip.shortcut}
                        </code>
                        <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-400">
                          {categoryLabelMap.get(snip.category) ?? snip.category}
                        </span>
                      </div>

                      {snip.tags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {snip.tags.map((t) => (
                            <span
                              key={t}
                              className="rounded border border-zinc-800 bg-[#0c0c14] px-1.5 py-0.5 text-[10px] text-zinc-400"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void onToggleFavorite(snip.id)}
                        className={cn(
                          'rounded-lg p-1.5 transition',
                          snip.isFavorite
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200',
                        )}
                        title="Toggle favorite"
                      >
                        <Star className={cn('h-3.5 w-3.5', snip.isFavorite && 'fill-amber-400')} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSnippet(snip)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                        title="Edit snippet"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteSnippet(snip.id)}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                        title="Delete snippet"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <pre className="mt-3 max-h-28 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-zinc-800/80 bg-[#0a0a11] p-3 font-sans text-xs leading-relaxed text-zinc-300">
                    {snip.content}
                  </pre>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-500">
                    Used {snip.usageCount}x · {formatRelativeTime(snip.lastUsedAt)}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={inserting}
                      onClick={() => void handleInsertSnippet(snip)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-500/30 bg-blue-500/15 px-2.5 py-1.5 text-xs font-medium text-blue-200 transition hover:bg-blue-500/25 disabled:opacity-50"
                      title="Insert into focused webpage input"
                    >
                      <ArrowRightToLine className="h-3.5 w-3.5" />
                      {inserting ? 'Adding...' : 'Insert'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onCopySnippet(snip)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition',
                        copied
                          ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                          : 'border border-violet-500/30 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25',
                      )}
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(showModal || editingSnippet) && (
        <SnippetEditorModal
          editingSnippet={editingSnippet}
          onClose={() => {
            setShowModal(false);
            setEditingSnippet(null);
          }}
          onCreate={onCreateSnippet}
          onUpdate={onUpdateSnippet}
        />
      )}
    </div>
  );
}
