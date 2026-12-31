import type { MultiProfileVaultStore } from './profiles';
import type { VaultSettings } from './security';
import type { VaultData } from './vault';

export type BackupImportMode = 'merge' | 'replace';

export interface BackupPayload {
  store?: MultiProfileVaultStore;
  vault?: VaultData; // Backward compatibility with v1 backups
  settings?: Partial<VaultSettings>;
}

export interface PlainBackupFile {
  format: 'pdv-backup' | 'vaultx-backup';
  version: 1 | 2;
  encrypted: false;
  exportedAt: string;
  appVersion: string;
  payload: BackupPayload;
}

export interface EncryptedBackupFile {
  format: 'pdv-backup' | 'vaultx-backup';
  version: 1 | 2;
  encrypted: true;
  exportedAt: string;
  appVersion: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
}

export type BackupFile = PlainBackupFile | EncryptedBackupFile;

export interface BackupImportSummary {
  mode: BackupImportMode;
  profilesAdded: number;
  categoriesAdded: number;
  fieldsAdded: number;
  fieldsUpdated: number;
  snippetsAdded: number;
  duplicatesSkipped: number;
}
