import {
  MAX_PIN_ATTEMPTS_BEFORE_COOLDOWN,
  MAX_RECENT_ACTIVITY,
  PIN_COOLDOWN_MS,
  STORAGE_KEYS,
  VAULT_SCHEMA_VERSION,
} from '../constants';
import {
  createDefaultMultiProfileStore,
  createProfileInStore,
  deleteProfileInStore,
  getActiveProfile,
  normalizeProfileSchema,
  profileToVaultData,
  renameProfileInStore,
} from '../profiles';
import {
  createPinRecord,
  decryptJsonWithKey,
  decryptSensitiveFieldsInStore,
  deriveAesKeyFromSecret,
  encryptJsonWithKey,
  encryptSensitiveFieldsInStore,
  exportAesKeyToJwk,
  generateRandomAesKeyJwk,
  importAesKeyFromJwk,
  verifyPinAgainstRecord,
} from '../security';
import { validateSnippetInput } from '../snippets';
import type {
  ActivityAction,
  CategoryId,
  CreateCategoryInput,
  CreateFieldInput,
  CreateProfileInput,
  CreateSnippetInput,
  EncryptedVaultEnvelope,
  MultiProfileVaultStore,
  PinRecord,
  ProfileId,
  RecentActivityItem,
  UpdateFieldInput,
  UpdateSnippetInput,
  VaultCategory,
  VaultData,
  VaultField,
  VaultLockState,
  VaultProfile,
  VaultSettings,
  VaultSnippet,
} from '../types';
import {
  findDuplicateField,
  normalizeText,
  slugifyKey,
  validateFieldValue,
  validatePinFormat,
} from '../utils';
import {
  storageLocalGet,
  storageLocalRemove,
  storageLocalSet,
  storageSessionGet,
  storageSessionRemove,
  storageSessionSet,
} from './chromeAdapter';
import { createDefaultSettings } from './defaultData';

export class VaultLockedError extends Error {
  constructor(message = 'Vault is locked. Unlock with your PIN to access stored data.') {
    super(message);
    this.name = 'VaultLockedError';
  }
}

export interface UnlockAttemptResult {
  success: boolean;
  error?: string;
  lockState: VaultLockState;
}

function isMultiProfileStore(raw: unknown): raw is MultiProfileVaultStore {
  return Boolean(
    raw &&
      typeof raw === 'object' &&
      Array.isArray((raw as MultiProfileVaultStore).profiles),
  );
}

function migrateLegacyV1ToStore(raw: VaultData | MultiProfileVaultStore): MultiProfileVaultStore {
  if (isMultiProfileStore(raw)) {
    const normalizedProfiles = raw.profiles.map(normalizeProfileSchema);
    const activeExists = normalizedProfiles.some((p) => p.id === raw.activeProfileId);
    return {
      schemaVersion: VAULT_SCHEMA_VERSION,
      activeProfileId: activeExists ? raw.activeProfileId : normalizedProfiles[0].id,
      profiles: normalizedProfiles,
      onboardingCompleted: Boolean(raw.onboardingCompleted),
    };
  }

  const base = createDefaultMultiProfileStore();
  const now = new Date().toISOString();
  base.onboardingCompleted = Boolean(raw.onboardingCompleted);
  base.profiles = base.profiles.map((profile) => {
    if (profile.id !== 'personal') return profile;
    return normalizeProfileSchema({
      ...profile,
      categories: raw.categories,
      fields: raw.fields,
      recentActivity: raw.recentActivity ?? [],
      updatedAt: now,
    });
  });
  return base;
}

let localFallbackChain: Promise<unknown> = Promise.resolve();

async function withStorageLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function') {
    return navigator.locks.request('vaultx_storage_lock', fn);
  }
  const run = localFallbackChain.then(fn, fn);
  localFallbackChain = run.catch(() => {});
  return run;
}

async function getOrCreateLocalSensitiveKey(): Promise<CryptoKey> {
  let jwk = await storageLocalGet<JsonWebKey>(STORAGE_KEYS.LOCAL_SENSITIVE_KEY);
  if (!jwk) {
    jwk = await generateRandomAesKeyJwk();
    await storageLocalSet({ [STORAGE_KEYS.LOCAL_SENSITIVE_KEY]: jwk });
  }
  return importAesKeyFromJwk(jwk);
}

