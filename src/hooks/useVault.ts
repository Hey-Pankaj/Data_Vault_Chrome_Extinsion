import { useCallback, useEffect, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../constants';
import { getActiveProfile, profileToVaultData } from '../profiles';
import { sendRuntimeMessage } from '../services';
import {
  VaultLockedError,
  changePinLock,
  clearRecentActivity,
  copyFieldToProfile,
  createCustomCategory,
  createField,
  createProfile,
  createSnippet,
  deleteCustomCategory,
  deleteField,
  deleteProfile,
  deleteSnippet,
  disablePinLock,
  enablePinLock,
  ensureVaultInitialized,
  getStorageQuotaInfo,
  getVaultLockState,
  loadSettings,
  loadVaultStore,
  lockVault,
  markOnboardingCompleted,
  recordFieldUsage,
  recordSnippetUsage,
  renameProfile,
  resetAllVaultData,
  saveSettings,
  switchActiveProfile,
  toggleFavoriteField,
  toggleFavoriteSnippet,
  unlockVaultWithPin,
  updateCustomCategory,
  updateField,
  updateSnippet,
} from '../storage';
import type {
  ActivityAction,
  CategoryId,
  CreateCategoryInput,
  CreateFieldInput,
  CreateProfileInput,
  CreateSnippetInput,
  MultiProfileVaultStore,
  ProfileId,
  StorageQuotaInfo,
  UpdateFieldInput,
  UpdateSnippetInput,
  VaultData,
  VaultLockState,
  VaultProfile,
  VaultSettings,
} from '../types';

export interface UseVaultResult {
  loading: boolean;
  error: string | null;
  vaultStore: MultiProfileVaultStore | null;
  activeProfile: VaultProfile | null;
  vaultData: VaultData | null;
  settings: VaultSettings | null;
  lockState: VaultLockState;
  quota: StorageQuotaInfo | null;
  refresh: () => Promise<void>;
  switchProfile: (profileId: ProfileId) => Promise<void>;
  addProfile: (input: CreateProfileInput) => Promise<void>;
  editProfile: (profileId: ProfileId, patch: Partial<CreateProfileInput>) => Promise<void>;
  removeProfile: (profileId: ProfileId) => Promise<void>;
  copyFieldAcrossProfiles: (fieldId: string, targetProfileId: ProfileId) => Promise<void>;
  saveFieldValue: (fieldId: string, patch: UpdateFieldInput) => Promise<void>;
  addCustomField: (input: CreateFieldInput) => Promise<void>;
  removeField: (fieldId: string) => Promise<void>;
  toggleFavorite: (fieldId: string) => Promise<void>;
  addCategory: (input: CreateCategoryInput) => Promise<void>;
  editCategory: (categoryId: CategoryId, patch: Partial<CreateCategoryInput>) => Promise<void>;
  removeCategory: (categoryId: CategoryId) => Promise<void>;
  addSnippet: (input: CreateSnippetInput) => Promise<void>;
  editSnippet: (snippetId: string, patch: UpdateSnippetInput) => Promise<void>;
  removeSnippet: (snippetId: string) => Promise<void>;
  toggleSnippetFavorite: (snippetId: string) => Promise<void>;
  recordActivity: (fieldIds: string[], action: ActivityAction, domain?: string) => Promise<void>;
  recordSnippetActivity: (snippetId: string, action: ActivityAction, domain?: string) => Promise<void>;
  clearActivity: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
  updateAppSettings: (patch: Partial<VaultSettings>) => Promise<VaultSettings>;
  setupPin: (pin: string) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<{ success: boolean; error?: string }>;
  changePin: (currentPin: string, newPin: string) => Promise<void>;
  removePin: (currentPin: string) => Promise<void>;
  lockNow: () => Promise<void>;
  resetVault: () => Promise<void>;
}

const DEFAULT_LOCK_STATE: VaultLockState = {
  isPinEnabled: false,
  isLocked: false,
  failedAttempts: 0,
  lockoutUntil: null,
};

export function useVault(): UseVaultResult {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vaultStore, setVaultStore] = useState<MultiProfileVaultStore | null>(null);
  const [settings, setSettings] = useState<VaultSettings | null>(null);
  const [lockState, setLockState] = useState<VaultLockState>(DEFAULT_LOCK_STATE);
  const [quota, setQuota] = useState<StorageQuotaInfo | null>(null);

  const touchActivity = useCallback(() => {
    void sendRuntimeMessage({ type: 'TOUCH_ACTIVITY' });
  }, []);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      await ensureVaultInitialized();
      const [currentLockState, currentSettings, currentQuota] = await Promise.all([
        getVaultLockState(),
        loadSettings(),
        getStorageQuotaInfo(),
      ]);
      setLockState(currentLockState);
      setSettings(currentSettings);
      setQuota(currentQuota);

      if (currentLockState.isLocked) {
        setVaultStore(null);
      } else {
        const store = await loadVaultStore();
        setVaultStore(store);
      }
    } catch (err) {
      if (err instanceof VaultLockedError) {
        setVaultStore(null);
        setLockState(await getVaultLockState());
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load VaultX.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'local' && areaName !== 'session') return;
      const watched = new Set<string>([
        STORAGE_KEYS.VAULT_STORE_V2,
        STORAGE_KEYS.VAULT_DATA,
        STORAGE_KEYS.VAULT_ENCRYPTED,
        STORAGE_KEYS.PIN_RECORD,
        STORAGE_KEYS.SETTINGS,
        STORAGE_KEYS.SESSION_UNLOCKED,
      ]);
      if (Object.keys(changes).some((k) => watched.has(k))) {
        void refresh();
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, [refresh]);

  const activeProfile = useMemo(
    () => (vaultStore ? getActiveProfile(vaultStore) : null),
    [vaultStore],
  );

  const vaultData = useMemo(
    () =>
      vaultStore && activeProfile
        ? profileToVaultData(activeProfile, vaultStore.onboardingCompleted)
        : null,
    [vaultStore, activeProfile],
  );

  const syncAfterMutation = useCallback(async () => {
    const [store, currentQuota] = await Promise.all([loadVaultStore(), getStorageQuotaInfo()]);
    setVaultStore(store);
    setQuota(currentQuota);
    touchActivity();
  }, [touchActivity]);

  const switchProfile = useCallback(
    async (profileId: ProfileId) => {
      const next = await switchActiveProfile(profileId);
      setVaultStore(next);
      touchActivity();
    },
    [touchActivity],
  );

  const addProfile = useCallback(
    async (input: CreateProfileInput) => {
      const next = await createProfile(input);
      setVaultStore(next);
      setQuota(await getStorageQuotaInfo());
      touchActivity();
    },
    [touchActivity],
  );

  const editProfile = useCallback(
    async (profileId: ProfileId, patch: Partial<CreateProfileInput>) => {
      const next = await renameProfile(profileId, patch);
      setVaultStore(next);
      touchActivity();
    },
    [touchActivity],
  );

  const removeProfile = useCallback(
    async (profileId: ProfileId) => {
      const next = await deleteProfile(profileId);
      setVaultStore(next);
      setQuota(await getStorageQuotaInfo());
      touchActivity();
    },
    [touchActivity],
  );

  const copyFieldAcrossProfiles = useCallback(
    async (fieldId: string, targetProfileId: ProfileId) => {
      const next = await copyFieldToProfile(fieldId, targetProfileId);
      setVaultStore(next);
      touchActivity();
    },
    [touchActivity],
  );

  const saveFieldValue = useCallback(
    async (fieldId: string, patch: UpdateFieldInput) => {
      await updateField(fieldId, patch);
      await syncAfterMutation();
    },
    [syncAfterMutation],
  );

  const addCustomField = useCallback(
    async (input: CreateFieldInput) => {
      await createField(input);
      await syncAfterMutation();
    },
    [syncAfterMutation],
  );

  const removeField = useCallback(
    async (fieldId: string) => {
      await deleteField(fieldId);
      await syncAfterMutation();
    },
    [syncAfterMutation],
  );

  const toggleFavorite = useCallback(
    async (fieldId: string) => {
      await toggleFavoriteField(fieldId);
      await syncAfterMutation();
    },
    [syncAfterMutation],
  );

  const addCategory = useCallback(
    async (input: CreateCategoryInput) => {
      await createCustomCategory(input);
      await syncAfterMutation();
    },
    [syncAfterMutation],
  );

  const editCategory = useCallback(
    async (categoryId: CategoryId, patch: Partial<CreateCategoryInput>) => {
      await updateCustomCategory(categoryId, patch);
      await syncAfterMutation();
    },
    [syncAfterMutation],
  );

  const removeCategory = useCallback(
    async (categoryId: CategoryId) => {
      await deleteCustomCategory(categoryId);
      await syncAfterMutation();
    },
    [syncAfterMutation],
  );

  const addSnippet = useCallback(
    async (input: CreateSnippetInput) => {
      const next = await createSnippet(input);
      setVaultStore(next);
      setQuota(await getStorageQuotaInfo());
      touchActivity();
    },
    [touchActivity],
  );

  const editSnippet = useCallback(
    async (snippetId: string, patch: UpdateSnippetInput) => {
      const next = await updateSnippet(snippetId, patch);
      setVaultStore(next);
      setQuota(await getStorageQuotaInfo());
      touchActivity();
    },
    [touchActivity],
  );

  const removeSnippet = useCallback(
    async (snippetId: string) => {
      const next = await deleteSnippet(snippetId);
      setVaultStore(next);
      setQuota(await getStorageQuotaInfo());
      touchActivity();
    },
    [touchActivity],
  );

  const toggleSnippetFavorite = useCallback(
    async (snippetId: string) => {
      const next = await toggleFavoriteSnippet(snippetId);
      setVaultStore(next);
      touchActivity();
    },
    [touchActivity],
  );

  const recordActivity = useCallback(
    async (fieldIds: string[], action: ActivityAction, domain?: string) => {
      await recordFieldUsage(fieldIds, action, domain);
      await syncAfterMutation();
    },
    [syncAfterMutation],
  );

  const recordSnippetActivity = useCallback(
    async (snippetId: string, action: ActivityAction, domain?: string) => {
      const next = await recordSnippetUsage(snippetId, action, domain);
      setVaultStore(next);
      touchActivity();
    },
    [touchActivity],
  );

  const clearActivity = useCallback(async () => {
    await clearRecentActivity();
    await syncAfterMutation();
  }, [syncAfterMutation]);

  const completeOnboarding = useCallback(async () => {
    await markOnboardingCompleted(true);
    await syncAfterMutation();
  }, [syncAfterMutation]);

  const updateAppSettings = useCallback(
    async (patch: Partial<VaultSettings>) => {
      const next = await saveSettings(patch);
      setSettings(next);
      touchActivity();
      if (patch.autoDetectOnVisit !== undefined) {
        void sendRuntimeMessage({ type: 'REFRESH_AUTO_DETECT_SCRIPTS' });
      }
      return next;
    },
    [touchActivity],
  );

  const setupPin = useCallback(
    async (pin: string) => {
      const nextLock = await enablePinLock(pin);
      setLockState(nextLock);
      await refresh();
      touchActivity();
    },
    [refresh, touchActivity],
  );

  const unlockWithPin = useCallback(
    async (pin: string) => {
      const res = await unlockVaultWithPin(pin);
      setLockState(res.lockState);
      if (res.success) {
        await refresh();
        touchActivity();
      }
      return { success: res.success, error: res.error };
    },
    [refresh, touchActivity],
  );

  const changePin = useCallback(
    async (currentPin: string, newPin: string) => {
      await changePinLock(currentPin, newPin);
      await refresh();
      touchActivity();
    },
    [refresh, touchActivity],
  );

  const removePin = useCallback(
    async (currentPin: string) => {
      const nextLock = await disablePinLock(currentPin);
      setLockState(nextLock);
      await refresh();
    },
    [refresh],
  );

  const lockNow = useCallback(async () => {
    const nextLock = await lockVault();
    setLockState(nextLock);
    setVaultStore(null);
    void sendRuntimeMessage({ type: 'LOCK_VAULT' });
  }, []);

  const resetVault = useCallback(async () => {
    await resetAllVaultData();
    setLockState(DEFAULT_LOCK_STATE);
    await refresh();
  }, [refresh]);

  return {
    loading,
    error,
    vaultStore,
    activeProfile,
    vaultData,
    settings,
    lockState,
    quota,
    refresh,
    switchProfile,
    addProfile,
    editProfile,
    removeProfile,
    copyFieldAcrossProfiles,
    saveFieldValue,
    addCustomField,
    removeField,
    toggleFavorite,
    addCategory,
    editCategory,
    removeCategory,
    addSnippet,
    editSnippet,
    removeSnippet,
    toggleSnippetFavorite,
    recordActivity,
    recordSnippetActivity,
    clearActivity,
    completeOnboarding,
    updateAppSettings,
    setupPin,
    unlockWithPin,
    changePin,
    removePin,
    lockNow,
    resetVault,
  };
}
