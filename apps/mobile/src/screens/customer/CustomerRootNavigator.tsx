import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ICX_COLORS } from '@icx/ui-core';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import { TabNavIcon, type TabIconName } from '../../components/common/TabNavIcon';
import { WhatsAppConcierge } from '../../components/common/WhatsAppConcierge';
import { useAuth } from '../../state/AuthContext';
import { AuthScreen } from '../auth/AuthScreen';
import { AccountSecurityScreen } from '../shared/AccountSecurityScreen';
import { CustomerBookingsScreen } from './CustomerBookingsScreen';
import { CustomerEditingScreen } from './CustomerEditingScreen';
import { CustomerHomeScreen } from './CustomerHomeScreen';
import { CustomerOverviewScreen } from './CustomerOverviewScreen';
import { CustomerRentalsScreen } from './CustomerRentalsScreen';

type CustomerTab =
  | 'home'
  | 'editing'
  | 'bookings'
  | 'rentals'
  | 'overview'
  | 'security'
  | 'auth';

interface CustomerRootNavigatorProps {
  deepLinkVerifyToken?: string | null;
  onClearDeepLinkVerifyToken?: () => void;
  deepLinkResetToken?: string | null;
  onClearDeepLinkResetToken?: () => void;
  deepLinkOrderId?: string | null;
  onClearDeepLinkOrderId?: () => void;
  deepLinkBookingId?: string | null;
  onClearDeepLinkBookingId?: () => void;
}

/**
 * 1:1 Mirror of apps/web navigation (AppNavbar + HomePage default):
 * Opens directly on the Home screen ('home') without any login gatekeeper or prescreen,
 * allowing guests and signed-in clients to browse Home, Photo Editing, Photographers,
 * and Rent Equipment freely — identical to https://icxora.com.
 */