async function getSessionAesKey(): Promise<CryptoKey | null> {
  const jwk = await storageSessionGet<JsonWebKey>(STORAGE_KEYS.SESSION_ENCRYPTION_KEY);
  const unlocked = await storageSessionGet<boolean>(STORAGE_KEYS.SESSION_UNLOCKED);
  if (!jwk || !unlocked) return null;
  try {
    return await importAesKeyFromJwk(jwk);
  } catch {
    return null;
  }
}

export async function getPinRecord(): Promise<PinRecord | null> {
  const record = await storageLocalGet<PinRecord>(STORAGE_KEYS.PIN_RECORD);
  return record ?? null;
}

export async function getVaultLockState(): Promise<VaultLockState> {
  const record = await getPinRecord();
  if (!record || !record.enabled) {
    return {
      isPinEnabled: false,
      isLocked: false,
      failedAttempts: 0,
      lockoutUntil: null,
    };
  }

  const sessionKey = await getSessionAesKey();
  return {
    isPinEnabled: true,
    isLocked: sessionKey === null,
    failedAttempts: record.failedAttempts,
    lockoutUntil: record.lockoutUntil,
  };
}

async function _ensureVaultInitialized(): Promise<void> {
  const [storeV2, legacyV1, encrypted, pinRecord, settings] = await Promise.all([
    storageLocalGet<MultiProfileVaultStore>(STORAGE_KEYS.VAULT_STORE_V2),
    storageLocalGet<VaultData>(STORAGE_KEYS.VAULT_DATA),
    storageLocalGet<EncryptedVaultEnvelope>(STORAGE_KEYS.VAULT_ENCRYPTED),
    storageLocalGet<PinRecord>(STORAGE_KEYS.PIN_RECORD),
    storageLocalGet<VaultSettings>(STORAGE_KEYS.SETTINGS),
  ]);

  const updates: Record<string, unknown> = {};
  if (!storeV2 && !encrypted && !pinRecord?.enabled) {
    const initialStore = legacyV1
      ? migrateLegacyV1ToStore(legacyV1)
      : createDefaultMultiProfileStore();
    const localKey = await getOrCreateLocalSensitiveKey();
    updates[STORAGE_KEYS.VAULT_STORE_V2] = await encryptSensitiveFieldsInStore(
      initialStore,
      localKey,
    );
  }
  if (!settings) {
    updates[STORAGE_KEYS.SETTINGS] = createDefaultSettings();
  }
  if (Object.keys(updates).length > 0) {
    await storageLocalSet(updates);
  }
  if (legacyV1 && !pinRecord?.enabled) {
    await storageLocalRemove(STORAGE_KEYS.VAULT_DATA);
  }
}

export async function ensureVaultInitialized(): Promise<void> {
  return withStorageLock(() => _ensureVaultInitialized());
}

async function _loadVaultStore(): Promise<MultiProfileVaultStore> {
  await _ensureVaultInitialized();
  const pinRecord = await getPinRecord();

  if (pinRecord?.enabled) {
    const key = await getSessionAesKey();
    if (!key) {
      throw new VaultLockedError();
    }
    const encrypted = await storageLocalGet<EncryptedVaultEnvelope>(STORAGE_KEYS.VAULT_ENCRYPTED);
    if (encrypted?.encrypted) {
      const decrypted = await decryptJsonWithKey<VaultData | MultiProfileVaultStore>(
        encrypted.iv,
        encrypted.ciphertext,
        key,
      );
      return migrateLegacyV1ToStore(decrypted);
    }

    const store = await storageLocalGet<MultiProfileVaultStore>(STORAGE_KEYS.VAULT_STORE_V2);
    const localKey = await getOrCreateLocalSensitiveKey();
    const decryptedStore = store
      ? await decryptSensitiveFieldsInStore(migrateLegacyV1ToStore(store), localKey)
      : createDefaultMultiProfileStore();
    await _saveVaultStore(decryptedStore);
    return decryptedStore;
  }

  const localKey = await getOrCreateLocalSensitiveKey();
  const rawStore = await storageLocalGet<MultiProfileVaultStore>(STORAGE_KEYS.VAULT_STORE_V2);
  if (rawStore) {
    const migrated = migrateLegacyV1ToStore(rawStore);
    return decryptSensitiveFieldsInStore(migrated, localKey);
  }

  const legacy = await storageLocalGet<VaultData>(STORAGE_KEYS.VAULT_DATA);
  const migrated = legacy ? migrateLegacyV1ToStore(legacy) : createDefaultMultiProfileStore();
  await _saveVaultStore(migrated);
  return migrated;
}

export async function loadVaultStore(): Promise<MultiProfileVaultStore> {
  return withStorageLock(() => _loadVaultStore());
}

