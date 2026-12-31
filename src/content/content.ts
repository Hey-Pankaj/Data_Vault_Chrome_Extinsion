import { evaluateBlockedField } from '../autofill';
import {
  PALETTE_HOST_ID,
  closeFloatingCommandPalette,
  openFloatingCommandPalette,
} from '../command-palette/floatingPalette';
import type {
  AutofillFillItem,
  CommandPaletteItem,
  ContentMessage,
  MessageResponse,
  RuntimeMessage,
  VaultSnippet,
} from '../types';
import {
  fillApprovedFormFields,
  insertValueIntoElement,
  isContentEditableElement,
  isFillableFormElement,
  type EditableTargetElement,
} from './domFiller';
import { OVERLAY_HOST_ID, scanDocumentForms, type TrackedFormElement } from './domScanner';
import { hideAutofillOverlay, showAutofillOverlay } from './overlay';
import {
  SLASH_POPOVER_HOST_ID,
  extractTrailingSlashToken,
  hideSlashPopover,
  showSlashPopover,
} from './slashPopover';

declare global {
  interface Window {
    __vaultxCleanup?: () => void;
  }
}

let trackedElements = new Map<string, TrackedFormElement>();
let lastFocusedElement: EditableTargetElement | null = null;
let manualScanSeen = false;

