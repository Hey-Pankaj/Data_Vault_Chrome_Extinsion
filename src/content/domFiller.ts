import { IGNORED_INPUT_TYPES } from '../constants';
import { evaluateBlockedField } from '../services/autofillMatcher';
import type { ActiveInsertResult, AutofillExecutionResult, AutofillFillItem } from '../types';
import { normalizeText, toIsoDateInputValue } from '../utils';
import { OVERLAY_HOST_ID, extractLabelText, type TrackedFormElement } from './domScanner';

export type EditableTargetElement = TrackedFormElement | HTMLElement;

export function isContentEditableElement(node: Element | null): boolean {
  return Boolean(
    node &&
      node instanceof HTMLElement &&
      !(
        node instanceof HTMLInputElement ||
        node instanceof HTMLTextAreaElement ||
        node instanceof HTMLSelectElement
      ) &&
      node.isContentEditable,
  );
}

function adaptValueForElement(el: EditableTargetElement, rawValue: string): string {
  if (el instanceof HTMLInputElement && (el.type || 'text').toLowerCase() === 'date') {
    return toIsoDateInputValue(rawValue);
  }
  if (el instanceof HTMLSelectElement) {
    const targetNorm = normalizeText(rawValue);
    const exact = Array.from(el.options).find(
      (opt) =>
        opt.value === rawValue ||
        normalizeText(opt.value) === targetNorm ||
        normalizeText(opt.textContent ?? '') === targetNorm,
    );
    if (exact) return exact.value;

    const partial = Array.from(el.options).find(
      (opt) =>
        opt.value &&
        (normalizeText(opt.textContent ?? '').includes(targetNorm) ||
          targetNorm.includes(normalizeText(opt.textContent ?? ''))),
    );
    if (partial) return partial.value;
  }
  return rawValue;
}

function insertIntoContentEditable(
  el: HTMLElement,
  value: string,
  insertAtCaret: boolean,
): void {
  el.focus();
  const selection = window.getSelection();

  if (!insertAtCaret) {
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(el);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  } else if (selection && (!selection.rangeCount || !el.contains(selection.anchorNode))) {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  let insertedByExec = false;
  if (typeof document.execCommand === 'function') {
    try {
      insertedByExec = document.execCommand('insertText', false, value);
    } catch {
      insertedByExec = false;
    }
  }

  if (!insertedByExec) {
    if (selection && selection.rangeCount > 0 && el.contains(selection.anchorNode)) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const textNode = document.createTextNode(value);
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    } else if (insertAtCaret) {
      el.textContent = `${el.textContent ?? ''}${value}`;
    } else {
      el.textContent = value;
    }
    el.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        inputType: 'insertText',
        data: value,
      }),
    );
  }

  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function setNativeElementValue(
  el: EditableTargetElement,
  nextValue: string,
  insertAtCaret = false,
): void {
  if (
    !(
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement
    )
  ) {
    if (el.isContentEditable) {
      insertIntoContentEditable(el, nextValue, insertAtCaret);
    }
    return;
  }

  const adapted = adaptValueForElement(el, nextValue);

  if (el instanceof HTMLSelectElement) {
    el.value = adapted;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }

  if (
    insertAtCaret &&
    (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) &&
    el.value.length > 0 &&
    typeof el.selectionStart === 'number' &&
    typeof el.selectionEnd === 'number'
  ) {
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const updated = `${el.value.slice(0, start)}${adapted}${el.value.slice(end)}`;
    const proto =
      el instanceof HTMLTextAreaElement
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (nativeSetter) {
      nativeSetter.call(el, updated);
    } else {
      el.value = updated;
    }
    const caret = start + adapted.length;
    try {
      el.setSelectionRange(caret, caret);
    } catch {
      // Ignore types without selectionRange
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }

  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;

  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (nativeSetter) {
    nativeSetter.call(el, adapted);
  } else {
    (el as HTMLInputElement | HTMLTextAreaElement).value = adapted;
  }

  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function highlightFilledElement(el: EditableTargetElement): void {
  const prevOutline = el.style.outline;
  const prevTransition = el.style.transition;
  el.style.transition = 'outline 180ms ease';
  el.style.outline = '2px solid rgba(139, 92, 246, 0.75)';
  window.setTimeout(() => {
    el.style.outline = prevOutline;
    el.style.transition = prevTransition;
  }, 1500);
}

function isProtectedOrUnwritableElement(el: EditableTargetElement): string | null {
  if (!el.isConnected) {
    return 'Target input is no longer on the page.';
  }
  if (el.closest(`#${OVERLAY_HOST_ID}`)) {
    return 'Cannot insert into VaultX overlay.';
  }
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    if (
      el.disabled ||
      ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.readOnly)
    ) {
      return 'Target input is disabled or read-only.';
    }
  }

  const rawType =
    el instanceof HTMLInputElement
      ? (el.type || 'text').toLowerCase()
      : isContentEditableElement(el)
        ? 'textarea'
        : el.tagName.toLowerCase();

  if (el instanceof HTMLInputElement && IGNORED_INPUT_TYPES.has(rawType)) {
    return `Input type "${rawType}" does not accept text autofill.`;
  }

  const label =
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
      ? extractLabelText(el)
      : el.getAttribute('aria-label') ?? '';

  const guard = evaluateBlockedField({
    type: rawType,
    autocomplete: el.getAttribute('autocomplete') ?? '',
    label,
    name: el.getAttribute('name') ?? '',
    id: el.id ?? '',
    placeholder:
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
        ? el.placeholder ?? ''
        : el.getAttribute('data-placeholder') ?? '',
    ariaLabel: el.getAttribute('aria-label') ?? '',
  });

  if (guard.isBlocked) {
    return `Blocked: protected ${guard.blockReason ?? 'sensitive'} fields are never autofilled.`;
  }

  return null;
}

