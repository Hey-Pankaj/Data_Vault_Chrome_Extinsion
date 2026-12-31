export type PaletteItemKind = 'field' | 'snippet';

export interface CommandPaletteItem {
  id: string;
  kind: PaletteItemKind;
  title: string;
  subtitle: string;
  value: string;
  shortcut?: string;
  tags: string[];
  isFavorite: boolean;
  isSensitive: boolean;
  usageCount: number;
  lastUsedAt: string | null;
  score: number;
}
