export const APP_NAME = 'VaultX';
export const APP_VERSION = '2.0.0';
export const VAULT_SCHEMA_VERSION = 2;

export const STORAGE_KEYS = {
  VAULT_STORE_V2: 'vaultx_store_v2',
  VAULT_DATA: 'pdv_vault_data', // Legacy v1 key preserved for seamless auto-migration
  VAULT_ENCRYPTED: 'pdv_vault_encrypted',
  LOCAL_SENSITIVE_KEY: 'vaultx_local_sensitive_key',
  PIN_RECORD: 'pdv_pin_record',
  SETTINGS: 'pdv_settings',
  SESSION_ENCRYPTION_KEY: 'pdv_session_enc_key',
  SESSION_UNLOCKED: 'pdv_session_unlocked',
  LAST_SCAN_BY_TAB: 'pdv_last_scan_by_tab',
  ACTIVE_SCREEN_TARGET: 'pdv_active_screen_target',
} as const;

export const ALARM_NAMES = {
  AUTO_LOCK: 'pdv_auto_lock_alarm',
} as const;

export const CHROME_LOCAL_QUOTA_BYTES = 10 * 1024 * 1024; // 10 MB standard Chrome storage.local quota
export const MAX_RECENT_ACTIVITY = 30;
export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 12;
export const PIN_PBKDF2_ITERATIONS = 210_000;
export const BACKUP_PBKDF2_ITERATIONS = 250_000;
export const MAX_PIN_ATTEMPTS_BEFORE_COOLDOWN = 5;
export const PIN_COOLDOWN_MS = 30_000;

export const DYNAMIC_CONTENT_SCRIPT_ID = 'pdv-auto-detect-forms';
