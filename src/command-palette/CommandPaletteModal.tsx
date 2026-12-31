import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { Check, Copy, Search, ShieldAlert, Sparkles, Star, X } from 'lucide-react';
import type { CommandPaletteItem, VaultProfile } from '../types';
import { cn, maskSensitiveValue } from '../utils';
import { searchCommandPalette, splitHighlightSegments } from './paletteSearch';

interface CommandPaletteModalProps {
  profile: VaultProfile;
  open: boolean;
  onClose: () => void;
  onCopyItem: (item: CommandPaletteItem) => Promise<void>;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = useMemo(() => splitHighlightSegments(text, query), [text, query]);
  return (
    <>
      {segments.map((seg, i) =>
        seg.highlight ? (
          <mark key={i} className="rounded bg-violet-500/40 px-0.5 text-white">
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  );
}

export function CommandPaletteModal({
  profile,
  open,
  onClose,
  onCopyItem,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const results = useMemo(() => searchCommandPalette(profile, query, 24), [profile, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setCopiedId(null);
    }
  }, [open]);

  useEffect(() => {
    if (selectedIndex >= results.length) {
      setSelectedIndex(0);
    }
  }, [results.length, selectedIndex]);

  if (!open) return null;

  const triggerCopy = async (item: CommandPaletteItem) => {
    await onCopyItem(item);
    setCopiedId(item.id);
    window.setTimeout(() => {
      onClose();
    }, 350);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (results.length > 0) setSelectedIndex((prev) => (prev + 1) % results.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (results.length > 0) {
        setSelectedIndex((prev) => (prev - 1 + results.length) % results.length);
      }
      return;
    }
    if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      void triggerCopy(results[selectedIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-[12vh] backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div
        role="dialog"
        aria-label="VaultX Command Palette"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-violet-500/35 bg-[#0c0c14] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-zinc-800/80 bg-[#10101c] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-violet-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={`Search ${profile.name} fields, snippets (/intro), or tags...`}
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium text-violet-200">
            {profile.name}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 space-y-1 overflow-y-auto p-2">
          {results.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              {query.trim()
                ? `No fields or snippets match "${query}".`
                : 'No saved items in this profile yet.'}
            </p>
          ) : (
            results.map((item, idx) => {
              const active = idx === selectedIndex;
              const isCopied = copiedId === item.id;
              return (
                <button
                  key={`${item.kind}_${item.id}`}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => void triggerCopy(item)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition',
                    active
                      ? 'border-violet-500/40 bg-violet-500/15'
                      : 'border-transparent hover:bg-zinc-900/60',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-zinc-100">
                        <HighlightedText text={item.title} query={query} />
                      </span>
                      <span className="inline-flex items-center gap-1 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-300">
                        {item.kind === 'snippet' && <Sparkles className="h-2.5 w-2.5" />}
                        {item.subtitle}
                      </span>
                      {item.isFavorite && (
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      )}
                      {item.isSensitive && (
                        <ShieldAlert className="h-3 w-3 text-amber-400" />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                      <HighlightedText
                        text={item.isSensitive ? maskSensitiveValue(item.value) : item.value}
                        query={query}
                      />
                    </p>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-800 bg-[#141422] px-2 py-1 text-[11px] text-zinc-200">
                    {isCopied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3 text-violet-300" />
                        Enter
                      </>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-800/80 bg-[#090910] px-4 py-2 text-[11px] text-zinc-500">
          <span>↑↓ Navigate · Enter Copy · Esc Close</span>
          <span>Global Shortcut: Ctrl+Shift+Space</span>
        </div>
      </div>
    </div>
  );
}
