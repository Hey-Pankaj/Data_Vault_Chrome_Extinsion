import {
  AUTOCOMPLETE_TO_FIELD_KEY,
  BLOCKED_AUTOCOMPLETE_VALUES,
  BLOCKED_FIELD_RULES,
  POSTAL_PIN_REGEX,
} from '../constants';
import type {
  AutofillSuggestion,
  BlockedFieldReason,
  DetectedFormField,
  FormCategoryHint,
  VaultField,
} from '../types';
import { normalizeText, toIsoDateInputValue, tokenize } from '../utils';

export function evaluateBlockedField(
  field: Pick<
    DetectedFormField,
    'type' | 'autocomplete' | 'label' | 'name' | 'id' | 'placeholder' | 'ariaLabel'
  >,
): { isBlocked: boolean; blockReason?: BlockedFieldReason } {
  if (field.type.toLowerCase() === 'password') {
    return { isBlocked: true, blockReason: 'password' };
  }

  const ac = field.autocomplete.toLowerCase().trim();
  if (ac && BLOCKED_AUTOCOMPLETE_VALUES.has(ac)) {
    if (ac.includes('password')) return { isBlocked: true, blockReason: 'password' };
    if (ac === 'one-time-code') return { isBlocked: true, blockReason: 'otp' };
    return { isBlocked: true, blockReason: 'payment' };
  }

  const combined = [field.label, field.name, field.id, field.placeholder, field.ariaLabel]
    .filter(Boolean)
    .join(' ');

  const isPostalPin = POSTAL_PIN_REGEX.test(combined);

  for (const rule of BLOCKED_FIELD_RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(combined)) {
        if (isPostalPin && (rule.reason === 'auth' || rule.reason === 'payment')) {
          continue;
        }
        return { isBlocked: true, blockReason: rule.reason };
      }
    }
  }

  return { isBlocked: false };
}

export function classifyFormType(
  url: string,
  pageTitle: string,
  fields: DetectedFormField[],
): FormCategoryHint {
  const signal = normalizeText(
    `${url} ${pageTitle} ${fields.map((f) => `${f.label} ${f.name} ${f.placeholder}`).join(' ')}`,
  );

  if (
    /\b(college|university|cgpa|gpa|semester|branch|graduation|student|admission|academic)\b/.test(
      signal,
    )
  ) {
    return 'college';
  }
  if (
    /\b(resume|cv|github|linkedin|portfolio|job|career|application|applicant|experience|role|skills|summary)\b/.test(
      signal,
    )
  ) {
    return 'job_application';
  }
  if (/\b(register|signup|sign up|create account|registration|enroll)\b/.test(signal)) {
    return 'registration';
  }
  if (/\b(contact us|get in touch|message|inquiry|feedback|support)\b/.test(signal)) {
    return 'contact';
  }
  return 'generic';
}

interface CandidateScore {
  field: VaultField;
  score: number;
  reason: string;
}

function buildEffectiveVaultFields(vaultFields: VaultField[]): VaultField[] {
  const populated = vaultFields.filter((f) => f.value.trim().length > 0);
  const hasFullName = populated.some((f) => f.key === 'full_name');
  if (hasFullName) return populated;

  const first = populated.find((f) => f.key === 'first_name')?.value.trim();
  const middle = populated.find((f) => f.key === 'middle_name')?.value.trim();
  const last = populated.find((f) => f.key === 'last_name')?.value.trim();
  const combined = [first, middle, last].filter(Boolean).join(' ').trim();

  if (!combined) return populated;
  const fullNameTemplate = vaultFields.find((f) => f.key === 'full_name');
  if (!fullNameTemplate) return populated;

  return [
    ...populated,
    {
      ...fullNameTemplate,
      value: combined,
    },
  ];
}

