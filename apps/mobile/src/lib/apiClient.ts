import { getApiBaseUrl } from '../config/env';
import { mobileTokenStorage } from './secureStorage';

export class MobileApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
    retryAfterSeconds?: number
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

type SessionExpiredListener = () => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function generateCorrelationId(): string {
  const rand = Math.random().toString(16).slice(2, 10);
  return `icx-mob-${Date.now().toString(36)}-${rand}`;
}

/**
 * Single-Flight Refresh Token Rotation Mutex:
 * Because apps/server rotates single-use refresh tokens in Redis (deleting the old token immediately),
 * concurrent 401 responses on mobile MUST share a single in-flight refresh promise so they never
 * race-invalidate each other.
 */
let activeRefreshPromise: Promise<string | null> | null = null;

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const refreshToken = await mobileTokenStorage.getRefreshToken();
      if (!refreshToken) {
        return null;
      }

      const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-Id': generateCorrelationId(),
        },
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        await mobileTokenStorage.clearTokens();
        sessionExpiredListeners.forEach((cb) => cb());
        return null;
      }

      const data = (await res.json()) as {
        accessToken: string;
        refreshToken: string;
      };

      if (!data.accessToken || !data.refreshToken) {
        await mobileTokenStorage.clearTokens();
        sessionExpiredListeners.forEach((cb) => cb());
        return null;
      }

      await mobileTokenStorage.saveTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export interface MobileRequestOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
  skipAuth?: boolean;
  _isRetry?: boolean;
}

export async function mobileApiFetch<T>(
  endpoint: string,
  options: MobileRequestOptions = {}
): Promise<T> {
  const { skipAuth = false, _isRetry = false, headers: customHeaders = {}, ...rest } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Request-Id': generateCorrelationId(),
    ...customHeaders,
  };

  if (!headers['Content-Type'] && !(rest.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const token = await mobileTokenStorage.getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const url = `${getApiBaseUrl()}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const response = await fetch(url, {
    ...rest,
    headers,
  });

  // Transparently rotate token once on 401 for authenticated endpoints
  if (
    response.status === 401 &&
    !skipAuth &&
    !_isRetry &&
    !endpoint.startsWith('/auth/login') &&
    !endpoint.startsWith('/auth/register') &&
    !endpoint.startsWith('/auth/refresh')
  ) {
    const freshToken = await refreshAccessTokenSingleFlight();
    if (freshToken) {
      return mobileApiFetch<T>(endpoint, {
        ...options,
        _isRetry: true,
      });
    }
  }

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    details?: unknown;
    retryAfterSeconds?: number;
  };

  if (!response.ok) {
    throw new MobileApiError(
      response.status,
      data.error || 'API_ERROR',
      data.message || `Request failed (${response.status})`,
      data.details,
      data.retryAfterSeconds
    );
  }

  return data as T;
}
