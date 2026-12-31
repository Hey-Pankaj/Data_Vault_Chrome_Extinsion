import type { AutofillFillItem, AutofillSuggestion, PageScanResult } from '../types';
import { maskSensitiveValue } from '../utils';
import { OVERLAY_HOST_ID } from './domScanner';

export interface OverlayCallbacks {
  onApplyFill: (items: AutofillFillItem[], confirmSensitive: boolean) => Promise<void>;
  onOpenPopupOrDashboard: () => void;
}

const OVERLAY_STYLES = `
  :host {
    all: initial;
    position: fixed;
    right: 18px;
    bottom: 18px;
    z-index: 2147483647;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  .panel {
    width: 372px;
    max-width: calc(100vw - 32px);
    max-height: 520px;
    display: flex;
    flex-direction: column;
    border-radius: 16px;
    background: #0d0d16;
    color: #f4f4f5;
    border: 1px solid rgba(139, 92, 246, 0.35);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
    overflow: hidden;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 14px;
    background: #121220;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  }
  .title-wrap {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .title {
    font-size: 13px;
    font-weight: 600;
    color: #fafafa;
  }
  .subtitle {
    font-size: 11px;
    color: #a1a1aa;
  }
  .close-btn {
    border: none;
    background: transparent;
    color: #a1a1aa;
    font-size: 16px;
    cursor: pointer;
    padding: 4px 8px;
    border-radius: 8px;
  }
  .close-btn:hover {
    background: rgba(255,255,255,0.08);
    color: #fff;
  }
  .body {
    padding: 12px 14px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .notice {
    font-size: 11px;
    line-height: 1.45;
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(139, 92, 246, 0.12);
    border: 1px solid rgba(139, 92, 246, 0.25);
    color: #ddd6fe;
  }
  .warn {
    font-size: 11px;
    line-height: 1.45;
    padding: 10px 12px;
    border-radius: 10px;
    background: rgba(245, 158, 11, 0.12);
    border: 1px solid rgba(245, 158, 11, 0.3);
    color: #fde68a;
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 10px;
    background: #141422;
    border: 1px solid rgba(255,255,255,0.07);
  }
  .row input[type="checkbox"] {
    margin-top: 2px;
    accent-color: #8b5cf6;
  }
  .row-meta {
    flex: 1;
    min-width: 0;
  }
  .row-label {
    font-size: 12px;
    font-weight: 500;
    color: #f4f4f5;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .badge {
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.14);
    color: #6ee7b7;
  }
  .badge-sens {
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.15);
    color: #fcd34d;
  }
  .row-val {
    font-size: 11px;
    color: #c4b5fd;
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 14px;
    background: #0a0a12;
    border-top: 1px solid rgba(255,255,255,0.08);
  }
  .btn {
    border: none;
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }
  .btn-primary {
    background: linear-gradient(90deg, #7c3aed, #2563eb);
    color: #fff;
  }
  .btn-primary:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .btn-secondary {
    background: #1a1a2b;
    color: #d4d4d8;
    border: 1px solid rgba(255,255,255,0.1);
  }
`;

export function hideAutofillOverlay(): void {
  const existing = document.getElementById(OVERLAY_HOST_ID);
  existing?.remove();
}

