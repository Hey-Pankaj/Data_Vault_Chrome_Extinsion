import { IGNORED_INPUT_TYPES } from '../constants';
import { classifyFormType, evaluateBlockedField } from '../services/autofillMatcher';
import type { DetectedFieldOption, DetectedFormField, FormCategoryHint } from '../types';

export type TrackedFormElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export const OVERLAY_HOST_ID = 'pdv-autofill-overlay-host';

function isElementVisible(el: HTMLElement): boolean {
  if (el.hidden) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 || rect.height > 0 || el.offsetParent !== null;
}

function cleanText(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim();
}

export function extractLabelText(el: TrackedFormElement): string {
  // 1. Explicit <label for="id">
  if (el.id) {
    try {
      const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (explicit) {
        const txt = cleanText(explicit.textContent);
        if (txt) return txt;
      }
    } catch {
      // Ignore invalid CSS selector edge cases
    }
  }

  // 2. Ancestor <label>
  const parentLabel = el.closest('label');
  if (parentLabel) {
    const clone = parentLabel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('input, textarea, select').forEach((n) => n.remove());
    const txt = cleanText(clone.textContent);
    if (txt) return txt;
  }

  // 3. aria-labelledby
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => cleanText(document.getElementById(id)?.textContent))
      .filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
  }

  // 4. aria-label
  const aria = cleanText(el.getAttribute('aria-label'));
  if (aria) return aria;

  // 5. Nearby table cell / form group label
  const td = el.closest('td');
  if (td?.previousElementSibling) {
    const prevTxt = cleanText(td.previousElementSibling.textContent);
    if (prevTxt && prevTxt.length < 80) return prevTxt;
  }

  const wrapper = el.closest('div, fieldset, li, section, p');
  if (wrapper) {
    const labelLike = wrapper.querySelector('label, legend, .label, [class*="label"]');
    if (labelLike && !labelLike.contains(el)) {
      const txt = cleanText(labelLike.textContent);
      if (txt && txt.length < 90) return txt;
    }
    const prevSibling = el.previousElementSibling;
    if (prevSibling && !['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(prevSibling.tagName)) {
      const txt = cleanText(prevSibling.textContent);
      if (txt && txt.length < 80) return txt;
    }
  }

  return '';
}

function extractContextText(el: TrackedFormElement): string {
  const parts: string[] = [];
  const fieldset = el.closest('fieldset');
  const legend = fieldset?.querySelector('legend');
  if (legend) parts.push(cleanText(legend.textContent));

  const form = el.closest('form');
  const heading = form?.querySelector('h1, h2, h3, h4');
  if (heading) parts.push(cleanText(heading.textContent));

  return parts.filter(Boolean).join(' ').slice(0, 140);
}

export interface DomScanOutput {
  url: string;
  pageTitle: string;
  formType: FormCategoryHint;
  fields: DetectedFormField[];
  elementMap: Map<string, TrackedFormElement>;
}

export function scanDocumentForms(): DomScanOutput {
  const elementMap = new Map<string, TrackedFormElement>();
  const fields: DetectedFormField[] = [];

  const candidates = Array.from(
    document.querySelectorAll<TrackedFormElement>('input, textarea, select'),
  );

  let index = 0;
  for (const el of candidates) {
    // Skip elements inside our own extension UI
    if (el.closest(`#${OVERLAY_HOST_ID}`)) continue;
    if (el.disabled) continue;

    const tagName = el.tagName.toLowerCase() as DetectedFormField['tagName'];
    const rawType =
      tagName === 'input'
        ? ((el as HTMLInputElement).type || 'text').toLowerCase()
        : tagName;

    if (tagName === 'input' && IGNORED_INPUT_TYPES.has(rawType)) {
      continue;
    }
    if (!isElementVisible(el)) continue;

    const isReadOnly =
      (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.readOnly;

    const label = extractLabelText(el);
    const placeholder =
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
        ? cleanText(el.placeholder)
        : '';
    const ariaLabel = cleanText(el.getAttribute('aria-label'));
    const autocomplete = cleanText(el.getAttribute('autocomplete'));
    const name = cleanText(el.getAttribute('name'));
    const id = cleanText(el.id);
    const contextText = extractContextText(el);

    const blockEval = isReadOnly
      ? { isBlocked: true as const, blockReason: 'readonly' as const }
      : evaluateBlockedField({
          type: rawType,
          autocomplete,
          label,
          name,
          id,
          placeholder,
          ariaLabel,
        });

    let options: DetectedFieldOption[] | undefined;
    if (el instanceof HTMLSelectElement) {
      options = Array.from(el.options).map((opt) => ({
        value: opt.value,
        label: cleanText(opt.textContent),
      }));
    }

    const elementKey = `pdv-el-${index++}`;
    elementMap.set(elementKey, el);

    fields.push({
      elementKey,
      tagName,
      type: rawType,
      name,
      id,
      label,
      placeholder,
      ariaLabel,
      autocomplete,
      contextText,
      // Security: never read existing values of blocked fields
      currentValue: blockEval.isBlocked ? '' : el.value,
      options,
      isBlocked: blockEval.isBlocked,
      blockReason: blockEval.blockReason,
    });
  }

  const url = window.location.href;
  const pageTitle = document.title;
  const formType = classifyFormType(url, pageTitle, fields);

  return {
    url,
    pageTitle,
    formType,
    fields,
    elementMap,
  };
}
