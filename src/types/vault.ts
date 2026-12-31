export type BuiltInCategoryId =
  | 'personal'
  | 'contact'
  | 'address'
  | 'education'
  | 'professional'
  | 'custom';

export type CategoryId = BuiltInCategoryId | (string & {});

export type FieldInputType =
  | 'text'
  | 'email'
  | 'tel'
  | 'date'
  | 'url'
  | 'number'
  | 'textarea'
  | 'select';

export type ScreenId =
  | 'welcome'
  | 'dashboard'
  | 'personal'
  | 'education'
  | 'professional'
  | 'custom'
  | 'snippets'
  | 'profiles'
  | 'autofill'
  | 'settings'
  | 'backup';

export interface VaultCategory {
  id: CategoryId;
  name: string;
  description: string;
  icon: string;
  accentColor: string;
  isBuiltIn: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface VaultField {
  id: string;
  categoryId: CategoryId;
  key: string;
  label: string;
  value: string;
  placeholder?: string;
  inputType: FieldInputType;
  options?: string[];
  aliases: string[];
  tags: string[];
  isBuiltIn: boolean;
  isFavorite: boolean;
  isSensitive: boolean;
  usageCount: number;
  lastUsedAt: string | null;
  lastCopiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ActivityAction = 'copied' | 'autofilled' | 'updated';

export interface RecentActivityItem {
  id: string;
  fieldId: string;
  fieldLabel: string;
  categoryId: CategoryId;
  itemKind?: 'field' | 'snippet';
  action: ActivityAction;
  timestamp: string;
  domain?: string;
}

export interface VaultData {
  schemaVersion: number;
  categories: VaultCategory[];
  fields: VaultField[];
  recentActivity: RecentActivityItem[];
  onboardingCompleted: boolean;
}

export interface CreateFieldInput {
  categoryId: CategoryId;
  label: string;
  value: string;
  inputType?: FieldInputType;
  placeholder?: string;
  aliases?: string[];
  tags?: string[];
  isFavorite?: boolean;
  isSensitive?: boolean;
  options?: string[];
}

export interface UpdateFieldInput {
  label?: string;
  value?: string;
  categoryId?: CategoryId;
  inputType?: FieldInputType;
  placeholder?: string;
  aliases?: string[];
  tags?: string[];
  isFavorite?: boolean;
  isSensitive?: boolean;
  options?: string[];
}

export interface CreateCategoryInput {
  name: string;
  description?: string;
  icon?: string;
  accentColor?: string;
}
