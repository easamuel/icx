import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  BOOKING_PACKAGES,
  type BookingPackageType,
  type BookingRecord,
  type PhotographerProfileRecord,
} from '@icx/shared-types';
import { formatNaira, ICX_COLORS } from '@icx/ui-core';
import {
  EmptyStudioState,
  ErrorBanner,
  resolveStatusTone,
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioInput,
  SuccessBanner,
} from '../../components/common/StudioPrimitives';
import { getApiBaseUrl } from '../../config/env';
import { mobileApiFetch } from '../../lib/apiClient';
import {
  unlockAndShareCleanDeliverable,
} from '../../lib/checkoutAndDownload';
import {
  getValidPortfolioUrls,
  STUDIO_LOCATION_PILLS,
} from '../../lib/portfolioGuard';
import { mobileTokenStorage } from '../../lib/secureStorage';
import { PreviewSecurityGuard } from '../../security/PreviewSecurityGuard';

type DirectoryPhotographer = PhotographerProfileRecord & {
  full_name: string;
  specialty?: string | null;
  years_experience?: number;
  available_slots_count?: number;
  next_available_at?: string | null;
};

interface AvailableSlotItem {
  id: string;
  start_time: string;
  end_time: string;
}

interface AvailableDateInfo {
  date: string;
  is_available: boolean;
  slots: AvailableSlotItem[];
}

interface BookingDetailView {
  booking: BookingRecord & {
    photographer_name: string;
    start_time: string | null;
    end_time: string | null;
    booking_date?: string | null;
    time_period?: string | null;
  };
  deliverables: Array<{
    id: string;
    version: number;
    created_at: string;
    previewUrl: string;
  }>;
  canDownloadClean: boolean;
}