async function _saveVaultStore(store: MultiProfileVaultStore): Promise<void> {
  const normalized = migrateLegacyV1ToStore(store);
  const pinRecord = await getPinRecord();

  if (pinRecord?.enabled) {
    const key = await getSessionAesKey();
    if (!key) {
      throw new VaultLockedError();
    }
    const { iv, ciphertext } = await encryptJsonWithKey(normalized, key);
    const envelope: EncryptedVaultEnvelope = {
      encrypted: true,
      version: 2,
      cipher: 'AES-GCM',
      iv,
      ciphertext,
      updatedAt: new Date().toISOString(),
    };
    await storageLocalSet({ [STORAGE_KEYS.VAULT_ENCRYPTED]: envelope });
    await storageLocalRemove([STORAGE_KEYS.VAULT_STORE_V2, STORAGE_KEYS.VAULT_DATA]);
    return;
  }

  const localKey = await getOrCreateLocalSensitiveKey();
  const encryptedStore = await encryptSensitiveFieldsInStore(normalized, localKey);
  await storageLocalSet({ [STORAGE_KEYS.VAULT_STORE_V2]: encryptedStore });
  await storageLocalRemove([STORAGE_KEYS.VAULT_ENCRYPTED, STORAGE_KEYS.VAULT_DATA]);
}

export async function saveVaultStore(store: MultiProfileVaultStore): Promise<void> {
  return withStorageLock(() => _saveVaultStore(store));
}

// Compatibility adapter returning active profile as VaultData
export async function loadVaultData(): Promise<VaultData> {
  const store = await loadVaultStore();
  const active = getActiveProfile(store);
  return profileToVaultData(active, store.onboardingCompleted);
}

export async function saveVaultData(data: VaultData): Promise<void> {
  const store = await loadVaultStore();
  const active = getActiveProfile(store);
  const updatedStore: MultiProfileVaultStore = {
    ...store,
    onboardingCompleted: data.onboardingCompleted,
    profiles: store.profiles.map((p) =>
      p.id === active.id
        ? {
            ...p,
            categories: data.categories,
            fields: data.fields,
            recentActivity: data.recentActivity,
            updatedAt: new Date().toISOString(),
          }
        : p,
    ),
  };
  await saveVaultStore(updatedStore);
}

export async function loadSettings(): Promise<VaultSettings> {
  const stored = await storageLocalGet<VaultSettings>(STORAGE_KEYS.SETTINGS);
  return { ...createDefaultSettings(), ...stored };
}

export async function saveSettings(partial: Partial<VaultSettings>): Promise<VaultSettings> {
  const current = await loadSettings();
  const next: VaultSettings = { ...current, ...partial };
  await storageLocalSet({ [STORAGE_KEYS.SETTINGS]: next });
  return next;
}

export async function enablePinLock(pin: string): Promise<VaultLockState> {
  const formatError = validatePinFormat(pin);
  if (formatError) throw new Error(formatError);

  const currentStore = await loadVaultStore();
  const record = await createPinRecord(pin.trim());
  const aesKey = await deriveAesKeyFromSecret(
    pin.trim(),
    record.encryptionSalt,
    record.iterations,
    true,
  );
  const jwk = await exportAesKeyToJwk(aesKey);
  const { iv, ciphertext } = await encryptJsonWithKey(currentStore, aesKey);

  const envelope: EncryptedVaultEnvelope = {
    encrypted: true,
    version: 2,
    cipher: 'AES-GCM',
    iv,
    ciphertext,
    updatedAt: new Date().toISOString(),
  };

  await storageSessionSet({
    [STORAGE_KEYS.SESSION_ENCRYPTION_KEY]: jwk,
    [STORAGE_KEYS.SESSION_UNLOCKED]: true,
  });

  await storageLocalSet({
    [STORAGE_KEYS.PIN_RECORD]: record,
    [STORAGE_KEYS.VAULT_ENCRYPTED]: envelope,
  });
  await storageLocalRemove([STORAGE_KEYS.VAULT_STORE_V2, STORAGE_KEYS.VAULT_DATA]);

  return getVaultLockState();
}

