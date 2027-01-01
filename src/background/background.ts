import { matchDetectedFields } from '../autofill';
import { searchCommandPalette } from '../command-palette/paletteSearch';
import {
  ALARM_NAMES,
  DYNAMIC_CONTENT_SCRIPT_ID,
  STORAGE_KEYS,
} from '../constants';
import { getActiveProfile } from '../profiles';
import { hasAutoDetectHostPermission } from '../services';
import { matchSlashSnippets } from '../snippets';
import {
  VaultLockedError,
  ensureVaultInitialized,
  getVaultLockState,
  loadSettings,
  loadVaultData,
  loadVaultStore,
  lockVault,
  recordFieldUsage,
  recordSnippetUsage,
  storageLocalSet,
  storageSessionGet,
  storageSessionSet,
  switchActiveProfile,
} from '../storage';
import type {
  ActiveInsertResult,
  AutofillExecutionResult,
  AutofillSuggestion,
  CommandPaletteItem,
  ContentMessage,
  DetectedFormField,
  FormCategoryHint,
  MessageResponse,
  PageScanResult,
  RuntimeMessage,
  ScreenId,
} from '../types';
import { extractDomain, isRestrictedBrowserUrl } from '../utils';

async function configureSessionAccessLevel(): Promise<void> {
  try {
    if (chrome.storage?.session?.setAccessLevel) {
      await chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    }
  } catch {
    // Ignore on unsupported environments
  }
}

async function scheduleAutoLockAlarm(): Promise<void> {
  try {
    await chrome.alarms.clear(ALARM_NAMES.AUTO_LOCK);
    const [lockState, settings] = await Promise.all([getVaultLockState(), loadSettings()]);
    if (lockState.isPinEnabled && !lockState.isLocked && settings.autoLockMinutes > 0) {
      chrome.alarms.create(ALARM_NAMES.AUTO_LOCK, {
        delayInMinutes: settings.autoLockMinutes,
      });
    }
  } catch {
    // Ignore alarm failures
  }
}

async function syncAutoDetectContentScript(): Promise<void> {
  if (!chrome.scripting?.getRegisteredContentScripts) return;
  try {
    const [settings, hasPerm, existing] = await Promise.all([
      loadSettings(),
      hasAutoDetectHostPermission(),
      chrome.scripting.getRegisteredContentScripts({ ids: [DYNAMIC_CONTENT_SCRIPT_ID] }),
    ]);

    const shouldRegister = settings.autoDetectOnVisit && hasPerm;
    if (shouldRegister && existing.length === 0) {
      await chrome.scripting.registerContentScripts([
        {
          id: DYNAMIC_CONTENT_SCRIPT_ID,
          js: ['content.js'],
          matches: ['https://*/*', 'http://*/*'],
          runAt: 'document_idle',
        },
      ]);
    } else if (!shouldRegister && existing.length > 0) {
      await chrome.scripting.unregisterContentScripts({ ids: [DYNAMIC_CONTENT_SCRIPT_ID] });
    }
  } catch {
    // Ignore registration error if permissions were revoked externally
  }
}

async function resolveActiveBrowserTab(): Promise<chrome.tabs.Tab | undefined> {
  const currentTabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const current = currentTabs[0];
  if (current && !current.url?.startsWith('devtools://')) {
    return current;
  }

  const lastFocusedTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return lastFocusedTabs.find((t) => !t.url?.startsWith('devtools://')) ?? current;
}

async function openOrFocusDashboard(screen?: ScreenId, openPalette = false): Promise<void> {
  if (screen) {
    await storageLocalSet({ [STORAGE_KEYS.ACTIVE_SCREEN_TARGET]: screen });
  }
  const baseUrl = chrome.runtime.getURL('dashboard.html');
  const hash = openPalette ? 'palette' : screen ?? '';
  const fullUrl = hash ? `${baseUrl}#${hash}` : baseUrl;

  try {
    const tabs = await chrome.tabs.query({ url: `${baseUrl}*` });
    if (tabs.length > 0 && tabs[0].id !== undefined) {
      const existingTab = tabs[0];
      await chrome.tabs.update(existingTab.id!, { active: true, url: fullUrl });
      if (existingTab.windowId !== undefined) {
        await chrome.windows.update(existingTab.windowId, { focused: true });
      }
      return;
    }
  } catch {
    // Fall back to opening a fresh dashboard tab
  }

  await chrome.tabs.create({ url: fullUrl });
}

