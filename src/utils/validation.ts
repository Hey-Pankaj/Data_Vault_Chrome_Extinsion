import { PIN_MAX_LENGTH, PIN_MIN_LENGTH } from '../constants';
import type { FieldInputType, VaultField } from '../types';
import { normalizeText, slugifyKey } from './normalization';

export function validatePinFormat(pin: string): string | null {
  const trimmed = pin.trim();
  if (trimmed.length < PIN_MIN_LENGTH) {
    return `PIN must be at least ${PIN_MIN_LENGTH} characters.`;
  }
  if (trimmed.length > PIN_MAX_LENGTH) {
    return `PIN cannot exceed ${PIN_MAX_LENGTH} characters.`;
  }
  if (!/^\d+$/.test(trimmed)) {
    return 'PIN must contain digits (0-9) only.';
  }
  return null;
}

export function findDuplicateField(
  fields: VaultField[],
  categoryId: string,
  label: string,
  excludeFieldId?: string,
): VaultField | undefined {
  const normalizedLabel = normalizeText(label);
  const key = slugifyKey(label);
  return fields.find((f) => {
    if (excludeFieldId && f.id === excludeFieldId) return false;
    if (f.categoryId !== categoryId) return false;
    return normalizeText(f.label) === normalizedLabel || f.key === key;
  });
}

export function validateFieldValue(inputType: FieldInputType, value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null; // Empty values are permitted for unset fields

  if (inputType === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  if (inputType === 'url') {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return 'URL must start with http:// or https://';
      }
    } catch {
      return 'Please enter a valid URL (including https://).';
    }
  }
  return null;
}

export function maskSensitiveValue(value: string): string {
  if (!value) return '';
  if (value.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(8, value.length - 2))}${value.slice(-2)}`;
}
