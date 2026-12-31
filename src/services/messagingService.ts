import type { MessageResponse, RuntimeMessage } from '../types';

export async function sendRuntimeMessage<T = unknown>(
  message: RuntimeMessage,
): Promise<MessageResponse<T>> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
    return { ok: false, error: 'Chrome runtime messaging is unavailable outside the extension.' };
  }

  try {
    const response = (await chrome.runtime.sendMessage(message)) as MessageResponse<T> | undefined;
    if (!response) {
      return { ok: false, error: 'No response from background service worker.' };
    }
    return response;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to communicate with extension worker.',
    };
  }
}
