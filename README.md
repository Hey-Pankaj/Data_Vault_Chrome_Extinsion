# VaultX — Universal Personal Data Vault & Smart Autofill

**VaultX** is a local-first Chrome Extension (Manifest V3) workspace where you save personal information, snippets, and profiles once — then retrieve them anywhere via a **Universal Command Palette** (`Ctrl+Shift+Space`), live `/shortcut` triggers, compact Quick Access Popup (`Alt+Shift+V`), or privacy-first Smart Autofill (`Alt+Shift+F`).

> "Whatever information you need, whenever you need it, it's just one search away."

---

## Core Modules

1. **Personal Data Vault**:
   - **Personal**: Full Name, First Name, Middle Name, Last Name, Date of Birth, Gender
   - **Contact**: Primary Email, Alternate Email, Phone, Alternate Phone
   - **Address**: House Number, Street, City, State, Country, PIN Code
   - **Education**: College, University, Degree, Branch, Semester, Graduation Year, CGPA
   - **Professional**: Skills, GitHub, LinkedIn, Portfolio, Resume Link, Professional Summary
   - **Unlimited Custom Categories & Fields** with tags, favorites, aliases, duplicate prevention, and last-used timestamps.
2. **Universal Command Palette (`Ctrl+Shift+Space`)**:
   - Floating Shadow DOM search interface across any webpage (plus `Ctrl+K` inside Dashboard).
   - Instant search across all saved fields and snippets with highlighted matching terms.
   - `ArrowUp` / `ArrowDown` keyboard navigation, `Enter` to copy, `Shift+Enter` to insert into focused inputs, `Escape` to close.
   - Graceful fallback to Dashboard Command Palette on restricted `chrome://` tabs and conflict detection in Settings.
3. **Smart Snippet Manager**:
   - Save reusable intros, email templates, job answers, project descriptions, AI prompts, code snippets, and links.
   - Starter shortcuts: `/intro`, `/github`, `/linkedin`, `/skills`, `/projects`, `/objective`.
   - Live `/shortcut` popover suggestion when typing inside safe non-sensitive webpage inputs and textareas.
4. **Smart Autofill (`Alt+Shift+F`)**:
   - Detects name, email, phone, address, college/education, and professional inputs using labels, placeholders, accessible names, types, names, and nearby context.
   - User-approved preview before filling; never auto-submits forms; strictly blocks passwords, OTPs, CVVs, payment cards, and auth credentials.
   - Supports React, Vue, and Angular forms via native property value setters and input/change events.
5. **Isolated Multiple Profiles**:
   - Built-in **Personal**, **College**, **Job Applications**, and **Freelance** profiles plus unlimited **Custom** profiles.
   - Each profile keeps its own isolated fields, categories, snippets, and activity history. Cross-profile transfers require explicit user approval.
6. **Privacy, Security & Encrypted Backup**:
   - 100% offline local storage via `chrome.storage.local` (no external data transmission).
   - Sensitive stored values encrypted at rest using Web Crypto API (`AES-256-GCM`).
   - Optional PIN lock with PBKDF2-SHA256 (`210,000` iterations) + cooldown after failed attempts + automatic inactivity lock via `chrome.alarms` + in-memory session key in `chrome.storage.session` (`TRUSTED_CONTEXTS`).
   - Zod-validated JSON and AES-256-GCM encrypted backup export/restore with import preview, duplicate detection, overwrite confirmation, and automatic rollback on failed imports.
   - **Disclaimer**: Browser-local storage is designed for productivity data and is **not** a replacement for a dedicated password manager.

---

## Folder Structure

```text
├── public/
│   ├── manifest.json            # Manifest V3 config, minimal permissions & commands
│   └── icons/                   # PNG extension icons (16, 32, 48, 128)
├── scripts/
│   ├── build.mjs                # Multi-target Vite build (UI + background + content)
│   └── generate-icons.mjs       # Deterministic PNG icon generator
├── docs/
│   └── test-forms.html          # Local HTML playground for testing autofill & /shortcuts
├── src/
│   ├── autofill/                # Form-field matcher & security blocklist engine
│   ├── background/              # MV3 service worker (commands, alarms, scripting, messaging)
│   ├── command-palette/         # Universal search engine, highlighter, floating & modal palettes
│   ├── components/              # Reusable UI components
│   ├── constants/               # Predefined categories/fields, blocklist patterns, config keys
│   ├── content/                 # Content script, DOM scanner/filler, autofill & slash overlays
│   ├── dashboard/               # Full workspace React entry & router
│   ├── hooks/                   # React hooks (useVault, useDebounce, useAutofill, useClipboard, useToast)
│   ├── pages/                   # Workspace pages (Dashboard, Snippets, Profiles, Autofill, Backup, Settings, etc.)
│   ├── popup/                   # Compact Quick Access Popup entry
│   ├── profiles/                # Multi-profile templates & isolation services
│   ├── security/                # Web Crypto encryption & Zod validation schemas
│   ├── services/                # Backup, permissions, shortcuts, search, messaging services
│   ├── snippets/                # Starter snippets & slash-shortcut matching
│   ├── storage/                 # Chrome storage adapter, v1->v2 migration, encrypted store persistence
│   ├── styles/                  # Tailwind CSS v4 dark theme styling
│   ├── test/                    # Vitest + Testing Library unit & integration tests
│   ├── types/                   # Strict TypeScript interfaces
│   └── utils/                   # Normalization, validation, date formatting, className helpers
```

---

## Build & Installation

1. Install dependencies:
   ```bash
   npm install
   ```
2. Typecheck, test, and build into `dist/`:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
3. Load in Chrome:
   - Open `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked** and select the `dist/` directory

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + Shift + Space` | Open VaultX Universal Command Palette |
| `Alt + Shift + V` | Open VaultX Quick Access Popup |
| `Alt + Shift + F` | Detect webpage forms & preview Smart Autofill |

Customize or resolve OS/extension shortcut conflicts anytime in **Settings → Configure in Chrome** (`chrome://extensions/shortcuts`).