export function CustomerRootNavigator({
  deepLinkVerifyToken,
  onClearDeepLinkVerifyToken,
  deepLinkResetToken,
  onClearDeepLinkResetToken,
  deepLinkOrderId,
  onClearDeepLinkOrderId,
  deepLinkBookingId,
  onClearDeepLinkBookingId,
}: CustomerRootNavigatorProps = {}) {
  const { user, justRegistered, clearJustRegistered, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<CustomerTab>('home');
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [focusOrderId, setFocusOrderId] = useState<string | null>(null);
  const [focusBookingId, setFocusBookingId] = useState<string | null>(null);
  const [pendingVerifyToken, setPendingVerifyToken] = useState<string | null>(null);
  const [pendingResetToken, setPendingResetToken] = useState<string | null>(null);
  const [autoRedirectConfirm, setAutoRedirectConfirm] = useState(false);

  useEffect(() => {
    if (justRegistered) {
      setAutoRedirectConfirm(true);
      setActiveTab('security');
      clearJustRegistered();
    } else if (user && activeTab === 'auth') {
      setActiveTab('overview');
    }
  }, [justRegistered, clearJustRegistered, user, activeTab]);

  useEffect(() => {
    if (deepLinkVerifyToken) {
      setPendingVerifyToken(deepLinkVerifyToken);
      setAutoRedirectConfirm(true);
      setActiveTab('security');
      onClearDeepLinkVerifyToken?.();
    }
  }, [deepLinkVerifyToken, onClearDeepLinkVerifyToken]);

  useEffect(() => {
    if (deepLinkResetToken) {
      setPendingResetToken(deepLinkResetToken);
      setActiveTab('auth');
      onClearDeepLinkResetToken?.();
    }
  }, [deepLinkResetToken, onClearDeepLinkResetToken]);

  useEffect(() => {
    if (deepLinkOrderId) {
      setFocusOrderId(deepLinkOrderId);
      setActiveTab('editing');
      onClearDeepLinkOrderId?.();
    }
  }, [deepLinkOrderId, onClearDeepLinkOrderId]);

  useEffect(() => {
    if (deepLinkBookingId) {
      setFocusBookingId(deepLinkBookingId);
      setActiveTab('bookings');
      onClearDeepLinkBookingId?.();
    }
  }, [deepLinkBookingId, onClearDeepLinkBookingId]);

  // When on 'auth', AuthScreen renders its own identical AppNavbar header
  if (activeTab === 'auth' && !user) {
    return (
      <View style={styles.root}>
        <AuthScreen
          initialMode={authInitialMode}
          onNavigateHome={() => setActiveTab('home')}
          initialResetToken={pendingResetToken}
          onClearInitialResetToken={() => setPendingResetToken(null)}
        />
        <View style={styles.tabBar}>
          {(
            [
              { key: 'home', label: 'Home', icon: 'home' as TabIconName },
              { key: 'editing', label: 'Editing', icon: 'editing' as TabIconName },
              { key: 'bookings', label: 'Photographers', icon: 'photographers' as TabIconName },
              { key: 'rentals', label: 'Rentals', icon: 'rentals' as TabIconName },
              { key: 'auth', label: 'Sign In', icon: 'auth' as TabIconName },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                onPress={() => {
                  if (tab.key === 'auth') setAuthInitialMode('login');
                  setActiveTab(tab.key);
                }}
                style={styles.tabBtn}
              >
                <View style={[styles.tabPill, selected && styles.tabPillSelected]}>
                  <TabNavIcon name={tab.icon} active={selected} />
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* Official Studio Header Bar (1:1 with apps/web AppNavbar) */}
      <View style={styles.header}>
        <Pressable onPress={() => setActiveTab('home')}>
          <IcxLogoMobile variant="light" />
        </Pressable>

        {user ? (
          <View style={styles.headerRight}>
            <Pressable
              onPress={() => setActiveTab('security')}
              style={styles.userPill}
            >
              <Text numberOfLines={1} style={styles.userPillText}>
                {user.full_name}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void signOut()}
              style={styles.signOutPill}
            >
              <Text style={styles.signOutPillText}>Sign Out</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.headerRight}>
            <Pressable
              onPress={() => {
                setAuthInitialMode('login');
                setActiveTab('auth');
              }}
              style={styles.signInBtn}
            >
              <Text style={styles.signInBtnText}>Sign In</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setAuthInitialMode('register');
                setActiveTab('auth');
              }}
              style={styles.createAccountBtn}
            >
              <Text style={styles.createAccountBtnText}>Create Account</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Active Screen Viewport */}
      <View style={styles.viewport}>
        {activeTab === 'home' ? (
          <CustomerHomeScreen
            onNavigateTab={(target) => {
              if (target === 'overview' && !user) {
                setActiveTab('auth');
              } else {
                setActiveTab(target);
              }
            }}
          />
        ) : null}

        {activeTab === 'editing' ? (
          <CustomerEditingScreen
            initialOrderId={focusOrderId}
            onClearInitialOrder={() => setFocusOrderId(null)}
          />
        ) : null}

        {activeTab === 'bookings' ? (
          <CustomerBookingsScreen
            initialBookingId={focusBookingId}
            onClearInitialBooking={() => setFocusBookingId(null)}
          />
        ) : null}

        {activeTab === 'rentals' ? <CustomerRentalsScreen /> : null}

        {activeTab === 'overview' ? (
          user ? (
            <CustomerOverviewScreen
              onOpenEditingOrder={(orderId) => {
                if (orderId) setFocusOrderId(orderId);
                setActiveTab('editing');
              }}
              onOpenBooking={(bookingId) => {
                if (bookingId) setFocusBookingId(bookingId);
                setActiveTab('bookings');
              }}
              onOpenRentals={() => setActiveTab('rentals')}
            />
          ) : (
            <AuthScreen />
          )
        ) : null}

        {activeTab === 'security' ? (
          user ? (
            <AccountSecurityScreen
              initialVerifyToken={pendingVerifyToken}
              onClearInitialVerifyToken={() => setPendingVerifyToken(null)}
              autoRedirectOnConfirm={autoRedirectConfirm}
              onContinueToWorkspace={() => {
                setAutoRedirectConfirm(false);
                setActiveTab('overview');
              }}
            />
          ) : (
            <AuthScreen />
          )
        ) : null}
      </View>

      <WhatsAppConcierge />

      {/* Bottom Tab Navigation (Sleek Icon-Only Studio Bar) */}
      <View style={styles.tabBar}>
        {(
          [
            { key: 'home', label: 'Home', icon: 'home' as TabIconName },
            { key: 'editing', label: 'Photo Editing', icon: 'editing' as TabIconName },
            { key: 'bookings', label: 'Photographers', icon: 'photographers' as TabIconName },
            { key: 'rentals', label: 'Rent Equipment', icon: 'rentals' as TabIconName },
            {
              key: 'overview',
              label: user ? 'Dashboard' : 'Sign In',
              icon: (user ? 'dashboard' : 'auth') as TabIconName,
            },
          ] as const
        ).map((tab) => {
          const selected =
            activeTab === tab.key ||
            (tab.key === 'overview' && activeTab === 'security');
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              onPress={() => {
                if (tab.key === 'overview' && !user) {
                  setActiveTab('auth');
                } else {
                  setActiveTab(tab.key);
                }
              }}
              style={styles.tabBtn}
            >
              <View
                style={[styles.tabPill, selected && styles.tabPillSelected]}
              >
                <TabNavIcon name={tab.icon} active={selected} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ICX_COLORS.deepSlate,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
    backgroundColor: '#09090B',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  userPill: {
    borderWidth: 1,
    borderColor: '#27272A',
    backgroundColor: '#18181B',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: 130,
  },
  userPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  signOutPill: {
    borderWidth: 1,
    borderColor: '#27272A',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  signOutPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#D4D4D8',
  },
  signInBtn: {
    borderWidth: 1,
    borderColor: '#3F3F46',
    backgroundColor: '#18181B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  signInBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  createAccountBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  createAccountBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#09090B',
  },
  viewport: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: ICX_COLORS.slateBorder,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillSelected: {
    backgroundColor: '#09090B',
  },
  tabText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
  },
  tabTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