async function ensureContentScriptInjected(
  tab: chrome.tabs.Tab,
  includeAllFrames = false,
  pingFrameId = 0,
): Promise<string | null> {
  if (tab.id === undefined) return 'No active browser tab found.';
  if (isRestrictedBrowserUrl(tab.url)) {
    return 'Chrome internal pages (chrome://, extensions, Chrome Web Store) cannot be accessed for security reasons.';
  }

  try {
    const pingRes = (await chrome.tabs.sendMessage(
      tab.id,
      { type: 'CONTENT_PING' } satisfies ContentMessage,
      { frameId: pingFrameId },
    )) as MessageResponse | undefined;
    if (pingRes?.ok) return null;
  } catch {
    // Not injected yet in target frame
  }

  try {
    const target: chrome.scripting.InjectionTarget =
      pingFrameId > 0
        ? { tabId: tab.id, frameIds: [pingFrameId] }
        : { tabId: tab.id, allFrames: includeAllFrames };
    await chrome.scripting.executeScript({
      target,
      files: ['content.js'],
    });
    return null;
  } catch (err) {
    if (includeAllFrames) {
      // Some cross-origin ad/captcha iframes reject allFrames; retry top frame cleanly
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js'],
        });
        return null;
      } catch (innerErr) {
        return formatInjectionError(tab.url, innerErr);
      }
    }
    return formatInjectionError(tab.url, err);
  }
}

function formatInjectionError(url: string | undefined, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (url?.toLowerCase().startsWith('file://') && /permission|cannot access|host|file/i.test(msg)) {
    return 'Local file:// pages require enabling "Allow access to file URLs" in chrome://extensions → VaultX → Details (or serve via http://localhost).';
  }
  if (/permission|cannot access|host/i.test(msg)) {
    return 'Missing site permission for this tab. Open Quick Popup (Alt+Shift+V) on the page or grant Site Access in Settings.';
  }
  return `Unable to access this page: ${msg}`;
}

async function findFocusedFrameId(tabId: number): Promise<number | null> {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => {
        let el: Element | null = document.activeElement;
        while (el && el instanceof HTMLElement && el.shadowRoot?.activeElement) {
          el = el.shadowRoot.activeElement;
        }
        if (!el) return false;
        if (el instanceof HTMLIFrameElement) return false;
        if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
          return !el.disabled;
        }
        return el instanceof HTMLElement && el.isContentEditable;
      },
    });
    const nonZeroMatch = results.find((r) => r.frameId > 0 && r.result === true);
    if (nonZeroMatch) return nonZeroMatch.frameId;
    const topMatch = results.find((r) => r.frameId === 0 && r.result === true);
    return topMatch ? 0 : null;
  } catch {
    return null;
  }
}

async function saveTabScanResult(result: PageScanResult): Promise<void> {
  const map =
    (await storageSessionGet<Record<string, PageScanResult>>(STORAGE_KEYS.LAST_SCAN_BY_TAB)) ?? {};
  map[String(result.tabId)] = result;
  map.__latest__ = result;
  await storageSessionSet({ [STORAGE_KEYS.LAST_SCAN_BY_TAB]: map });
}

async function getTabScanResult(tabId?: number): Promise<PageScanResult | null> {
  const map = await storageSessionGet<Record<string, PageScanResult>>(STORAGE_KEYS.LAST_SCAN_BY_TAB);
  if (!map) return null;
  if (tabId !== undefined && map[String(tabId)]) return map[String(tabId)];
  return map.__latest__ ?? null;
}