export async function unlockVaultWithPin(pin: string): Promise<UnlockAttemptResult> {
  const record = await getPinRecord();
  if (!record || !record.enabled) {
    return { success: true, lockState: await getVaultLockState() };
  }

  const now = Date.now();
  if (record.lockoutUntil && now < record.lockoutUntil) {
    const waitSec = Math.ceil((record.lockoutUntil - now) / 1000);
    return {
      success: false,
      error: `Too many failed attempts. Try again in ${waitSec}s.`,
      lockState: await getVaultLockState(),
    };
  }

  const valid = await verifyPinAgainstRecord(pin.trim(), record);
  if (!valid) {
    const nextFailed = record.failedAttempts + 1;
    const shouldCooldown = nextFailed >= MAX_PIN_ATTEMPTS_BEFORE_COOLDOWN;
    const nextRecord: PinRecord = {
      ...record,
      failedAttempts: shouldCooldown ? 0 : nextFailed,
      lockoutUntil: shouldCooldown ? now + PIN_COOLDOWN_MS : null,
      updatedAt: new Date().toISOString(),
    };
    await storageLocalSet({ [STORAGE_KEYS.PIN_RECORD]: nextRecord });

    const remaining = MAX_PIN_ATTEMPTS_BEFORE_COOLDOWN - nextFailed;
    return {
      success: false,
      error: shouldCooldown
        ? `Incorrect PIN. Vault locked for ${PIN_COOLDOWN_MS / 1000}s.`
        : `Incorrect PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} left before cooldown.`,
      lockState: await getVaultLockState(),
    };
  }

  const aesKey = await deriveAesKeyFromSecret(
    pin.trim(),
    record.encryptionSalt,
    record.iterations,
    true,
  );
  const jwk = await exportAesKeyToJwk(aesKey);

  const encrypted = await storageLocalGet<EncryptedVaultEnvelope>(STORAGE_KEYS.VAULT_ENCRYPTED);
  if (encrypted?.encrypted) {
    await decryptJsonWithKey<VaultData | MultiProfileVaultStore>(
      encrypted.iv,
      encrypted.ciphertext,
      aesKey,
    );
  }

  const cleanRecord: PinRecord = {
    ...record,
    failedAttempts: 0,
    lockoutUntil: null,
    updatedAt: new Date().toISOString(),
  };
  await storageLocalSet({ [STORAGE_KEYS.PIN_RECORD]: cleanRecord });
  await storageSessionSet({
    [STORAGE_KEYS.SESSION_ENCRYPTION_KEY]: jwk,
    [STORAGE_KEYS.SESSION_UNLOCKED]: true,
  });

  return {
    success: true,
    lockState: await getVaultLockState(),
  };
}

export async function lockVault(): Promise<VaultLockState> {
  await storageSessionRemove([STORAGE_KEYS.SESSION_ENCRYPTION_KEY, STORAGE_KEYS.SESSION_UNLOCKED]);
  return getVaultLockState();
}

export async function changePinLock(currentPin: string, newPin: string): Promise<void> {
  const formatError = validatePinFormat(newPin);
  if (formatError) throw new Error(formatError);

  const record = await getPinRecord();
  if (!record?.enabled) {
    await enablePinLock(newPin);
    return;
  }

  const unlockRes = await unlockVaultWithPin(currentPin);
  if (!unlockRes.success) {
    throw new Error(unlockRes.error ?? 'Current PIN is incorrect.');
  }

  const store = await loadVaultStore();
  const nextRecord = await createPinRecord(newPin.trim());
  const nextAesKey = await deriveAesKeyFromSecret(
    newPin.trim(),
    nextRecord.encryptionSalt,
    nextRecord.iterations,
    true,
  );
  const jwk = await exportAesKeyToJwk(nextAesKey);
  const { iv, ciphertext } = await encryptJsonWithKey(store, nextAesKey);

  await storageSessionSet({
    [STORAGE_KEYS.SESSION_ENCRYPTION_KEY]: jwk,
    [STORAGE_KEYS.SESSION_UNLOCKED]: true,
  });
  await storageLocalSet({
    [STORAGE_KEYS.PIN_RECORD]: nextRecord,
    [STORAGE_KEYS.VAULT_ENCRYPTED]: {
      encrypted: true,
      version: 2,
      cipher: 'AES-GCM',
      iv,
      ciphertext,
      updatedAt: new Date().toISOString(),
    } satisfies EncryptedVaultEnvelope,
  });
}

export async function disablePinLock(currentPin: string): Promise<VaultLockState> {
  const record = await getPinRecord();
  if (!record?.enabled) return getVaultLockState();

  const unlockRes = await unlockVaultWithPin(currentPin);
  if (!unlockRes.success) {
    throw new Error(unlockRes.error ?? 'Current PIN is incorrect.');
  }

  const store = await loadVaultStore();
  await storageLocalRemove([STORAGE_KEYS.PIN_RECORD, STORAGE_KEYS.VAULT_ENCRYPTED]);
  await storageSessionRemove([STORAGE_KEYS.SESSION_ENCRYPTION_KEY, STORAGE_KEYS.SESSION_UNLOCKED]);
  await saveVaultStore(store);

  return getVaultLockState();
}