function getDeepActiveElement(root: Document | ShadowRoot = document): Element | null {
  let active = root.activeElement;
  while (active && active instanceof HTMLElement && active.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

function resolveTargetInputElement(): EditableTargetElement | null {
  const active = getDeepActiveElement();
  if (isFillableFormElement(active)) {
    lastFocusedElement = active;
    return active;
  }
  if (
    lastFocusedElement &&
    lastFocusedElement.isConnected &&
    isFillableFormElement(lastFocusedElement)
  ) {
    return lastFocusedElement;
  }
  return null;
}

function isInsideVaultXUi(node: Element | null): boolean {
  if (!node) return false;
  return Boolean(
    node.closest(`#${OVERLAY_HOST_ID}, #${PALETTE_HOST_ID}, #${SLASH_POPOVER_HOST_ID}`),
  );
}

function initContentScript() {
  // Clean up any stale listeners if extension was reloaded in chrome://extensions
  window.__vaultxCleanup?.();

  const onFocusIn = (event: FocusEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && !isInsideVaultXUi(target) && isFillableFormElement(target)) {
      lastFocusedElement = target;
    }
  };

  const onInput = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element) || isInsideVaultXUi(target)) return;

    const isTextControl =
      target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
    const isRichEditable = isContentEditableElement(target);
    if (!isTextControl && !isRichEditable) return;

    if (target instanceof HTMLInputElement) {
      const rawType = (target.type || 'text').toLowerCase();
      if (!['text', 'search', 'email', 'url', ''].includes(rawType)) {
        hideSlashPopover();
        return;
      }
      const blocked = evaluateBlockedField({
        type: rawType,
        autocomplete: target.getAttribute('autocomplete') ?? '',
        label: target.getAttribute('aria-label') ?? '',
        name: target.getAttribute('name') ?? '',
        id: target.id ?? '',
        placeholder: target.placeholder ?? '',
        ariaLabel: target.getAttribute('aria-label') ?? '',
      });
      if (blocked.isBlocked) {
        hideSlashPopover();
        return;
      }
    }

    const token = extractTrailingSlashToken(target as EditableTargetElement);
    if (!token) {
      hideSlashPopover();
      return;
    }

    void chrome.runtime
      .sendMessage({
        type: 'MATCH_SLASH_SNIPPETS',
        prefix: token.prefix,
      } satisfies RuntimeMessage)
      .then((res: MessageResponse<VaultSnippet[]> | undefined) => {
        if (!res?.ok || !Array.isArray(res.data) || res.data.length === 0) {
          hideSlashPopover();
          return;
        }
        const latestToken = extractTrailingSlashToken(target as EditableTargetElement);
        if (!latestToken || latestToken.prefix !== token.prefix) return;

        showSlashPopover({
          target: target as HTMLElement,
          startOffset: latestToken.startOffset,
          endOffset: latestToken.endOffset,
          snippets: res.data,
          onPicked: (snip) => {
            void chrome.runtime.sendMessage({
              type: 'RECORD_PALETTE_ACTION',
              itemId: snip.id,
              itemKind: 'snippet',
              action: 'autofilled',
              domain: window.location.hostname,
            } satisfies RuntimeMessage);
          },
        });
      })
      .catch(() => {
        hideSlashPopover();
      });
  };

  document.addEventListener('focusin', onFocusIn, true);
  document.addEventListener('input', onInput, true);

  const initialActive = getDeepActiveElement();
  if (isFillableFormElement(initialActive)) {
    lastFocusedElement = initialActive;
  }

  const onMessage = (
    message: ContentMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: MessageResponse) => void,
  ) => {
    if (message.type === 'CONTENT_PING') {
      const initial = getDeepActiveElement();
      if (isFillableFormElement(initial)) {
        lastFocusedElement = initial;
      }
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'SCAN_PAGE_DOM') {
      manualScanSeen = true;
      const result = scanDocumentForms();
      trackedElements = result.elementMap;
      sendResponse({
        ok: true,
        data: {
          url: result.url,
          pageTitle: result.pageTitle,
          formType: result.formType,
          fields: result.fields,
        },
      });
      return false;
    }

    if (message.type === 'INSERT_INTO_ACTIVE_ELEMENT') {
      manualScanSeen = true;
      const target = resolveTargetInputElement();
      const insertRes = insertValueIntoElement(target, message.value, {
        insertAtCaret: Boolean(message.insertAtCaret),
      });
      if (insertRes.ok) {
        sendResponse({ ok: true, data: insertRes.data });
      } else {
        sendResponse({ ok: false, error: insertRes.error });
      }
      return false;
    }

    if (message.type === 'OPEN_COMMAND_PALETTE') {
      manualScanSeen = true;
      if (document.getElementById(PALETTE_HOST_ID)) {
        closeFloatingCommandPalette();
        sendResponse({ ok: true });
        return false;
      }

      const focusedTarget = resolveTargetInputElement();
      const hasSubframeFocus =
        typeof message.focusedFrameId === 'number' && message.focusedFrameId > 0;
      openFloatingCommandPalette({
        isLocked: message.isLocked,
        activeProfileName: message.activeProfileName,
        initialItems: message.items,
        hasFocusedInput: Boolean(focusedTarget) || hasSubframeFocus,
        requireSensitiveConfirmation: message.requireSensitiveConfirmation,
        callbacks: {
          onSearch: async (query) => {
            const res = (await chrome.runtime.sendMessage({
              type: 'SEARCH_COMMAND_PALETTE',
              query,
            } satisfies RuntimeMessage)) as MessageResponse<CommandPaletteItem[]> | undefined;
            return res?.ok && Array.isArray(res.data) ? res.data : [];
          },
          onCopyItem: async (item) => {
            await chrome.runtime.sendMessage({
              type: 'RECORD_PALETTE_ACTION',
              itemId: item.id,
              itemKind: item.kind,
              action: 'copied',
              domain: window.location.hostname,
            } satisfies RuntimeMessage);
          },
          onInsertItem: async (item) => {
            if (focusedTarget) {
              const insertRes = insertValueIntoElement(focusedTarget, item.value, {
                insertAtCaret: item.kind === 'snippet',
              });
              if (insertRes.ok) {
                await chrome.runtime.sendMessage({
                  type: 'RECORD_PALETTE_ACTION',
                  itemId: item.id,
                  itemKind: item.kind,
                  action: 'autofilled',
                  domain: window.location.hostname,
                } satisfies RuntimeMessage);
                return true;
              }
              return false;
            }
            if (hasSubframeFocus) {
              const res = (await chrome.runtime.sendMessage({
                type: 'INSERT_VALUE_INTO_ACTIVE_TAB',
                fieldId: item.id,
                itemKind: item.kind,
                value: item.value,
                isSensitive: item.isSensitive,
                confirmSensitive: true,
              } satisfies RuntimeMessage)) as MessageResponse | undefined;
              return Boolean(res?.ok);
            }
            return false;
          },
          onOpenDashboard: () => {
            void chrome.runtime.sendMessage({
              type: 'OPEN_DASHBOARD',
              screen: 'dashboard',
            } satisfies RuntimeMessage);
          },
        },
      });
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'SHOW_SUGGESTION_OVERLAY') {
      showAutofillOverlay(
        message.scanResult,
        message.isLocked,
        message.requireSensitiveConfirmation,
        {
          onApplyFill: async (items: AutofillFillItem[], confirmSensitive: boolean) => {
            const applyMsg: RuntimeMessage = {
              type: 'APPLY_AUTOFILL',
              tabId: message.scanResult.tabId,
              items,
              confirmSensitive,
            };
            await chrome.runtime.sendMessage(applyMsg);
          },
          onOpenPopupOrDashboard: () => {
            void chrome.runtime.sendMessage({
              type: 'OPEN_DASHBOARD',
              screen: message.isLocked ? 'dashboard' : 'autofill',
            } satisfies RuntimeMessage);
          },
        },
      );
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'FILL_APPROVED_FIELDS') {
      const res = fillApprovedFormFields(message.items, trackedElements);
      sendResponse({ ok: true, data: res });
      return false;
    }

    if (message.type === 'HIDE_SUGGESTION_OVERLAY') {
      hideAutofillOverlay();
      sendResponse({ ok: true });
      return false;
    }

    return false;
  };

  chrome.runtime.onMessage.addListener(onMessage);

  window.__vaultxCleanup = () => {
    document.removeEventListener('focusin', onFocusIn, true);
    document.removeEventListener('input', onInput, true);
    try {
      chrome.runtime.onMessage.removeListener(onMessage);
    } catch {
      // Old extension runtime context already invalidated
    }
  };

  // Subtle passive form check when auto-detect content script is enabled (top frame only)
  if (window === window.top) {
    const schedulePassiveScan = () => {
      window.setTimeout(() => {
        if (manualScanSeen) return;
        const result = scanDocumentForms();
        trackedElements = result.elementMap;
        const fillable = result.fields.filter((f) => !f.isBlocked);
        if (fillable.length >= 2) {
          void chrome.runtime.sendMessage({
            type: 'CONTENT_DETECTED_FIELDS',
            url: result.url,
            pageTitle: result.pageTitle,
            formType: result.formType,
            fields: result.fields,
            showOverlay: false,
          } satisfies RuntimeMessage);
        }
      }, 800);
    };

    if (document.readyState === 'complete') {
      schedulePassiveScan();
    } else {
      window.addEventListener('load', schedulePassiveScan, { once: true });
    }
  }
}

initContentScript();
