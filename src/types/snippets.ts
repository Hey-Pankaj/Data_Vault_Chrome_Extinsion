export type SnippetCategoryId =
  | 'introductions'
  | 'emails'
  | 'job_answers'
  | 'projects'
  | 'ai_prompts'
  | 'code'
  | 'links'
  | 'general';

export interface VaultSnippet {
  id: string;
  title: string;
  shortcut: string; // e.g. '/intro', '/github'
  content: string;
  category: SnippetCategoryId;
  tags: string[];
  isFavorite: boolean;
  isBuiltIn?: boolean;
  usageCount: number;
  lastUsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSnippetInput {
  title: string;
  shortcut: string;
  content: string;
  category: SnippetCategoryId;
  tags?: string[];
  isFavorite?: boolean;
}

export interface UpdateSnippetInput {
  title?: string;
  shortcut?: string;
  content?: string;
  category?: SnippetCategoryId;
  tags?: string[];
  isFavorite?: boolean;
}