// Helper to mutate active profile atomically
async function mutateActiveProfile(
  mutator: (profile: VaultProfile, store: MultiProfileVaultStore) => VaultProfile,
): Promise<MultiProfileVaultStore> {
  const store = await loadVaultStore();
  const active = getActiveProfile(store);
  const nextProfile = mutator(active, store);
  const nextStore: MultiProfileVaultStore = {
    ...store,
    profiles: store.profiles.map((p) => (p.id === active.id ? nextProfile : p)),
  };
  await saveVaultStore(nextStore);
  return nextStore;
}

// Profile operations
export async function switchActiveProfile(profileId: ProfileId): Promise<MultiProfileVaultStore> {
  const store = await loadVaultStore();
  if (!store.profiles.some((p) => p.id === profileId)) {
    throw new Error('Selected profile does not exist.');
  }
  const next: MultiProfileVaultStore = { ...store, activeProfileId: profileId };
  await saveVaultStore(next);
  return next;
}

export async function createProfile(input: CreateProfileInput): Promise<MultiProfileVaultStore> {
  const store = await loadVaultStore();
  const next = createProfileInStore(store, input);
  await saveVaultStore(next);
  return next;
}

export async function renameProfile(
  profileId: ProfileId,
  patch: Partial<CreateProfileInput>,
): Promise<MultiProfileVaultStore> {
  const store = await loadVaultStore();
  const next = renameProfileInStore(store, profileId, patch);
  await saveVaultStore(next);
  return next;
}

export async function deleteProfile(profileId: ProfileId): Promise<MultiProfileVaultStore> {
  const store = await loadVaultStore();
  const next = deleteProfileInStore(store, profileId);
  await saveVaultStore(next);
  return next;
}

