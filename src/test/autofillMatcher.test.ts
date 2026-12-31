import { describe, expect, it } from 'vitest';
import { createBuiltInFields } from '../constants';
import { classifyFormType, evaluateBlockedField, matchDetectedFields } from '../services';
import type { DetectedFormField, VaultField } from '../types';

function makeDetected(overrides: Partial<DetectedFormField>): DetectedFormField {
  return {
    elementKey: overrides.elementKey ?? 'el-1',
    tagName: overrides.tagName ?? 'input',
    type: overrides.type ?? 'text',
    name: overrides.name ?? '',
    id: overrides.id ?? '',
    label: overrides.label ?? '',
    placeholder: overrides.placeholder ?? '',
    ariaLabel: overrides.ariaLabel ?? '',
    autocomplete: overrides.autocomplete ?? '',
    contextText: overrides.contextText ?? '',
    currentValue: '',
    options: overrides.options,
    isBlocked: false,
    ...overrides,
  };
}

function populatedFields(): VaultField[] {
  const fields = createBuiltInFields();
  const values: Record<string, string> = {
    first_name: 'Riya',
    last_name: 'Verma',
    date_of_birth: '15/08/2003',
    gender: 'Female',
    primary_email: 'riya@example.com',
    phone_number: '+91 9876543210',
    city: 'Pune',
    pin_code: '411001',
    college_name: 'COEP Technological University',
    branch: 'Computer Engineering',
    cgpa: '9.12',
    github: 'https://github.com/riyaverma',
    linkedin: 'https://linkedin.com/in/riyaverma',
    skills: 'TypeScript, React, Python',
  };
  return fields.map((f) => (values[f.key] ? { ...f, value: values[f.key] } : f));
}

describe('autofillMatcher & security blocklist', () => {
  it('blocks passwords, OTPs, payment cards, and auth PINs while allowing postal PIN Code', () => {
    expect(evaluateBlockedField({ type: 'password', autocomplete: '', label: 'Password', name: 'pwd', id: '', placeholder: '', ariaLabel: '' }).isBlocked).toBe(true);
    expect(evaluateBlockedField({ type: 'text', autocomplete: 'one-time-code', label: 'OTP', name: 'otp', id: '', placeholder: '', ariaLabel: '' }).blockReason).toBe('otp');
    expect(evaluateBlockedField({ type: 'text', autocomplete: '', label: 'Credit Card Number', name: 'cardNumber', id: '', placeholder: '', ariaLabel: '' }).blockReason).toBe('payment');
    expect(evaluateBlockedField({ type: 'text', autocomplete: '', label: 'CVV', name: 'cvv', id: '', placeholder: '', ariaLabel: '' }).blockReason).toBe('payment');
    expect(evaluateBlockedField({ type: 'text', autocomplete: '', label: 'ATM PIN', name: 'atm_pin', id: '', placeholder: '', ariaLabel: '' }).isBlocked).toBe(true);

    // Postal PIN Code must NOT be blocked
    const postalCheck = evaluateBlockedField({
      type: 'text',
      autocomplete: 'postal-code',
      label: 'PIN Code',
      name: 'pincode',
      id: 'pin_code',
      placeholder: 'Enter 6-digit PIN Code',
      ariaLabel: '',
    });
    expect(postalCheck.isBlocked).toBe(false);
  });

  it('matches job, college, and registration fields accurately without colliding college name vs full name', () => {
    const vault = populatedFields();
    const detected: DetectedFormField[] = [
      makeDetected({ elementKey: 'k1', label: 'Full Name', name: 'fullName' }),
      makeDetected({ elementKey: 'k2', label: 'Email Address', type: 'email', name: 'email' }),
      makeDetected({ elementKey: 'k3', label: 'College Name', name: 'college' }),
      makeDetected({ elementKey: 'k4', label: 'Branch / Major', name: 'branch' }),
      makeDetected({ elementKey: 'k5', label: 'CGPA', name: 'cgpa' }),
      makeDetected({ elementKey: 'k6', label: 'GitHub Profile', type: 'url', name: 'github' }),
      makeDetected({ elementKey: 'k7', label: 'PIN Code', name: 'pincode' }),
      makeDetected({ elementKey: 'k8', label: 'Date of Birth', type: 'date', name: 'dob' }),
      makeDetected({
        elementKey: 'k9',
        tagName: 'select',
        type: 'select',
        label: 'Gender',
        options: [
          { value: '', label: 'Select' },
          { value: 'female', label: 'Female' },
          { value: 'male', label: 'Male' },
        ],
      }),
      makeDetected({ elementKey: 'k10', label: 'Password', type: 'password', name: 'password' }),
    ];

    expect(classifyFormType('https://careers.example.com/apply', 'College Placement Form', detected)).toBe('college');

    const suggestions = matchDetectedFields(detected, vault);
    const byKey = new Map(suggestions.map((s) => [s.elementKey, s]));

    // Full name synthesized from First + Last Name
    expect(byKey.get('k1')?.matchedFieldLabel).toBe('Full Name');
    expect(byKey.get('k1')?.suggestedValue).toBe('Riya Verma');

    expect(byKey.get('k2')?.suggestedValue).toBe('riya@example.com');
    expect(byKey.get('k3')?.matchedFieldLabel).toBe('College');
    expect(byKey.get('k3')?.suggestedValue).toBe('COEP Technological University');
    expect(byKey.get('k4')?.suggestedValue).toBe('Computer Engineering');
    expect(byKey.get('k5')?.suggestedValue).toBe('9.12');
    expect(byKey.get('k6')?.suggestedValue).toBe('https://github.com/riyaverma');
    expect(byKey.get('k7')?.suggestedValue).toBe('411001');
    expect(byKey.get('k7')?.isSensitive).toBe(true);

    // Date converted to YYYY-MM-DD for <input type="date">
    expect(byKey.get('k8')?.suggestedValue).toBe('2003-08-15');
    expect(byKey.get('k8')?.isSensitive).toBe(true);

    // Select option normalized to lowercase 'female' option value
    expect(byKey.get('k9')?.suggestedValue).toBe('female');

    // Password is blocked
    expect(byKey.get('k10')?.isBlocked).toBe(true);
    expect(byKey.get('k10')?.approved).toBe(false);
  });
});
