import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fillApprovedFormFields, insertValueIntoElement } from '../content/domFiller';
import { scanDocumentForms } from '../content/domScanner';

describe('DOM scanner and safe autofill writer', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('scans labels, placeholders, selects, blocks passwords/OTPs, fills safely, and never submits', () => {
    document.body.innerHTML = `
      <form id="app-form">
        <label for="firstNameInput">First Name</label>
        <input id="firstNameInput" name="first_name" type="text" placeholder="Your first name" />

        <label>
          Primary Email
          <input id="emailInput" name="email" type="email" />
        </label>

        <label for="genderSelect">Gender</label>
        <select id="genderSelect" name="gender">
          <option value="">Choose</option>
          <option value="M">Male</option>
          <option value="F">Female</option>
        </select>

        <label for="passwordInput">Password</label>
        <input id="passwordInput" name="password" type="password" value="secret123" />

        <label for="otpInput">Verification Code (OTP)</label>
        <input id="otpInput" name="otp" type="text" value="9988" />

        <input type="hidden" name="csrf" value="abc" />
        <button type="submit">Submit</button>
      </form>
    `;

    // Make elements appear visible in jsdom layout checks
    document.querySelectorAll<HTMLElement>('input, select').forEach((el) => {
      Object.defineProperty(el, 'offsetParent', { value: document.body, configurable: true });
    });

    const form = document.getElementById('app-form') as HTMLFormElement;
    const submitSpy = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener('submit', submitSpy);

    const scan = scanDocumentForms();
    // Hidden input ignored; 5 visible controls remain (3 fillable + 2 blocked)
    expect(scan.fields).toHaveLength(5);

    const first = scan.fields.find((f) => f.id === 'firstNameInput')!;
    const email = scan.fields.find((f) => f.id === 'emailInput')!;
    const gender = scan.fields.find((f) => f.id === 'genderSelect')!;
    const pwd = scan.fields.find((f) => f.id === 'passwordInput')!;
    const otp = scan.fields.find((f) => f.id === 'otpInput')!;

    expect(first.label).toBe('First Name');
    expect(email.label).toBe('Primary Email');
    expect(gender.options?.length).toBe(3);

    // Blocked fields never expose currentValue
    expect(pwd.isBlocked).toBe(true);
    expect(pwd.currentValue).toBe('');
    expect(otp.isBlocked).toBe(true);
    expect(otp.currentValue).toBe('');

    const inputSpy = vi.fn();
    document.getElementById('firstNameInput')!.addEventListener('input', inputSpy);

    const execResult = fillApprovedFormFields(
      [
        { elementKey: first.elementKey, fieldId: 'field_first_name', value: 'Kabir', isSensitive: false },
        { elementKey: email.elementKey, fieldId: 'field_primary_email', value: 'kabir@example.com', isSensitive: false },
        { elementKey: gender.elementKey, fieldId: 'field_gender', value: 'Male', isSensitive: false },
        // Attempt to inject into blocked password element must be rejected
        { elementKey: pwd.elementKey, fieldId: 'bad', value: 'hacked', isSensitive: true },
      ],
      scan.elementMap,
    );

    expect(execResult.filledCount).toBe(3);
    expect(execResult.skippedCount).toBe(1);
    expect((document.getElementById('firstNameInput') as HTMLInputElement).value).toBe('Kabir');
    expect((document.getElementById('emailInput') as HTMLInputElement).value).toBe('kabir@example.com');
    expect((document.getElementById('genderSelect') as HTMLSelectElement).value).toBe('M');
    expect((document.getElementById('passwordInput') as HTMLInputElement).value).toBe('secret123');
    expect(inputSpy).toHaveBeenCalled();
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('inserts clicked detail directly into active element while blocking password/OTP inputs', () => {
    document.body.innerHTML = `
      <form>
        <label for="cityBox">City</label>
        <input id="cityBox" type="text" />
        <label for="otpBox">Verification Code</label>
        <input id="otpBox" type="text" />
        <label for="dobBox">Birth Date</label>
        <input id="dobBox" type="date" />
      </form>
    `;

    const cityBox = document.getElementById('cityBox') as HTMLInputElement;
    const otpBox = document.getElementById('otpBox') as HTMLInputElement;
    const dobBox = document.getElementById('dobBox') as HTMLInputElement;

    const cityRes = insertValueIntoElement(cityBox, 'Bengaluru');
    expect(cityRes.ok).toBe(true);
    expect(cityBox.value).toBe('Bengaluru');

    const dobRes = insertValueIntoElement(dobBox, '15/08/2003');
    expect(dobRes.ok).toBe(true);
    expect(dobBox.value).toBe('2003-08-15');

    const otpRes = insertValueIntoElement(otpBox, '123456');
    expect(otpRes.ok).toBe(false);
    expect(otpBox.value).toBe('');
  });

  it('inserts snippets at caret in textareas and supports contenteditable rich editors', () => {
    document.body.innerHTML = `
      <textarea id="coverLetter">Intro:  -- end</textarea>
      <div id="richEditor" contenteditable="true" aria-label="Message Body">Hello </div>
    `;

    const ta = document.getElementById('coverLetter') as HTMLTextAreaElement;
    ta.setSelectionRange(7, 7);
    const taRes = insertValueIntoElement(ta, 'React & TS', { insertAtCaret: true });
    expect(taRes.ok).toBe(true);
    expect(ta.value).toBe('Intro: React & TS -- end');

    const rich = document.getElementById('richEditor') as HTMLElement;
    // jsdom does not always synthesize isContentEditable from attribute alone unless defined
    Object.defineProperty(rich, 'isContentEditable', { value: true, configurable: true });
    const richRes = insertValueIntoElement(rich, 'World!', { insertAtCaret: true });
    expect(richRes.ok).toBe(true);
    expect(rich.textContent).toContain('World!');
  });
});
