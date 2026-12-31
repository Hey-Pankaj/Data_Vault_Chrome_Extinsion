import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../constants';
import {
  VaultLockedError,
  changePinLock,
  createCustomCategory,
  createField,
  deleteCustomCategory,
  deleteField,
  disablePinLock,
  enablePinLock,
  getPinRecord,
  getVaultLockState,
  loadVaultData,
  lockVault,
  recordFieldUsage,
  resetMemoryStoresForTests,
  storageLocalGet,
  toggleFavoriteField,
  unlockVaultWithPin,
  updateField,
} from '../storage';

describe('vaultStorage & PIN security', () => {
  beforeEach(() => {
    resetMemoryStoresForTests();
  });

  it('initializes all predefined categories and fields', async () => {
    const data = await loadVaultData();
    const catIds = data.categories.map((c) => c.id);
    expect(catIds).toEqual(['personal', 'contact', 'address', 'education', 'professional', 'custom']);

    const labels = data.fields.map((f) => f.label);
    expect(labels).toContain('First Name');
    expect(labels).toContain('PIN Code');
    expect(labels).toContain('CGPA');
    expect(labels).toContain('Resume Link');
    expect(labels).toContain('Professional Summary');
    expect(labels).toContain('Primary Email');
  });

  it('supports CRUD operations and prevents duplicate fields and categories', async () => {
    await createCustomCategory({ name: 'Hackathons', description: 'Competitive events' });
    await expect(createCustomCategory({ name: 'hackathons' })).rejects.toThrow(/already exists/i);

    const dataAfterCat = await loadVaultData();
    const customCat = dataAfterCat.categories.find((c) => c.name === 'Hackathons');
    expect(customCat).toBeDefined();

    await createField({
      categoryId: customCat!.id,
      label: 'Devpost Handle',
      value: 'aarav_dev',
      aliases: ['devpost'],
    });

    await expect(
      createField({
        categoryId: customCat!.id,
        label: 'devpost-handle',
        value: 'other',
      }),
    ).rejects.toThrow(/already exists/i);

    const dataWithField = await loadVaultData();
    const added = dataWithField.fields.find((f) => f.label === 'Devpost Handle')!;
    expect(added.value).toBe('aarav_dev');

    const favData = await toggleFavoriteField(added.id);
    expect(favData.fields.find((f) => f.id === added.id)?.isFavorite).toBe(true);

    const usedData = await recordFieldUsage([added.id], 'copied', 'devpost.com');
    const usedField = usedData.fields.find((f) => f.id === added.id)!;
    expect(usedField.usageCount).toBe(1);
    expect(usedField.lastCopiedAt).not.toBeNull();
    expect(usedData.recentActivity[0]?.action).toBe('copied');

    // Deleting built-in clears value while preserving built-in slot; deleting custom removes it
    await updateField('field_first_name', { value: 'Aarav' });
    const afterClear = await deleteField('field_first_name');
    expect(afterClear.fields.find((f) => f.id === 'field_first_name')?.value).toBe('');

    const afterDeleteCustom = await deleteField(added.id);
    expect(afterDeleteCustom.fields.find((f) => f.id === added.id)).toBeUndefined();

    const afterDeleteCat = await deleteCustomCategory(customCat!.id);
    expect(afterDeleteCat.categories.find((c) => c.id === customCat!.id)).toBeUndefined();
  });

  it('hashes PIN with PBKDF2, encrypts vault at rest, enforces lock and cooldown', async () => {
    await updateField('field_first_name', { value: 'Priya' });

    await enablePinLock('258045');
    const pinRecord = await getPinRecord();
    expect(pinRecord).not.toBeNull();
    expect(pinRecord?.verifierHash).not.toContain('258045');
    expect(JSON.stringify(pinRecord)).not.toContain('258045');

    // Plaintext VAULT_DATA must be removed when PIN lock is enabled
    expect(await storageLocalGet(STORAGE_KEYS.VAULT_DATA)).toBeUndefined();
    const encBlob = await storageLocalGet<{ encrypted: boolean }>(STORAGE_KEYS.VAULT_ENCRYPTED);
    expect(encBlob?.encrypted).toBe(true);

    // Lock vault
    await lockVault();
    const lockState = await getVaultLockState();
    expect(lockState.isLocked).toBe(true);
    await expect(loadVaultData()).rejects.toBeInstanceOf(VaultLockedError);

    // Wrong PIN fails
    const badAttempt = await unlockVaultWithPin('000000');
    expect(badAttempt.success).toBe(false);
    expect(badAttempt.error).toMatch(/4 attempts left/i);

    // Correct PIN unlocks and decrypts data
    const goodAttempt = await unlockVaultWithPin('258045');
    expect(goodAttempt.success).toBe(true);
    const unlockedData = await loadVaultData();
    expect(unlockedData.fields.find((f) => f.id === 'field_first_name')?.value).toBe('Priya');

    // Change PIN and disable PIN cleanly
    await changePinLock('258045', '998877');
    await lockVault();
    expect((await unlockVaultWithPin('258045')).success).toBe(false);
    expect((await unlockVaultWithPin('998877')).success).toBe(true);

    await disablePinLock('998877');
    expect((await getVaultLockState()).isPinEnabled).toBe(false);
    expect((await loadVaultData()).fields.find((f) => f.id === 'field_first_name')?.value).toBe(
      'Priya',
    );
  });
});