async function buildScanResultForFields(params: {
  tabId: number;
  url: string;
  pageTitle: string;
  formType: FormCategoryHint;
  fields: DetectedFormField[];
}): Promise<{ scanResult: PageScanResult; isLocked: boolean; requireSensitiveConfirmation: boolean }> {
  const domain = extractDomain(params.url);
  const [lockState, settings] = await Promise.all([getVaultLockState(), loadSettings()]);

  let suggestions: AutofillSuggestion[] = params.fields.map((f) => ({
    elementKey: f.elementKey,
    detectedField: f,
    matchedFieldId: null,
    matchedFieldLabel: null,
    matchedCategoryId: null,
    suggestedValue: '',
    confidence: 0,
    matchReason: lockState.isLocked ? 'Vault locked' : 'No match',
    isSensitive: false,
    isBlocked: f.isBlocked,
    blockReason: f.blockReason,
    approved: false,
  }));

  if (!lockState.isLocked) {
    try {
      const vault = await loadVaultData();
      suggestions = matchDetectedFields(params.fields, vault.fields);
    } catch (err) {
      if (!(err instanceof VaultLockedError)) {
        throw err;
      }
    }
  }

  const scanResult: PageScanResult = {
    tabId: params.tabId,
    url: params.url,
    domain,
    pageTitle: params.pageTitle,
    formType: params.formType,
    scannedAt: new Date().toISOString(),
    totalDetected: params.fields.length,
    blockedCount: params.fields.filter((f) => f.isBlocked).length,
    fields: params.fields,
    suggestions,
  };

  await saveTabScanResult(scanResult);
  return {
    scanResult,
    isLocked: lockState.isLocked,
    requireSensitiveConfirmation: settings.requireSensitiveConfirmation,
  };
}

async function updateActionBadge(tabId: number, matchCount: number): Promise<void> {
  try {
    if (matchCount > 0) {
      await chrome.action.setBadgeBackgroundColor({ color: '#7c3aed', tabId });
      await chrome.action.setBadgeText({ text: String(matchCount), tabId });
    } else {
      await chrome.action.setBadgeText({ text: '', tabId });
    }
  } catch {
    // Ignore closed tabs
  }
}

async function scanActiveTab(openOverlay: boolean): Promise<PageScanResult> {
  const tab = await resolveActiveBrowserTab();
  if (!tab || tab.id === undefined) {
    throw new Error('No active browser tab found.');
  }

  const domain = extractDomain(tab.url ?? '');
  const injectionError = await ensureContentScriptInjected(tab, false);
  if (injectionError) {
    const errorResult: PageScanResult = {
      tabId: tab.id,
      url: tab.url ?? '',
      domain,
      pageTitle: tab.title ?? '',
      formType: 'generic',
      scannedAt: new Date().toISOString(),
      totalDetected: 0,
      blockedCount: 0,
      fields: [],
      suggestions: [],
      permissionError: injectionError,
    };
    await saveTabScanResult(errorResult);
    return errorResult;
  }

  const domRes = (await chrome.tabs.sendMessage(
    tab.id,
    { type: 'SCAN_PAGE_DOM' } satisfies ContentMessage,
    { frameId: 0 },
  )) as MessageResponse<{
    url: string;
    pageTitle: string;
    formType: FormCategoryHint;
    fields: DetectedFormField[];
  }>;

  if (!domRes?.ok || !domRes.data) {
    throw new Error(domRes?.error ?? 'Failed to scan page DOM.');
  }

  const { scanResult, isLocked, requireSensitiveConfirmation } = await buildScanResultForFields({
    tabId: tab.id,
    url: domRes.data.url,
    pageTitle: domRes.data.pageTitle,
    formType: domRes.data.formType,
    fields: domRes.data.fields,
  });

  const readyCount = scanResult.suggestions.filter((s) => !s.isBlocked && s.matchedFieldId).length;
  await updateActionBadge(tab.id, isLocked ? 0 : readyCount);

  if (openOverlay) {
    await chrome.tabs.sendMessage(
      tab.id,
      {
        type: 'SHOW_SUGGESTION_OVERLAY',
        scanResult,
        isLocked,
        requireSensitiveConfirmation,
      } satisfies ContentMessage,
      { frameId: 0 },
    );
  }

  return scanResult;
}

