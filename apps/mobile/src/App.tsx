import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { StudioPreloader } from './components/common/StudioPreloader';
import { resolveMobileRootScreenForRole } from './index';
import { parseStudioDeepLink } from './lib/deepLinks';
import { AuthScreen } from './screens/auth/AuthScreen';
import { CustomerRootNavigator } from './screens/customer/CustomerRootNavigator';
import { OnboardingFlowScreen } from './screens/onboarding/OnboardingFlowScreen';
import { PhotographerWorkspaceScreen } from './screens/photographer/PhotographerWorkspaceScreen';
import { WebOnlyRoleNoticeScreen } from './screens/shared/WebOnlyRoleNoticeScreen';
import { AuthProvider, useAuth } from './state/AuthContext';
import { OBSIDIAN } from './theme/obsidianTheme';

function SafeShell() {
  const insets = useSafeAreaInsets();
  const { user, bootstrapping, signInWithGoogleCode } = useAuth();

  const [guestStage, setGuestStage] = useState<'onboarding' | 'auth'>('onboarding');
  const [guestAuthMode, setGuestAuthMode] = useState<'login' | 'register'>('register');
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
        setGuestStage('auth');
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

  // Follows the Figma mobile prototype: Welcome -> 01/03..03/03 Onboarding -> Auth -> Workspace
  let content: React.ReactNode;
  if (!user) {
    if (guestStage === 'onboarding' && !pendingResetToken) {
      content = (
        <OnboardingFlowScreen
          onCreateAccount={() => {
            setGuestAuthMode('register');
            setGuestStage('auth');
          }}
          onSignIn={() => {
            setGuestAuthMode('login');
            setGuestStage('auth');
          }}
        />
      );
    } else {
      content = (
        <AuthScreen
          initialMode={pendingResetToken ? 'reset' : guestAuthMode}
          onNavigateBack={() => setGuestStage('onboarding')}
          initialResetToken={pendingResetToken}
          onClearInitialResetToken={() => setPendingResetToken(null)}
        />
      );
    }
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

  const appShell = (
    <View
      style={[
        styles.safeArea,
        { paddingTop: insets.top },
        Platform.OS === 'web' && styles.webPhoneFrame,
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

  if (Platform.OS === 'web') {
    return <View style={styles.webBackdrop}>{appShell}</View>;
  }

  return appShell;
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
  webBackdrop: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webPhoneFrame: {
    width: '100%',
    maxWidth: 412,
    maxHeight: 892,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2D2823',
  },
  safeArea: {
    flex: 1,
    backgroundColor: OBSIDIAN.bg,
  },
  innerBody: {
    flex: 1,
    backgroundColor: OBSIDIAN.bg,
  },
});
