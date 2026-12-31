import { useEffect, useState } from 'react';
import { CommandPaletteModal } from '../command-palette';
import { LockScreen, Sidebar, ToastViewport } from '../components';
import { STORAGE_KEYS } from '../constants';
import { useClipboard, useToast, useVault } from '../hooks';
import {
  AutofillSuggestionsPage,
  BackupRestorePage,
  CustomFieldsPage,
  DashboardPage,
  EducationPage,
  PersonalInfoPage,
  ProfessionalPage,
  ProfilesPage,
  SettingsPage,
  SnippetsPage,
  WelcomePage,
} from '../pages';
import { storageLocalGet, storageLocalRemove } from '../storage';
import type { CommandPaletteItem, ScreenId, VaultField, VaultSnippet } from '../types';

const VALID_SCREENS = new Set<ScreenId>([
  'welcome',
  'dashboard',
  'personal',
  'education',
  'professional',
  'custom',
  'snippets',
  'profiles',
  'autofill',
  'settings',
  'backup',
]);

export function DashboardApp() {
  const {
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
  } = useVault();

  const { copiedId, copyValue } = useClipboard();
  const { toasts, pushToast, dismissToast } = useToast();
  const [activeScreen, setActiveScreen] = useState<ScreenId>('dashboard');
  const [screenInitialized, setScreenInitialized] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    if (loading || screenInitialized || !vaultData) return;

    const initScreen = async () => {
      const hash = window.location.hash.replace('#', '');
      if (hash === 'palette') {
        setActiveScreen('dashboard');
        setPaletteOpen(true);
        setScreenInitialized(true);
        return;
      }

      const hashScreen = hash as ScreenId;
      if (VALID_SCREENS.has(hashScreen)) {
        setActiveScreen(hashScreen);
        setScreenInitialized(true);
        return;
      }

      const target = await storageLocalGet<ScreenId>(STORAGE_KEYS.ACTIVE_SCREEN_TARGET);
      if (target && VALID_SCREENS.has(target)) {
        setActiveScreen(target);
        await storageLocalRemove(STORAGE_KEYS.ACTIVE_SCREEN_TARGET);
        setScreenInitialized(true);
        return;
      }

      setActiveScreen(vaultData.onboardingCompleted ? 'dashboard' : 'welcome');
      setScreenInitialized(true);
    };

    void initScreen();
  }, [loading, screenInitialized, vaultData]);

  // Global keyboard shortcut inside Dashboard: Ctrl+K / Ctrl+Shift+Space opens Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isPaletteKey =
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') ||
        (e.ctrlKey && e.shiftKey && e.code === 'Space');
      if (isPaletteKey) {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectScreen = (screen: ScreenId) => {
    setActiveScreen(screen);
    window.location.hash = screen;
  };

  const handleCopyField = async (field: VaultField) => {
    if (!field.value.trim()) return;
    const ok = await copyValue(field.id, field.value);
    if (ok) {
      await recordActivity([field.id], 'copied');
      pushToast(`Copied "${field.label}" to clipboard`, 'success');
    } else {
      pushToast('Clipboard access failed.', 'error');
    }
  };

  const handleCopySnippet = async (snippet: VaultSnippet) => {
    const ok = await copyValue(snippet.id, snippet.content);
    if (ok) {
      await recordSnippetActivity(snippet.id, 'copied');
      pushToast(`Copied snippet "${snippet.shortcut}"`, 'success');
    } else {
      pushToast('Clipboard access failed.', 'error');
    }
  };

  const handleCopyPaletteItem = async (item: CommandPaletteItem) => {
    const ok = await copyValue(item.id, item.value);
    if (!ok) {
      pushToast('Clipboard access failed.', 'error');
      return;
    }
    if (item.kind === 'snippet') {
      await recordSnippetActivity(item.id, 'copied');
    } else {
      await recordActivity([item.id], 'copied');
    }
    pushToast(`Copied "${item.title}" to clipboard`, 'success');
  };

  const handleQuickSave = async (fieldId: string, nextValue: string) => {
    await saveFieldValue(fieldId, { value: nextValue });
    pushToast('Saved changes locally.', 'success');
  };

  const handleDeleteField = async (field: VaultField) => {
    await removeField(field.id);
    pushToast(
      field.isBuiltIn ? `Cleared "${field.label}".` : `Deleted "${field.label}".`,
      'info',
    );
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07070c] text-sm text-zinc-400">
        Loading VaultX...
      </div>
    );
  }

  if (lockState.isLocked) {
    return <LockScreen lockState={lockState} onUnlock={unlockWithPin} />;
  }

  if (error || !vaultStore || !activeProfile || !vaultData || !settings) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07070c] p-6 text-center">
        <div className="pdv-card max-w-md rounded-2xl p-6">
          <h2 className="text-base font-semibold text-rose-300">Unable to load VaultX</h2>
          <p className="mt-2 text-xs text-zinc-400">{error ?? 'Unknown storage error.'}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="mt-4 rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const sharedCategoryProps = {
    vaultData,
    copiedId,
    onCopyField: (field: VaultField) => void handleCopyField(field),
    onQuickSave: handleQuickSave,
    onCreateField: async (input: Parameters<typeof addCustomField>[0]) => {
      await addCustomField(input);
      pushToast(`Added field "${input.label}".`, 'success');
    },
    onUpdateField: async (id: string, patch: Parameters<typeof saveFieldValue>[1]) => {
      await saveFieldValue(id, patch);
      pushToast('Field updated.', 'success');
    },
    onDeleteField: handleDeleteField,
    onToggleFavorite: toggleFavorite,
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#07070c] text-zinc-100 lg:flex-row">
      <Sidebar
        activeScreen={activeScreen}
        onSelectScreen={handleSelectScreen}
        profiles={vaultStore.profiles}
        activeProfileId={vaultStore.activeProfileId}
        onSwitchProfile={(id) => {
          void switchProfile(id).then(() => {
            const targetName = vaultStore.profiles.find((p) => p.id === id)?.name ?? 'profile';
            pushToast(`Switched to ${targetName} profile`, 'info');
          });
        }}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        lockState={lockState}
        quota={quota}
        onLockNow={() => void lockNow()}
      />

      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-6xl">
          {activeScreen === 'welcome' && (
            <WelcomePage
              onboardingCompleted={vaultData.onboardingCompleted}
              lockState={lockState}
              settings={settings}
              onSetupPin={setupPin}
              onUpdateSettings={updateAppSettings}
              onCompleteOnboarding={completeOnboarding}
              onNavigate={handleSelectScreen}
            />
          )}

          {activeScreen === 'dashboard' && (
            <DashboardPage
              profile={activeProfile}
              onboardingCompleted={vaultStore.onboardingCompleted}
              copiedId={copiedId}
              onCopyField={(f) => void handleCopyField(f)}
              onCopySnippet={(s) => void handleCopySnippet(s)}
              onCopyPaletteItem={(item) => void handleCopyPaletteItem(item)}
              onNavigate={handleSelectScreen}
              onOpenPalette={() => setPaletteOpen(true)}
            />
          )}

          {activeScreen === 'personal' && <PersonalInfoPage {...sharedCategoryProps} />}
          {activeScreen === 'education' && <EducationPage {...sharedCategoryProps} />}
          {activeScreen === 'professional' && <ProfessionalPage {...sharedCategoryProps} />}

          {activeScreen === 'custom' && (
            <CustomFieldsPage
              {...sharedCategoryProps}
              onCreateCategory={async (input) => {
                await addCategory(input);
                pushToast(`Category "${input.name}" created.`, 'success');
              }}
              onEditCategory={async (catId, patch) => {
                await editCategory(catId, patch);
                pushToast('Category updated.', 'success');
              }}
              onDeleteCategory={async (catId) => {
                await removeCategory(catId);
                pushToast('Custom category deleted.', 'info');
              }}
            />
          )}

          {activeScreen === 'snippets' && (
            <SnippetsPage
              snippets={activeProfile.snippets}
              copiedId={copiedId}
              onCopySnippet={(s) => void handleCopySnippet(s)}
              onCreateSnippet={async (input) => {
                await addSnippet(input);
                pushToast(`Snippet "${input.title}" created.`, 'success');
              }}
              onUpdateSnippet={async (id, patch) => {
                await editSnippet(id, patch);
                pushToast('Snippet updated.', 'success');
              }}
              onDeleteSnippet={async (id) => {
                await removeSnippet(id);
                pushToast('Snippet deleted.', 'info');
              }}
              onToggleFavorite={toggleSnippetFavorite}
              onNotify={pushToast}
              onRefreshVault={refresh}
            />
          )}

          {activeScreen === 'profiles' && (
            <ProfilesPage
              profiles={vaultStore.profiles}
              activeProfileId={vaultStore.activeProfileId}
              onSwitchProfile={switchProfile}
              onCreateProfile={addProfile}
              onRenameProfile={editProfile}
              onDeleteProfile={removeProfile}
              onCopyFieldAcrossProfiles={copyFieldAcrossProfiles}
              onNotify={pushToast}
            />
          )}

          {activeScreen === 'autofill' && (
            <AutofillSuggestionsPage
              vaultData={vaultData}
              settings={settings}
              onNotify={pushToast}
              onRefreshVault={refresh}
            />
          )}

          {activeScreen === 'settings' && (
            <SettingsPage
              settings={settings}
              lockState={lockState}
              quota={quota}
              onUpdateSettings={updateAppSettings}
              onSetupPin={setupPin}
              onChangePin={changePin}
              onRemovePin={removePin}
              onLockNow={lockNow}
              onClearActivity={clearActivity}
              onResetVault={resetVault}
              onNotify={pushToast}
            />
          )}

          {activeScreen === 'backup' && (
            <BackupRestorePage onRefreshVault={refresh} onNotify={pushToast} />
          )}
        </div>
      </main>

      <CommandPaletteModal
        profile={activeProfile}
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onCopyItem={handleCopyPaletteItem}
      />

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
