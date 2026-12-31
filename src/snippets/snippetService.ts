import type { SnippetCategoryId, VaultSnippet } from '../types';
import { normalizeText } from '../utils';

export function normalizeShortcut(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned ? `/${cleaned}` : '';
}

export function validateSnippetInput(
  title: string,
  shortcut: string,
  content: string,
  existing: VaultSnippet[],
  excludeId?: string,
): { shortcut: string; error: string | null } {
  if (!title.trim()) {
    return { shortcut: '', error: 'Snippet title is required.' };
  }
  const normShortcut = normalizeShortcut(shortcut);
  if (!normShortcut || normShortcut.length < 2) {
    return {
      shortcut: '',
      error: 'Shortcut must start with "/" and contain letters or numbers (e.g. /intro).',
    };
  }
  if (!content.trim()) {
    return { shortcut: normShortcut, error: 'Snippet content cannot be empty.' };
  }

  const duplicateShortcut = existing.find(
    (s) => s.id !== excludeId && s.shortcut.toLowerCase() === normShortcut.toLowerCase(),
  );
  if (duplicateShortcut) {
    return {
      shortcut: normShortcut,
      error: `Shortcut "${normShortcut}" is already used by "${duplicateShortcut.title}".`,
    };
  }

  return { shortcut: normShortcut, error: null };
}

export function matchSlashSnippets(
  snippets: VaultSnippet[],
  typedPrefix: string,
  limit = 6,
): VaultSnippet[] {
  const cleanPrefix = typedPrefix.trim().toLowerCase();
  if (!cleanPrefix.startsWith('/')) return [];

  const term = cleanPrefix.slice(1);
  const scored = snippets
    .map((snippet) => {
      const sc = snippet.shortcut.toLowerCase();
      const title = normalizeText(snippet.title);
      let score = 0;

      if (!term) {
        score = snippet.isFavorite ? 80 : 50;
      } else if (sc === cleanPrefix) {
        score = 120;
      } else if (sc.startsWith(cleanPrefix)) {
        score = 100;
      } else if (sc.includes(term)) {
        score = 80;
      } else if (term.length >= 2 && title.includes(term)) {
        score = 65;
      } else if (term.length >= 2 && snippet.tags.some((t) => normalizeText(t).includes(term))) {
        score = 55;
      }

      if (score > 0 && snippet.isFavorite) score += 8;
      return { snippet, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.snippet.usageCount - a.snippet.usageCount;
    });

  return scored.slice(0, limit).map((item) => item.snippet);
}

export function searchSnippets(
  snippets: VaultSnippet[],
  query: string,
  category: SnippetCategoryId | 'all' = 'all',
  onlyFavorites = false,
): VaultSnippet[] {
  const normQuery = normalizeText(query);
  const rawLower = query.trim().toLowerCase();

  return snippets
    .filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (onlyFavorites && !s.isFavorite) return false;
      if (!rawLower) return true;

      return (
        s.shortcut.toLowerCase().includes(rawLower) ||
        normalizeText(s.title).includes(normQuery) ||
        normalizeText(s.content).includes(normQuery) ||
        s.tags.some((t) => normalizeText(t).includes(normQuery))
      );
    })
    .sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return b.usageCount - a.usageCount;
    });
}
