import { CHROME_LOCAL_QUOTA_BYTES } from '../constants';
import type { StorageQuotaInfo } from '../types';

const memoryLocalStore = new Map<string, unknown>();
const memorySessionStore = new Map<string, unknown>();

function hasChromeLocalStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

function hasChromeSessionStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.session);
}

export async function storageLocalGet<T>(key: string): Promise<T | undefined> {
  if (hasChromeLocalStorage()) {
    const result = await chrome.storage.local.get(key);
    return result[key] as T | undefined;
  }
  return memoryLocalStore.get(key) as T | undefined;
}

export async function storageLocalSet(items: Record<string, unknown>): Promise<void> {
  if (hasChromeLocalStorage()) {
    await chrome.storage.local.set(items);
    return;
  }
  for (const [k, v] of Object.entries(items)) {
    memoryLocalStore.set(k, v);
  }
}

export async function storageLocalRemove(keys: string | string[]): Promise<void> {
  const list = Array.isArray(keys) ? keys : [keys];
  if (hasChromeLocalStorage()) {
    await chrome.storage.local.remove(list);
    return;
  }
  for (const k of list) {
    memoryLocalStore.delete(k);
  }
}

export async function storageLocalClear(): Promise<void> {
  if (hasChromeLocalStorage()) {
    await chrome.storage.local.clear();
    return;
  }
  memoryLocalStore.clear();
}

export async function storageSessionGet<T>(key: string): Promise<T | undefined> {
  if (hasChromeSessionStorage()) {
    const result = await chrome.storage.session.get(key);
    return result[key] as T | undefined;
  }
  return memorySessionStore.get(key) as T | undefined;
}

export async function storageSessionSet(items: Record<string, unknown>): Promise<void> {
  if (hasChromeSessionStorage()) {
    await chrome.storage.session.set(items);
    return;
  }
  for (const [k, v] of Object.entries(items)) {
    memorySessionStore.set(k, v);
  }
}

export async function storageSessionRemove(keys: string | string[]): Promise<void> {
  const list = Array.isArray(keys) ? keys : [keys];
  if (hasChromeSessionStorage()) {
    await chrome.storage.session.remove(list);
    return;
  }
  for (const k of list) {
    memorySessionStore.delete(k);
  }
}

export async function getStorageQuotaInfo(): Promise<StorageQuotaInfo> {
  let bytesInUse = 0;
  if (hasChromeLocalStorage() && typeof chrome.storage.local.getBytesInUse === 'function') {
    bytesInUse = await chrome.storage.local.getBytesInUse(null);
  } else {
    for (const [k, v] of memoryLocalStore.entries()) {
      bytesInUse += k.length + JSON.stringify(v ?? '').length;
    }
  }
  const quotaBytes =
    hasChromeLocalStorage() && typeof chrome.storage.local.QUOTA_BYTES === 'number'
      ? chrome.storage.local.QUOTA_BYTES
      : CHROME_LOCAL_QUOTA_BYTES;

  return {
    bytesInUse,
    quotaBytes,
    percentUsed: Math.min(100, Number(((bytesInUse / quotaBytes) * 100).toFixed(2))),
  };
}

export function resetMemoryStoresForTests(): void {
  memoryLocalStore.clear();
  memorySessionStore.clear();
}
