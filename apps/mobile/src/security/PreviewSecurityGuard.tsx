import React, { useEffect, useState } from 'react';
import {
  Alert,
  AppState,
  type AppStateStatus,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { ICX_COLORS } from '@icx/ui-core';
import { reportMobileScreenshotAuditEvent } from '../index';
import { getApiBaseUrl } from '../config/env';
import { mobileTokenStorage } from '../lib/secureStorage';

interface PreviewSecurityGuardProps {
  targetEntity: 'edit_orders' | 'bookings';
  targetId: string;
  enabled?: boolean;
  children: React.ReactNode;
}

/**
 * Enforces ICX Studios Mobile Content Protection Policy (MA-06, MA-07, NF-17):
 * 1. Android: Activates FLAG_SECURE to block OS screenshots & screen recording.
 * 2. iOS / Android: Listens for screenshot events, warns user, and posts audit event to server.
 * 3. Multitasking Privacy Shield: Masks preview frames when app moves to inactive/background.
 */
export function PreviewSecurityGuard({
  targetEntity,
  targetId,
  enabled = true,
  children,
}: PreviewSecurityGuardProps) {
  const [obscured, setObscured] = useState(false);

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;

    const guardKey = `icx_preview_${targetEntity}_${targetId}`;
    void ScreenCapture.preventScreenCaptureAsync(guardKey).catch(() => undefined);

    const subscription = ScreenCapture.addScreenshotListener(() => {
      Alert.alert(
        'Studio Content Protected',
        'Watermarked studio proofs are protected under ICX Studios copyright policy. Clean master files unlock automatically once full payment is verified.'
      );

      void (async () => {
        const token = await mobileTokenStorage.getAccessToken();
        if (token) {
          await reportMobileScreenshotAuditEvent({
            apiBaseUrl: getApiBaseUrl(),
            accessToken: token,
            targetEntity,
            targetId,
            platform: Platform.OS === 'ios' ? 'ios' : 'android',
          });
        }
      })();
    });

    return () => {
      subscription.remove();
      void ScreenCapture.allowScreenCaptureAsync(guardKey).catch(() => undefined);
    };
  }, [enabled, targetEntity, targetId]);

  useEffect(() => {
    if (!enabled) return;

    const handleAppStateChange = (nextState: AppStateStatus) => {
      setObscured(nextState !== 'active');
    };

    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      sub.remove();
    };
  }, [enabled]);

  return (
    <View style={styles.container}>
      {children}
      {obscured && (
        <View style={styles.privacyShield}>
          <Text style={styles.shieldBadge}>ICX STUDIOS VAULT</Text>
          <Text style={styles.shieldTitle}>Studio Proof Protected</Text>
          <Text style={styles.shieldSub}>
            Preview stream masked while app is in background.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  privacyShield: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: ICX_COLORS.warmSand,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    borderRadius: 16,
    zIndex: 50,
  },
  shieldBadge: {
    color: '#A1A1AA',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 8,
  },
  shieldTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  shieldSub: {
    color: '#A1A1AA',
    fontSize: 12,
    textAlign: 'center',
  },
});
