import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatNaira, ICX_COLORS } from '@icx/ui-core';
import {
  EmptyStudioState,
  ErrorBanner,
  resolveStatusTone,
  SectionHeader,
  StudioBadge,
  StudioButton,
  StudioCard,
  SuccessBanner,
} from '../../components/common/StudioPrimitives';
import { mobileApiFetch } from '../../lib/apiClient';
import {
  launchPaystackMobileCheckout,
  unlockAndShareCleanDeliverable,
} from '../../lib/checkoutAndDownload';
import { useAuth } from '../../state/AuthContext';

export interface CustomerOverviewNavigationProps {
  onOpenEditingOrder: (orderId?: string) => void;
  onOpenBooking: (bookingId?: string) => void;
  onOpenRentals: () => void;
}

interface OrderSummary {
  id: string;
  package_name: string;
  picture_count: number;
  total_amount: string;
  balance_amount: string;
  payment_state: string;
  status: string;
  photo_count_uploaded: string;
  created_at: string;
}

interface BookingSummary {
  id: string;
  service_title: string;
  photographer_name: string;
  photographer_location: string | null;
  price: string;
  status: string;
  start_time: string;
  deliverables_count: number;
}

interface RentalSummary {
  id: string;
  item_name: string;
  units: number;
  start_date: string;
  end_date: string;
  total_amount: string;
  status: string;
  held_until: string | null;
}

