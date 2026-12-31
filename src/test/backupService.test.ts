import { beforeEach, describe, expect, it } from 'vitest';
import {
  exportVaultBackup,
  importVaultBackup,
  parseAndInspectBackup,
  previewDecryptedBackup,
} from '../services';
import {
  createField,
  loadVaultData,
  resetAllVaultData,
  resetMemoryStoresForTests,
  updateField,
} from '../storage';

describe('backupService (plain, encrypted JSON, Zod validation & rollback)', () => {
  beforeEach(() => {
    resetMemoryStoresForTests();
  });

  it('exports, previews, and imports plain JSON backups with duplicate protection', async () => {
    await updateField('field_first_name', { value: 'Neha' });
    await createField({ categoryId: 'custom', label: 'Codeforces Handle', value: 'neha_cf' });

    const plainBackup = await exportVaultBackup({ encrypted: false, includeSettings: true });
    expect(plainBackup.encrypted).toBe(false);
    const rawJson = JSON.stringify(plainBackup);

    const inspected = parseAndInspectBackup(rawJson);
    expect(inspected.info.encrypted).toBe(false);
    expect(inspected.info.profileCount).toBe(4);
    expect(inspected.info.fieldCount).toBe(2);

    // Reset vault and merge-import
    await resetAllVaultData();
    await updateField('field_first_name', { value: 'ExistingFirstName' });

    const summary = await importVaultBackup({ rawText: rawJson, mode: 'merge' });
    expect(summary.fieldsAdded).toBe(1);
    expect(summary.duplicatesSkipped).toBeGreaterThan(0);

    const restored = await loadVaultData();
    expect(restored.fields.find((f) => f.id === 'field_first_name')?.value).toBe('ExistingFirstName');
    expect(restored.fields.find((f) => f.label === 'Codeforces Handle')?.value).toBe('neha_cf');
  });

  it('rejects invalid JSON schema via Zod and preserves existing data on failed encrypted import', async () => {
    expect(() => parseAndInspectBackup('{"format":"unknown"}')).toThrow(/Invalid backup structure/i);

    await updateField('field_primary_email', { value: 'neha@secure.dev' });

    const encryptedBackup = await exportVaultBackup({
      encrypted: true,
      passphrase: 'strong-vault-passphrase',
    });
    expect(encryptedBackup.encrypted).toBe(true);
    const rawJson = JSON.stringify(encryptedBackup);
    expect(rawJson).not.toContain('neha@secure.dev');

    const preview = await previewDecryptedBackup(rawJson, 'strong-vault-passphrase');
    expect(preview.fieldCount).toBe(1);

    await resetAllVaultData();
    await updateField('field_first_name', { value: 'KeepSafeOnFailure' });

    await expect(
      importVaultBackup({ rawText: rawJson, mode: 'replace', passphrase: 'wrong-password' }),
    ).rejects.toThrow(/decryption failed/i);

    // Existing vault data remains intact after failed import
    expect((await loadVaultData()).fields.find((f) => f.id === 'field_first_name')?.value).toBe(
      'KeepSafeOnFailure',
    );

    const summary = await importVaultBackup({
      rawText: rawJson,
      mode: 'replace',
      passphrase: 'strong-vault-passphrase',
    });
    expect(summary.mode).toBe('replace');

    const restored = await loadVaultData();
    expect(restored.fields.find((f) => f.id === 'field_primary_email')?.value).toBe(
      'neha@secure.dev',
    );
  });
});
