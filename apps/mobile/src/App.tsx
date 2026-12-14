import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { ICX_COLORS } from '@icx/ui-core';
import { StudioPreloader } from './components/common/StudioPreloader';
import { resolveMobileRootScreenForRole } from './index';
import { parseStudioDeepLink } from './lib/deepLinks';
import { CustomerRootNavigator } from './screens/customer/CustomerRootNavigator';
import { PhotographerWorkspaceScreen } from './screens/photographer/PhotographerWorkspaceScreen';
import { WebOnlyRoleNoticeScreen } from './screens/shared/WebOnlyRoleNoticeScreen';
import { AuthProvider, useAuth } from './state/AuthContext';

function SafeShell() {
  const insets = useSafeAreaInsets();
  const { user, bootstrapping, signInWithGoogleCode } = useAuth();

  const [pendingVerifyToken, setPendingVerifyToken] = useState<string | null>(null);
  const [pendingResetToken, setPendingResetToken] = useState<string | null>(null);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [pendingBookingId, setPendingBookingId] = useState<string | null>(null);

  const handleIncomingUrl = useCallback(
    (rawUrl: string | null) => {
      const parsed = parseStudioDeepLink(rawUrl);
      if (!parsed) return;

      if (parsed.kind === 'verify_email') {
        setPendingVerifyToken(parsed.token);
      } else if (parsed.kind === 'reset_password') {
        setPendingResetToken(parsed.token);
      } else if (parsed.kind === 'google_oauth') {
        void signInWithGoogleCode(parsed.code).catch(() => undefined);
      } else if (parsed.kind === 'edit_order') {
        setPendingOrderId(parsed.orderId);
      } else if (parsed.kind === 'booking') {
        setPendingBookingId(parsed.bookingId);
      }
    },
    [signInWithGoogleCode]
  );

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let active = true;
    (async () => {
      try {
        const check = await Updates.checkForUpdateAsync();
        if (active && check.isAvailable) {
          await Updates.fetchUpdateAsync();
          if (active) {
            await Updates.reloadAsync();
          }
        }
      } catch {
        // Ignore transient network errors when checking for OTA updates
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void Linking.getInitialURL().then((initialUrl) => {
      handleIncomingUrl(initialUrl);
    });

    const sub = Linking.addEventListener('url', (event) => {
      handleIncomingUrl(event.url);
    });

    return () => {
      sub.remove();
    };
  }, [handleIncomingUrl]);

  // Zero prescreen: opens directly into the Home & Studio Navigator just like https://icxora.com
  let content: React.ReactNode;
  if (!user) {
    content = (
      <CustomerRootNavigator
        deepLinkVerifyToken={pendingVerifyToken}
        onClearDeepLinkVerifyToken={() => setPendingVerifyToken(null)}
        deepLinkResetToken={pendingResetToken}
        onClearDeepLinkResetToken={() => setPendingResetToken(null)}
        deepLinkOrderId={pendingOrderId}
        onClearDeepLinkOrderId={() => setPendingOrderId(null)}
        deepLinkBookingId={pendingBookingId}
        onClearDeepLinkBookingId={() => setPendingBookingId(null)}
      />
    );
  } else {
    const rootTarget = resolveMobileRootScreenForRole(user);
    if (rootTarget === 'CustomerRootStack') {
      content = (
        <CustomerRootNavigator
          deepLinkVerifyToken={pendingVerifyToken}
          onClearDeepLinkVerifyToken={() => setPendingVerifyToken(null)}
          deepLinkResetToken={pendingResetToken}
          onClearDeepLinkResetToken={() => setPendingResetToken(null)}
          deepLinkOrderId={pendingOrderId}
          onClearDeepLinkOrderId={() => setPendingOrderId(null)}
          deepLinkBookingId={pendingBookingId}
          onClearDeepLinkBookingId={() => setPendingBookingId(null)}
        />
      );
    } else if (rootTarget === 'PhotographerRootStack') {
      content = (
        <PhotographerWorkspaceScreen
          deepLinkVerifyToken={pendingVerifyToken}
          onClearDeepLinkVerifyToken={() => setPendingVerifyToken(null)}
        />
      );
    } else {
      content = <WebOnlyRoleNoticeScreen />;
    }
  }

  return (
    <View
      style={[
        styles.safeArea,
        { paddingTop: insets.top },
      ]}
    >
      <StatusBar style="light" />
      <View
        style={[
          styles.innerBody,
          { paddingBottom: insets.bottom },
        ]}
      >
        {content}
      </View>
      <StudioPreloader ready={!bootstrapping} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <SafeShell />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#09090B',
  },
  innerBody: {
    flex: 1,
    backgroundColor: ICX_COLORS.deepSlate,
  },
});