const DEFAULT_PACKAGE_RATES: Record<BookingPackageType, number> = {
  'Studio walk in': 7500000,
  'Half day event booking': 15000000,
  'Full day event booking': 28000000,
};

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString('en-NG', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatSlotWindow(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const startStr = s.toLocaleTimeString('en-NG', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const endStr = e.toLocaleTimeString('en-NG', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${startStr} – ${endStr}`;
}

/**
 * Synchronized 1:1 with apps/web/src/app/photographers/page.tsx (commit 3ea91b1):
 * - Step 01: Choose Verified Photographer (shows open slot count or Not Available, zero fallback stock photos)
 * - Step 02: Interactive Monthly Calendar Picker + Real Published Time Slots
 * - Step 03: Select Package & Pricing + Session Notes -> Lock Slot
 */
export function CustomerBookingsScreen({
  initialBookingId,
  onClearInitialBooking,
}: {
  initialBookingId?: string | null;
  onClearInitialBooking?: () => void;
}) {
  const [locationFilter, setLocationFilter] = useState('');
  const [activeLocPill, setActiveLocPill] = useState<string>('All');
  const [photographers, setPhotographers] = useState<DirectoryPhotographer[]>([]);
  const [myBookings, setMyBookings] = useState<
    Array<
      BookingRecord & {
        photographer_name: string;
        start_time: string | null;
        booking_date?: string | null;
        deliverables_count: number;
      }
    >
  >([]);

  // Step 01: Selected Photographer
  const [selectedPhotographer, setSelectedPhotographer] =
    useState<DirectoryPhotographer | null>(null);
  const [availableDates, setAvailableDates] = useState<AvailableDateInfo[]>([]);
  const [loadingAvailability, setLoadingAvailability] = useState(false);

  // Step 02: Monthly Calendar & Slot Selection
  const now = new Date();
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>({
    year: now.getFullYear(),
    month: now.getMonth(),
  });
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');

  // Step 03: Package & Notes
  const [selectedPackage, setSelectedPackage] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  // Booking Detail View
  const [activeBookingId, setActiveBookingId] = useState<string | null>(
    initialBookingId || null
  );
  const [bookingDetail, setBookingDetail] = useState<BookingDetailView | null>(null);
  const [nombaPaymentInfo, setNombaPaymentInfo] = useState<{
    mode: 'test' | 'live';
    accountNumber: string;
    bankName: string;
    accountName: string;
    amountKobo: string;
    reference: string;
  } | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadDirectory = useCallback(async (loc = '') => {
    setLoading(true);
    try {
      const qs = loc.trim() ? `?location=${encodeURIComponent(loc.trim())}` : '';
      const [dirRes, myRes, token] = await Promise.all([
        mobileApiFetch<{ photographers: DirectoryPhotographer[] }>(
          `/bookings/photographers${qs}`
        ),
        mobileApiFetch<{
          bookings: Array<
            BookingRecord & {
              photographer_name: string;
              start_time: string | null;
              booking_date?: string | null;
              deliverables_count: number;
            }
          >;
        }>('/bookings/my').catch(() => ({ bookings: [] })),
        mobileTokenStorage.getAccessToken(),
      ]);
      setPhotographers(dirRes.photographers || []);
      setMyBookings(myRes.bookings || []);
      setAccessToken(token);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load photographers.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBookingDetail = useCallback(async (bookingId: string) => {
    setLoading(true);
    try {
      const [res, token] = await Promise.all([
        mobileApiFetch<BookingDetailView>(`/bookings/${bookingId}`),
        mobileTokenStorage.getAccessToken(),
      ]);
      setBookingDetail(res);
      setAccessToken(token);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load booking.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (initialBookingId) {
      setActiveBookingId(initialBookingId);
      onClearInitialBooking?.();
    }
  }, [initialBookingId, onClearInitialBooking]);

  useEffect(() => {
    if (activeBookingId) {
      void loadBookingDetail(activeBookingId);
    } else {
      setBookingDetail(null);
    }
  }, [activeBookingId, loadBookingDetail]);

  async function handleSelectPhotographer(photog: DirectoryPhotographer) {
    setSelectedPhotographer(photog);
    setSelectedDate('');
    setSelectedSlotId('');
    setSelectedPackage('');
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoadingAvailability(true);

    try {
      const res = await mobileApiFetch<{ dates: AvailableDateInfo[] }>(
        `/bookings/photographers/${photog.id}/availability`
      );
      const dates = res.dates || [];
      setAvailableDates(dates);

      if (dates.length > 0 && dates[0]) {
        const [y, m] = dates[0].date.split('-').map(Number);
        if (y && m) {
          setCalendarMonth({ year: y, month: m - 1 });
        }
        setSelectedDate(dates[0].date);
        if (dates[0].slots.length === 1 && dates[0].slots[0]) {
          setSelectedSlotId(dates[0].slots[0].id);
        }
      }
    } catch {
      setAvailableDates([]);
      setErrorMsg('Unable to load available dates for this photographer.');
    } finally {
      setLoadingAvailability(false);
    }
  }

  const availableDateMap = useMemo(() => {
    const map = new Map<string, AvailableDateInfo>();
    for (const d of availableDates) {
      map.set(d.date, d);
    }
    return map;
  }, [availableDates]);

  const selectedDateInfo = useMemo(
    () => (selectedDate ? availableDateMap.get(selectedDate) || null : null),
    [availableDateMap, selectedDate]
  );

  const packageOptions = useMemo(() => {
    const custom = (selectedPhotographer?.services_and_prices || []).filter(
      (s) => s.title && Number(s.price) > 0
    );
    if (custom.length > 0) {
      return custom;
    }
    return BOOKING_PACKAGES.map((pkg) => ({
      title: pkg,
      price: DEFAULT_PACKAGE_RATES[pkg as BookingPackageType],
      description:
        pkg === 'Full day event booking'
          ? 'Full-day coverage & editorial curation'
          : pkg === 'Half day event booking'
          ? 'Up to 4 hours session coverage'
          : '1–2 hour studio walk-in session',
      duration_hours:
        pkg === 'Full day event booking' ? 8 : pkg === 'Half day event booking' ? 4 : 2,
    }));
  }, [selectedPhotographer]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calendarMonth.year, calendarMonth.month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(
      calendarMonth.year,
      calendarMonth.month + 1,
      0
    ).getDate();
    const cells: Array<{ dateStr: string; day: number } | null> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const m = String(calendarMonth.month + 1).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      cells.push({
        dateStr: `${calendarMonth.year}-${m}-${d}`,
        day,
      });
    }
    return cells;
  }, [calendarMonth]);

  async function handleConfirmBooking() {
    if (!selectedPhotographer || !selectedDate || !selectedSlotId || !selectedPackage) {
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await mobileApiFetch<{ booking: BookingRecord }>('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          photographer_id: selectedPhotographer.id,
          slot_id: selectedSlotId,
          service_title: selectedPackage,
          notes: notes.trim() || undefined,
        }),
      });

      setSuccessMsg(
        `Session slot locked with ${selectedPhotographer.full_name} on ${formatReadableDate(
          selectedDate
        )} (${selectedPackage}).`
      );
      setSelectedPhotographer(null);
      setSelectedDate('');
      setSelectedSlotId('');
      setSelectedPackage('');
      setNotes('');
      setActiveBookingId(res.booking.id);
      await loadDirectory(locationFilter);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to complete booking request.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleBookingAction(
    action: 'pay' | 'complete' | 'cancel' | 'download' | 'rate',
    ratingStars?: number
  ) {
    if (!bookingDetail) return;
    const id = bookingDetail.booking.id;
    setBusy(true);
    setErrorMsg(null);

    try {
      if (action === 'pay') {
        const payInfo = await mobileApiFetch<{
          mode: 'test' | 'live';
          accountNumber: string;
          bankName: string;
          accountName: string;
          amountKobo: string;
          reference: string;
        }>(`/nomba/bookings/${id}/payment-account`);
        setNombaPaymentInfo(payInfo);
        setSuccessMsg(
          `Transfer ${formatNaira(payInfo.amountKobo)} to ${payInfo.accountNumber} (${payInfo.bankName}) to confirm your booking.`
        );
        return;
      } else if (action === 'complete') {
        await mobileApiFetch(`/bookings/${id}/complete`, { method: 'POST' });
        setSuccessMsg('Shoot marked completed!');
      } else if (action === 'cancel') {
        await mobileApiFetch(`/bookings/${id}/cancel`, { method: 'POST' });
        setSuccessMsg('Booking cancelled and slot released.');
      } else if (action === 'download') {
        await unlockAndShareCleanDeliverable({
          targetType: 'booking',
          targetId: id,
          photoId: 'zip',
        });
        setSuccessMsg('24-hour clean shoot deliverable ZIP unlocked.');
      } else if (action === 'rate' && ratingStars) {
        const res = await mobileApiFetch<{ newRating: string }>(
          `/bookings/${id}/rate`,
          {
            method: 'POST',
            body: JSON.stringify({ rating: ratingStars }),
          }
        );
        setSuccessMsg(
          `Thank you! Photographer studio rating updated (${res.newRating}★).`
        );
      }

      await loadBookingDetail(id);
      await loadDirectory(locationFilter);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  const apiOrigin = getApiBaseUrl().replace(/\/api\/v1\/?$/, '');

  // =========================================================================
  // BOOKING DETAIL & DELIVERABLES VIEW
  // =========================================================================
  if (activeBookingId && bookingDetail) {
    const { booking, deliverables, canDownloadClean } = bookingDetail;

    return (
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadBookingDetail(booking.id)}
          />
        }
      >
        <Pressable
          onPress={() => setActiveBookingId(null)}
          style={{ marginBottom: 12 }}
        >
          <Text style={styles.backText}>← Back to Photographers &amp; Bookings</Text>
        </Pressable>

        <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)} />

        <StudioCard style={{ marginBottom: 16 }}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{booking.service_title}</Text>
            <StudioBadge
              label={booking.status}
              tone={resolveStatusTone(booking.status)}
            />
          </View>
          <Text style={styles.meta}>
            Photographer: {booking.photographer_name} • Fee:{' '}
            {formatNaira(booking.price)}
          </Text>
          <Text style={styles.meta}>
            Schedule:{' '}
            {booking.start_time
              ? `${new Date(booking.start_time).toLocaleString()}${
                  booking.end_time
                    ? ` → ${new Date(booking.end_time).toLocaleTimeString()}`
                    : ''
                }`
              : booking.booking_date
              ? `${formatReadableDate(booking.booking_date)}${
                  booking.time_period ? ` • ${booking.time_period}` : ''
                }`
              : 'Schedule confirmed upon acceptance'}
          </Text>

          <View style={styles.actionRow}>
            {['accepted', 'awaiting_payment'].includes(booking.status) ? (
              <StudioButton
                label={`Pay ${formatNaira(booking.price)} via Nomba`}
                small
                loading={busy}
                onPress={() => void handleBookingAction('pay')}
              />
            ) : null}

            {booking.status === 'delivered' ? (
              <StudioButton
                label="Confirm Shoot Complete"
                small
                loading={busy}
                onPress={() => void handleBookingAction('complete')}
              />
            ) : null}

            {canDownloadClean && deliverables.length > 0 ? (
              <StudioButton
                label="Download Clean Shoot ZIP"
                variant="secondary"
                small
                loading={busy}
                onPress={() => void handleBookingAction('download')}
              />
            ) : null}

            {['requested', 'accepted', 'awaiting_payment'].includes(
              booking.status
            ) ? (
              <StudioButton
                label="Cancel Request"
                variant="danger"
                small
                loading={busy}
                onPress={() => void handleBookingAction('cancel')}
              />
            ) : null}
          </View>

          {['delivered', 'completed'].includes(booking.status) ? (
            <View style={styles.ratingBox}>
              <Text style={styles.ratingTitle}>Rate Photographer Experience</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <Pressable
                    key={star}
                    onPress={() => void handleBookingAction('rate', star)}
                    style={styles.starBtn}
                  >
                    <Text style={styles.starText}>{star} ★</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {nombaPaymentInfo && ['accepted', 'awaiting_payment'].includes(booking.status) ? (
            <View
              style={{
                marginTop: 14,
                backgroundColor: '#09090B',
                borderRadius: 16,
                padding: 16,
                borderWidth: 1,
                borderColor: '#27272A',
              }}
            >
              <Text
                style={{
                  color: '#E6D8C3',
                  fontSize: 10,
                  fontWeight: '900',
                  letterSpacing: 1.4,
                }}
              >
                NOMBA BANK TRANSFER ({nombaPaymentInfo.mode.toUpperCase()})
              </Text>
              <Text
                selectable
                style={{
                  color: '#FFFFFF',
                  fontSize: 24,
                  fontWeight: '900',
                  letterSpacing: 1.5,
                  marginTop: 8,
                }}
              >
                {nombaPaymentInfo.accountNumber}
              </Text>
              <Text style={{ color: '#D4D4D8', fontSize: 12, fontWeight: '700', marginTop: 4 }}>
                {nombaPaymentInfo.bankName} • {nombaPaymentInfo.accountName}
              </Text>
              <Text style={{ color: '#A1A1AA', fontSize: 11, marginTop: 6 }}>
                Exact Amount: {formatNaira(nombaPaymentInfo.amountKobo)} • Ref: {nombaPaymentInfo.reference}
              </Text>
              <Text style={{ color: '#71717A', fontSize: 10.5, marginTop: 4 }}>
                Long-press the account number above to copy. Once you transfer, tap below to verify.
              </Text>
              <StudioButton
                label="I Have Transferred — Check Status"
                small
                variant="secondary"
                loading={loading}
                onPress={() => {
                  setSuccessMsg('Checking Nomba payment confirmation...');
                  void loadBookingDetail(booking.id);
                }}
                style={{ marginTop: 12 }}
              />
            </View>
          ) : null}
        </StudioCard>

        <Text style={[styles.sectionSubTitle, { marginBottom: 10 }]}>
          Watermarked Shoot Deliverables ({deliverables.length})
        </Text>

        {deliverables.length === 0 ? (
          <EmptyStudioState
            title="No deliverables uploaded yet"
            description="Once your photographer uploads studio captures, protected proofs appear here."
          />
        ) : (
          <PreviewSecurityGuard targetEntity="bookings" targetId={booking.id}>
            <View style={{ gap: 12 }}>
              {deliverables.map((d, idx) => (
                <StudioCard key={d.id}>
                  <Text style={[styles.meta, { marginBottom: 8 }]}>
                    Deliverable #{idx + 1} • Protected Studio Proof
                  </Text>
                  {accessToken ? (
                    <Image
                      source={{
                        uri: `${apiOrigin}${d.previewUrl}`,
                        headers: { Authorization: `Bearer ${accessToken}` },
                        cache: 'reload',
                      }}
                      style={styles.deliverableImg}
                      resizeMode="contain"
                    />
                  ) : null}
                </StudioCard>
              ))}
            </View>
          </PreviewSecurityGuard>
        )}
      </ScrollView>
    );
  }

  // =========================================================================
  // 3-STEP SEQUENTIAL PHOTOGRAPHER BOOKING FLOW (1:1 WITH WEB)
  // =========================================================================
  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => void loadDirectory(locationFilter)}
        />
      }
    >
      <View style={styles.heroHeader}>
        <View style={styles.rosterPill}>
          <Text style={styles.rosterPillText}>VERIFIED PHOTOGRAPHER ROSTER</Text>
        </View>
        <Text style={styles.heroHeading}>Book a Verified Photographer.</Text>
        <Text style={styles.heroSub}>
          Follow the 3-step booking flow: select an approved photographer, pick an open
          date on their calendar, and lock your package and session period.
        </Text>
      </View>

      <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)} />

      {/* City Filter Pills */}
      <View style={styles.pillFilterRow}>
        {STUDIO_LOCATION_PILLS.map((pill) => {
          const active = activeLocPill === pill;
          return (
            <Pressable
              key={pill}
              onPress={() => {
                setActiveLocPill(pill);
                const query = pill === 'All' ? '' : pill;
                setLocationFilter(query);
                void loadDirectory(query);
              }}
              style={[styles.locPill, active && styles.locPillActive]}
            >
              <Text style={[styles.locPillText, active && styles.locPillTextActive]}>
                {pill}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* STEP 01: Choose Photographer */}
      <View style={styles.stepTitleRow}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepBadgeText}>01</Text>
        </View>
        <View>
          <Text style={styles.stepHeading}>Choose Photographer</Text>
          <Text style={styles.stepSub}>
            Only email-verified and admin-approved photographers appear below.
          </Text>
        </View>
      </View>

      {photographers.length === 0 ? (
        <EmptyStudioState
          title="No verified photographers found"
          description="Try clearing your city filter or check back shortly as new photographers pass verification."
        />
      ) : (
        photographers.map((photog) => {
          const isSelected = selectedPhotographer?.id === photog.id;
          const gallery = getValidPortfolioUrls(photog.portfolio_urls).map((u) =>
            u.startsWith('http') ? u : `${apiOrigin}${u}`
          );
          const coverUri = gallery[0] || '';
          const openSlots = photog.available_slots_count ?? 0;

          return (
            <Pressable
              key={photog.id}
              onPress={() => void handleSelectPhotographer(photog)}
              style={[
                styles.photogCard,
                isSelected && styles.photogCardSelected,
              ]}
            >
              <View style={styles.coverBox}>
                {coverUri ? (
                  <Image
                    source={{ uri: coverUri }}
                    style={styles.coverImage}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.coverPlaceholder}>
                    <Text style={styles.coverPlaceholderText}>ICX STUDIO</Text>
                  </View>
                )}
                <View style={styles.verifiedOverlay}>
                  <Text style={styles.verifiedOverlayText}>✓ Verified</Text>
                </View>
                <View style={styles.ratingOverlay}>
                  <Text style={styles.ratingOverlayText}>
                    ★ {Number(photog.rating || 5).toFixed(1)}
                  </Text>
                </View>
              </View>

              <View style={styles.photogBody}>
                <View style={styles.rowBetween}>
                  <Text style={styles.photogName}>{photog.full_name}</Text>
                  {isSelected ? (
                    <StudioBadge label="Selected" tone="dark" />
                  ) : null}
                </View>
                <Text style={styles.meta}>
                  {photog.location || 'Lagos, Nigeria'}
                  {photog.specialty ? ` • ${photog.specialty}` : ''}
                </Text>
                <Text numberOfLines={2} style={[styles.meta, { marginTop: 4 }]}>
                  {photog.bio ||
                    'Editorial, commercial, and studio photography specialist.'}
                </Text>

                <View style={styles.photogFooter}>
                  <Text style={styles.expText}>
                    {photog.years_experience
                      ? `${photog.years_experience}+ yrs experience`
                      : 'Pro Roster'}
                  </Text>
                  {openSlots > 0 ? (
                    <View style={styles.openSlotsBadge}>
                      <View style={styles.openSlotDot} />
                      <Text style={styles.openSlotsText}>
                        {openSlots} open slot{openSlots > 1 ? 's' : ''}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.notAvailBadge}>
                      <Text style={styles.notAvailText}>Not Available</Text>
                    </View>
                  )}
                </View>
              </View>
            </Pressable>
          );
        })
      )}

      {/* STEP 02 & STEP 03: Sequential Calendar & Package Booking Panel */}
      {selectedPhotographer ? (
        <StudioCard elevated style={{ marginTop: 8, marginBottom: 18 }}>
          <View style={[styles.rowBetween, { marginBottom: 12 }]}>
            <View>
              <Text style={styles.bookingWithLabel}>BOOKING WITH</Text>
              <Text style={styles.photogName}>{selectedPhotographer.full_name}</Text>
              <Text style={styles.meta}>
                {selectedPhotographer.location || 'Lagos, Nigeria'}
              </Text>
            </View>
            <Pressable onPress={() => setSelectedPhotographer(null)}>
              <Text style={styles.changeLink}>Change</Text>
            </Pressable>
          </View>

          <View style={styles.stepTitleRow}>
            <View style={styles.stepBadgeSmall}>
              <Text style={styles.stepBadgeText}>02</Text>
            </View>
            <Text style={styles.sectionSubTitle}>
              Available Dates &amp; Time Slots
            </Text>
          </View>

          {loadingAvailability ? (
            <Text style={[styles.meta, { marginVertical: 14 }]}>
              Loading photographer availability calendar...
            </Text>
          ) : availableDates.length === 0 ? (
            <View style={styles.emptyAvailBox}>
              <Text style={styles.emptyAvailTitle}>Not Available</Text>
              <Text style={styles.meta}>
                {selectedPhotographer.full_name} has not published any open availability
                slots yet.
              </Text>
            </View>
          ) : (
            <>
              {/* Interactive Monthly Calendar */}
              <View style={styles.calendarBox}>
                <View style={styles.calendarHeader}>
                  <Pressable
                    onPress={() =>
                      setCalendarMonth((prev) =>
                        prev.month === 0
                          ? { year: prev.year - 1, month: 11 }
                          : { year: prev.year, month: prev.month - 1 }
                      )
                    }
                    style={styles.monthNavBtn}
                  >
                    <Text style={styles.monthNavText}>‹</Text>
                  </Pressable>
                  <Text style={styles.monthTitle}>
                    {new Date(
                      calendarMonth.year,
                      calendarMonth.month,
                      1
                    ).toLocaleDateString('en-NG', {
                      month: 'long',
                      year: 'numeric',
                    })}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setCalendarMonth((prev) =>
                        prev.month === 11
                          ? { year: prev.year + 1, month: 0 }
                          : { year: prev.year, month: prev.month + 1 }
                      )
                    }
                    style={styles.monthNavBtn}
                  >
                    <Text style={styles.monthNavText}>›</Text>
                  </Pressable>
                </View>

                <View style={styles.weekdayRow}>
                  {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((wd) => (
                    <Text key={wd} style={styles.weekdayLabel}>
                      {wd}
                    </Text>
                  ))}
                </View>

                <View style={styles.calendarGrid}>
                  {calendarCells.map((cell, idx) => {
                    if (!cell) {
                      return <View key={`empty-${idx}`} style={styles.calendarCell} />;
                    }
                    const dateInfo = availableDateMap.get(cell.dateStr);
                    const isOpen = Boolean(dateInfo && dateInfo.slots.length > 0);
                    const isPicked = selectedDate === cell.dateStr;

                    return (
                      <Pressable
                        key={cell.dateStr}
                        disabled={!isOpen}
                        onPress={() => {
                          setSelectedDate(cell.dateStr);
                          setSelectedSlotId(
                            dateInfo?.slots.length === 1 && dateInfo.slots[0]
                              ? dateInfo.slots[0].id
                              : ''
                          );
                          setErrorMsg(null);
                        }}
                        style={[
                          styles.calendarCell,
                          isOpen && styles.calendarCellOpen,
                          isPicked && styles.calendarCellPicked,
                        ]}
                      >
                        <Text
                          style={[
                            styles.calendarDayText,
                            isOpen && styles.calendarDayTextOpen,
                            isPicked && styles.calendarDayTextPicked,
                          ]}
                        >
                          {cell.day}
                        </Text>
                        {isOpen && !isPicked ? (
                          <View style={styles.calendarOpenDot} />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Time Slots for Selected Date */}
              {selectedDateInfo ? (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.fieldLabel}>
                    OPEN TIME SLOTS FOR {formatReadableDate(selectedDateInfo.date).toUpperCase()}
                  </Text>
                  <View style={styles.slotsGrid}>
                    {selectedDateInfo.slots.map((slot) => {
                      const isSlotPicked = selectedSlotId === slot.id;
                      return (
                        <Pressable
                          key={slot.id}
                          onPress={() => {
                            setSelectedSlotId(slot.id);
                            setErrorMsg(null);
                          }}
                          style={[
                            styles.slotChip,
                            isSlotPicked && styles.slotChipPicked,
                          ]}
                        >
                          <Text
                            style={[
                              styles.slotChipText,
                              isSlotPicked && styles.slotChipTextPicked,
                            ]}
                          >
                            {formatSlotWindow(slot.start_time, slot.end_time)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* STEP 03: Select Package & Pricing */}
              {selectedSlotId ? (
                <View style={styles.step3Block}>
                  <View style={styles.stepTitleRow}>
                    <View style={styles.stepBadgeSmall}>
                      <Text style={styles.stepBadgeText}>03</Text>
                    </View>
                    <Text style={styles.sectionSubTitle}>
                      Select Package &amp; Pricing
                    </Text>
                  </View>

                  <View style={{ gap: 8, marginBottom: 14 }}>
                    {packageOptions.map((pkg) => {
                      const isChecked = selectedPackage === pkg.title;
                      return (
                        <Pressable
                          key={pkg.title}
                          onPress={() => {
                            setSelectedPackage(pkg.title);
                            setErrorMsg(null);
                          }}
                          style={[
                            styles.pkgChoiceCard,
                            isChecked && styles.pkgChoiceCardActive,
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.choiceTitle,
                                isChecked && { color: '#FFFFFF' },
                              ]}
                            >
                              {pkg.title}
                            </Text>
                            {pkg.description ? (
                              <Text
                                style={[
                                  styles.meta,
                                  isChecked && { color: '#D4D4D8' },
                                ]}
                              >
                                {pkg.description}
                              </Text>
                            ) : null}
                          </View>
                          <Text
                            style={[
                              styles.choicePrice,
                              isChecked && { color: '#FFFFFF' },
                            ]}
                          >
                            {formatNaira(pkg.price)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {selectedPackage ? (
                    <StudioInput
                      label="Session Notes (Optional)"
                      multiline
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="Location details, moodboard notes, or special requests..."
                    />
                  ) : null}
                </View>
              ) : null}
            </>
          )}

          <StudioButton
            label={busy ? 'Locking Booking...' : 'Request Photographer Booking'}
            disabled={
              busy ||
              !selectedPhotographer ||
              !selectedDate ||
              !selectedSlotId ||
              !selectedPackage
            }
            loading={busy}
            onPress={() => void handleConfirmBooking()}
            style={{ marginTop: 12 }}
          />
        </StudioCard>
      ) : null}

      {/* Customer's Existing Bookings */}
      {myBookings.length > 0 ? (
        <View style={{ marginTop: 18 }}>
          <Text style={[styles.sectionSubTitle, { marginBottom: 10 }]}>
            Your Bookings ({myBookings.length})
          </Text>
          {myBookings.map((bk) => (
            <Pressable
              key={bk.id}
              onPress={() => setActiveBookingId(bk.id)}
              style={styles.bookingRow}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.choiceTitle}>{bk.service_title}</Text>
                <StudioBadge
                  label={bk.status}
                  tone={resolveStatusTone(bk.status)}
                />
              </View>
              <Text style={styles.meta}>
                {bk.photographer_name} • {formatNaira(bk.price)} •{' '}
                {bk.deliverables_count} deliverable(s)
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 18,
    paddingBottom: 110,
  },
  heroHeader: {
    borderBottomWidth: 1,
    borderBottomColor: '#E4E4E7',
    paddingBottom: 16,
    marginBottom: 14,
  },
  rosterPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#09090B',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 4,
    marginBottom: 8,
  },
  rosterPillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  heroHeading: {
    fontSize: 26,
    fontWeight: '900',
    color: '#09090B',
    letterSpacing: -0.5,
  },
  heroSub: {
    fontSize: 13,
    color: '#52525B',
    lineHeight: 19,
    marginTop: 6,
  },
  pillFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  locPill: {
    borderWidth: 1,
    borderColor: '#D4D4D8',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  locPillActive: {
    backgroundColor: '#09090B',
    borderColor: '#09090B',
  },
  locPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#52525B',
  },
  locPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  stepBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#09090B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeSmall: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#09090B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  stepHeading: {
    fontSize: 16,
    fontWeight: '900',
    color: '#09090B',
  },
  stepSub: {
    fontSize: 11.5,
    color: '#71717A',
  },
  photogCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 22,
    overflow: 'hidden',
    marginBottom: 14,
  },
  photogCardSelected: {
    borderColor: '#09090B',
    borderWidth: 2,
  },
  coverBox: {
    height: 170,
    width: '100%',
    backgroundColor: '#18181B',
    position: 'relative',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#18181B',
  },
  coverPlaceholderText: {
    color: '#71717A',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  verifiedOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(9,9,11,0.85)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  verifiedOverlayText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  ratingOverlay: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  ratingOverlayText: {
    color: '#09090B',
    fontSize: 10.5,
    fontWeight: '900',
  },
  photogBody: {
    padding: 16,
  },
  photogName: {
    fontSize: 16,
    fontWeight: '900',
    color: '#09090B',
    flex: 1,
  },
  photogFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
  },
  expText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#27272A',
  },
  openSlotsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  openSlotDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  openSlotsText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#047857',
  },
  notAvailBadge: {
    backgroundColor: '#F4F4F5',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  notAvailText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
  },
  bookingWithLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A1A1AA',
    letterSpacing: 0.8,
  },
  changeLink: {
    fontSize: 12,
    fontWeight: '800',
    color: '#09090B',
    textDecorationLine: 'underline',
  },
  emptyAvailBox: {
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginVertical: 8,
  },
  emptyAvailTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#09090B',
    marginBottom: 4,
  },
  calendarBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 16,
    padding: 12,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  monthNavBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAFAFA',
  },
  monthNavText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#18181B',
  },
  monthTitle: {
    fontSize: 12,
    fontWeight: '900',
    color: '#09090B',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '800',
    color: '#A1A1AA',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarCell: {
    width: '14.28%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    marginBottom: 4,
  },
  calendarCellOpen: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  calendarCellPicked: {
    backgroundColor: '#09090B',
    borderColor: '#09090B',
  },
  calendarDayText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D4D4D8',
  },
  calendarDayTextOpen: {
    color: '#064E3B',
    fontWeight: '800',
  },
  calendarDayTextPicked: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  calendarOpenDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#059669',
    marginTop: 2,
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#52525B',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotChip: {
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  slotChipPicked: {
    borderColor: '#09090B',
    backgroundColor: '#09090B',
  },
  slotChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#18181B',
  },
  slotChipTextPicked: {
    color: '#FFFFFF',
  },
  step3Block: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
  },
  pkgChoiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
  },
  pkgChoiceCardActive: {
    borderColor: '#09090B',
    backgroundColor: '#09090B',
  },
  backText: {
    fontSize: 13,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
    flex: 1,
  },
  sectionSubTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
  },
  meta: {
    fontSize: 12,
    color: ICX_COLORS.sandMuted,
    marginTop: 3,
    lineHeight: 17,
  },
  choiceTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#09090B',
  },
  choicePrice: {
    fontSize: 13,
    fontWeight: '900',
    color: '#09090B',
  },
  bookingRow: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  ratingBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
  },
  ratingTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: ICX_COLORS.warmSand,
    marginBottom: 8,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  starBtn: {
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FAFAFA',
  },
  starText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#09090B',
  },
  deliverableImg: {
    width: '100%',
    height: 260,
    backgroundColor: '#09090B',
    borderRadius: 12,
  },
});