export function CustomerOverviewScreen({
  onOpenEditingOrder,
  onOpenBooking,
  onOpenRentals,
}: CustomerOverviewNavigationProps) {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [rentals, setRentals] = useState<RentalSummary[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setRefreshing(true);
    try {
      const [ordersRes, bookingsRes, rentalsRes] = await Promise.all([
        mobileApiFetch<{ orders: OrderSummary[] }>('/editing/orders').catch(() => ({
          orders: [],
        })),
        mobileApiFetch<{ bookings: BookingSummary[] }>('/bookings/my').catch(() => ({
          bookings: [],
        })),
        mobileApiFetch<{ rentals: RentalSummary[] }>('/rentals/my').catch(() => ({
          rentals: [],
        })),
      ]);
      setOrders(ordersRes.orders);
      setBookings(bookingsRes.bookings);
      setRentals(rentalsRes.rentals);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleQuickPay(
    targetType: 'edit_order' | 'booking' | 'rental',
    targetId: string,
    paymentType?: 'deposit' | 'balance' | 'full'
  ) {
    setActionId(targetId);
    setErrorMsg(null);
    try {
      await launchPaystackMobileCheckout({
        targetType,
        targetId,
        paymentType,
      });
      setSuccessMsg('Payment window closed — refreshing your order status...');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start payment.');
    } finally {
      setActionId(null);
    }
  }

  async function handleQuickCleanDownload(
    targetType: 'edit_order' | 'booking',
    targetId: string
  ) {
    setActionId(targetId);
    setErrorMsg(null);
    try {
      await unlockAndShareCleanDeliverable({
        targetType,
        targetId,
        photoId: 'zip',
      });
      setSuccessMsg('Final high-resolution download ready.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to download clean files.');
    } finally {
      setActionId(null);
    }
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void loadDashboard()} />
      }
    >
      <SectionHeader
        eyebrow="DASHBOARD"
        title={`Welcome, ${user?.full_name?.split(' ')[0] || 'Client'}`}
        subtitle="Manage your photo editing orders, photographer bookings, and equipment rentals."
      />

      <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)} />

      {/* KPI Metrics Row */}
      <View style={styles.kpiRow}>
        <Pressable style={styles.kpiBox} onPress={() => onOpenEditingOrder()}>
          <Text style={styles.kpiNumber}>{orders.length}</Text>
          <Text style={styles.kpiLabel}>Editing Orders</Text>
        </Pressable>
        <Pressable style={styles.kpiBox} onPress={() => onOpenBooking()}>
          <Text style={styles.kpiNumber}>{bookings.length}</Text>
          <Text style={styles.kpiLabel}>Bookings</Text>
        </Pressable>
        <Pressable style={styles.kpiBox} onPress={onOpenRentals}>
          <Text style={styles.kpiNumber}>{rentals.length}</Text>
          <Text style={styles.kpiLabel}>Rentals</Text>
        </Pressable>
      </View>

      {/* Recent Editing Orders */}
      <View style={styles.blockHeader}>
        <Text style={styles.blockTitle}>Photo Editing Orders</Text>
        <Pressable onPress={() => onOpenEditingOrder()}>
          <Text style={styles.linkText}>New Order →</Text>
        </Pressable>
      </View>

      {orders.length === 0 ? (
        <EmptyStudioState
          title="No photo editing orders yet"
          description="Upload your photos and choose an editing package to get started."
          actionLabel="Start Editing Order"
          onAction={() => onOpenEditingOrder()}
        />
      ) : (
        orders.slice(0, 4).map((ord) => (
          <StudioCard key={ord.id} style={{ marginBottom: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.itemTitle}>{ord.package_name}</Text>
              <StudioBadge
                label={ord.status}
                tone={resolveStatusTone(ord.status)}
              />
            </View>
            <Text style={styles.itemMeta}>
              Order #{ord.id.slice(0, 8)} • {ord.photo_count_uploaded}/{ord.picture_count}{' '}
              uploaded • Total {formatNaira(ord.total_amount)}
            </Text>

            <View style={styles.cardActions}>
              <StudioButton
                label="View Previews"
                variant="outline"
                small
                onPress={() => onOpenEditingOrder(ord.id)}
              />
              {ord.payment_state === 'unpaid' ? (
                <StudioButton
                  label="Pay Deposit"
                  small
                  loading={actionId === ord.id}
                  onPress={() => void handleQuickPay('edit_order', ord.id, 'deposit')}
                />
              ) : null}
              {ord.payment_state === 'deposit_paid' ? (
                <StudioButton
                  label={`Pay Balance (${formatNaira(ord.balance_amount)})`}
                  small
                  loading={actionId === ord.id}
                  onPress={() => void handleQuickPay('edit_order', ord.id, 'balance')}
                />
              ) : null}
              {ord.payment_state === 'fully_paid' ? (
                <StudioButton
                  label="Download ZIP"
                  variant="secondary"
                  small
                  loading={actionId === ord.id}
                  onPress={() => void handleQuickCleanDownload('edit_order', ord.id)}
                />
              ) : null}
            </View>
          </StudioCard>
        ))
      )}

      {/* Upcoming Shoot Bookings */}
      <View style={[styles.blockHeader, { marginTop: 20 }]}>
        <Text style={styles.blockTitle}>Photographer Bookings</Text>
        <Pressable onPress={() => onOpenBooking()}>
          <Text style={styles.linkText}>Find Photographer →</Text>
        </Pressable>
      </View>

      {bookings.length === 0 ? (
        <EmptyStudioState
          title="No photographer bookings"
          description="Book trusted portrait, wedding, event, and commercial photographers in Lagos and Abuja."
          actionLabel="Browse Photographers"
          onAction={() => onOpenBooking()}
        />
      ) : (
        bookings.slice(0, 4).map((bk) => (
          <StudioCard key={bk.id} style={{ marginBottom: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.itemTitle}>{bk.service_title}</Text>
              <StudioBadge label={bk.status} tone={resolveStatusTone(bk.status)} />
            </View>
            <Text style={styles.itemMeta}>
              {bk.photographer_name} • {formatNaira(bk.price)} •{' '}
              {new Date(bk.start_time).toLocaleDateString()}
            </Text>
            <View style={styles.cardActions}>
              <StudioButton
                label="View Booking"
                variant="outline"
                small
                onPress={() => onOpenBooking(bk.id)}
              />
              {['accepted', 'awaiting_payment'].includes(bk.status) ? (
                <StudioButton
                  label="Pay Now"
                  small
                  loading={actionId === bk.id}
                  onPress={() => void handleQuickPay('booking', bk.id, 'full')}
                />
              ) : null}
            </View>
          </StudioCard>
        ))
      )}

      {/* Equipment Rentals */}
      <View style={[styles.blockHeader, { marginTop: 20 }]}>
        <Text style={styles.blockTitle}>Equipment Rentals</Text>
        <Pressable onPress={onOpenRentals}>
          <Text style={styles.linkText}>Rent Equipment →</Text>
        </Pressable>
      </View>

      {rentals.length === 0 ? (
        <EmptyStudioState
          title="No equipment rentals"
          description="Rent cameras, lenses, and studio lighting in Lagos and Abuja."
          actionLabel="Browse Equipment"
          onAction={onOpenRentals}
        />
      ) : (
        rentals.slice(0, 4).map((rt) => (
          <StudioCard key={rt.id} style={{ marginBottom: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.itemTitle}>{rt.item_name}</Text>
              <StudioBadge label={rt.status} tone={resolveStatusTone(rt.status)} />
            </View>
            <Text style={styles.itemMeta}>
              {rt.units} unit(s) • {rt.start_date} → {rt.end_date} •{' '}
              {formatNaira(rt.total_amount)}
            </Text>
            {rt.status === 'held' ? (
              <View style={styles.cardActions}>
                <StudioButton
                  label="Complete Payment"
                  small
                  loading={actionId === rt.id}
                  onPress={() => void handleQuickPay('rental', rt.id, 'full')}
                />
              </View>
            ) : null}
          </StudioCard>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 18,
    paddingBottom: 110,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  kpiBox: {
    flex: 1,
    backgroundColor: ICX_COLORS.workspaceDark,
    borderWidth: 1,
    borderColor: ICX_COLORS.slateBorder,
    borderRadius: 14,
    padding: 14,
  },
  kpiNumber: {
    fontSize: 22,
    fontWeight: '900',
    color: ICX_COLORS.warmSand,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: ICX_COLORS.sandMuted,
    marginTop: 2,
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  blockTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
    flex: 1,
  },
  itemMeta: {
    fontSize: 12,
    color: ICX_COLORS.sandMuted,
    marginTop: 4,
  },
  cardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
});
