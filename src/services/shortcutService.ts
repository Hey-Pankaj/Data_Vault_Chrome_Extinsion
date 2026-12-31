export interface ShortcutCommandInfo {
  name: string;
  description: string;
  shortcut: string;
}

const FALLBACK_COMMANDS: ShortcutCommandInfo[] = [
  {
    name: 'command-palette',
    description: 'Open VaultX Universal Command Palette',
    shortcut: 'Ctrl+Shift+Space',
  },
  {
    name: '_execute_action',
    description: 'Open VaultX quick popup',
    shortcut: 'Alt+Shift+V',
  },
  {
    name: 'trigger-autofill',
    description: 'Detect website forms and suggest smart autofill',
    shortcut: 'Alt+Shift+F',
  },
  {
    name: 'open-dashboard',
    description: 'Open VaultX workspace dashboard',
    shortcut: '',
  },
  {
    name: 'lock-vault',
    description: 'Lock VaultX immediately',
    shortcut: '',
  },
];

export async function getExtensionShortcuts(): Promise<ShortcutCommandInfo[]> {
  if (typeof chrome !== 'undefined' && chrome.commands?.getAll) {
    try {
      const commands = await chrome.commands.getAll();
      return commands.map((cmd) => ({
        name: cmd.name ?? '',
        description:
          cmd.description ||
          (cmd.name === '_execute_action'
            ? 'Open VaultX quick popup'
            : cmd.name ?? 'Command'),
        shortcut: cmd.shortcut ?? '',
      }));
    } catch {
      return FALLBACK_COMMANDS;
    }
  }
  return FALLBACK_COMMANDS;
}

export async function openShortcutSettingsPage(): Promise<boolean> {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
    try {
      await chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
