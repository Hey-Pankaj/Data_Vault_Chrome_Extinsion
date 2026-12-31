import type { ScreenId } from './vault';

export type AutoLockMinutes = 0 | 5 | 15 | 30 | 60;

export interface PinRecord {
  enabled: boolean;
  salt: string;
  verifierHash: string;
  encryptionSalt: string;
  iterations: number;
  failedAttempts: number;
  lockoutUntil: number | null;
  updatedAt: string;
}

export interface EncryptedVaultEnvelope {
  encrypted: true;
  version: 2;
  cipher: 'AES-GCM';
  iv: string;
  ciphertext: string;
  updatedAt: string;
}

export interface VaultSettings {
  autoLockMinutes: AutoLockMinutes;
  requireSensitiveConfirmation: boolean;
  autoDetectOnVisit: boolean;
  enableSlashSnippets: boolean;
  excludedDomains: string[];
  showFloatingBadge: boolean;
  defaultScreen: ScreenId;
}

export interface VaultLockState {
  isPinEnabled: boolean;
  isLocked: boolean;
  failedAttempts: number;
  lockoutUntil: number | null;
}

export interface StorageQuotaInfo {
  bytesInUse: number;
  quotaBytes: number;
  percentUsed: number;
}
