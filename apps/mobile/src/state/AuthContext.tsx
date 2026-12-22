import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { PublicUserProfile } from '@icx/shared-types';
import {
  getApiBaseUrl,
  hydrateConfiguredApiBaseUrl,
} from '../config/env';
import {
  getStoredUserProfile,
  mobileTokenStorage,
  saveStoredUserProfile,
} from '../lib/secureStorage';
import { mobileApiFetch, onSessionExpired } from '../lib/apiClient';

export interface LoginOutcome {
  requiresTwoFactor?: boolean;
  message?: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  full_name: string;
  phone: string;
  role: 'customer' | 'photographer';
  bio?: string;
  location?: string;
  specialty?: string;
  years_experience?: number;
  portfolio_urls?: string[];
}

interface AuthContextValue {
  bootstrapping: boolean;
  user: PublicUserProfile | null;
  justRegistered: boolean;
  clearJustRegistered: () => void;
  apiBaseUrl: string;
  signIn: (
    email: string,
    password: string,
    totpCode?: string
  ) => Promise<LoginOutcome>;
  signInWithGoogleCode: (exchangeCode: string) => Promise<void>;
  registerAccount: (payload: RegisterPayload) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<PublicUserProfile | null>;
  syncUserProfile: (partialProfile: Partial<PublicUserProfile>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [user, setUser] = useState<PublicUserProfile | null>(null);
  const [justRegistered, setJustRegistered] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(getApiBaseUrl());

  const clearJustRegistered = useCallback(() => {
    setJustRegistered(false);
  }, []);

  const syncUserProfile = useCallback(
    async (partialProfile: Partial<PublicUserProfile>) => {
      setUser((prev) => {
        if (!prev) return prev;
        const merged = { ...prev, ...partialProfile } as PublicUserProfile;
        void saveStoredUserProfile(merged);
        return merged;
      });
    },
    []
  );

  const refreshProfile = useCallback(async (): Promise<PublicUserProfile | null> => {
    const token = await mobileTokenStorage.getAccessToken();
    if (!token) {
      setUser(null);
      return null;
    }
    try {
      const res = await mobileApiFetch<{ user: PublicUserProfile }>('/auth/me');
      setUser(res.user);
      await saveStoredUserProfile(res.user);
      return res.user;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onSessionExpired(() => {
      setUser(null);
      setJustRegistered(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        const hydratedUrl = await hydrateConfiguredApiBaseUrl();
        if (active) setApiBaseUrl(hydratedUrl);

        const cachedProfile = await getStoredUserProfile();
        const storedAccess = await mobileTokenStorage.getAccessToken();
        if (cachedProfile && storedAccess && active) {
          setUser(cachedProfile);
        }

        if (storedAccess) {
          try {
            const live = await mobileApiFetch<{ user: PublicUserProfile }>('/auth/me');
            if (active) {
              setUser(live.user);
              await saveStoredUserProfile(live.user);
            }
          } catch {
            const stillHasToken = await mobileTokenStorage.getAccessToken();
            if (!stillHasToken && active) {
              setUser(null);
            }
          }
        }
      } finally {
        if (active) setBootstrapping(false);
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(
    async (
      email: string,
      password: string,
      totpCode?: string
    ): Promise<LoginOutcome> => {
      const res = await mobileApiFetch<{
        requiresTwoFactor?: boolean;
        message?: string;
        user?: PublicUserProfile;
        accessToken?: string;
        refreshToken?: string;
      }>('/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          email,
          password,
          totp_code: totpCode && totpCode.trim().length > 0 ? totpCode.trim() : undefined,
        }),
      });

      if (res.requiresTwoFactor) {
        return {
          requiresTwoFactor: true,
          message: res.message || 'Enter your 6-digit verification code.',
        };
      }

      if (res.accessToken && res.user) {
        setJustRegistered(false);
        await mobileTokenStorage.saveTokens(
          res.accessToken,
          res.refreshToken || res.accessToken
        );
        await saveStoredUserProfile(res.user);
        setUser(res.user);
      }

      return { requiresTwoFactor: false };
    },
    []
  );

  const processedGoogleCodesRef = React.useRef<Set<string>>(new Set());

  const signInWithGoogleCode = useCallback(async (exchangeCode: string) => {
    const cleanCode = exchangeCode.trim();
    if (!cleanCode || processedGoogleCodesRef.current.has(cleanCode)) {
      return;
    }
    processedGoogleCodesRef.current.add(cleanCode);

    try {
      const res = await mobileApiFetch<{
        user: PublicUserProfile;
        accessToken: string;
        refreshToken?: string;
      }>('/auth/google/exchange', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ code: cleanCode }),
      });

      if (res.accessToken && res.user) {
        setJustRegistered(false);
        await mobileTokenStorage.saveTokens(
          res.accessToken,
          res.refreshToken || res.accessToken
        );
        await saveStoredUserProfile(res.user);
        setUser(res.user);
      }
    } catch (err) {
      processedGoogleCodesRef.current.delete(cleanCode);
      throw err;
    }
  }, []);

  const registerAccount = useCallback(async (payload: RegisterPayload): Promise<void> => {
    const res = await mobileApiFetch<{
      user: PublicUserProfile;
      accessToken: string;
      refreshToken?: string;
    }>('/auth/register', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify(payload),
    });

    await mobileTokenStorage.saveTokens(
      res.accessToken,
      res.refreshToken || res.accessToken
    );
    await saveStoredUserProfile(res.user);
    setJustRegistered(true);
    setUser(res.user);
  }, []);

  const signOut = useCallback(async () => {
    try {
      const refreshToken = await mobileTokenStorage.getRefreshToken();
      await mobileApiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Proceed with local wipe even if offline
    } finally {
      setJustRegistered(false);
      await mobileTokenStorage.clearTokens();
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      bootstrapping,
      user,
      justRegistered,
      clearJustRegistered,
      apiBaseUrl,
      signIn,
      signInWithGoogleCode,
      registerAccount,
      signOut,
      refreshProfile,
      syncUserProfile,
    }),
    [
      bootstrapping,
      user,
      justRegistered,
      clearJustRegistered,
      apiBaseUrl,
      signIn,
      signInWithGoogleCode,
      registerAccount,
      signOut,
      refreshProfile,
      syncUserProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
