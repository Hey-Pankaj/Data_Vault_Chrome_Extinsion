const HOST_ORIGINS = ['https://*/*', 'http://*/*'];

function hasPermissionsApi(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.permissions);
}

export async function hasAutoDetectHostPermission(): Promise<boolean> {
  if (!hasPermissionsApi()) return false;
  try {
    return await chrome.permissions.contains({ origins: HOST_ORIGINS });
  } catch {
    return false;
  }
}

export async function requestAutoDetectHostPermission(): Promise<boolean> {
  if (!hasPermissionsApi()) return false;
  try {
    return await chrome.permissions.request({ origins: HOST_ORIGINS });
  } catch {
    return false;
  }
}

export async function revokeAutoDetectHostPermission(): Promise<boolean> {
  if (!hasPermissionsApi()) return false;
  try {
    return await chrome.permissions.remove({ origins: HOST_ORIGINS });
  } catch {
    return false;
  }
}