async function openCommandPaletteOnActiveTab(): Promise<void> {
  const tab = await resolveActiveBrowserTab();
  if (!tab || tab.id === undefined) {
    await openOrFocusDashboard('dashboard', true);
    return;
  }

  const injectionError = await ensureContentScriptInjected(tab, false);
  if (injectionError) {
    await openOrFocusDashboard('dashboard', true);
    return;
  }

  const [lockState, settings, focusedFrameId] = await Promise.all([
    getVaultLockState(),
    loadSettings(),
    findFocusedFrameId(tab.id),
  ]);
  let activeProfileName = 'VaultX';
  let items: CommandPaletteItem[] = [];

  if (!lockState.isLocked) {
    const store = await loadVaultStore();
    const active = getActiveProfile(store);
    activeProfileName = active.name;
    items = searchCommandPalette(active, '', 16);
  }

  await chrome.tabs.sendMessage(
    tab.id,
    {
      type: 'OPEN_COMMAND_PALETTE',
      isLocked: lockState.isLocked,
      activeProfileName,
      items,
      requireSensitiveConfirmation: settings.requireSensitiveConfirmation,
      focusedFrameId,
    } satisfies ContentMessage,
    { frameId: 0 },
  );
}

chrome.runtime.onInstalled.addListener(() => {
  void (async () => {
    await configureSessionAccessLevel();
    await ensureVaultInitialized();
    await scheduleAutoLockAlarm();
    await syncAutoDetectContentScript();
  })();
});

chrome.runtime.onStartup.addListener(() => {
  void (async () => {
    await configureSessionAccessLevel();
    await ensureVaultInitialized();
    await syncAutoDetectContentScript();
  })();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAMES.AUTO_LOCK) {
    void lockVault();
  }
});

chrome.commands.onCommand.addListener((command) => {
  void (async () => {
    if (command === 'command-palette') {
      try {
        await openCommandPaletteOnActiveTab();
      } catch {
        await openOrFocusDashboard('dashboard', true);
      }
      return;
    }

    if (command === 'trigger-autofill') {
      try {
        const res = await scanActiveTab(true);
        if (res.permissionError) {
          await openOrFocusDashboard('autofill');
        }
      } catch {
        await openOrFocusDashboard('autofill');
      }
      return;
    }

    if (command === 'open-dashboard') {
      await openOrFocusDashboard();
      return;
    }

    if (command === 'lock-vault') {
      await lockVault();
      await chrome.alarms.clear(ALARM_NAMES.AUTO_LOCK);
    }
  })();
});

