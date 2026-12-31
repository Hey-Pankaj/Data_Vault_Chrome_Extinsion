import type {
  CategoryId,
  RecentActivityItem,
  VaultCategory,
  VaultData,
  VaultField,
  VaultProfile,
  VaultSnippet,
} from '../types';
import { normalizeText } from '../utils';

export interface SearchFilterOptions {
  categoryId?: CategoryId | 'all';
  onlyFavorites?: boolean;
  onlyPopulated?: boolean;
}

export interface DashboardMetrics {
  totalFields: number;
  populatedFields: number;
  totalCategories: number;
  totalSnippets: number;
  favoriteFields: VaultField[];
  favoriteSnippets: VaultSnippet[];
  recentlyUsedFields: VaultField[];
  recentlyCopied: RecentActivityItem[];
  frequentlyUsedFields: VaultField[];
}

export function searchVaultFields(
  fields: VaultField[],
  categories: VaultCategory[],
  query: string,
  options: SearchFilterOptions = {},
): VaultField[] {
  const categoryNameMap = new Map(categories.map((c) => [c.id, normalizeText(c.name)]));
  const normalizedQuery = normalizeText(query);

  const filtered = fields.filter((field) => {
    if (options.categoryId && options.categoryId !== 'all' && field.categoryId !== options.categoryId) {
      return false;
    }
    if (options.onlyFavorites && !field.isFavorite) {
      return false;
    }
    if (options.onlyPopulated && !field.value.trim()) {
      return false;
    }
    if (!normalizedQuery) return true;

    const haystacks = [
      normalizeText(field.label),
      normalizeText(field.value),
      normalizeText(field.key),
      categoryNameMap.get(field.categoryId) ?? '',
      ...field.aliases.map(normalizeText),
      ...(field.tags ?? []).map(normalizeText),
    ];

    return haystacks.some((text) => text.includes(normalizedQuery));
  });

  if (!normalizedQuery) {
    return filtered;
  }

  return filtered.sort((a, b) => scoreSearchMatch(b, normalizedQuery) - scoreSearchMatch(a, normalizedQuery));
}

function scoreSearchMatch(field: VaultField, normalizedQuery: string): number {
  const label = normalizeText(field.label);
  const value = normalizeText(field.value);
  let score = 0;

  if (label === normalizedQuery) score += 100;
  else if (label.startsWith(normalizedQuery)) score += 75;
  else if (label.includes(normalizedQuery)) score += 50;

  if (value.includes(normalizedQuery)) score += 35;
  if ((field.tags ?? []).some((t) => normalizeText(t).includes(normalizedQuery))) score += 30;
  if (field.aliases.some((a) => normalizeText(a).includes(normalizedQuery))) score += 25;
  if (field.isFavorite) score += 10;
  if (field.value.trim()) score += 5;

  return score;
}

export function getDashboardMetrics(
  data: VaultData,
  snippets: VaultSnippet[] = [],
): DashboardMetrics {
  const populated = data.fields.filter((f) => f.value.trim().length > 0);
  const favoriteFields = data.fields
    .filter((f) => f.isFavorite)
    .sort((a, b) => b.usageCount - a.usageCount);

  const favoriteSnippets = snippets
    .filter((s) => s.isFavorite)
    .sort((a, b) => b.usageCount - a.usageCount);

  const recentlyUsedFields = [...populated]
    .filter((f) => f.lastUsedAt !== null)
    .sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''))
    .slice(0, 6);

  const frequentlyUsedFields = [...populated]
    .sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return a.label.localeCompare(b.label);
    })
    .slice(0, 8);

  const recentlyCopied = data.recentActivity
    .filter((item) => item.action === 'copied')
    .slice(0, 6);

  return {
    totalFields: data.fields.length,
    populatedFields: populated.length,
    totalCategories: data.categories.length,
    totalSnippets: snippets.length,
    favoriteFields,
    favoriteSnippets,
    recentlyUsedFields,
    recentlyCopied,
    frequentlyUsedFields,
  };
}

export function getProfileMetrics(profile: VaultProfile, onboardingCompleted: boolean) {
  return getDashboardMetrics(
    {
      schemaVersion: 2,
      categories: profile.categories,
      fields: profile.fields,
      recentActivity: profile.recentActivity,
      onboardingCompleted,
    },
    profile.snippets,
  );
}