export function showAutofillOverlay(
  scanResult: PageScanResult,
  isLocked: boolean,
  requireSensitiveConfirmation: boolean,
  callbacks: OverlayCallbacks,
): void {
  hideAutofillOverlay();

  const host = document.createElement('div');
  host.id = OVERLAY_HOST_ID;
  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = OVERLAY_STYLES;
  shadow.appendChild(styleEl);

  const panel = document.createElement('div');
  panel.className = 'panel';

  // Header
  const header = document.createElement('div');
  header.className = 'header';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'title-wrap';
  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = 'Personal Data Vault · Smart Autofill';
  const subtitle = document.createElement('div');
  subtitle.className = 'subtitle';
  subtitle.textContent = `${scanResult.domain} · Never auto-submits forms`;
  titleWrap.append(title, subtitle);

  const closeBtn = document.createElement('button');
  closeBtn.className = 'close-btn';
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', 'Close autofill suggestions');
  closeBtn.addEventListener('click', hideAutofillOverlay);

  header.append(titleWrap, closeBtn);
  panel.appendChild(header);

  const body = document.createElement('div');
  body.className = 'body';

  if (isLocked) {
    const lockMsg = document.createElement('div');
    lockMsg.className = 'warn';
    lockMsg.textContent =
      'Your Personal Data Vault is currently locked. Click the extension icon (Alt+Shift+V) and enter your PIN to view autofill suggestions.';
    body.appendChild(lockMsg);

    const footer = document.createElement('div');
    footer.className = 'footer';
    const dismissBtn = document.createElement('button');
    dismissBtn.className = 'btn btn-secondary';
    dismissBtn.type = 'button';
    dismissBtn.textContent = 'Dismiss';
    dismissBtn.addEventListener('click', hideAutofillOverlay);

    const openBtn = document.createElement('button');
    openBtn.className = 'btn btn-primary';
    openBtn.type = 'button';
    openBtn.textContent = 'Open Vault Dashboard';
    openBtn.addEventListener('click', () => {
      callbacks.onOpenPopupOrDashboard();
      hideAutofillOverlay();
    });
    footer.append(dismissBtn, openBtn);
    panel.append(body, footer);
    shadow.appendChild(panel);
    document.documentElement.appendChild(host);
    return;
  }

  const matched = scanResult.suggestions.filter(
    (s) => !s.isBlocked && s.matchedFieldId && s.suggestedValue.trim().length > 0,
  );
  const selectedKeys = new Set(matched.filter((s) => s.approved).map((s) => s.elementKey));
  let confirmingSensitive = false;

  const renderBodyAndFooter = (footer: HTMLElement) => {
    body.replaceChildren();
    footer.replaceChildren();

    if (matched.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'notice';
      emptyMsg.textContent =
        scanResult.totalDetected === 0
          ? 'No fillable form inputs were detected on this page.'
          : `Detected ${scanResult.totalDetected} form field(s) (${scanResult.blockedCount} protected), but none matched your saved vault values yet.`;
      body.appendChild(emptyMsg);

      const close = document.createElement('button');
      close.className = 'btn btn-secondary';
      close.type = 'button';
      close.textContent = 'Close';
      close.addEventListener('click', hideAutofillOverlay);

      const review = document.createElement('button');
      review.className = 'btn btn-primary';
      review.type = 'button';
      review.textContent = 'Open Autofill Manager';
      review.addEventListener('click', () => {
        callbacks.onOpenPopupOrDashboard();
        hideAutofillOverlay();
      });

      footer.append(close, review);
      return;
    }

    if (scanResult.blockedCount > 0) {
      const blockedNote = document.createElement('div');
      blockedNote.className = 'notice';
      blockedNote.textContent = `${scanResult.blockedCount} sensitive auth/payment field(s) (passwords, OTP, card inputs) were automatically blocked.`;
      body.appendChild(blockedNote);
    }

    if (confirmingSensitive) {
      const selectedSensitive = matched.filter(
        (s) => selectedKeys.has(s.elementKey) && s.isSensitive,
      );
      const warnBox = document.createElement('div');
      warnBox.className = 'warn';
      warnBox.textContent = `Confirm filling ${selectedSensitive.length} sensitive personal field(s) into ${scanResult.domain}: ${selectedSensitive.map((s) => s.matchedFieldLabel).join(', ')}.`;
      body.appendChild(warnBox);

      const backBtn = document.createElement('button');
      backBtn.className = 'btn btn-secondary';
      backBtn.type = 'button';
      backBtn.textContent = 'Back';
      backBtn.addEventListener('click', () => {
        confirmingSensitive = false;
        renderBodyAndFooter(footer);
      });

      const confirmBtn = document.createElement('button');
      confirmBtn.className = 'btn btn-primary';
      confirmBtn.type = 'button';
      confirmBtn.textContent = 'Confirm & Fill';
      confirmBtn.addEventListener('click', async () => {
        const items: AutofillFillItem[] = matched
          .filter((s) => selectedKeys.has(s.elementKey))
          .map((s) => ({
            elementKey: s.elementKey,
            fieldId: s.matchedFieldId!,
            value: s.suggestedValue,
            isSensitive: s.isSensitive,
          }));
        await callbacks.onApplyFill(items, true);
        hideAutofillOverlay();
      });

      footer.append(backBtn, confirmBtn);
      return;
    }

    matched.forEach((s: AutofillSuggestion) => {
      const row = document.createElement('label');
      row.className = 'row';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedKeys.has(s.elementKey);
      cb.addEventListener('change', () => {
        if (cb.checked) selectedKeys.add(s.elementKey);
        else selectedKeys.delete(s.elementKey);
        fillBtn.disabled = selectedKeys.size === 0;
        fillBtn.textContent = `Autofill Selected (${selectedKeys.size})`;
      });

      const meta = document.createElement('div');
      meta.className = 'row-meta';

      const labelLine = document.createElement('div');
      labelLine.className = 'row-label';
      const labelTxt = document.createElement('span');
      labelTxt.textContent =
        s.detectedField.label || s.detectedField.placeholder || s.detectedField.name || 'Field';
      const confBadge = document.createElement('span');
      confBadge.className = 'badge';
      confBadge.textContent = `${s.confidence}%`;
      labelLine.append(labelTxt, confBadge);

      if (s.isSensitive) {
        const sensBadge = document.createElement('span');
        sensBadge.className = 'badge-sens';
        sensBadge.textContent = 'Sensitive';
        labelLine.appendChild(sensBadge);
      }

      const valLine = document.createElement('div');
      valLine.className = 'row-val';
      const preview = s.isSensitive ? maskSensitiveValue(s.suggestedValue) : s.suggestedValue;
      valLine.textContent = `${s.matchedFieldLabel}: ${preview}`;

      meta.append(labelLine, valLine);
      row.append(cb, meta);
      body.appendChild(row);
    });

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', hideAutofillOverlay);

    const fillBtn = document.createElement('button');
    fillBtn.className = 'btn btn-primary';
    fillBtn.type = 'button';
    fillBtn.disabled = selectedKeys.size === 0;
    fillBtn.textContent = `Autofill Selected (${selectedKeys.size})`;
    fillBtn.addEventListener('click', async () => {
      const selected = matched.filter((s) => selectedKeys.has(s.elementKey));
      const hasSensitive = selected.some((s) => s.isSensitive);
      if (requireSensitiveConfirmation && hasSensitive) {
        confirmingSensitive = true;
        renderBodyAndFooter(footer);
        return;
      }
      const items: AutofillFillItem[] = selected.map((s) => ({
        elementKey: s.elementKey,
        fieldId: s.matchedFieldId!,
        value: s.suggestedValue,
        isSensitive: s.isSensitive,
      }));
      await callbacks.onApplyFill(items, true);
      hideAutofillOverlay();
    });

    footer.append(cancelBtn, fillBtn);
  };

  const footer = document.createElement('div');
  footer.className = 'footer';
  renderBodyAndFooter(footer);

  panel.append(body, footer);
  shadow.appendChild(panel);
  document.documentElement.appendChild(host);
}
