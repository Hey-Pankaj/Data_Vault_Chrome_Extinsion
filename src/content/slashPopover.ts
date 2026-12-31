import type { VaultSnippet } from '../types';
import { insertValueIntoElement, isContentEditableElement, type EditableTargetElement } from './domFiller';

export const SLASH_POPOVER_HOST_ID = 'vaultx-slash-popover-host';

const SLASH_CSS = `
  :host {
    all: initial;
    position: fixed;
    z-index: 2147483646;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  .box {
    width: 340px;
    max-width: calc(100vw - 20px);
    background: #0d0d16;
    border: 1px solid rgba(139, 92, 246, 0.35);
    border-radius: 12px;
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.7);
    overflow: hidden;
    color: #f4f4f5;
  }
  .head {
    padding: 6px 10px;
    font-size: 10px;
    font-weight: 600;
    color: #a1a1aa;
    background: #121220;
    border-bottom: 1px solid rgba(255,255,255,0.07);
    display: flex;
    justify-content: space-between;
  }
  .list {
    max-height: 210px;
    overflow-y: auto;
    padding: 4px;
  }
  .row {
    width: 100%;
    text-align: left;
    border: 1px solid transparent;
    background: transparent;
    color: inherit;
    border-radius: 8px;
    padding: 7px 9px;
    cursor: pointer;
    display: block;
  }
  .row.active {
    background: rgba(139, 92, 246, 0.18);
    border-color: rgba(139, 92, 246, 0.35);
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 12px;
    font-weight: 500;
  }
  .code {
    font-size: 10px;
    color: #c4b5fd;
    background: rgba(139, 92, 246, 0.15);
    padding: 1px 6px;
    border-radius: 5px;
  }
  .preview {
    font-size: 11px;
    color: #a1a1aa;
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

export function hideSlashPopover(): void {
  document.getElementById(SLASH_POPOVER_HOST_ID)?.remove();
}

export function extractTrailingSlashToken(
  el: EditableTargetElement,
): { prefix: string; startOffset: number; endOffset: number } | null {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const pos = el.selectionStart ?? el.value.length;
    const before = el.value.slice(0, pos);
    const match = before.match(/(?:^|\s)(\/[a-z0-9_-]{1,24})$/i);
    if (!match) return null;
    const prefix = match[1];
    return {
      prefix,
      startOffset: pos - prefix.length,
      endOffset: pos,
    };
  }

  if (isContentEditableElement(el)) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode)) return null;
    const range = sel.getRangeAt(0);
    if (range.startContainer.nodeType !== Node.TEXT_NODE) return null;
    const textBefore = (range.startContainer.textContent ?? '').slice(0, range.startOffset);
    const match = textBefore.match(/(?:^|\s)(\/[a-z0-9_-]{1,24})$/i);
    if (!match) return null;
    const prefix = match[1];
    return {
      prefix,
      startOffset: range.startOffset - prefix.length,
      endOffset: range.startOffset,
    };
  }

  return null;
}

export function applySlashSnippetReplacement(
  el: EditableTargetElement,
  startOffset: number,
  endOffset: number,
  snippetContent: string,
): boolean {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const nextValue =
      el.value.slice(0, startOffset) + snippetContent + el.value.slice(endOffset);
    const res = insertValueIntoElement(el, nextValue, { insertAtCaret: false });
    if (res.ok) {
      const caretPos = startOffset + snippetContent.length;
      try {
        el.setSelectionRange(caretPos, caretPos);
      } catch {
        // Ignore input types without selectionRange
      }
    }
    return res.ok;
  }

  if (isContentEditableElement(el)) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const activeRange = sel.getRangeAt(0);
      if (activeRange.startContainer.nodeType === Node.TEXT_NODE) {
        const replaceRange = document.createRange();
        replaceRange.setStart(activeRange.startContainer, startOffset);
        replaceRange.setEnd(activeRange.startContainer, endOffset);
        sel.removeAllRanges();
        sel.addRange(replaceRange);
        const res = insertValueIntoElement(el, snippetContent, { insertAtCaret: true });
        return res.ok;
      }
    }
  }

  return false;
}

export function showSlashPopover(params: {
  target: HTMLInputElement | HTMLTextAreaElement | HTMLElement;
  startOffset: number;
  endOffset: number;
  snippets: VaultSnippet[];
  onPicked: (snippet: VaultSnippet) => void;
}): void {
  hideSlashPopover();
  if (params.snippets.length === 0) return;

  const rect = params.target.getBoundingClientRect();
  const host = document.createElement('div');
  host.id = SLASH_POPOVER_HOST_ID;

  const topPos = Math.min(window.innerHeight - 240, Math.max(8, rect.bottom + 6));
  const leftPos = Math.min(window.innerWidth - 352, Math.max(8, rect.left));
  host.style.top = `${topPos}px`;
  host.style.left = `${leftPos}px`;

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = SLASH_CSS;
  shadow.appendChild(style);

  const box = document.createElement('div');
  box.className = 'box';

  const head = document.createElement('div');
  head.className = 'head';
  const leftHead = document.createElement('span');
  leftHead.textContent = 'VaultX Snippets';
  const rightHead = document.createElement('span');
  rightHead.textContent = 'Enter/Tab insert · Esc dismiss';
  head.append(leftHead, rightHead);

  const list = document.createElement('div');
  list.className = 'list';

  let selectedIndex = 0;

  const selectSnippet = (snip: VaultSnippet) => {
    const ok = applySlashSnippetReplacement(
      params.target,
      params.startOffset,
      params.endOffset,
      snip.content,
    );
    cleanup();
    if (ok) {
      params.onPicked(snip);
    }
  };

  const renderRows = () => {
    list.replaceChildren();
    params.snippets.forEach((snip, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = idx === selectedIndex ? 'row active' : 'row';

      const topRow = document.createElement('div');
      topRow.className = 'top';
      const title = document.createElement('span');
      title.textContent = snip.title;
      const code = document.createElement('span');
      code.className = 'code';
      code.textContent = snip.shortcut;
      topRow.append(title, code);

      const preview = document.createElement('div');
      preview.className = 'preview';
      preview.textContent = snip.content;

      btn.append(topRow, preview);
      btn.addEventListener('mouseenter', () => {
        selectedIndex = idx;
        renderRows();
      });
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectSnippet(snip);
      });

      list.appendChild(btn);
    });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!document.getElementById(SLASH_POPOVER_HOST_ID)) {
      cleanup();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanup();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = (selectedIndex + 1) % params.snippets.length;
      renderRows();
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = (selectedIndex - 1 + params.snippets.length) % params.snippets.length;
      renderRows();
      return;
    }

    if ((e.key === 'Enter' || e.key === 'Tab') && params.snippets[selectedIndex]) {
      e.preventDefault();
      e.stopPropagation();
      selectSnippet(params.snippets[selectedIndex]);
    }
  };

  const onBlur = () => {
    window.setTimeout(() => {
      if (document.activeElement !== params.target) {
        cleanup();
      }
    }, 120);
  };

  const cleanup = () => {
    document.removeEventListener('keydown', onKeyDown, true);
    params.target.removeEventListener('blur', onBlur);
    hideSlashPopover();
  };

  document.addEventListener('keydown', onKeyDown, true);
  params.target.addEventListener('blur', onBlur);

  renderRows();
  box.append(head, list);
  shadow.appendChild(box);
  document.documentElement.appendChild(host);
}