chrome.runtime.onMessage.addListener(
  (
    message: RuntimeMessage,
    sender,
    sendResponse: (response: MessageResponse) => void,
  ) => {
    void (async () => {
      try {
        switch (message.type) {
          case 'PING': {
            sendResponse({ ok: true });
            return;
          }

          case 'PREPARE_ACTIVE_TAB': {
            const tab = await resolveActiveBrowserTab();
            if (tab && tab.id !== undefined && !isRestrictedBrowserUrl(tab.url)) {
              await ensureContentScriptInjected(tab, true);
            }
            sendResponse({ ok: true });
            return;
          }

          case 'GET_LOCK_STATE': {
            const state = await getVaultLockState();
            sendResponse({ ok: true, data: state });
            return;
          }

          case 'TOUCH_ACTIVITY': {
            await scheduleAutoLockAlarm();
            sendResponse({ ok: true });
            return;
          }

          case 'LOCK_VAULT': {
            const state = await lockVault();
            await chrome.alarms.clear(ALARM_NAMES.AUTO_LOCK);
            sendResponse({ ok: true, data: state });
            return;
          }

          case 'OPEN_DASHBOARD': {
            await openOrFocusDashboard(message.screen);
            sendResponse({ ok: true });
            return;
          }

          case 'REFRESH_AUTO_DETECT_SCRIPTS': {
            await syncAutoDetectContentScript();
            sendResponse({ ok: true });
            return;
          }

          case 'SWITCH_ACTIVE_PROFILE': {
            const store = await switchActiveProfile(message.profileId);
            await scheduleAutoLockAlarm();
            sendResponse({ ok: true, data: store.activeProfileId });
            return;
          }

          case 'SEARCH_COMMAND_PALETTE': {
            const lockState = await getVaultLockState();
            if (lockState.isLocked) {
              sendResponse({ ok: true, data: [] });
              return;
            }
            const store = await loadVaultStore();
            const active = getActiveProfile(store);
            const results = searchCommandPalette(active, message.query, 20);
            await scheduleAutoLockAlarm();
            sendResponse({ ok: true, data: results });
            return;
          }

          case 'MATCH_SLASH_SNIPPETS': {
            const [lockState, settings] = await Promise.all([
              getVaultLockState(),
              loadSettings(),
            ]);
            if (lockState.isLocked || !settings.enableSlashSnippets) {
              sendResponse({ ok: true, data: [] });
              return;
            }
            const domain = extractDomain(sender.tab?.url ?? '');
            if (
              domain &&
              settings.excludedDomains.some((d) => domain === d || domain.endsWith(`.${d}`))
            ) {
              sendResponse({ ok: true, data: [] });
              return;
            }
            const store = await loadVaultStore();
            const active = getActiveProfile(store);
            const matches = matchSlashSnippets(active.snippets, message.prefix, 6);
            sendResponse({ ok: true, data: matches });
            return;
          }

          case 'RECORD_PALETTE_ACTION': {
            const lockState = await getVaultLockState();
            if (lockState.isLocked) {
              sendResponse({ ok: false, error: 'Vault locked' });
              return;
            }
            if (message.itemKind === 'snippet') {
              await recordSnippetUsage(message.itemId, message.action, message.domain);
            } else {
              await recordFieldUsage([message.itemId], message.action, message.domain);
            }
            await scheduleAutoLockAlarm();
            sendResponse({ ok: true });
            return;
          }

          case 'SCAN_ACTIVE_TAB': {
            const scanResult = await scanActiveTab(Boolean(message.openOverlay));
            await scheduleAutoLockAlarm();
            sendResponse({ ok: true, data: scanResult });
            return;
          }

          case 'GET_LATEST_SCAN': {
            let tabId = message.tabId;
            if (tabId === undefined) {
              const active = await resolveActiveBrowserTab();
              tabId = active?.id;
            }
            const latest = await getTabScanResult(tabId);
            sendResponse({ ok: true, data: latest });
            return;
          }

          case 'CONTENT_DETECTED_FIELDS': {
            const tabId = sender.tab?.id;
            if (tabId === undefined) {
              sendResponse({ ok: false, error: 'Missing sender tab ID.' });
              return;
            }
            const settings = await loadSettings();
            const domain = extractDomain(message.url);
            if (
              !settings.autoDetectOnVisit ||
              settings.excludedDomains.some((d) => domain === d || domain.endsWith(`.${d}`))
            ) {
              sendResponse({ ok: true });
              return;
            }

            const { scanResult, isLocked } = await buildScanResultForFields({
              tabId,
              url: message.url,
              pageTitle: message.pageTitle,
              formType: message.formType,
              fields: message.fields,
            });
            const readyCount = scanResult.suggestions.filter(
              (s) => !s.isBlocked && s.matchedFieldId,
            ).length;
            await updateActionBadge(tabId, isLocked ? 0 : readyCount);
            sendResponse({ ok: true, data: scanResult });
            return;
          }

          case 'INSERT_VALUE_INTO_ACTIVE_TAB': {
            const lockState = await getVaultLockState();
            if (lockState.isLocked) {
              sendResponse({ ok: false, error: 'Vault is locked. Unlock before inserting.' });
              return;
            }

            const settings = await loadSettings();
            if (
              settings.requireSensitiveConfirmation &&
              message.isSensitive &&
              !message.confirmSensitive
            ) {
              sendResponse({
                ok: false,
                error: 'User confirmation is required before filling sensitive personal fields.',
              });
              return;
            }

            let targetTab = await resolveActiveBrowserTab();
            const extensionBase = chrome.runtime.getURL('');

            // If triggered from inside the VaultX Dashboard tab, look for an active webpage tab if site access is granted
            if (targetTab?.url?.startsWith(extensionBase)) {
              const hasHostPerm = await hasAutoDetectHostPermission();
              if (!hasHostPerm) {
                sendResponse({
                  ok: false,
                  error:
                    'To insert directly into a webpage, open the Quick Popup (Alt+Shift+V) or Command Palette (Ctrl+Shift+Space) while on that page — or enable Site Access in Settings.',
                });
                return;
              }
              const webTabs = await chrome.tabs.query({
                windowId: targetTab.windowId,
                url: ['http://*/*', 'https://*/*'],
              });
              targetTab = webTabs.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0];
            }

            if (!targetTab || targetTab.id === undefined) {
              sendResponse({ ok: false, error: 'No webpage tab found to insert into.' });
              return;
            }

            const focusedFrame = await findFocusedFrameId(targetTab.id);
            const frameId = focusedFrame ?? 0;
            const injectionError = await ensureContentScriptInjected(targetTab, true, frameId);
            if (injectionError) {
              sendResponse({ ok: false, error: injectionError });
              return;
            }

            const insertRes = (await chrome.tabs.sendMessage(
              targetTab.id,
              {
                type: 'INSERT_INTO_ACTIVE_ELEMENT',
                value: message.value,
                insertAtCaret: message.itemKind === 'snippet',
              } satisfies ContentMessage,
              { frameId },
            )) as MessageResponse<ActiveInsertResult>;

            if (!insertRes?.ok || !insertRes.data) {
              sendResponse({
                ok: false,
                error: insertRes?.error ?? 'Unable to insert into the active page field.',
              });
              return;
            }

            const domain = extractDomain(targetTab.url ?? '');
            if (message.itemKind === 'snippet') {
              await recordSnippetUsage(message.fieldId, 'autofilled', domain);
            } else {
              await recordFieldUsage([message.fieldId], 'autofilled', domain);
            }
            await scheduleAutoLockAlarm();
            sendResponse({ ok: true, data: insertRes.data });
            return;
          }

          case 'APPLY_AUTOFILL': {
            const lockState = await getVaultLockState();
            if (lockState.isLocked) {
              sendResponse({ ok: false, error: 'Vault is locked. Unlock before autofilling.' });
              return;
            }

            const settings = await loadSettings();
            const hasSensitive = message.items.some((item) => item.isSensitive);
            if (settings.requireSensitiveConfirmation && hasSensitive && !message.confirmSensitive) {
              sendResponse({
                ok: false,
                error: 'User confirmation is required before filling sensitive personal fields.',
              });
              return;
            }

            const fillRes = (await chrome.tabs.sendMessage(
              message.tabId,
              {
                type: 'FILL_APPROVED_FIELDS',
                items: message.items,
              } satisfies ContentMessage,
              { frameId: 0 },
            )) as MessageResponse<AutofillExecutionResult>;

            if (!fillRes?.ok || !fillRes.data) {
              sendResponse({ ok: false, error: fillRes?.error ?? 'Failed to fill fields.' });
              return;
            }

            const filledKeySet = new Set(fillRes.data.filledElementKeys);
            const filledFieldIds = message.items
              .filter((item) => filledKeySet.has(item.elementKey))
              .map((item) => item.fieldId);

            const tab = await chrome.tabs.get(message.tabId).catch(() => null);
            const domain = extractDomain(tab?.url ?? '');
            await recordFieldUsage(filledFieldIds, 'autofilled', domain);
            await scheduleAutoLockAlarm();
            sendResponse({ ok: true, data: fillRes.data });
            return;
          }

          default: {
            sendResponse({ ok: false, error: 'Unsupported runtime message.' });
          }
        }
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Background worker error.',
        });
      }
    })();

    return true;
  },
);
