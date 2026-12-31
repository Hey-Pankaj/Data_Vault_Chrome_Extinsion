import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Clock,
  Command,
  Copy,
  FileCode2,
  Layers,
  Plus,
  Star,
  Wand2,
} from 'lucide-react';
import { CategoryIcon, EmptyState, SearchBar } from '../components';
import { useDebounce } from '../hooks';
import { searchCommandPalette, splitHighlightSegments } from '../command-palette';
import { getProfileMetrics } from '../services';
import type {
  CommandPaletteItem,
  ScreenId,
  VaultField,
  VaultProfile,
  VaultSnippet,
} from '../types';
import { cn, formatRelativeTime, maskSensitiveValue } from '../utils';

interface DashboardPageProps {
  profile: VaultProfile;
  onboardingCompleted: boolean;
  copiedId: string | null;
  onCopyField: (field: VaultField) => void;
  onCopySnippet: (snippet: VaultSnippet) => void;
  onCopyPaletteItem: (item: CommandPaletteItem) => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenPalette: () => void;
}

export function DashboardPage({
  profile,
  onboardingCompleted,
  copiedId,
  onCopyField,
  onCopySnippet,
  onCopyPaletteItem,
  onNavigate,
  onOpenPalette,
}: DashboardPageProps) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 120);

  const metrics = useMemo(
    () => getProfileMetrics(profile, onboardingCompleted),
    [profile, onboardingCompleted],
  );

  const universalResults = useMemo(() => {
    if (!debouncedQuery.trim()) return [];
    return searchCommandPalette(profile, debouncedQuery, 12);
  }, [profile, debouncedQuery]);

  const fieldById = useMemo(
    () => new Map(profile.fields.map((f) => [f.id, f])),
    [profile.fields],
  );
  const snippetById = useMemo(
    () => new Map(profile.snippets.map((s) => [s.id, s])),
    [profile.snippets],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
            VaultX Workspace · {profile.name}
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Whatever information you need, whenever you need it — one search away.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenPalette}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/15 px-3 py-2 text-xs font-medium text-violet-200 transition hover:bg-violet-500/25"
          >
            <Command className="h-3.5 w-3.5" />
            Command Palette
          </button>
          <button
            type="button"
            onClick={() => onNavigate('autofill')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/35 bg-blue-500/15 px-3 py-2 text-xs font-medium text-blue-200 transition hover:bg-blue-500/25"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Smart Autofill
          </button>
          <button
            type="button"
            onClick={() => onNavigate('snippets')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#12121e] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Snippet
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="pdv-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Saved Fields</span>
            <Layers className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-zinc-50">{metrics.populatedFields}</span>
            <span className="text-xs text-zinc-500">of {metrics.totalFields} available</span>
          </div>
        </div>

        <div className="pdv-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Smart Snippets</span>
            <FileCode2 className="h-4 w-4 text-blue-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-zinc-50">{metrics.totalSnippets}</span>
            <span className="text-xs text-zinc-500">with /shortcuts</span>
          </div>
        </div>

        <div className="pdv-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Favorites</span>
            <Star className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-zinc-50">
              {metrics.favoriteFields.length + metrics.favoriteSnippets.length}
            </span>
            <span className="text-xs text-zinc-500">fields &amp; snippets</span>
          </div>
        </div>

        <div className="pdv-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Recent Copies</span>
            <Clock className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-zinc-50">{metrics.recentlyCopied.length}</span>
            <span className="text-xs text-zinc-500">in {profile.name}</span>
          </div>
        </div>
      </div>

      {/* Universal Search Bar */}
      <div className="pdv-card rounded-2xl p-4">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder="Universal search across fields, /snippets, values, and #tags..."
        />

        {debouncedQuery.trim() && (
          <div className="mt-3 space-y-2">
            {universalResults.length === 0 ? (
              <p className="py-3 text-center text-xs text-zinc-500">
                No fields or snippets match &ldquo;{debouncedQuery}&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {universalResults.map((item) => {
                  const copied = copiedId === item.id;
                  const segments = splitHighlightSegments(item.title, debouncedQuery);
                  return (
                    <div
                      key={`${item.kind}_${item.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-[#0b0b13] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-medium text-zinc-100">
                            {segments.map((s, i) =>
                              s.highlight ? (
                                <mark key={i} className="rounded bg-violet-500/40 px-0.5 text-white">
                                  {s.text}
                                </mark>
                              ) : (
                                <span key={i}>{s.text}</span>
                              ),
                            )}
                          </span>
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                            {item.subtitle}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">
                          {item.isSensitive ? maskSensitiveValue(item.value) : item.value}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onCopyPaletteItem(item)}
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition',
                          copied
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-violet-500/20 text-violet-200 hover:bg-violet-500/30',
                        )}
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Favorites & Recently Used */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="pdv-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Star className="h-4 w-4 text-amber-400" />
              Favorite Items
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('snippets')}
              className="inline-flex items-center gap-1 text-xs text-violet-300 hover:text-violet-200"
            >
              Snippets <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.favoriteFields.length === 0 && metrics.favoriteSnippets.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<Star className="h-5 w-5" />}
                title="No favorites pinned yet"
                description="Star any field or snippet to keep it one click away on your dashboard."
              />
            </div>
          ) : (
            <div className="mt-3.5 space-y-2">
              {metrics.favoriteFields.slice(0, 4).map((field) => {
                const hasValue = field.value.trim().length > 0;
                const copied = copiedId === field.id;
                return (
                  <div
                    key={field.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-[#0b0b13] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-100">{field.label}</p>
                      <p className="mt-0.5 truncate text-xs text-zinc-400">
                        {hasValue
                          ? field.isSensitive
                            ? maskSensitiveValue(field.value)
                            : field.value
                          : 'Empty'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!hasValue}
                      onClick={() => onCopyField(field)}
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition',
                        !hasValue
                          ? 'bg-zinc-900 text-zinc-600'
                          : copied
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-violet-500/15 text-violet-200 hover:bg-violet-500/25',
                      )}
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                );
              })}

              {metrics.favoriteSnippets.slice(0, 3).map((snip) => {
                const copied = copiedId === snip.id;
                return (
                  <div
                    key={snip.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-[#0b0b13] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-medium text-zinc-100">{snip.title}</p>
                        <code className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-200">
                          {snip.shortcut}
                        </code>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-zinc-400">{snip.content}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCopySnippet(snip)}
                      className={cn(
                        'inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition',
                        copied
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-blue-500/15 text-blue-200 hover:bg-blue-500/25',
                      )}
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="pdv-card rounded-2xl p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Clock className="h-4 w-4 text-blue-400" />
            Recently Used Items
          </h3>

          {profile.recentActivity.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<Clock className="h-5 w-5" />}
                title="No recent activity yet"
                description="Copy a field or snippet, or autofill a web form to track your recent usage here."
              />
            </div>
          ) : (
            <div className="mt-3.5 space-y-2">
              {profile.recentActivity.slice(0, 6).map((item) => {
                const field = item.itemKind !== 'snippet' ? fieldById.get(item.fieldId) : undefined;
                const snip = item.itemKind === 'snippet' ? snippetById.get(item.fieldId) : undefined;
                const copied = copiedId === item.fieldId;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-[#0b0b13] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-100">{item.fieldLabel}</p>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                        {item.action === 'autofilled'
                          ? `Inserted on ${item.domain || 'webpage'}`
                          : item.action === 'updated'
                            ? 'Updated locally'
                            : 'Copied to clipboard'}{' '}
                        · {formatRelativeTime(item.timestamp)}
                      </p>
                    </div>
                    {(field?.value.trim() || snip?.content.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (field) onCopyField(field);
                          else if (snip) onCopySnippet(snip);
                        }}
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition',
                          copied
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-blue-500/15 text-blue-200 hover:bg-blue-500/25',
                        )}
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Category Navigation */}
      <section className="pdv-card rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-zinc-100">Category Navigation</h3>
        <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {profile.categories.map((cat) => {
            const catFields = profile.fields.filter((f) => f.categoryId === cat.id);
            const filled = catFields.filter((f) => f.value.trim().length > 0).length;
            const targetScreen: ScreenId =
              cat.id === 'personal' || cat.id === 'contact' || cat.id === 'address'
                ? 'personal'
                : cat.id === 'education'
                  ? 'education'
                  : cat.id === 'professional'
                    ? 'professional'
                    : 'custom';

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigate(targetScreen)}
                className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-[#0b0b13] p-3.5 text-left transition hover:border-violet-500/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/10 text-violet-300">
                    <CategoryIcon name={cat.icon} className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-100">{cat.name}</p>
                    <p className="text-[11px] text-zinc-400">
                      {filled}/{catFields.length} saved
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-500" />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
