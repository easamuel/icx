import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { setCustomServerUrl } from '../lib/secureStorage';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  appEnv?: string;
  apiBaseUrl?: string;
  webBaseUrl?: string;
  whatsappNumber?: string;
};

function normalizeApiUrl(rawUrl: string): string {
  let cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (!cleaned.endsWith('/api/v1')) {
    if (cleaned.endsWith('/api')) {
      cleaned = `${cleaned}/v1`;
    } else if (!cleaned.includes('/api/v')) {
      cleaned = `${cleaned}/api/v1`;
    }
  }
  return cleaned;
}

function resolveDefaultApiBaseUrl(): string {
  const configured =
    process.env.EXPO_PUBLIC_API_URL ||
    extra.apiBaseUrl ||
    'https://icxora.com/api/v1';

  // On Android Emulator, 10.0.2.2 routes to host loopback only when explicitly pointing at localhost
  if (
    Platform.OS === 'android' &&
    (configured.includes('://localhost:') || configured.includes('://127.0.0.1:'))
  ) {
    return configured
      .replace('://localhost:', '://10.0.2.2:')
      .replace('://127.0.0.1:', '://10.0.2.2:');
  }

  return normalizeApiUrl(configured);
}

const CANONICAL_API_BASE_URL: string = resolveDefaultApiBaseUrl();

export const STUDIO_ENV = {
  appEnv: extra.appEnv || process.env.APP_ENV || 'production',
  defaultApiBaseUrl: CANONICAL_API_BASE_URL,
  webBaseUrl:
    (process.env.EXPO_PUBLIC_WEB_URL || extra.webBaseUrl || 'https://icxora.com').replace(
      /\/+$/,
      ''
    ),
  whatsappNumber:
    process.env.EXPO_PUBLIC_WHATSAPP_NUMBER || extra.whatsappNumber || '2348029583751',
};

export function getApiBaseUrl(): string {
  return CANONICAL_API_BASE_URL;
}

export async function hydrateConfiguredApiBaseUrl(): Promise<string> {
  // Clear any legacy dev override so production and dev always use canonical EXPO_PUBLIC_API_URL
  await setCustomServerUrl(null).catch(() => undefined);
  return CANONICAL_API_BASE_URL;
}
