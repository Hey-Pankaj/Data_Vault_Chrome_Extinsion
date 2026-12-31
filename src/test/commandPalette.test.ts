import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PALETTE_HOST_ID,
  openFloatingCommandPalette,
  searchCommandPalette,
  splitHighlightSegments,
} from '../command-palette';
import { createBlankProfile } from '../profiles';

describe('Universal Command Palette', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.getElementById(PALETTE_HOST_ID)?.remove();
  });

  it('searches across both populated fields and snippets and highlights matching terms', () => {
    const profile = createBlankProfile(
      { id: 'job_applications', name: 'Job Applications', description: '', icon: 'Briefcase' },
      true,
    );
    profile.fields = profile.fields.map((f) =>
      f.key === 'github'
        ? { ...f, value: 'https://github.com/vaultx-dev', isFavorite: true, tags: ['opensource'] }
        : f,
    );

    const results = searchCommandPalette(profile, 'github');
    expect(results.some((r) => r.kind === 'field' && r.title === 'GitHub')).toBe(true);
    expect(results.some((r) => r.kind === 'snippet' && r.shortcut === '/github')).toBe(true);

    const tagHit = searchCommandPalette(profile, 'opensource');
    expect(tagHit[0]?.title).toBe('GitHub');

    const segments = splitHighlightSegments('GitHub Profile Pitch', 'github');
    expect(segments.some((s) => s.highlight && s.text.toLowerCase() === 'github')).toBe(true);
  });

  it('supports keyboard navigation, Enter to copy, and Escape to close in floating palette', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    const profile = createBlankProfile(
      { id: 'personal', name: 'Personal', description: '', icon: 'User' },
      true,
    );
    profile.fields = profile.fields.map((f) =>
      f.key === 'primary_email' ? { ...f, value: 'user@vaultx.app', isFavorite: true } : f,
    );

    const items = searchCommandPalette(profile, '');
    const copyCb = vi.fn().mockResolvedValue(undefined);

    openFloatingCommandPalette({
      isLocked: false,
      activeProfileName: 'Personal',
      initialItems: items,
      hasFocusedInput: false,
      callbacks: {
        onSearch: async (q) => searchCommandPalette(profile, q),
        onCopyItem: copyCb,
        onInsertItem: async () => false,
        onOpenDashboard: () => {},
      },
    });

    expect(document.getElementById(PALETTE_HOST_ID)).not.toBeNull();

    // Navigate down and press Enter to copy item #2
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    await vi.waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(items[1].value);
      expect(copyCb).toHaveBeenCalledWith(items[1]);
    });

    // Escape closes cleanly
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.getElementById(PALETTE_HOST_ID)).toBeNull();
  });
});
