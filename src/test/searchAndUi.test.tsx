import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILT_IN_CATEGORIES, createBuiltInFields } from '../constants';
import { DashboardApp } from '../dashboard/DashboardApp';
import { PopupApp } from '../popup/PopupApp';
import * as services from '../services';
import { getDashboardMetrics, searchVaultFields } from '../services';
import { enablePinLock, lockVault, resetMemoryStoresForTests, updateField } from '../storage';

describe('Search, Dashboard metrics, and UI rendering', () => {
  beforeEach(() => {
    resetMemoryStoresForTests();
    window.location.hash = '';
  });

  it('searches fields across labels, values, aliases, and categories', () => {
    const fields = createBuiltInFields().map((f) =>
      f.key === 'cgpa' ? { ...f, value: '9.4', isFavorite: true } : f,
    );
    const matches = searchVaultFields(fields, BUILT_IN_CATEGORIES, 'gpa');
    expect(matches.some((m) => m.key === 'cgpa')).toBe(true);

    const metrics = getDashboardMetrics({
      schemaVersion: 1,
      categories: BUILT_IN_CATEGORIES,
      fields,
      recentActivity: [],
      onboardingCompleted: true,
    });
    expect(metrics.populatedFields).toBe(1);
    expect(metrics.totalCategories).toBe(6);
    expect(metrics.favoriteFields).toHaveLength(1);
  });

  it('renders DashboardApp onboarding, navigates across screens, opens Command Palette, and enforces lock screen', async () => {
    render(<DashboardApp />);

    await waitFor(() => {
      expect(screen.getByText(/Welcome to VaultX/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Get Started/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /VaultX Workspace/i })).toBeInTheDocument();
    });

    // Open Command Palette modal via Ctrl+K
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /VaultX Command Palette/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Close command palette/i }));

    fireEvent.click(screen.getByRole('button', { name: /^Education$/i }));
    await waitFor(() => {
      expect(screen.getByText('College')).toBeInTheDocument();
      expect(screen.getByText('Graduation Year')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Snippets$/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Smart Snippet Manager/i })).toBeInTheDocument();
      expect(screen.getByText('/intro')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Profiles$/i }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Isolated Information Profiles/i })).toBeInTheDocument();
    });

    // Test PIN lock screen rendering
    await enablePinLock('123456');
    await lockVault();
    cleanup();
    render(<DashboardApp />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Vault Locked/i })).toBeInTheDocument();
    });
  });

  it('renders PopupApp, searches, and inserts clicked item directly into active webpage field', async () => {
    await updateField('field_primary_email', { value: 'alex@vault.local' });
    const sendSpy = vi.spyOn(services, 'sendRuntimeMessage').mockImplementation(async (msg) => {
      if (msg.type === 'INSERT_VALUE_INTO_ACTIVE_TAB') {
        return {
          ok: true,
          data: { targetLabel: 'Email Input', tagName: 'input', type: 'email' },
        };
      }
      return { ok: true };
    });

    render(<PopupApp />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Search fields, \/snippets/i)).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Search fields, \/snippets/i);
    fireEvent.change(searchInput, { target: { value: 'alex@vault' } });

    await waitFor(() => {
      expect(screen.getByText('alex@vault.local')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('alex@vault.local'));

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'INSERT_VALUE_INTO_ACTIVE_TAB',
          fieldId: 'field_primary_email',
          value: 'alex@vault.local',
        }),
      );
      expect(screen.getByText(/Inserted "Primary Email" into Email Input/i)).toBeInTheDocument();
    });

    sendSpy.mockRestore();
  });
});
