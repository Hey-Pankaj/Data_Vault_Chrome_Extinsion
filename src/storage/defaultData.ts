import { BUILT_IN_CATEGORIES, VAULT_SCHEMA_VERSION, createBuiltInFields } from '../constants';
import { createDefaultMultiProfileStore } from '../profiles';
import type { MultiProfileVaultStore, VaultData, VaultSettings } from '../types';

export function createDefaultVaultData(): VaultData {
  const now = new Date().toISOString();
  return {
    schemaVersion: VAULT_SCHEMA_VERSION,
    categories: BUILT_IN_CATEGORIES.map((c) => ({ ...c })),
    fields: createBuiltInFields(now),
    recentActivity: [],
    onboardingCompleted: false,
  };
}

export function createDefaultVaultStore(): MultiProfileVaultStore {
  return createDefaultMultiProfileStore();
}

export function createDefaultSettings(): VaultSettings {
  return {
    autoLockMinutes: 15,
    requireSensitiveConfirmation: true,
    autoDetectOnVisit: false,
    enableSlashSnippets: true,
    excludedDomains: [],
    showFloatingBadge: true,
    defaultScreen: 'dashboard',
  };
}