export async function copyFieldToProfile(
  fieldId: string,
  targetProfileId: ProfileId,
): Promise<MultiProfileVaultStore> {
  const store = await loadVaultStore();
  const source = getActiveProfile(store);
  const target = store.profiles.find((p) => p.id === targetProfileId);
  if (!target) throw new Error('Destination profile not found.');
  if (target.id === source.id) throw new Error('Source and destination profiles are identical.');

  const sourceField = source.fields.find((f) => f.id === fieldId);
  if (!sourceField) throw new Error('Field not found in active profile.');

  const now = new Date().toISOString();
  const existingIdx = target.fields.findIndex(
    (f) =>
      f.categoryId === sourceField.categoryId &&
      (f.key === sourceField.key || normalizeText(f.label) === normalizeText(sourceField.label)),
  );

  const nextFields = [...target.fields];
  if (existingIdx >= 0) {
    nextFields[existingIdx] = {
      ...nextFields[existingIdx],
      value: sourceField.value,
      tags: Array.from(new Set([...nextFields[existingIdx].tags, ...sourceField.tags])),
      updatedAt: now,
    };
  } else {
    nextFields.push({
      ...sourceField,
      id: `field_${crypto.randomUUID()}`,
      usageCount: 0,
      lastUsedAt: null,
      lastCopiedAt: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  const nextStore: MultiProfileVaultStore = {
    ...store,
    profiles: store.profiles.map((p) =>
      p.id === targetProfileId ? { ...p, fields: nextFields, updatedAt: now } : p,
    ),
  };
  await saveVaultStore(nextStore);
  return nextStore;
}

// Field CRUD (scoped strictly to active profile)
export async function createField(input: CreateFieldInput): Promise<VaultData> {
  const label = input.label.trim();
  if (!label) throw new Error('Field name is required.');

  const nextStore = await mutateActiveProfile((profile) => {
    const duplicate = findDuplicateField(profile.fields, input.categoryId, label);
    if (duplicate) {
      throw new Error(`A field named "${duplicate.label}" already exists in this category.`);
    }

    const inputType = input.inputType ?? 'text';
    const valError = validateFieldValue(inputType, input.value);
    if (valError) throw new Error(valError);

    const now = new Date().toISOString();
    const key = slugifyKey(label) || `custom_${Date.now()}`;
    const aliasSet = new Set([
      label.toLowerCase(),
      normalizeText(label),
      ...(input.aliases ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean),
    ]);
    const tags = Array.from(
      new Set((input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean)),
    );

    const newField: VaultField = {
      id: `field_${crypto.randomUUID()}`,
      categoryId: input.categoryId,
      key,
      label,
      value: input.value.trim(),
      placeholder: input.placeholder?.trim() || `Enter ${label}`,
      inputType,
      options: input.options,
      aliases: Array.from(aliasSet),
      tags,
      isBuiltIn: false,
      isFavorite: Boolean(input.isFavorite),
      isSensitive: Boolean(input.isSensitive),
      usageCount: 0,
      lastUsedAt: null,
      lastCopiedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    return {
      ...profile,
      fields: [...profile.fields, newField],
      updatedAt: now,
    };
  });

  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

export async function updateField(fieldId: string, patch: UpdateFieldInput): Promise<VaultData> {
  const nextStore = await mutateActiveProfile((profile) => {
    const target = profile.fields.find((f) => f.id === fieldId);
    if (!target) throw new Error('Field not found.');

    const nextCategoryId = patch.categoryId ?? target.categoryId;
    const nextLabel = patch.label !== undefined ? patch.label.trim() : target.label;
    if (!nextLabel) throw new Error('Field label cannot be empty.');

    if (patch.label !== undefined || patch.categoryId !== undefined) {
      const duplicate = findDuplicateField(profile.fields, nextCategoryId, nextLabel, fieldId);
      if (duplicate) {
        throw new Error(`A field named "${duplicate.label}" already exists in this category.`);
      }
    }

    const nextInputType = patch.inputType ?? target.inputType;
    const nextValue = patch.value !== undefined ? patch.value.trim() : target.value;
    const valError = validateFieldValue(nextInputType, nextValue);
    if (valError) throw new Error(valError);

    const nextTags =
      patch.tags !== undefined
        ? Array.from(new Set(patch.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)))
        : target.tags;

    const now = new Date().toISOString();
    const updatedField: VaultField = {
      ...target,
      ...patch,
      label: nextLabel,
      categoryId: nextCategoryId,
      inputType: nextInputType,
      value: nextValue,
      tags: nextTags,
      key: target.isBuiltIn ? target.key : slugifyKey(nextLabel) || target.key,
      updatedAt: now,
    };

    const recentActivity =
      patch.value !== undefined && nextValue !== target.value && nextValue !== ''
        ? prependActivity(profile.recentActivity, {
            fieldId: updatedField.id,
            fieldLabel: updatedField.label,
            categoryId: updatedField.categoryId,
            itemKind: 'field',
            action: 'updated',
          })
        : profile.recentActivity;

    return {
      ...profile,
      fields: profile.fields.map((f) => (f.id === fieldId ? updatedField : f)),
      recentActivity,
      updatedAt: now,
    };
  });

  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

export async function deleteField(fieldId: string): Promise<VaultData> {
  const nextStore = await mutateActiveProfile((profile) => {
    const target = profile.fields.find((f) => f.id === fieldId);
    if (!target) return profile;

    const nextFields = target.isBuiltIn
      ? profile.fields.map((f) =>
          f.id === fieldId
            ? { ...f, value: '', isFavorite: false, updatedAt: new Date().toISOString() }
            : f,
        )
      : profile.fields.filter((f) => f.id !== fieldId);

    return {
      ...profile,
      fields: nextFields,
      recentActivity: target.isBuiltIn
        ? profile.recentActivity
        : profile.recentActivity.filter((item) => item.fieldId !== fieldId),
      updatedAt: new Date().toISOString(),
    };
  });

  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

export async function toggleFavoriteField(fieldId: string): Promise<VaultData> {
  const nextStore = await mutateActiveProfile((profile) => ({
    ...profile,
    fields: profile.fields.map((f) =>
      f.id === fieldId ? { ...f, isFavorite: !f.isFavorite, updatedAt: new Date().toISOString() } : f,
    ),
  }));
  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

// Custom category CRUD (active profile)
export async function createCustomCategory(input: CreateCategoryInput): Promise<VaultData> {
  const name = input.name.trim();
  if (!name) throw new Error('Category name is required.');

  const nextStore = await mutateActiveProfile((profile) => {
    const exists = profile.categories.some(
      (c) => normalizeText(c.name) === normalizeText(name),
    );
    if (exists) {
      throw new Error(`Category "${name}" already exists.`);
    }

    const now = new Date().toISOString();
    const slug = slugifyKey(name) || `cat_${Date.now()}`;
    const id = profile.categories.some((c) => c.id === slug) ? `${slug}_${Date.now()}` : slug;

    const newCat: VaultCategory = {
      id,
      name,
      description: input.description?.trim() || 'Custom user-created category.',
      icon: input.icon ?? 'FolderKanban',
      accentColor: input.accentColor ?? 'purple',
      isBuiltIn: false,
      order: profile.categories.length + 1,
      createdAt: now,
      updatedAt: now,
    };

    return {
      ...profile,
      categories: [...profile.categories, newCat],
      updatedAt: now,
    };
  });

  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

export async function updateCustomCategory(
  categoryId: CategoryId,
  patch: Partial<CreateCategoryInput>,
): Promise<VaultData> {
  const nextStore = await mutateActiveProfile((profile) => {
    const target = profile.categories.find((c) => c.id === categoryId);
    if (!target) throw new Error('Category not found.');
    if (target.isBuiltIn) throw new Error('Built-in categories cannot be renamed or deleted.');

    const nextName = patch.name !== undefined ? patch.name.trim() : target.name;
    if (!nextName) throw new Error('Category name cannot be empty.');
    const dup = profile.categories.some(
      (c) => c.id !== categoryId && normalizeText(c.name) === normalizeText(nextName),
    );
    if (dup) throw new Error(`Category "${nextName}" already exists.`);

    return {
      ...profile,
      categories: profile.categories.map((c) =>
        c.id === categoryId
          ? {
              ...c,
              name: nextName,
              description: patch.description !== undefined ? patch.description.trim() : c.description,
              icon: patch.icon ?? c.icon,
              accentColor: patch.accentColor ?? c.accentColor,
              updatedAt: new Date().toISOString(),
            }
          : c,
      ),
    };
  });

  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

export async function deleteCustomCategory(categoryId: CategoryId): Promise<VaultData> {
  const nextStore = await mutateActiveProfile((profile) => {
    const target = profile.categories.find((c) => c.id === categoryId);
    if (!target) return profile;
    if (target.isBuiltIn) throw new Error('Built-in categories cannot be deleted.');

    return {
      ...profile,
      categories: profile.categories.filter((c) => c.id !== categoryId),
      fields: profile.fields.filter((f) => f.categoryId !== categoryId),
      recentActivity: profile.recentActivity.filter((a) => a.categoryId !== categoryId),
    };
  });

  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

// Snippet CRUD (scoped to active profile)
export async function createSnippet(input: CreateSnippetInput): Promise<MultiProfileVaultStore> {
  return mutateActiveProfile((profile) => {
    const check = validateSnippetInput(
      input.title,
      input.shortcut,
      input.content,
      profile.snippets,
    );
    if (check.error) throw new Error(check.error);

    const now = new Date().toISOString();
    const newSnippet: VaultSnippet = {
      id: `snip_${crypto.randomUUID()}`,
      title: input.title.trim(),
      shortcut: check.shortcut,
      content: input.content.trim(),
      category: input.category,
      tags: Array.from(
        new Set((input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean)),
      ),
      isFavorite: Boolean(input.isFavorite),
      isBuiltIn: false,
      usageCount: 0,
      lastUsedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    return {
      ...profile,
      snippets: [newSnippet, ...profile.snippets],
      updatedAt: now,
    };
  });
}

export async function updateSnippet(
  snippetId: string,
  patch: UpdateSnippetInput,
): Promise<MultiProfileVaultStore> {
  return mutateActiveProfile((profile) => {
    const target = profile.snippets.find((s) => s.id === snippetId);
    if (!target) throw new Error('Snippet not found.');

    const nextTitle = patch.title !== undefined ? patch.title : target.title;
    const nextShortcut = patch.shortcut !== undefined ? patch.shortcut : target.shortcut;
    const nextContent = patch.content !== undefined ? patch.content : target.content;

    const check = validateSnippetInput(
      nextTitle,
      nextShortcut,
      nextContent,
      profile.snippets,
      snippetId,
    );
    if (check.error) throw new Error(check.error);

    const nextTags =
      patch.tags !== undefined
        ? Array.from(new Set(patch.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)))
        : target.tags;

    const now = new Date().toISOString();
    return {
      ...profile,
      snippets: profile.snippets.map((s) =>
        s.id === snippetId
          ? {
              ...s,
              title: nextTitle.trim(),
              shortcut: check.shortcut,
              content: nextContent.trim(),
              category: patch.category ?? s.category,
              tags: nextTags,
              isFavorite: patch.isFavorite ?? s.isFavorite,
              updatedAt: now,
            }
          : s,
      ),
      updatedAt: now,
    };
  });
}

export async function deleteSnippet(snippetId: string): Promise<MultiProfileVaultStore> {
  return mutateActiveProfile((profile) => ({
    ...profile,
    snippets: profile.snippets.filter((s) => s.id !== snippetId),
    recentActivity: profile.recentActivity.filter((a) => a.fieldId !== snippetId),
    updatedAt: new Date().toISOString(),
  }));
}

export async function toggleFavoriteSnippet(snippetId: string): Promise<MultiProfileVaultStore> {
  return mutateActiveProfile((profile) => ({
    ...profile,
    snippets: profile.snippets.map((s) =>
      s.id === snippetId ? { ...s, isFavorite: !s.isFavorite, updatedAt: new Date().toISOString() } : s,
    ),
  }));
}

export async function recordFieldUsage(
  fieldIds: string[],
  action: ActivityAction,
  domain?: string,
): Promise<VaultData> {
  if (fieldIds.length === 0) return loadVaultData();

  const nextStore = await mutateActiveProfile((profile) => {
    const now = new Date().toISOString();
    const idSet = new Set(fieldIds);
    let activity = [...profile.recentActivity];

    const updatedFields = profile.fields.map((f) => {
      if (!idSet.has(f.id)) return f;
      activity = prependActivity(activity, {
        fieldId: f.id,
        fieldLabel: f.label,
        categoryId: f.categoryId,
        itemKind: 'field',
        action,
        domain,
      });
      return {
        ...f,
        usageCount: f.usageCount + 1,
        lastUsedAt: now,
        lastCopiedAt: action === 'copied' ? now : f.lastCopiedAt,
      };
    });

    return {
      ...profile,
      fields: updatedFields,
      recentActivity: activity,
    };
  });

  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

export async function recordSnippetUsage(
  snippetId: string,
  action: ActivityAction,
  domain?: string,
): Promise<MultiProfileVaultStore> {
  return mutateActiveProfile((profile) => {
    const target = profile.snippets.find((s) => s.id === snippetId);
    if (!target) return profile;

    const now = new Date().toISOString();
    const activity = prependActivity(profile.recentActivity, {
      fieldId: target.id,
      fieldLabel: `${target.title} (${target.shortcut})`,
      categoryId: target.category,
      itemKind: 'snippet',
      action,
      domain,
    });

    return {
      ...profile,
      snippets: profile.snippets.map((s) =>
        s.id === snippetId ? { ...s, usageCount: s.usageCount + 1, lastUsedAt: now } : s,
      ),
      recentActivity: activity,
    };
  });
}

export async function clearRecentActivity(): Promise<VaultData> {
  const nextStore = await mutateActiveProfile((profile) => ({
    ...profile,
    recentActivity: [],
  }));
  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

export async function markOnboardingCompleted(completed = true): Promise<VaultData> {
  const store = await loadVaultStore();
  const nextStore: MultiProfileVaultStore = { ...store, onboardingCompleted: completed };
  await saveVaultStore(nextStore);
  return profileToVaultData(getActiveProfile(nextStore), nextStore.onboardingCompleted);
}

export async function resetAllVaultData(): Promise<VaultData> {
  const freshStore = createDefaultMultiProfileStore();
  await storageLocalRemove([
    STORAGE_KEYS.PIN_RECORD,
    STORAGE_KEYS.VAULT_ENCRYPTED,
    STORAGE_KEYS.VAULT_DATA,
    STORAGE_KEYS.LOCAL_SENSITIVE_KEY,
  ]);
  await storageSessionRemove([STORAGE_KEYS.SESSION_ENCRYPTION_KEY, STORAGE_KEYS.SESSION_UNLOCKED]);
  const localKey = await getOrCreateLocalSensitiveKey();
  const encryptedFresh = await encryptSensitiveFieldsInStore(freshStore, localKey);
  await storageLocalSet({
    [STORAGE_KEYS.VAULT_STORE_V2]: encryptedFresh,
    [STORAGE_KEYS.SETTINGS]: createDefaultSettings(),
  });
  return profileToVaultData(getActiveProfile(freshStore), freshStore.onboardingCompleted);
}

function prependActivity(
  list: RecentActivityItem[],
  entry: Omit<RecentActivityItem, 'id' | 'timestamp'>,
): RecentActivityItem[] {
  const item: RecentActivityItem = {
    ...entry,
    id: `act_${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
  };
  return [item, ...list].slice(0, MAX_RECENT_ACTIVITY);
}
