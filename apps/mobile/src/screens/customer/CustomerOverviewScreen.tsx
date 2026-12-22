import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatNaira } from '@icx/ui-core';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import { mobileApiFetch } from '../../lib/apiClient';
import { OBSIDIAN, SERIF_FONT } from '../../theme/obsidianTheme';

export interface CustomerOverviewNavigationProps {
  onOpenEditingOrder: (orderId?: string) => void;
  onOpenBooking: (bookingId?: string) => void;
  onOpenRentals: () => void;
}

type OrdersTab = 'editing' | 'bookings' | 'rentals';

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
  thumbnail_url?: string | null;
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
  thumbnail_url?: string | null;
}

interface RentalSummary {
  id: string;
  item_name: string;
  units: number;
  start_date: string;
  end_date: string;
  total_amount: string;
  security_deposit?: string | null;
  status: string;
  held_until: string | null;
  created_at?: string;
  image_url?: string | null;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} · ${timePart}`;
}

function shortRef(prefix: string, id: string): string {
  return `ICX-${prefix}${id.replace(/-/g, '').slice(0, 4).toUpperCase()}`;
}

function getBadgeVisual(status: string): {
  label: string;
  bg: string;
  text: string;
} {
  const s = (status || '').toLowerCase();
  if (s === 'active' || s === 'picked_up' || s === 'in_use') {
    return { label: 'Active', bg: OBSIDIAN.badgeSuccessBg, text: OBSIDIAN.badgeSuccessText };
  }
  if (s === 'completed' || s === 'returned' || s === 'delivered' || s === 'confirmed') {
    return { label: 'Completed', bg: OBSIDIAN.badgeSuccessBg, text: OBSIDIAN.badgeSuccessText };
  }
  if (s === 'cancelled' || s === 'canceled' || s === 'expired' || s === 'declined') {
    return { label: 'Cancelled', bg: OBSIDIAN.badgeDangerBg, text: OBSIDIAN.badgeDangerText };
  }
  if (s === 'in_review' || s === 'proofs_ready' || s === 'editing' || s === 'processing') {
    return { label: 'In review', bg: OBSIDIAN.badgeAmberBg, text: OBSIDIAN.badgeAmberText };
  }
  const nice = s.replace(/_/g, ' ');
  return {
    label: nice ? nice.charAt(0).toUpperCase() + nice.slice(1) : 'Pending',
    bg: OBSIDIAN.badgeAmberBg,
    text: OBSIDIAN.badgeAmberText,
  };
}

export function CustomerOverviewScreen({
  onOpenEditingOrder,
  onOpenBooking,
  onOpenRentals,
}: CustomerOverviewNavigationProps) {
  const [activeTab, setActiveTab] = useState<OrdersTab>('editing');
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [bookings, setBookings] = useState<BookingSummary[]>([]);
  const [rentals, setRentals] = useState<RentalSummary[]>([]);
  const [selectedRental, setSelectedRental] = useState<RentalSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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
      setOrders(ordersRes.orders || []);
      setBookings(bookingsRes.bookings || []);
      setRentals(rentalsRes.rentals || []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  // DETAIL VIEW: ACTIVE RENTAL (Matches node-id=2-263)
  if (selectedRental) {
    const badge = getBadgeVisual(selectedRental.status);
    const refCode = shortRef('R', selectedRental.id);
    const depositKobo = selectedRental.security_deposit
      ? Number(selectedRental.security_deposit)
      : Math.round(Number(selectedRental.total_amount || 0) * 0.5);

    return (
      <View style={styles.root}>
        <View style={styles.detailTopBar}>
          <Pressable
            accessibilityLabel="Back to My orders"
            onPress={() => setSelectedRental(null)}
            style={({ pressed }) => [
              styles.backCircle,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.backChevron}>‹</Text>
          </Pressable>
          <IcxLogoMobile variant="light" size="sm" />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.eyebrow}>
            {refCode}  /  {badge.label.toUpperCase()}
          </Text>
          <Text style={styles.serifHeading}>
            {badge.label === 'Active' ? 'Active rental' : `${badge.label} rental`}
          </Text>
          <Text style={styles.subtitle}>
            {selectedRental.item_name} · Lagos vault.
          </Text>

          {/* Item Summary Card */}
          <View style={styles.orderCard}>
            {selectedRental.image_url ? (
              <Image
                source={{ uri: selectedRental.image_url }}
                style={styles.thumb}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.thumbFallback}>
                <Text style={styles.thumbFallbackText}>ICX</Text>
              </View>
            )}
            <View style={styles.orderMeta}>
              <Text style={styles.orderTitle} numberOfLines={1}>
                {selectedRental.item_name}
              </Text>
              <Text style={styles.orderSub} numberOfLines={1}>
                {selectedRental.units} {selectedRental.units === 1 ? 'unit' : 'units'} · Insured vault kit
              </Text>
            </View>
            <View style={[styles.badge, { backgroundColor: badge.bg }]}>
              <Text style={[styles.badgeText, { color: badge.text }]}>
                {badge.label}
              </Text>
            </View>
          </View>

          {/* Key-Value Schedule & Deposit Card */}
          <View style={styles.detailsCard}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Collected</Text>
              <Text style={styles.detailValue}>
                {formatDateTime(selectedRental.start_date)}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Return by</Text>
              <Text style={styles.detailValue}>
                {formatDateTime(selectedRental.end_date)}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Security deposit held</Text>
              <Text style={styles.detailValueGold}>
                {formatNaira(depositKobo)}
              </Text>
            </View>
          </View>

          {/* Timeline Events */}
          <View style={styles.timeline}>
            <View style={styles.timelineRow}>
              <View style={styles.timelineDot} />
              <View style={styles.timelineBody}>
                <Text style={styles.timelineTitle}>Equipment collected</Text>
                <Text style={styles.timelineSub}>
                  {formatShortDate(selectedRental.start_date)} · Condition checklist signed
                </Text>
              </View>
            </View>

            <View style={styles.timelineRow}>
              <View style={styles.timelineDot} />
              <View style={styles.timelineBody}>
                <Text style={styles.timelineTitle}>Reservation paid</Text>
                <Text style={styles.timelineSub}>
                  {formatShortDate(selectedRental.created_at || selectedRental.start_date)} ·{' '}
                  {formatNaira(selectedRental.total_amount)} received
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  const subtitleText =
    activeTab === 'rentals'
      ? 'Reserved, active and returned equipment.'
      : activeTab === 'bookings'
        ? 'Upcoming and completed studio sessions.'
        : 'View and manage all three services.';

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDashboard()}
            tintColor={OBSIDIAN.gold}
          />
        }
      >
        <Text style={styles.eyebrow}>YOUR WORKSPACE</Text>
        <Text style={styles.serifHeading}>My orders</Text>
        <Text style={styles.subtitle}>{subtitleText}</Text>

        {/* Segmented Filter Pills (Editing | Bookings | Rentals) */}
        <View style={styles.tabsRow}>
          {(
            [
              { key: 'editing', label: 'Editing' },
              { key: 'bookings', label: 'Bookings' },
              { key: 'rentals', label: 'Rentals' },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[styles.filterPill, selected && styles.filterPillActive]}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    selected && styles.filterPillTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* EDITING ORDERS LIST (node-id=2-274) */}
        {activeTab === 'editing' ? (
          orders.length === 0 ? (
            <Pressable
              onPress={() => onOpenEditingOrder()}
              style={styles.emptyCard}
            >
              <Text style={styles.orderTitle}>No retouching orders yet</Text>
              <Text style={styles.orderSub}>
                Start a magazine-grade photo editing job.
              </Text>
            </Pressable>
          ) : (
            <View style={styles.listStack}>
              {orders.map((order) => {
                const badge = getBadgeVisual(order.status);
                const count = Number(order.picture_count || order.photo_count_uploaded || 0);
                return (
                  <Pressable
                    key={order.id}
                    onPress={() => onOpenEditingOrder(order.id)}
                    style={({ pressed }) => [
                      styles.orderCard,
                      pressed && styles.pressed,
                    ]}
                  >
                    {order.thumbnail_url ? (
                      <Image
                        source={{ uri: order.thumbnail_url }}
                        style={styles.thumb}
                        resizeMode="cover"
                      />
                    ) : null}
                    <View style={styles.orderMeta}>
                      <Text style={styles.orderTitle} numberOfLines={1}>
                        {order.package_name}
                      </Text>
                      <Text style={styles.orderSub} numberOfLines={1}>
                        {shortRef('', order.id)} · {count}{' '}
                        {count === 1 ? 'image' : 'images'}
                      </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.badgeText, { color: badge.text }]}>
                        {badge.label}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )
        ) : null}

        {/* BOOKINGS LIST */}
        {activeTab === 'bookings' ? (
          bookings.length === 0 ? (
            <Pressable
              onPress={() => onOpenBooking()}
              style={styles.emptyCard}
            >
              <Text style={styles.orderTitle}>No photographer bookings yet</Text>
              <Text style={styles.orderSub}>
                Book vetted editorial photographers in Lagos and Abuja.
              </Text>
            </Pressable>
          ) : (
            <View style={styles.listStack}>
              {bookings.map((booking) => {
                const badge = getBadgeVisual(booking.status);
                return (
                  <Pressable
                    key={booking.id}
                    onPress={() => onOpenBooking(booking.id)}
                    style={({ pressed }) => [
                      styles.orderCard,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.orderMeta}>
                      <Text style={styles.orderTitle} numberOfLines={1}>
                        {booking.service_title || booking.photographer_name}
                      </Text>
                      <Text style={styles.orderSub} numberOfLines={1}>
                        {formatShortDate(booking.start_time)} · {booking.photographer_name}
                      </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.badgeText, { color: badge.text }]}>
                        {badge.label}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )
        ) : null}

        {/* RENTALS LIST (node-id=2-284) */}
        {activeTab === 'rentals' ? (
          rentals.length === 0 ? (
            <Pressable onPress={onOpenRentals} style={styles.emptyCard}>
              <Text style={styles.orderTitle}>No equipment rentals yet</Text>
              <Text style={styles.orderSub}>
                Reserve cameras, lenses and lighting from the vault.
              </Text>
            </Pressable>
          ) : (
            <View style={styles.listStack}>
              {rentals.map((rental) => {
                const badge = getBadgeVisual(rental.status);
                const dateSpan = `${formatShortDate(rental.start_date)}–${formatShortDate(
                  rental.end_date
                )}`;
                return (
                  <Pressable
                    key={rental.id}
                    onPress={() => setSelectedRental(rental)}
                    style={({ pressed }) => [
                      styles.orderCard,
                      pressed && styles.pressed,
                    ]}
                  >
                    {rental.image_url ? (
                      <Image
                        source={{ uri: rental.image_url }}
                        style={styles.thumb}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={styles.thumbFallback}>
                        <Text style={styles.thumbFallbackText}>KIT</Text>
                      </View>
                    )}
                    <View style={styles.orderMeta}>
                      <Text style={styles.orderTitle} numberOfLines={1}>
                        {rental.item_name}
                      </Text>
                      <Text style={styles.orderSub} numberOfLines={1}>
                        {dateSpan} · {shortRef('R', rental.id)}
                      </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.badgeText, { color: badge.text }]}>
                        {badge.label}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: OBSIDIAN.bg,
  },
  detailTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  backCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: OBSIDIAN.surfaceElevated,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: {
    color: OBSIDIAN.gold,
    fontSize: 22,
    lineHeight: 24,
    marginTop: -2,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },
  eyebrow: {
    color: OBSIDIAN.gold,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.5,
  },
  serifHeading: {
    fontFamily: SERIF_FONT,
    color: OBSIDIAN.textPrimary,
    fontSize: 36,
    lineHeight: 42,
    fontWeight: '400',
    marginTop: 6,
  },
  subtitle: {
    color: OBSIDIAN.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
    marginBottom: 18,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#1D1916',
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
  },
  filterPillActive: {
    backgroundColor: OBSIDIAN.goldBgTint,
    borderColor: OBSIDIAN.goldBorderTint,
  },
  filterPillText: {
    color: '#CFC9C0',
    fontSize: 13,
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: OBSIDIAN.gold,
  },
  listStack: {
    gap: 12,
  },
  orderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 16,
    padding: 16,
  },
  emptyCard: {
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 16,
    padding: 20,
    gap: 6,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: OBSIDIAN.surfaceElevated,
  },
  thumbFallback: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: OBSIDIAN.surfaceElevated,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbFallbackText: {
    color: OBSIDIAN.gold,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  orderMeta: {
    flex: 1,
    gap: 3,
  },
  orderTitle: {
    color: OBSIDIAN.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  orderSub: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailsCard: {
    marginTop: 14,
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  detailLabel: {
    color: OBSIDIAN.textSecondary,
    fontSize: 14,
  },
  detailValue: {
    color: OBSIDIAN.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  detailValueGold: {
    color: OBSIDIAN.gold,
    fontSize: 14,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: OBSIDIAN.borderSoft,
  },
  timeline: {
    marginTop: 22,
    gap: 18,
    paddingLeft: 4,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: OBSIDIAN.gold,
    marginTop: 6,
  },
  timelineBody: {
    flex: 1,
    gap: 3,
  },
  timelineTitle: {
    color: OBSIDIAN.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  timelineSub: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
  },
  pressed: {
    opacity: 0.84,
  },
});
