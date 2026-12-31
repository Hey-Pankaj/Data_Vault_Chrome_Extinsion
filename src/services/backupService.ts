import { APP_VERSION, VAULT_SCHEMA_VERSION } from '../constants';
import {
  createBlankProfile,
  getActiveProfile,
  normalizeProfileSchema,
} from '../profiles';
import {
  BackupFileSchema,
  BackupPayloadSchema,
  decryptBackupPayload,
  encryptBackupPayload,
} from '../security';
import {
  loadSettings,
  loadVaultStore,
  saveSettings,
  saveVaultStore,
} from '../storage';
import type {
  BackupFile,
  BackupImportMode,
  BackupImportSummary,
  BackupPayload,
  MultiProfileVaultStore,
  PlainBackupFile,
  VaultCategory,
  VaultField,
  VaultProfile,
  VaultSnippet,
} from '../types';
import { normalizeText } from '../utils';

export interface InspectedBackupInfo {
  encrypted: boolean;
  exportedAt: string;
  version: number;
  profileCount?: number;
  fieldCount?: number;
  snippetCount?: number;
  categoryCount?: number;
}

export interface DecryptedBackupPreview {
  payload: BackupPayload;
  profileCount: number;
  fieldCount: number;
  snippetCount: number;
  categoryCount: number;
}

export async function exportVaultBackup(options: {
  encrypted: boolean;
  passphrase?: string;
  includeSettings?: boolean;
}): Promise<BackupFile> {
  const store = await loadVaultStore();
  const settings = options.includeSettings ? await loadSettings() : undefined;

  const payload: BackupPayload = {
    store,
    ...(settings ? { settings } : {}),
  };

  if (options.encrypted) {
    const pass = options.passphrase?.trim() ?? '';
    if (pass.length < 6) {
      throw new Error('Backup encryption passphrase must be at least 6 characters.');
    }
    return encryptBackupPayload(payload, pass);
  }

  const plainFile: PlainBackupFile = {
    format: 'vaultx-backup',
    version: 2,
    encrypted: false,
    exportedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    payload,
  };
  return plainFile;
}

function summarizePayload(payload: BackupPayload): DecryptedBackupPreview {
  if (payload.store) {
    const profiles = payload.store.profiles;
    return {
      payload,
      profileCount: profiles.length,
      categoryCount: profiles.reduce((acc, p) => acc + p.categories.length, 0),
      fieldCount: profiles.reduce(
        (acc, p) => acc + p.fields.filter((f) => f.value.trim().length > 0).length,
        0,
      ),
      snippetCount: profiles.reduce((acc, p) => acc + (p.snippets?.length ?? 0), 0),
    };
  }

  const v = payload.vault!;
  return {
    payload,
    profileCount: 1,
    categoryCount: v.categories.length,
    fieldCount: v.fields.filter((f) => f.value.trim().length > 0).length,
    snippetCount: 0,
  };
}

export function parseAndInspectBackup(rawText: string): {
  file: BackupFile;
  info: InspectedBackupInfo;
} {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid VaultX backup.');
  }

  const result = BackupFileSchema.safeParse(parsedJson);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    throw new Error(
      `Invalid backup structure${firstIssue ? ` (${firstIssue.path.join('.')}: ${firstIssue.message})` : ''}.`,
    );
  }

  const validated = result.data as BackupFile;
  if (validated.encrypted) {
    return {
      file: validated,
      info: {
        encrypted: true,
        exportedAt: validated.exportedAt,
        version: validated.version,
      },
    };
  }

  const preview = summarizePayload(validated.payload);
  return {
    file: validated,
    info: {
      encrypted: false,
      exportedAt: validated.exportedAt,
      version: validated.version,
      profileCount: preview.profileCount,
      categoryCount: preview.categoryCount,
      fieldCount: preview.fieldCount,
      snippetCount: preview.snippetCount,
    },
  };
}

export async function previewDecryptedBackup(
  rawText: string,
  passphrase?: string,
): Promise<DecryptedBackupPreview> {
  const { file } = parseAndInspectBackup(rawText);
  let rawPayload: unknown;

  if (file.encrypted) {
    const pass = passphrase?.trim() ?? '';
    if (!pass) throw new Error('Passphrase is required to decrypt this backup.');
    try {
      rawPayload = await decryptBackupPayload(file, pass);
    } catch {
      throw new Error('Decryption failed. Incorrect passphrase or corrupted backup.');
    }
  } else {
    rawPayload = file.payload;
  }

  const validatedPayload = BackupPayloadSchema.safeParse(rawPayload);
  if (!validatedPayload.success) {
    throw new Error('Decrypted backup failed schema validation.');
  }
  return summarizePayload(validatedPayload.data as BackupPayload);
}

function incomingPayloadToProfiles(
  payload: BackupPayload,
  fallbackTargetProfileId: string,
): VaultProfile[] {
  if (payload.store) {
    return payload.store.profiles.map((p) => normalizeProfileSchema(p));
  }

  const v = payload.vault!;
  const now = new Date().toISOString();
  const base = createBlankProfile(
    {
      id: fallbackTargetProfileId,
      name: 'Personal',
      description: 'Migrated backup profile',
      icon: 'User',
    },
    true,
    now,
  );
  return [
    normalizeProfileSchema({
      ...base,
      categories: v.categories,
      fields: v.fields.map((f) => ({ ...f, tags: f.tags ?? [] })),
      recentActivity: v.recentActivity ?? [],
    }),
  ];
}

