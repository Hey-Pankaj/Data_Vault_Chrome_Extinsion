import type {
  AutofillExecutionResult,
  AutofillFillItem,
  DetectedFormField,
  FormCategoryHint,
  PageScanResult,
} from './autofill';
import type { CommandPaletteItem } from './commandPalette';
import type { ProfileId } from './profiles';
import type { VaultLockState } from './security';
import type { ScreenId } from './vault';

export interface ActiveInsertResult {
  targetLabel: string;
  tagName: string;
  type: string;
}

export type RuntimeMessage =
  | { type: 'PING' }
  | { type: 'PREPARE_ACTIVE_TAB' }
  | { type: 'GET_LOCK_STATE' }
  | { type: 'TOUCH_ACTIVITY' }
  | { type: 'LOCK_VAULT' }
  | { type: 'UNLOCK_WITH_PIN'; pin: string }
  | { type: 'OPEN_DASHBOARD'; screen?: ScreenId }
  | { type: 'SCAN_ACTIVE_TAB'; openOverlay?: boolean }
  | { type: 'GET_LATEST_SCAN'; tabId?: number }
  | { type: 'SWITCH_ACTIVE_PROFILE'; profileId: ProfileId }
  | { type: 'SEARCH_COMMAND_PALETTE'; query: string }
  | { type: 'MATCH_SLASH_SNIPPETS'; prefix: string }
  | {
      type: 'RECORD_PALETTE_ACTION';
      itemId: string;
      itemKind: 'field' | 'snippet';
      action: 'copied' | 'autofilled';
      domain?: string;
    }
  | {
      type: 'INSERT_VALUE_INTO_ACTIVE_TAB';
      fieldId: string;
      itemKind?: 'field' | 'snippet';
      value: string;
      isSensitive: boolean;
      confirmSensitive: boolean;
    }
  | {
      type: 'APPLY_AUTOFILL';
      tabId: number;
      items: AutofillFillItem[];
      confirmSensitive: boolean;
    }
  | { type: 'REFRESH_AUTO_DETECT_SCRIPTS' }
  | {
      type: 'CONTENT_DETECTED_FIELDS';
      url: string;
      pageTitle: string;
      formType: FormCategoryHint;
      fields: DetectedFormField[];
      showOverlay: boolean;
    };

export type ContentMessage =
  | { type: 'CONTENT_PING' }
  | { type: 'SCAN_PAGE_DOM'; showOverlay?: boolean }
  | {
      type: 'INSERT_INTO_ACTIVE_ELEMENT';
      value: string;
      insertAtCaret?: boolean;
    }
  | {
      type: 'OPEN_COMMAND_PALETTE';
      isLocked: boolean;
      activeProfileName: string;
      items: CommandPaletteItem[];
      requireSensitiveConfirmation?: boolean;
      focusedFrameId?: number | null;
    }
  | {
      type: 'SHOW_SUGGESTION_OVERLAY';
      scanResult: PageScanResult;
      isLocked: boolean;
      requireSensitiveConfirmation: boolean;
    }
  | { type: 'FILL_APPROVED_FIELDS'; items: AutofillFillItem[] }
  | { type: 'HIDE_SUGGESTION_OVERLAY' };

export interface MessageResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export type ScanTabResponse = MessageResponse<PageScanResult>;
export type LockStateResponse = MessageResponse<VaultLockState>;
export type ApplyAutofillResponse = MessageResponse<AutofillExecutionResult>;