function scoreFieldMatch(detected: DetectedFormField, vaultField: VaultField): CandidateScore | null {
  const ac = detected.autocomplete.toLowerCase().trim();
  const mappedKey = ac ? AUTOCOMPLETE_TO_FIELD_KEY[ac] : undefined;
  if (
    mappedKey &&
    (mappedKey === vaultField.key ||
      (mappedKey === 'current_role' && vaultField.key === 'professional_summary'))
  ) {
    return {
      field: vaultField,
      score: 96,
      reason: `Matched autocomplete="${ac}"`,
    };
  }

  const labelNorm = normalizeText(detected.label);
  const placeholderNorm = normalizeText(detected.placeholder);
  const ariaNorm = normalizeText(detected.ariaLabel);
  const nameIdNorm = normalizeText(`${detected.name} ${detected.id}`);
  const contextNorm = normalizeText(detected.contextText);

  if (
    vaultField.key === 'full_name' &&
    /\b(college|school|university|company|institute|organization|file|user)\b/.test(
      `${labelNorm} ${nameIdNorm}`,
    )
  ) {
    return null;
  }
  if (
    vaultField.key === 'primary_email' &&
    /\b(alt|alternate|secondary|other|recovery)\b/.test(`${labelNorm} ${nameIdNorm}`)
  ) {
    return null;
  }
  if (
    vaultField.key === 'phone_number' &&
    /\b(alt|alternate|secondary|emergency)\b/.test(`${labelNorm} ${nameIdNorm}`)
  ) {
    return null;
  }
  if (
    vaultField.key === 'street' &&
    /\b(house|flat|apt|apartment|door)\b/.test(`${labelNorm} ${nameIdNorm}`)
  ) {
    return null;
  }

  const htmlType = detected.type.toLowerCase();
  if (htmlType === 'email' && vaultField.inputType !== 'email') return null;
  if (vaultField.inputType === 'email' && htmlType === 'tel') return null;

  let bestScore = 0;
  let reason = '';

  const aliases = Array.from(
    new Set(
      [normalizeText(vaultField.label), ...vaultField.aliases.map(normalizeText)].filter(Boolean),
    ),
  );

  for (const alias of aliases) {
    if (!alias) continue;

    if (labelNorm === alias || ariaNorm === alias) {
      if (94 > bestScore) {
        bestScore = 94;
        reason = `Exact label match ("${detected.label || detected.ariaLabel}")`;
      }
      continue;
    }

    if (placeholderNorm === alias) {
      if (88 > bestScore) {
        bestScore = 88;
        reason = `Exact placeholder match ("${detected.placeholder}")`;
      }
      continue;
    }

    if (nameIdNorm === alias) {
      if (86 > bestScore) {
        bestScore = 86;
        reason = `Matched attribute name/id`;
      }
      continue;
    }

    const aliasTokens = tokenize(alias);
    if (aliasTokens.length >= 2) {
      if (labelNorm.includes(alias) || ariaNorm.includes(alias)) {
        if (84 > bestScore) {
          bestScore = 84;
          reason = `Matched label phrase "${alias}"`;
        }
      } else if (placeholderNorm.includes(alias) || nameIdNorm.includes(alias)) {
        if (78 > bestScore) {
          bestScore = 78;
          reason = `Matched field hint "${alias}"`;
        }
      }
    } else if (aliasTokens.length === 1) {
      const token = aliasTokens[0];
      const labelTokens = tokenize(labelNorm);
      const nameTokens = tokenize(nameIdNorm);
      const placeholderTokens = tokenize(placeholderNorm);

      if (token === 'name' && labelNorm !== 'name' && labelNorm !== 'your name') {
        continue;
      }

      if (labelTokens.includes(token)) {
        const s = token.length >= 5 ? 80 : 72;
        if (s > bestScore) {
          bestScore = s;
          reason = `Matched keyword "${token}" in label`;
        }
      } else if (placeholderTokens.includes(token) || nameTokens.includes(token)) {
        const s = token.length >= 5 ? 72 : 64;
        if (s > bestScore) {
          bestScore = s;
          reason = `Matched keyword "${token}" in field metadata`;
        }
      } else if (contextNorm.includes(token) && token.length >= 6) {
        if (60 > bestScore) {
          bestScore = 60;
          reason = `Matched context "${token}"`;
        }
      }
    }
  }

  if (bestScore > 0) {
    if (htmlType === 'email' && vaultField.inputType === 'email') bestScore = Math.min(99, bestScore + 5);
    if (htmlType === 'tel' && vaultField.inputType === 'tel') bestScore = Math.min(99, bestScore + 5);
    if (htmlType === 'url' && vaultField.inputType === 'url') bestScore = Math.min(99, bestScore + 4);
    if (htmlType === 'date' && vaultField.inputType === 'date') bestScore = Math.min(99, bestScore + 5);
  }

  if (bestScore < 60) return null;

  return {
    field: vaultField,
    score: bestScore,
    reason,
  };
}

