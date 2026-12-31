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
  isFillableFormElement,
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
    __pdvContentInitialized?: boolean;
  }
}

let trackedElements = new Map<string, TrackedFormElement>();
let lastFocusedElement: TrackedFormElement | null = null;
let manualScanSeen = false;

function getDeepActiveElement(root: Document | ShadowRoot = document): Element | null {
  let active = root.activeElement;
  while (active && active instanceof HTMLElement && active.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

function resolveTargetInputElement(): TrackedFormElement | null {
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
  if (window.__pdvContentInitialized) return;
  window.__pdvContentInitialized = true;

  document.addEventListener(
    'focusin',
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target && !isInsideVaultXUi(target) && isFillableFormElement(target)) {
        lastFocusedElement = target;
      }
    },
    true,
  );

  // Slash shortcut autocomplete on safe non-blocked inputs/textareas
  document.addEventListener(
    'input',
    (event) => {
      const target = event.target;
      if (
        !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) ||
        isInsideVaultXUi(target)
      ) {
        return;
      }

      const rawType = target instanceof HTMLInputElement ? (target.type || 'text').toLowerCase() : 'textarea';
      if (target instanceof HTMLInputElement && !['text', 'search', 'email', 'url', ''].includes(rawType)) {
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

      const token = extractTrailingSlashToken(target);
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
          // Re-verify caret hasn't moved away from the slash token
          const latestToken = extractTrailingSlashToken(target);
          if (!latestToken || latestToken.prefix !== token.prefix) return;

          showSlashPopover({
            target,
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
    },
    true,
  );

  const initialActive = getDeepActiveElement();
  if (isFillableFormElement(initialActive)) {
    lastFocusedElement = initialActive;
  }

  chrome.runtime.onMessage.addListener(
    (
      message: ContentMessage,
      _sender,
      sendResponse: (response: MessageResponse) => void,
    ) => {
      if (message.type === 'CONTENT_PING') {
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
        const insertRes = insertValueIntoElement(target, message.value);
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
        openFloatingCommandPalette({
          isLocked: message.isLocked,
          activeProfileName: message.activeProfileName,
          initialItems: message.items,
          hasFocusedInput: Boolean(focusedTarget),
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
              if (!focusedTarget || item.isSensitive) return false;
              const insertRes = insertValueIntoElement(focusedTarget, item.value);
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
    },
  );

  // Subtle passive form check only when auto-detect content script is enabled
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

initContentScript();