export function isFillableFormElement(node: Element | null): node is EditableTargetElement {
  if (!node) return false;
  if (node.closest(`#${OVERLAY_HOST_ID}`)) return false;

  if (
    node instanceof HTMLInputElement ||
    node instanceof HTMLTextAreaElement ||
    node instanceof HTMLSelectElement
  ) {
    if (
      node instanceof HTMLInputElement &&
      IGNORED_INPUT_TYPES.has((node.type || 'text').toLowerCase())
    ) {
      return false;
    }
    return !node.disabled;
  }

  return isContentEditableElement(node);
}

export function insertValueIntoElement(
  el: EditableTargetElement | null,
  value: string,
  options: { insertAtCaret?: boolean } = {},
): { ok: true; data: ActiveInsertResult } | { ok: false; error: string } {
  if (!el) {
    return {
      ok: false,
      error: 'No input field is focused on the page. Click inside a webpage text box first.',
    };
  }

  const blockReason = isProtectedOrUnwritableElement(el);
  if (blockReason) {
    return { ok: false, error: blockReason };
  }

  try {
    setNativeElementValue(el, value, Boolean(options.insertAtCaret));
    highlightFilledElement(el);
    const labelText =
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement
        ? extractLabelText(el)
        : '';

    const targetLabel =
      labelText ||
      el.getAttribute('aria-label') ||
      (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.placeholder : '') ||
      el.getAttribute('name') ||
      el.id ||
      (isContentEditableElement(el) ? 'Rich Text Editor' : el.tagName.toLowerCase());

    return {
      ok: true,
      data: {
        targetLabel,
        tagName: el.tagName.toLowerCase(),
        type:
          el instanceof HTMLInputElement
            ? (el.type || 'text').toLowerCase()
            : isContentEditableElement(el)
              ? 'contenteditable'
              : el.tagName.toLowerCase(),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to insert value into field.',
    };
  }
}

export function fillApprovedFormFields(
  items: AutofillFillItem[],
  elementMap: Map<string, TrackedFormElement>,
): AutofillExecutionResult {
  const filledElementKeys: string[] = [];
  const errors: string[] = [];
  let skippedCount = 0;

  for (const item of items) {
    const el = elementMap.get(item.elementKey);
    if (!el) {
      skippedCount += 1;
      errors.push(`Element ${item.elementKey} is no longer on the page.`);
      continue;
    }

    const blockError = isProtectedOrUnwritableElement(el);
    if (blockError) {
      skippedCount += 1;
      errors.push(blockError);
      continue;
    }

    try {
      setNativeElementValue(el, item.value, false);
      highlightFilledElement(el);
      filledElementKeys.push(item.elementKey);
    } catch (err) {
      skippedCount += 1;
      errors.push(err instanceof Error ? err.message : 'Failed to update input value.');
    }
  }

  return {
    filledCount: filledElementKeys.length,
    skippedCount,
    filledElementKeys,
    errors,
  };
}