function adaptValueForDetectedField(rawValue: string, detected: DetectedFormField): string {
  if (detected.tagName === 'input' && detected.type.toLowerCase() === 'date') {
    return toIsoDateInputValue(rawValue);
  }

  if (detected.tagName === 'select' && detected.options && detected.options.length > 0) {
    const targetNorm = normalizeText(rawValue);
    const exact = detected.options.find(
      (opt) => normalizeText(opt.value) === targetNorm || normalizeText(opt.label) === targetNorm,
    );
    if (exact) return exact.value;

    const partial = detected.options.find(
      (opt) =>
        (opt.value && normalizeText(opt.label).includes(targetNorm)) ||
        (opt.value && targetNorm.includes(normalizeText(opt.label))),
    );
    if (partial) return partial.value;
  }

  return rawValue;
}

export function matchDetectedFields(
  detectedFields: DetectedFormField[],
  vaultFields: VaultField[],
): AutofillSuggestion[] {
  const usableVaultFields = buildEffectiveVaultFields(vaultFields);

  return detectedFields.map((detected) => {
    const blockCheck = detected.isBlocked
      ? { isBlocked: true, blockReason: detected.blockReason }
      : evaluateBlockedField(detected);

    if (blockCheck.isBlocked) {
      return {
        elementKey: detected.elementKey,
        detectedField: { ...detected, isBlocked: true, blockReason: blockCheck.blockReason },
        matchedFieldId: null,
        matchedFieldLabel: null,
        matchedCategoryId: null,
        suggestedValue: '',
        confidence: 0,
        matchReason: `Blocked (${blockCheck.blockReason ?? 'protected'}) — never autofilled`,
        isSensitive: false,
        isBlocked: true,
        blockReason: blockCheck.blockReason,
        approved: false,
      };
    }

    let topCandidate: CandidateScore | null = null;
    for (const vf of usableVaultFields) {
      const candidate = scoreFieldMatch(detected, vf);
      if (candidate && (!topCandidate || candidate.score > topCandidate.score)) {
        topCandidate = candidate;
      }
    }

    if (!topCandidate) {
      return {
        elementKey: detected.elementKey,
        detectedField: detected,
        matchedFieldId: null,
        matchedFieldLabel: null,
        matchedCategoryId: null,
        suggestedValue: '',
        confidence: 0,
        matchReason: 'No automatic match',
        isSensitive: false,
        isBlocked: false,
        approved: false,
      };
    }

    const adaptedValue = adaptValueForDetectedField(topCandidate.field.value, detected);

    return {
      elementKey: detected.elementKey,
      detectedField: detected,
      matchedFieldId: topCandidate.field.id,
      matchedFieldLabel: topCandidate.field.label,
      matchedCategoryId: topCandidate.field.categoryId,
      suggestedValue: adaptedValue,
      confidence: topCandidate.score,
      matchReason: topCandidate.reason,
      isSensitive: topCandidate.field.isSensitive,
      isBlocked: false,
      approved: true,
    };
  });
}
