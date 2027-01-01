import { z } from 'zod';

// Prevent Zod v4 JIT from calling Function("") under Chrome Extension MV3 strict CSP
z.config({ jitless: true });

export const FieldInputTypeSchema = z.enum([
  'text',
  'email',
  'tel',
  'date',
  'url',
  'number',
  'textarea',
  'select',
]);

export const VaultCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  icon: z.string().default('FolderKanban'),
  accentColor: z.string().default('purple'),
  isBuiltIn: z.boolean().default(false),
  order: z.number().int().nonnegative().default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const VaultFieldSchema = z.object({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  key: z.string().min(1),
  label: z.string().min(1),
  value: z.string().default(''),
  placeholder: z.string().optional(),
  inputType: FieldInputTypeSchema.default('text'),
  options: z.array(z.string()).optional(),
  aliases: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  isBuiltIn: z.boolean().default(false),
  isFavorite: z.boolean().default(false),
  isSensitive: z.boolean().default(false),
  usageCount: z.number().int().nonnegative().default(0),
  lastUsedAt: z.string().nullable().default(null),
  lastCopiedAt: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const SnippetCategorySchema = z.enum([
  'introductions',
  'emails',
  'job_answers',
  'projects',
  'ai_prompts',
  'code',
  'links',
  'general',
]);

export const VaultSnippetSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  shortcut: z.string().min(2),
  content: z.string(),
  category: SnippetCategorySchema.default('general'),
  tags: z.array(z.string()).default([]),
  isFavorite: z.boolean().default(false),
  isBuiltIn: z.boolean().optional(),
  usageCount: z.number().int().nonnegative().default(0),
  lastUsedAt: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const RecentActivityItemSchema = z.object({
  id: z.string().min(1),
  fieldId: z.string().min(1),
  fieldLabel: z.string(),
  categoryId: z.string(),
  itemKind: z.enum(['field', 'snippet']).optional(),
  action: z.enum(['copied', 'autofilled', 'updated']),
  timestamp: z.string(),
  domain: z.string().optional(),
});

export const VaultDataSchema = z.object({
  schemaVersion: z.number().int().positive(),
  categories: z.array(VaultCategorySchema),
  fields: z.array(VaultFieldSchema),
  recentActivity: z.array(RecentActivityItemSchema).default([]),
  onboardingCompleted: z.boolean().default(false),
});

export const VaultProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(''),
  icon: z.string().default('User'),
  isBuiltIn: z.boolean().default(false),
  categories: z.array(VaultCategorySchema),
  fields: z.array(VaultFieldSchema),
  snippets: z.array(VaultSnippetSchema).default([]),
  recentActivity: z.array(RecentActivityItemSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const MultiProfileVaultStoreSchema = z.object({
  schemaVersion: z.number().int().positive(),
  activeProfileId: z.string().min(1),
  profiles: z.array(VaultProfileSchema).min(1),
  onboardingCompleted: z.boolean().default(false),
});

export const VaultSettingsSchema = z.object({
  autoLockMinutes: z.union([
    z.literal(0),
    z.literal(5),
    z.literal(15),
    z.literal(30),
    z.literal(60),
  ]),
  requireSensitiveConfirmation: z.boolean(),
  autoDetectOnVisit: z.boolean(),
  enableSlashSnippets: z.boolean().default(true),
  excludedDomains: z.array(z.string()),
  showFloatingBadge: z.boolean(),
  defaultScreen: z.string(),
});

export const BackupPayloadSchema = z
  .object({
    store: MultiProfileVaultStoreSchema.optional(),
    vault: VaultDataSchema.optional(),
    settings: VaultSettingsSchema.partial().optional(),
  })
  .refine((data) => Boolean(data.store || data.vault), {
    message: 'Backup payload must contain store or vault data.',
  });

export const PlainBackupFileSchema = z.object({
  format: z.enum(['pdv-backup', 'vaultx-backup']),
  version: z.union([z.literal(1), z.literal(2)]),
  encrypted: z.literal(false),
  exportedAt: z.string(),
  appVersion: z.string(),
  payload: BackupPayloadSchema,
});

export const EncryptedBackupFileSchema = z.object({
  format: z.enum(['pdv-backup', 'vaultx-backup']),
  version: z.union([z.literal(1), z.literal(2)]),
  encrypted: z.literal(true),
  exportedAt: z.string(),
  appVersion: z.string(),
  kdf: z.literal('PBKDF2-SHA256'),
  iterations: z.number().int().positive(),
  cipher: z.literal('AES-GCM'),
  salt: z.string().min(1),
  iv: z.string().min(1),
  ciphertext: z.string().min(1),
});

export const BackupFileSchema = z.union([PlainBackupFileSchema, EncryptedBackupFileSchema]);
