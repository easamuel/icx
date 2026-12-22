import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import { TabNavIcon, type TabIconName } from '../../components/common/TabNavIcon';
import { useAuth } from '../../state/AuthContext';
import { OBSIDIAN } from '../../theme/obsidianTheme';
import { AuthScreen } from '../auth/AuthScreen';
import { AccountSecurityScreen } from '../shared/AccountSecurityScreen';
import { CustomerBookingsScreen } from './CustomerBookingsScreen';
import { CustomerEditingScreen } from './CustomerEditingScreen';
import { CustomerOverviewScreen } from './CustomerOverviewScreen';
import { CustomerRentalsScreen } from './CustomerRentalsScreen';

type CustomerTab = 'overview' | 'editing' | 'bookings' | 'rentals' | 'security';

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

export function CustomerRootNavigator({
  deepLinkVerifyToken,
  onClearDeepLinkVerifyToken,
  deepLinkOrderId,
  onClearDeepLinkOrderId,
  deepLinkBookingId,
  onClearDeepLinkBookingId,
}: CustomerRootNavigatorProps = {}) {
  const { user, justRegistered, clearJustRegistered } = useAuth();
  const [activeTab, setActiveTab] = useState<CustomerTab>('overview');
  const [focusOrderId, setFocusOrderId] = useState<string | null>(null);
  const [focusBookingId, setFocusBookingId] = useState<string | null>(null);
  const [pendingVerifyToken, setPendingVerifyToken] = useState<string | null>(null);
  const [showVerifyScreen, setShowVerifyScreen] = useState(false);

  useEffect(() => {
    if (justRegistered) {
      setShowVerifyScreen(true);
      clearJustRegistered();
    }
  }, [justRegistered, clearJustRegistered]);

  useEffect(() => {
    if (deepLinkVerifyToken) {
      setPendingVerifyToken(deepLinkVerifyToken);
      setShowVerifyScreen(true);
      onClearDeepLinkVerifyToken?.();
    }
  }, [deepLinkVerifyToken, onClearDeepLinkVerifyToken]);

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

  // Right after email signup (or when tapping email verification link), show the Figma link verification screen
  if ((showVerifyScreen || pendingVerifyToken) && user && !user.email_verified_at) {
    return (
      <AuthScreen
        initialMode="verify"
        initialVerifyEmail={user.email}
        initialVerifyToken={pendingVerifyToken}
        onClearInitialVerifyToken={() => setPendingVerifyToken(null)}
        onNavigateBack={() => setShowVerifyScreen(false)}
        onVerified={() => {
          setShowVerifyScreen(false);
          setActiveTab('overview');
        }}
      />
    );
  }

  return (
    <View style={styles.root}>
      {/* Clean Figma Header: Pure ICXORA Wordmark on Obsidian */}
      <View style={styles.header}>
        <Pressable onPress={() => setActiveTab('overview')} hitSlop={8}>
          <IcxLogoMobile variant="light" size="sm" />
        </Pressable>
      </View>

      {/* Active Screen Viewport */}
      <View style={styles.viewport}>
        {activeTab === 'overview' ? (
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

        {activeTab === 'security' ? (
          <AccountSecurityScreen
            initialVerifyToken={pendingVerifyToken}
            onClearInitialVerifyToken={() => setPendingVerifyToken(null)}
            onContinueToWorkspace={() => setActiveTab('overview')}
            onOpenOrders={() => setActiveTab('overview')}
            onOpenPhotographers={() => setActiveTab('bookings')}
            onOpenRentals={() => setActiveTab('rentals')}
          />
        ) : null}
      </View>

      {/* Clean Obsidian Bottom Navigation */}
      <View style={styles.tabBar}>
        {(
          [
            { key: 'overview', label: 'Orders', icon: 'dashboard' as TabIconName },
            { key: 'editing', label: 'Retouch', icon: 'editing' as TabIconName },
            { key: 'bookings', label: 'Book', icon: 'photographers' as TabIconName },
            { key: 'rentals', label: 'Rent', icon: 'rentals' as TabIconName },
            { key: 'security', label: 'Account', icon: 'profile' as TabIconName },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              onPress={() => setActiveTab(tab.key)}
              style={styles.tabBtn}
            >
              <View style={[styles.tabPill, selected && styles.tabPillSelected]}>
                <TabNavIcon name={tab.icon} active={selected} size={20} />
              </View>
              <Text style={[styles.tabLabel, selected && styles.tabLabelSelected]}>
                {tab.label}
              </Text>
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
    backgroundColor: OBSIDIAN.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: OBSIDIAN.bg,
  },
  viewport: {
    flex: 1,
    backgroundColor: OBSIDIAN.bg,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: OBSIDIAN.bg,
    borderTopWidth: 1,
    borderTopColor: OBSIDIAN.borderSoft,
    paddingTop: 8,
    paddingBottom: 8,
    paddingHorizontal: 6,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillSelected: {
    backgroundColor: OBSIDIAN.goldBgTint,
    borderWidth: 1,
    borderColor: OBSIDIAN.goldBorderTint,
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: OBSIDIAN.textSecondary,
  },
  tabLabelSelected: {
    color: OBSIDIAN.gold,
  },
});
