import type { CommandPaletteItem } from '../types';
import { maskSensitiveValue } from '../utils';
import { splitHighlightSegments } from './paletteSearch';

export const PALETTE_HOST_ID = 'vaultx-command-palette-host';

export interface FloatingPaletteCallbacks {
  onSearch: (query: string) => Promise<CommandPaletteItem[]>;
  onCopyItem: (item: CommandPaletteItem) => Promise<void>;
  onInsertItem: (item: CommandPaletteItem) => Promise<boolean>;
  onOpenDashboard: () => void;
}

const PALETTE_CSS = `
  :host {
    all: initial;
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(5, 5, 10, 0.65);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 12vh;
  }
  .modal {
    width: 600px;
    max-width: calc(100vw - 24px);
    background: #0c0c14;
    border: 1px solid rgba(139, 92, 246, 0.35);
    border-radius: 16px;
    box-shadow: 0 28px 70px rgba(0, 0, 0, 0.78);
    overflow: hidden;
    color: #f4f4f5;
  }
  .top {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 16px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    background: #10101c;
  }
  .badge {
    font-size: 11px;
    font-weight: 600;
    color: #c4b5fd;
    background: rgba(139, 92, 246, 0.16);
    border: 1px solid rgba(139, 92, 246, 0.3);
    padding: 2px 8px;
    border-radius: 999px;
    white-space: nowrap;
  }
  .input {
    flex: 1;
    border: none;
    outline: none;
    background: transparent;
    color: #fafafa;
    font-size: 14px;
  }
  .input::placeholder { color: #71717a; }
  .list {
    max-height: 360px;
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 10px;
    cursor: pointer;
    border: 1px solid transparent;
    background: transparent;
    text-align: left;
    width: 100%;
    color: inherit;
  }
  .item.active {
    background: rgba(139, 92, 246, 0.16);
    border-color: rgba(139, 92, 246, 0.35);
  }
  .item-main {
    min-width: 0;
    flex: 1;
  }
  .item-title {
    font-size: 13px;
    font-weight: 500;
    color: #f4f4f5;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .item-sub {
    font-size: 11px;
    color: #a1a1aa;
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .kind-chip {
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 6px;
    background: rgba(59, 130, 246, 0.16);
    color: #93c5fd;
  }
  .sens-chip {
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 6px;
    background: rgba(245, 158, 11, 0.16);
    color: #fcd34d;
  }
  mark {
    background: rgba(139, 92, 246, 0.38);
    color: #fff;
    border-radius: 3px;
    padding: 0 2px;
  }
  .actions {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }
  .btn-mini {
    border: 1px solid rgba(255,255,255,0.1);
    background: #171726;
    color: #e4e4e7;
    font-size: 11px;
    padding: 4px 8px;
    border-radius: 7px;
    cursor: pointer;
  }
  .btn-mini:hover {
    border-color: rgba(139, 92, 246, 0.5);
  }
  .btn-confirm {
    border: 1px solid rgba(245, 158, 11, 0.45);
    background: rgba(245, 158, 11, 0.18);
    color: #fde68a;
  }
  .empty {
    padding: 28px 16px;
    text-align: center;
    font-size: 12px;
    color: #a1a1aa;
  }
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 14px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    background: #090910;
    font-size: 11px;
    color: #71717a;
  }
  .toast {
    padding: 8px 14px;
    background: rgba(16, 185, 129, 0.16);
    color: #6ee7b7;
    font-size: 12px;
    text-align: center;
  }
  .warn-banner {
    padding: 10px 14px;
    background: rgba(245, 158, 11, 0.14);
    border-bottom: 1px solid rgba(245, 158, 11, 0.25);
    color: #fde68a;
    font-size: 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
`;

function appendHighlightedText(container: HTMLElement, text: string, query: string): void {
  const segments = splitHighlightSegments(text, query);
  for (const seg of segments) {
    if (seg.highlight) {
      const m = document.createElement('mark');
      m.textContent = seg.text;
      container.appendChild(m);
    } else {
      container.appendChild(document.createTextNode(seg.text));
    }
  }
}

