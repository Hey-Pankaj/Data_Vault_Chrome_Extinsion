import {
  APP_VERSION,
  BACKUP_PBKDF2_ITERATIONS,
  PIN_PBKDF2_ITERATIONS,
} from '../constants';
import type {
  BackupPayload,
  EncryptedBackupFile,
  MultiProfileVaultStore,
  PinRecord,
} from '../types';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const SENSITIVE_CIPHER_PREFIX = 'enc:v1:';

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function randomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  crypto.getRandomValues(buf);
  return buf;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function derivePbkdf2Bits(
  secret: string,
  salt: Uint8Array,
  iterations: number,
  lengthBits: number,
): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    lengthBits,
  );
  return new Uint8Array(bits);
}

export async function generateRandomAesKeyJwk(): Promise<JsonWebKey> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  return crypto.subtle.exportKey('jwk', key);
}

export async function deriveAesKeyFromSecret(
  secret: string,
  saltB64: string,
  iterations: number,
  extractable = false,
): Promise<CryptoKey> {
  const salt = base64ToBytes(saltB64);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    extractable,
    ['encrypt', 'decrypt'],
  );
}

export async function exportAesKeyToJwk(key: CryptoKey): Promise<JsonWebKey> {
  return crypto.subtle.exportKey('jwk', key);
}

export async function importAesKeyFromJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function createPinRecord(pin: string): Promise<PinRecord> {
  const verifierSalt = randomBytes(16);
  const encryptionSalt = randomBytes(16);
  const verifier = await derivePbkdf2Bits(pin, verifierSalt, PIN_PBKDF2_ITERATIONS, 256);

  return {
    enabled: true,
    salt: bytesToBase64(verifierSalt),
    verifierHash: bytesToBase64(verifier),
    encryptionSalt: bytesToBase64(encryptionSalt),
    iterations: PIN_PBKDF2_ITERATIONS,
    failedAttempts: 0,
    lockoutUntil: null,
    updatedAt: new Date().toISOString(),
  };
}

export async function verifyPinAgainstRecord(pin: string, record: PinRecord): Promise<boolean> {
  const salt = base64ToBytes(record.salt);
  const expected = base64ToBytes(record.verifierHash);
  const actual = await derivePbkdf2Bits(pin, salt, record.iterations, expected.length * 8);
  return constantTimeEqual(actual, expected);
}

export async function encryptJsonWithKey<T>(
  data: T,
  key: CryptoKey,
): Promise<{ iv: string; ciphertext: string }> {
  const iv = randomBytes(12);
  const plaintext = encoder.encode(JSON.stringify(data));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    plaintext,
  );
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };
}

export async function decryptJsonWithKey<T>(
  ivB64: string,
  ciphertextB64: string,
  key: CryptoKey,
): Promise<T> {
  const iv = base64ToBytes(ivB64);
  const ciphertext = base64ToBytes(ciphertextB64);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ciphertext),
  );
  return JSON.parse(decoder.decode(decrypted)) as T;
}

export async function encryptSensitiveString(plain: string, key: CryptoKey): Promise<string> {
  if (!plain || plain.startsWith(SENSITIVE_CIPHER_PREFIX)) return plain;
  const iv = randomBytes(12);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    encoder.encode(plain),
  );
  return `${SENSITIVE_CIPHER_PREFIX}${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipher))}`;
}

export async function decryptSensitiveString(value: string, key: CryptoKey): Promise<string> {
  if (!value.startsWith(SENSITIVE_CIPHER_PREFIX)) return value;
  const rest = value.slice(SENSITIVE_CIPHER_PREFIX.length);
  const [ivB64, ctB64] = rest.split(':');
  if (!ivB64 || !ctB64) return value;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(base64ToBytes(ivB64)) },
      key,
      toArrayBuffer(base64ToBytes(ctB64)),
    );
    return decoder.decode(plain);
  } catch {
    return '';
  }
}

export async function encryptSensitiveFieldsInStore(
  store: MultiProfileVaultStore,
  key: CryptoKey,
): Promise<MultiProfileVaultStore> {
  const profiles = await Promise.all(
    store.profiles.map(async (profile) => ({
      ...profile,
      fields: await Promise.all(
        profile.fields.map(async (field) =>
          field.isSensitive && field.value.trim()
            ? { ...field, value: await encryptSensitiveString(field.value, key) }
            : field,
        ),
      ),
    })),
  );
  return { ...store, profiles };
}

export async function decryptSensitiveFieldsInStore(
  store: MultiProfileVaultStore,
  key: CryptoKey,
): Promise<MultiProfileVaultStore> {
  const profiles = await Promise.all(
    store.profiles.map(async (profile) => ({
      ...profile,
      fields: await Promise.all(
        profile.fields.map(async (field) =>
          field.value.startsWith(SENSITIVE_CIPHER_PREFIX)
            ? { ...field, value: await decryptSensitiveString(field.value, key) }
            : field,
        ),
      ),
    })),
  );
  return { ...store, profiles };
}

export async function encryptBackupPayload(
  payload: BackupPayload,
  passphrase: string,
): Promise<EncryptedBackupFile> {
  const saltB64 = bytesToBase64(randomBytes(16));
  const key = await deriveAesKeyFromSecret(passphrase, saltB64, BACKUP_PBKDF2_ITERATIONS, false);
  const { iv, ciphertext } = await encryptJsonWithKey(payload, key);

  return {
    format: 'vaultx-backup',
    version: 2,
    encrypted: true,
    exportedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    kdf: 'PBKDF2-SHA256',
    iterations: BACKUP_PBKDF2_ITERATIONS,
    cipher: 'AES-GCM',
    salt: saltB64,
    iv,
    ciphertext,
  };
}

export async function decryptBackupPayload(
  file: EncryptedBackupFile,
  passphrase: string,
): Promise<BackupPayload> {
  const key = await deriveAesKeyFromSecret(passphrase, file.salt, file.iterations, false);
  return decryptJsonWithKey<BackupPayload>(file.iv, file.ciphertext, key);
}
