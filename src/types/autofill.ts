import type { CategoryId } from './vault';

export type FormCategoryHint =
  | 'registration'
  | 'job_application'
  | 'college'
  | 'contact'
  | 'generic';

export type BlockedFieldReason =
  | 'password'
  | 'payment'
  | 'otp'
  | 'auth'
  | 'readonly';

export interface DetectedFieldOption {
  value: string;
  label: string;
}

export interface DetectedFormField {
  elementKey: string;
  tagName: 'input' | 'textarea' | 'select';
  type: string;
  name: string;
  id: string;
  label: string;
  placeholder: string;
  ariaLabel: string;
  autocomplete: string;
  contextText: string;
  currentValue: string;
  options?: DetectedFieldOption[];
  isBlocked: boolean;
  blockReason?: BlockedFieldReason;
}

export interface AutofillSuggestion {
  elementKey: string;
  detectedField: DetectedFormField;
  matchedFieldId: string | null;
  matchedFieldLabel: string | null;
  matchedCategoryId: CategoryId | null;
  suggestedValue: string;
  confidence: number;
  matchReason: string;
  isSensitive: boolean;
  isBlocked: boolean;
  blockReason?: BlockedFieldReason;
  approved: boolean;
}

export interface PageScanResult {
  tabId: number;
  url: string;
  domain: string;
  pageTitle: string;
  formType: FormCategoryHint;
  scannedAt: string;
  totalDetected: number;
  blockedCount: number;
  fields: DetectedFormField[];
  suggestions: AutofillSuggestion[];
  permissionError?: string;
}

export interface AutofillFillItem {
  elementKey: string;
  fieldId: string;
  value: string;
  isSensitive: boolean;
}

export interface AutofillExecutionResult {
  filledCount: number;
  skippedCount: number;
  filledElementKeys: string[];
  errors: string[];
}
