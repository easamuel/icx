import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { PublicUserProfile } from '@icx/shared-types';
import type { SecureTokenStorageAdapter } from '../index';

const KEYS = {
  ACCESS_TOKEN: 'icx.mobile.access_token',
  REFRESH_TOKEN: 'icx.mobile.refresh_token',
  USER_PROFILE: 'icx.mobile.user_profile',
  CUSTOM_SERVER_URL: 'icx.mobile.custom_server_url',
} as const;

const memoryVault = new Map<string, string>();

async function readSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return window.sessionStorage.getItem(key) ?? memoryVault.get(key) ?? null;
    } catch {
      return memoryVault.get(key) ?? null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return memoryVault.get(key) ?? null;
  }
}

async function writeSecureItem(key: string, value: string): Promise<void> {
  memoryVault.set(key, value);
  if (Platform.OS === 'web') {
    try {
      window.sessionStorage.setItem(key, value);
    } catch {
      // Ignore private browsing quota errors
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } catch {
    // Fallback remains in memoryVault for the session
  }
}

async function deleteSecureItem(key: string): Promise<void> {
  memoryVault.delete(key);
  if (Platform.OS === 'web') {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore
    }
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore
  }
}

export const mobileTokenStorage: SecureTokenStorageAdapter = {
  async getAccessToken(): Promise<string | null> {
    return readSecureItem(KEYS.ACCESS_TOKEN);
  },
  async getRefreshToken(): Promise<string | null> {
    return readSecureItem(KEYS.REFRESH_TOKEN);
  },
  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
      writeSecureItem(KEYS.ACCESS_TOKEN, accessToken),
      writeSecureItem(KEYS.REFRESH_TOKEN, refreshToken),
    ]);
  },
  async clearTokens(): Promise<void> {
    await Promise.all([
      deleteSecureItem(KEYS.ACCESS_TOKEN),
      deleteSecureItem(KEYS.REFRESH_TOKEN),
      deleteSecureItem(KEYS.USER_PROFILE),
    ]);
  },
};

export async function saveStoredUserProfile(user: PublicUserProfile): Promise<void> {
  await writeSecureItem(KEYS.USER_PROFILE, JSON.stringify(user));
}

export async function getStoredUserProfile(): Promise<PublicUserProfile | null> {
  const raw = await readSecureItem(KEYS.USER_PROFILE);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PublicUserProfile;
  } catch {
    return null;
  }
}

export async function getCustomServerUrl(): Promise<string | null> {
  return readSecureItem(KEYS.CUSTOM_SERVER_URL);
}

export async function setCustomServerUrl(url: string | null): Promise<void> {
  if (!url) {
    await deleteSecureItem(KEYS.CUSTOM_SERVER_URL);
    return;
  }
  await writeSecureItem(KEYS.CUSTOM_SERVER_URL, url);
}