export async function importVaultBackup(options: {
  rawText: string;
  mode: BackupImportMode;
  passphrase?: string;
}): Promise<BackupImportSummary> {
  const { payload } = await previewDecryptedBackup(options.rawText, options.passphrase);

  const snapshotStore = await loadVaultStore();
  const snapshotSettings = await loadSettings();

  let profilesAdded = 0;
  let categoriesAdded = 0;
  let fieldsAdded = 0;
  let fieldsUpdated = 0;
  let snippetsAdded = 0;
  let duplicatesSkipped = 0;

  try {
    const incomingProfiles = incomingPayloadToProfiles(
      payload,
      getActiveProfile(snapshotStore).id,
    );

    let nextStore: MultiProfileVaultStore;

    if (options.mode === 'replace') {
      const normalized = incomingProfiles.map(normalizeProfileSchema);
      profilesAdded = normalized.filter(
        (p) => !snapshotStore.profiles.some((existing) => existing.id === p.id),
      ).length;
      for (const p of normalized) {
        fieldsUpdated += p.fields.filter((f) => f.value.trim().length > 0).length;
        snippetsAdded += p.snippets.length;
      }

      const incomingActive = payload.store?.activeProfileId;
      const activeProfileId =
        incomingActive && normalized.some((p) => p.id === incomingActive)
          ? incomingActive
          : normalized[0].id;

      nextStore = {
        schemaVersion: VAULT_SCHEMA_VERSION,
        activeProfileId,
        profiles: normalized,
        onboardingCompleted: true,
      };
    } else {
      const mergedProfiles = snapshotStore.profiles.map((p) => ({ ...p }));

      for (const incProfile of incomingProfiles) {
        const existingIndex = mergedProfiles.findIndex(
          (p) =>
            p.id === incProfile.id ||
            normalizeText(p.name) === normalizeText(incProfile.name),
        );

        if (existingIndex === -1) {
          mergedProfiles.push(incProfile);
          profilesAdded += 1;
          categoriesAdded += incProfile.categories.filter((c) => !c.isBuiltIn).length;
          fieldsAdded += incProfile.fields.filter((f) => f.value.trim().length > 0).length;
          snippetsAdded += incProfile.snippets.length;
          continue;
        }

        const currentProfile = mergedProfiles[existingIndex];
        const categories: VaultCategory[] = [...currentProfile.categories];
        for (const incCat of incProfile.categories) {
          const catExists = categories.some(
            (c) => c.id === incCat.id || normalizeText(c.name) === normalizeText(incCat.name),
          );
          if (!catExists) {
            categories.push({ ...incCat, order: categories.length + 1 });
            categoriesAdded += 1;
          }
        }

        const fields: VaultField[] = [...currentProfile.fields];
        for (const incField of incProfile.fields) {
          const idx = fields.findIndex(
            (f) =>
              f.categoryId === incField.categoryId &&
              (f.key === incField.key || normalizeText(f.label) === normalizeText(incField.label)),
          );
          if (idx === -1) {
            fields.push(incField);
            fieldsAdded += 1;
          } else {
            const cur = fields[idx];
            if (!cur.value.trim() && incField.value.trim()) {
              fields[idx] = {
                ...cur,
                value: incField.value,
                tags: Array.from(new Set([...(cur.tags ?? []), ...(incField.tags ?? [])])),
                isFavorite: cur.isFavorite || incField.isFavorite,
                updatedAt: new Date().toISOString(),
              };
              fieldsUpdated += 1;
            } else {
              duplicatesSkipped += 1;
            }
          }
        }

        const snippets: VaultSnippet[] = [...currentProfile.snippets];
        for (const incSnip of incProfile.snippets) {
          const snipExists = snippets.some(
            (s) =>
              s.id === incSnip.id ||
              s.shortcut.toLowerCase() === incSnip.shortcut.toLowerCase(),
          );
          if (!snipExists) {
            snippets.push(incSnip);
            snippetsAdded += 1;
          } else {
            duplicatesSkipped += 1;
          }
        }

        mergedProfiles[existingIndex] = normalizeProfileSchema({
          ...currentProfile,
          categories,
          fields,
          snippets,
          updatedAt: new Date().toISOString(),
        });
      }

      nextStore = {
        ...snapshotStore,
        profiles: mergedProfiles,
        onboardingCompleted: true,
      };
    }

    await saveVaultStore(nextStore);
    if (payload.settings) {
      await saveSettings(payload.settings);
    }

    return {
      mode: options.mode,
      profilesAdded,
      categoriesAdded,
      fieldsAdded,
      fieldsUpdated,
      snippetsAdded,
      duplicatesSkipped,
    };
  } catch (err) {
    // Recovery from failed import: restore pre-import snapshots
    await saveVaultStore(snapshotStore);
    await saveSettings(snapshotSettings);
    throw err instanceof Error ? err : new Error('Import failed; previous vault data was preserved.');
  }
}
