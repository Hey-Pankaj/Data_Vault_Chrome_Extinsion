import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../constants';
import { applySlashSnippetReplacement, extractTrailingSlashToken } from '../content/slashPopover';
import { matchSlashSnippets } from '../snippets';
import {
  copyFieldToProfile,
  createProfile,
  createSnippet,
  deleteProfile,
  deleteSnippet,
  loadVaultData,
  loadVaultStore,
  resetMemoryStoresForTests,
  storageLocalGet,
  switchActiveProfile,
  updateField,
  updateSnippet,
} from '../storage';
import type { MultiProfileVaultStore } from '../types';

describe('Snippets, Slash Expansion, and Multi-Profile Isolation', () => {
  beforeEach(() => {
    resetMemoryStoresForTests();
    document.body.innerHTML = '';
  });

  it('creates, edits, searches, and expands /slash snippets cleanly', async () => {
    const store = await loadVaultStore();
    expect(store.profiles[0].snippets.some((s) => s.shortcut === '/intro')).toBe(true);

    await createSnippet({
      title: 'Cold Outreach',
      shortcut: 'outreach',
      content: 'Hello! Reaching out regarding the Frontend Engineer opening.',
      category: 'emails',
      tags: ['job', 'outreach'],
      isFavorite: true,
    });

    await expect(
      createSnippet({
        title: 'Duplicate',
        shortcut: '/outreach',
        content: 'dup',
        category: 'emails',
      }),
    ).rejects.toThrow(/already used/i);

    const updatedStore = await loadVaultStore();
    const activeSnips = updatedStore.profiles[0].snippets;
    const matched = matchSlashSnippets(activeSnips, '/out');
    expect(matched[0]?.shortcut).toBe('/outreach');

    const added = activeSnips.find((s) => s.shortcut === '/outreach')!;
    await updateSnippet(added.id, { content: 'Updated outreach copy.' });
    expect(
      (await loadVaultStore()).profiles[0].snippets.find((s) => s.id === added.id)?.content,
    ).toBe('Updated outreach copy.');

    // Simulate typing /outreach in a textarea and expanding it
    const ta = document.createElement('textarea');
    ta.value = 'Note: /outreach';
    ta.setSelectionRange(ta.value.length, ta.value.length);
    document.body.appendChild(ta);

    const token = extractTrailingSlashToken(ta);
    expect(token?.prefix).toBe('/outreach');
    const replaced = applySlashSnippetReplacement(
      ta,
      token!.startOffset,
      token!.endOffset,
      'Updated outreach copy.',
    );
    expect(replaced).toBe(true);
    expect(ta.value).toBe('Note: Updated outreach copy.');

    await deleteSnippet(added.id);
    expect(
      (await loadVaultStore()).profiles[0].snippets.find((s) => s.id === added.id),
    ).toBeUndefined();
  });

  it('keeps profiles strictly isolated and encrypts sensitive fields at rest without PIN', async () => {
    await updateField('field_primary_email', { value: 'personal@home.org' });
    await updateField('field_phone_number', { value: '+91 9999988888' });

    // Raw stored payload must NOT store sensitive phone value in plaintext
    const rawStored = await storageLocalGet<MultiProfileVaultStore>(STORAGE_KEYS.VAULT_STORE_V2);
    expect(JSON.stringify(rawStored)).not.toContain('9999988888');

    // Switch to College profile: Personal data must NOT leak across
    await switchActiveProfile('college');
    const collegeData = await loadVaultData();
    expect(collegeData.fields.find((f) => f.id === 'field_primary_email')?.value).toBe('');

    // Explicit user-approved copy from Personal to College
    await switchActiveProfile('personal');
    await copyFieldToProfile('field_primary_email', 'college');
    await switchActiveProfile('college');
    expect((await loadVaultData()).fields.find((f) => f.id === 'field_primary_email')?.value).toBe(
      'personal@home.org',
    );

    // Custom profile create & delete
    await createProfile({ name: 'Open Source', description: 'OSS work' });
    const afterCreate = await loadVaultStore();
    expect(afterCreate.activeProfileId).toBe('open_source');
    await deleteProfile('open_source');
    expect((await loadVaultStore()).profiles.some((p) => p.id === 'open_source')).toBe(false);
  });
});
