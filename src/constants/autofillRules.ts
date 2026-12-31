import type { BlockedFieldReason } from '../types';

export interface BlockedPatternRule {
  reason: BlockedFieldReason;
  patterns: RegExp[];
}

/**
 * Security blocklist: fields matching these rules are NEVER autofilled
 * and never auto-read. Note that postal "pin code" / "pincode" is explicitly
 * excluded from auth PIN blocking when postal/zip context is present.
 */
export const BLOCKED_AUTOCOMPLETE_VALUES = new Set([
  'current-password',
  'new-password',
  'one-time-code',
  'cc-name',
  'cc-given-name',
  'cc-additional-name',
  'cc-family-name',
  'cc-number',
  'cc-exp',
  'cc-exp-month',
  'cc-exp-year',
  'cc-csc',
  'cc-type',
  'transaction-amount',
  'transaction-currency',
]);

export const POSTAL_PIN_REGEX = /\b(pin\s*code|pincode|postal\s*code|zip\s*code|zipcode|postcode)\b/i;

export const BLOCKED_FIELD_RULES: BlockedPatternRule[] = [
  {
    reason: 'password',
    patterns: [
      /\bpass(word|phrase|wd)\b/i,
      /\bconfirm[\s_-]*pass/i,
      /\bcurrent[\s_-]*pass/i,
      /\bnew[\s_-]*pass/i,
      /\bpwd\b/i,
    ],
  },
  {
    reason: 'otp',
    patterns: [
      /\botp\b/i,
      /\bone[\s_-]*time[\s_-]*(code|pass|pin)/i,
      /\bverification[\s_-]*code\b/i,
      /\bsecurity[\s_-]*code\b/i,
      /\b2fa\b/i,
      /\bmfa\b/i,
      /\btotp\b/i,
      /\bauth(entication)?[\s_-]*code\b/i,
      /\bcaptcha\b/i,
    ],
  },
  {
    reason: 'payment',
    patterns: [
      /\bcredit[\s_-]*card\b/i,
      /\bdebit[\s_-]*card\b/i,
      /\bcard[\s_-]*(number|no|num|holder|exp|expiry)\b/i,
      /\bcvv\b/i,
      /\bcvc\b/i,
      /\bccv\b/i,
      /\bexpir(ation|y)[\s_-]*(date|month|year)?\b/i,
      /\biban\b/i,
      /\bswift[\s_-]*code\b/i,
      /\brouting[\s_-]*number\b/i,
      /\bbank[\s_-]*account\b/i,
      /\baccount[\s_-]*number\b/i,
      /\bupi[\s_-]*(id|pin)\b/i,
      /\batm[\s_-]*pin\b/i,
      /\bmpin\b/i,
    ],
  },
  {
    reason: 'auth',
    patterns: [
      /\bpasscode\b/i,
      /\bsecret[\s_-]*(key|token|answer|question)\b/i,
      /\bapi[\s_-]*key\b/i,
      /\baccess[\s_-]*token\b/i,
      /\bsecurity[\s_-]*pin\b/i,
      /\btransaction[\s_-]*pin\b/i,
      /\bssn\b/i,
      /\bsocial[\s_-]*security\b/i,
    ],
  },
];

export const AUTOCOMPLETE_TO_FIELD_KEY: Record<string, string> = {
  'given-name': 'first_name',
  'additional-name': 'middle_name',
  'family-name': 'last_name',
  name: 'full_name',
  bday: 'date_of_birth',
  sex: 'gender',
  email: 'primary_email',
  tel: 'phone_number',
  'tel-national': 'phone_number',
  'address-line1': 'house_number',
  'address-line2': 'street',
  'street-address': 'street',
  'address-level2': 'city',
  'address-level1': 'state',
  'country-name': 'country',
  country: 'country',
  'postal-code': 'pin_code',
  'organization-title': 'current_role',
  url: 'portfolio',
};

export const IGNORED_INPUT_TYPES = new Set([
  'hidden',
  'submit',
  'button',
  'reset',
  'image',
  'file',
  'checkbox',
  'radio',
  'range',
  'color',
]);
