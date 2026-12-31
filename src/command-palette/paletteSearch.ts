import type { CommandPaletteItem, VaultProfile } from '../types';
import { normalizeText } from '../utils';

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  const trimmed = query.trim();
  if (!trimmed || !text) {
    return [{ text, highlight: false }];
  }

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'ig');
  const parts = text.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => ({
      text: part,
      highlight: part.toLowerCase() === trimmed.toLowerCase(),
    }));
}

export function searchCommandPalette(
  profile: VaultProfile,
  query: string,
  limit = 20,
): CommandPaletteItem[] {
  const categoryNameMap = new Map(profile.categories.map((c) => [c.id, c.name]));
  const rawQuery = query.trim().toLowerCase();
  const normQuery = normalizeText(query);

  const items: CommandPaletteItem[] = [];

  for (const field of profile.fields) {
    if (!field.value.trim()) continue;
    const catName = categoryNameMap.get(field.categoryId) ?? field.categoryId;

    let score = 0;
    if (!rawQuery) {
      if (field.isFavorite) score += 60;
      if (field.lastUsedAt) score += 35;
      score += Math.min(25, field.usageCount * 3);
    } else {
      const labelNorm = normalizeText(field.label);
      const valNorm = normalizeText(field.value);
      const catNorm = normalizeText(catName);
      const tagHit = (field.tags ?? []).some((t) => normalizeText(t).includes(normQuery));
      const aliasHit = field.aliases.some((a) => normalizeText(a).includes(normQuery));

      if (labelNorm === normQuery) score = 120;
      else if (labelNorm.startsWith(normQuery)) score = 95;
      else if (labelNorm.includes(normQuery)) score = 75;
      else if (valNorm.includes(normQuery) || field.value.toLowerCase().includes(rawQuery)) score = 60;
      else if (tagHit) score = 55;
      else if (aliasHit) score = 50;
      else if (catNorm.includes(normQuery)) score = 40;

      if (score > 0 && field.isFavorite) score += 10;
    }

    if (rawQuery && score === 0) continue;

    items.push({
      id: field.id,
      kind: 'field',
      title: field.label,
      subtitle: catName,
      value: field.value,
      tags: field.tags ?? [],
      isFavorite: field.isFavorite,
      isSensitive: field.isSensitive,
      usageCount: field.usageCount,
      lastUsedAt: field.lastUsedAt,
      score,
    });
  }

  for (const snip of profile.snippets) {
    let score = 0;
    if (!rawQuery) {
      if (snip.isFavorite) score += 60;
      if (snip.lastUsedAt) score += 35;
      score += Math.min(25, snip.usageCount * 3);
    } else {
      const scLower = snip.shortcut.toLowerCase();
      const titleNorm = normalizeText(snip.title);
      const contentNorm = normalizeText(snip.content);
      const tagHit = (snip.tags ?? []).some((t) => normalizeText(t).includes(normQuery));

      if (scLower === rawQuery) score = 130;
      else if (scLower.startsWith(rawQuery)) score = 105;
      else if (titleNorm.startsWith(normQuery)) score = 90;
      else if (titleNorm.includes(normQuery)) score = 75;
      else if (scLower.includes(rawQuery)) score = 70;
      else if (contentNorm.includes(normQuery)) score = 55;
      else if (tagHit) score = 55;

      if (score > 0 && snip.isFavorite) score += 10;
    }

    if (rawQuery && score === 0) continue;

    items.push({
      id: snip.id,
      kind: 'snippet',
      title: snip.title,
      subtitle: `${snip.shortcut} · Snippet`,
      value: snip.content,
      shortcut: snip.shortcut,
      tags: snip.tags ?? [],
      isFavorite: snip.isFavorite,
      isSensitive: false,
      usageCount: snip.usageCount,
      lastUsedAt: snip.lastUsedAt,
      score,
    });
  }

  items.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const aRecent = a.lastUsedAt ?? '';
    const bRecent = b.lastUsedAt ?? '';
    if (bRecent !== aRecent) return bRecent.localeCompare(aRecent);
    return a.title.localeCompare(b.title);
  });

  return items.slice(0, limit);
}