export function closeFloatingCommandPalette(): void {
  document.getElementById(PALETTE_HOST_ID)?.remove();
}

export function openFloatingCommandPalette(params: {
  isLocked: boolean;
  activeProfileName: string;
  initialItems: CommandPaletteItem[];
  hasFocusedInput: boolean;
  requireSensitiveConfirmation?: boolean;
  callbacks: FloatingPaletteCallbacks;
}): void {
  closeFloatingCommandPalette();

  const host = document.createElement('div');
  host.id = PALETTE_HOST_ID;
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = PALETTE_CSS;
  shadow.appendChild(style);

  const backdrop = document.createElement('div');
  backdrop.className = 'backdrop';
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeFloatingCommandPalette();
  });

  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-label', 'VaultX Universal Command Palette');

  const top = document.createElement('div');
  top.className = 'top';
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.textContent = `VaultX · ${params.activeProfileName}`;

  if (params.isLocked) {
    top.append(badge);
    const body = document.createElement('div');
    body.className = 'empty';
    body.textContent =
      'VaultX is locked. Open the extension icon (Alt+Shift+V) and enter your PIN to unlock.';

    const footer = document.createElement('div');
    footer.className = 'footer';
    const escHint = document.createElement('span');
    escHint.textContent = 'Esc to close';
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn-mini';
    openBtn.textContent = 'Open Dashboard';
    openBtn.addEventListener('click', () => {
      params.callbacks.onOpenDashboard();
      closeFloatingCommandPalette();
    });
    footer.append(escHint, openBtn);
    modal.append(top, body, footer);
    backdrop.appendChild(modal);
    shadow.appendChild(backdrop);
    document.documentElement.appendChild(host);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        document.removeEventListener('keydown', onKey, true);
        closeFloatingCommandPalette();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return;
  }

  const input = document.createElement('input');
  input.className = 'input';
  input.type = 'text';
  input.placeholder = 'Search fields, /shortcuts, tags, or snippets...';
  top.append(badge, input);

  const confirmSlot = document.createElement('div');
  const listEl = document.createElement('div');
  listEl.className = 'list';

  const footer = document.createElement('div');
  footer.className = 'footer';
  const hints = document.createElement('span');
  hints.textContent = params.hasFocusedInput
    ? '↑↓ Navigate · Enter Copy · Shift+Enter Insert · Esc Close'
    : '↑↓ Navigate · Enter Copy · Esc Close';
  const countEl = document.createElement('span');
  footer.append(hints, countEl);

  modal.append(top, confirmSlot, listEl, footer);
  backdrop.appendChild(modal);
  shadow.appendChild(backdrop);
  document.documentElement.appendChild(host);

  let items = [...params.initialItems];
  let selectedIndex = 0;
  let currentQuery = '';
  let debounceTimer: number | null = null;
  let pendingSensitiveItem: CommandPaletteItem | null = null;

  const copyTextLocally = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
  };

  const triggerCopy = async (item: CommandPaletteItem) => {
    await copyTextLocally(item.value);
    await params.callbacks.onCopyItem(item);
    listEl.replaceChildren();
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = `Copied "${item.title}" to clipboard`;
    listEl.appendChild(toast);
    window.setTimeout(closeFloatingCommandPalette, 450);
  };

  const renderConfirmSlot = () => {
    confirmSlot.replaceChildren();
    if (!pendingSensitiveItem) return;

    const item = pendingSensitiveItem;
    const banner = document.createElement('div');
    banner.className = 'warn-banner';

    const msg = document.createElement('span');
    msg.textContent = `Confirm inserting sensitive field "${item.title}" into this page?`;

    const btnGroup = document.createElement('div');
    btnGroup.className = 'actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-mini';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => {
      pendingSensitiveItem = null;
      renderConfirmSlot();
    });

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'btn-mini btn-confirm';
    okBtn.textContent = 'Confirm Insert';
    okBtn.addEventListener('click', () => {
      pendingSensitiveItem = null;
      void executeInsert(item);
    });

    btnGroup.append(cancelBtn, okBtn);
    banner.append(msg, btnGroup);
    confirmSlot.appendChild(banner);
  };

  const executeInsert = async (item: CommandPaletteItem) => {
    const ok = await params.callbacks.onInsertItem(item);
    if (ok) {
      closeFloatingCommandPalette();
    } else {
      await triggerCopy(item);
    }
  };

  const triggerInsert = async (item: CommandPaletteItem) => {
    if (item.isSensitive && params.requireSensitiveConfirmation) {
      pendingSensitiveItem = item;
      renderConfirmSlot();
      return;
    }
    await executeInsert(item);
  };

  const renderList = () => {
    listEl.replaceChildren();
    countEl.textContent = `${items.length} result${items.length === 1 ? '' : 's'}`;

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = currentQuery
        ? `No fields or snippets match "${currentQuery}".`
        : 'No saved fields or snippets in this profile yet.';
      listEl.appendChild(empty);
      return;
    }

    items.forEach((item, idx) => {
      const btn = document.createElement('div');
      btn.className = idx === selectedIndex ? 'item active' : 'item';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(idx === selectedIndex));

      const main = document.createElement('div');
      main.className = 'item-main';

      const titleRow = document.createElement('div');
      titleRow.className = 'item-title';
      const titleSpan = document.createElement('span');
      appendHighlightedText(titleSpan, item.title, currentQuery);
      titleRow.appendChild(titleSpan);

      const kindChip = document.createElement('span');
      kindChip.className = 'kind-chip';
      kindChip.textContent = item.kind === 'snippet' ? item.shortcut || 'Snippet' : item.subtitle;
      titleRow.appendChild(kindChip);

      if (item.isSensitive) {
        const sens = document.createElement('span');
        sens.className = 'sens-chip';
        sens.textContent = 'Sensitive';
        titleRow.appendChild(sens);
      }

      const subRow = document.createElement('div');
      subRow.className = 'item-sub';
      const previewValue = item.isSensitive ? maskSensitiveValue(item.value) : item.value;
      appendHighlightedText(subRow, previewValue, currentQuery);

      main.append(titleRow, subRow);

      const actions = document.createElement('div');
      actions.className = 'actions';

      if (params.hasFocusedInput) {
        const insBtn = document.createElement('button');
        insBtn.type = 'button';
        insBtn.className = 'btn-mini';
        insBtn.textContent = 'Insert';
        insBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          void triggerInsert(item);
        });
        actions.appendChild(insBtn);
      }

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn-mini';
      copyBtn.textContent = 'Copy';
      copyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        void triggerCopy(item);
      });
      actions.appendChild(copyBtn);

      btn.append(main, actions);
      btn.addEventListener('mouseenter', () => {
        selectedIndex = idx;
        renderList();
      });
      btn.addEventListener('click', () => {
        void triggerCopy(item);
      });

      listEl.appendChild(btn);
    });

    const activeEl = listEl.children[selectedIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView?.({ block: 'nearest' });
  };

  input.addEventListener('input', () => {
    currentQuery = input.value;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(async () => {
      items = await params.callbacks.onSearch(currentQuery);
      selectedIndex = 0;
      renderList();
    }, 60);
  });

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!document.getElementById(PALETTE_HOST_ID)) {
      document.removeEventListener('keydown', handleKeyDown, true);
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      document.removeEventListener('keydown', handleKeyDown, true);
      closeFloatingCommandPalette();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length > 0) {
        selectedIndex = (selectedIndex + 1) % items.length;
        renderList();
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) {
        selectedIndex = (selectedIndex - 1 + items.length) % items.length;
        renderList();
      }
      return;
    }

    if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      const selected = items[selectedIndex];
      if (e.shiftKey && params.hasFocusedInput) {
        void triggerInsert(selected);
      } else {
        void triggerCopy(selected);
      }
    }
  };

  document.addEventListener('keydown', handleKeyDown, true);
  renderList();
  window.setTimeout(() => input.focus(), 10);
}
