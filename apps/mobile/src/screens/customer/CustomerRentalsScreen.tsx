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
import {
  CreateRentalHoldSchema,
  isValidNigerianPhone,
  normalizeNigerianPhone,
  type EquipmentItemRecord,
  type RentalRecord,
} from '@icx/shared-types';
import { formatNaira, ICX_COLORS } from '@icx/ui-core';
import {
  EmptyStudioState,
  ErrorBanner,
  resolveStatusTone,
  SectionHeader,
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioInput,
  SuccessBanner,
} from '../../components/common/StudioPrimitives';
import { getApiBaseUrl } from '../../config/env';
import { mobileApiFetch } from '../../lib/apiClient';
import { launchPaystackMobileCheckout } from '../../lib/checkoutAndDownload';
import { useAuth } from '../../state/AuthContext';

interface DayAvailability {
  date: string;
  reservedUnits: number;
  availableUnits: number;
}

const FALLBACK_GEAR_IMG =
  'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1000&q=85';

function getGearImage(photos?: string[] | unknown, serverOrigin = ''): string {
  if (!photos) return FALLBACK_GEAR_IMG;
  let list: unknown[] = [];
  if (Array.isArray(photos)) {
    list = photos;
  } else if (typeof photos === 'string') {
    try {
      const parsed = JSON.parse(photos);
      list = Array.isArray(parsed) ? parsed : [photos];
    } catch {
      list = [photos];
    }
  }
  const valid = list.find(
    (p): p is string =>
      typeof p === 'string' &&
      (p.startsWith('http') || p.startsWith('/') || p.startsWith('data:image/'))
  );
  if (!valid) return FALLBACK_GEAR_IMG;
  return valid.startsWith('/') ? `${serverOrigin}${valid}` : valid;
}

export function CustomerRentalsScreen() {
  const { user } = useAuth();
  const [equipment, setEquipment] = useState<EquipmentItemRecord[]>([]);
  const [myRentals, setMyRentals] = useState<
    Array<RentalRecord & { item_name: string; daily_price: string }>
  >([]);

  const [selectedItem, setSelectedItem] = useState<EquipmentItemRecord | null>(null);
  const [calendarDays, setCalendarDays] = useState<DayAvailability[]>([]);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [units, setUnits] = useState<string>('1');
  const [phone, setPhone] = useState<string>(user?.phone || '');
  const [address, setAddress] = useState<string>('');
  const [govId, setGovId] = useState<string>('');
  const [projectDesc, setProjectDesc] = useState<string>('');

  const [nowTick, setNowTick] = useState<number>(Date.now());
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.phone && !phone) {
      setPhone(user.phone);
    }
  }, [user?.phone, phone]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadGearAndHistory = useCallback(async () => {
    setLoading(true);
    try {
      const [eqRes, myRes] = await Promise.all([
        mobileApiFetch<{ equipment: EquipmentItemRecord[] }>('/rentals/equipment'),
        mobileApiFetch<{
          rentals: Array<RentalRecord & { item_name: string; daily_price: string }>;
        }>('/rentals/my').catch(() => ({ rentals: [] })),
      ]);
      setEquipment(eqRes.equipment || []);
      setMyRentals(myRes.rentals || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load equipment vault.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGearAndHistory();
  }, [loadGearAndHistory]);

  async function inspectItemAvailability(item: EquipmentItemRecord) {
    setSelectedItem(item);
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await mobileApiFetch<{ dates: DayAvailability[] }>(
        `/rentals/equipment/${item.id}/availability`
      );
      setCalendarDays(res.dates || []);
      const firstOpen = res.dates.find((d) => d.availableUnits > 0)?.date || '';
      setStartDate(firstOpen);
      setEndDate(firstOpen);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load availability calendar.'
      );
    } finally {
      setBusy(false);
    }
  }

  function handleDayTap(day: DayAvailability) {
    if (day.availableUnits <= 0) return;
    if (!startDate || (startDate && endDate && startDate !== endDate)) {
      setStartDate(day.date);
      setEndDate(day.date);
    } else if (day.date < startDate) {
      setStartDate(day.date);
      setEndDate(day.date);
    } else {
      setEndDate(day.date);
    }
  }

  async function handleReserveHold() {
    if (!selectedItem || !user) return;
    setErrorMsg(null);

    const sanitizedPhone = normalizeNigerianPhone(phone).replace(/\D/g, '').slice(0, 11);
    if (!isValidNigerianPhone(sanitizedPhone)) {
      setErrorMsg(
        'Enter a valid 11-digit Nigerian phone number (e.g., 0803XXXXXXX, 0812XXXXXXX).'
      );
      return;
    }

    const parsed = CreateRentalHoldSchema.safeParse({
      item_id: selectedItem.id,
      units: Number(units),
      start_date: startDate,
      end_date: endDate,
      form_details: {
        full_name: user.full_name,
        phone: sanitizedPhone,
        email: user.email,
        address: address.trim(),
        government_id_number: govId.trim() || undefined,
        project_description: projectDesc.trim() || undefined,
      },
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ||
          'Please select valid dates and enter your studio delivery/verification address.'
      );
      return;
    }

    setBusy(true);
    try {
      const res = await mobileApiFetch<{ rental: RentalRecord }>('/rentals/hold', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSelectedItem(null);
      setSuccessMsg(
        'Units locked for 30 minutes! Complete Paystack payment below to confirm dispatch.'
      );
      await loadGearAndHistory();

      await launchPaystackMobileCheckout({
        targetType: 'rental',
        targetId: res.rental.id,
        paymentType: 'full',
      });
      await loadGearAndHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Equipment hold failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmHeldRental(rentalId: string) {
    setBusy(true);
    setErrorMsg(null);
    try {
      await launchPaystackMobileCheckout({
        targetType: 'rental',
        targetId: rentalId,
        paymentType: 'full',
      });
      await loadGearAndHistory();
      setSuccessMsg('Rental payment verified.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setBusy(false);
    }
  }

  function formatCountdown(heldUntil: Date | string | null): string {
    if (!heldUntil) return 'Expired';
    const diffSec = Math.max(
      0,
      Math.floor((new Date(heldUntil).getTime() - nowTick) / 1000)
    );
    if (diffSec <= 0) return 'Hold Expired';
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} remaining`;
  }

  const serverOrigin = getApiBaseUrl().replace(/\/api\/v1\/?$/, '');

  if (selectedItem) {
    const startMs = startDate ? new Date(`${startDate}T00:00:00Z`).getTime() : 0;
    const endMs = endDate ? new Date(`${endDate}T00:00:00Z`).getTime() : 0;
    const dayCount =
      startMs && endMs && endMs >= startMs
        ? Math.floor((endMs - startMs) / 86_400_000) + 1
        : 1;
    const unitNum = Math.max(1, Number(units) || 1);
    const estTotal = Number(selectedItem.daily_price) * dayCount * unitNum;

    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Pressable
          onPress={() => setSelectedItem(null)}
          style={{ marginBottom: 12 }}
        >
          <Text style={styles.backText}>← Back to Equipment Catalog</Text>
        </Pressable>

        <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />

        <StudioCard style={{ marginBottom: 14 }}>
          <Image
            source={{ uri: getGearImage(selectedItem.photos, serverOrigin) }}
            style={styles.heroGearImage}
            resizeMode="cover"
          />
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{selectedItem.name}</Text>
            <StudioBadge
              label={selectedItem.condition}
              tone={resolveStatusTone(selectedItem.condition)}
            />
          </View>
          <Text style={styles.meta}>
            {formatNaira(selectedItem.daily_price)} / day •{' '}
            {selectedItem.total_units} unit(s) in vault
          </Text>
          {selectedItem.description ? (
            <Text style={[styles.meta, { marginTop: 6 }]}>
              {selectedItem.description}
            </Text>
          ) : null}
        </StudioCard>

        <StudioCard elevated>
          <Text style={styles.subHeading}>
            Step 01 — 14-Day Live Unit Availability Matrix
          </Text>
          <Text style={styles.meta}>
            Tap pickup date then return date. Sold-out dates (0 units) are locked.
          </Text>

          <View style={styles.calendarGrid}>
            {calendarDays.slice(0, 14).map((d) => {
              const disabled = d.availableUnits <= 0;
              const inRange =
                Boolean(startDate && endDate) &&
                d.date >= startDate &&
                d.date <= endDate;

              return (
                <Pressable
                  key={d.date}
                  disabled={disabled}
                  onPress={() => handleDayTap(d)}
                  style={[
                    styles.dayChip,
                    disabled && styles.dayChipSoldOut,
                    inRange && styles.dayChipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      disabled && { color: '#A1A1AA' },
                      inRange && { color: '#FFFFFF' },
                    ]}
                  >
                    {d.date.slice(5)}
                  </Text>
                  <Text
                    style={[
                      styles.dayUnits,
                      disabled && { color: '#DC2626' },
                      inRange && { color: '#E4E4E7' },
                    ]}
                  >
                    {d.availableUnits} free
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <StudioInput
            label={`Units Requested (Max ${selectedItem.total_units})`}
            keyboardType="number-pad"
            value={units}
            onChangeText={setUnits}
          />
          <StudioInput
            label="Phone Number"
            keyboardType="number-pad"
            maxLength={11}
            value={phone}
            onChangeText={(txt) =>
              setPhone(normalizeNigerianPhone(txt).replace(/\D/g, '').slice(0, 11))
            }
            placeholder="08031234567"
          />
          <StudioInput
            label="NIN or International Passport Number"
            value={govId}
            onChangeText={setGovId}
            placeholder="Government ID for Vault Release"
          />
          <StudioInput
            label="Studio / Set Location Address"
            value={address}
            onChangeText={setAddress}
            placeholder="Plot 14, Admiralty Way, Lekki Phase 1, Lagos"
          />
          <StudioInput
            label="Production Shoot Notes (Optional)"
            value={projectDesc}
            onChangeText={setProjectDesc}
            placeholder="Commercial campaign / studio set..."
          />

          <View style={styles.estimateRow}>
            <View>
              <Text style={styles.estLabel}>
                {startDate || '—'} → {endDate || '—'} ({dayCount}d × {unitNum})
              </Text>
              <Text style={styles.estTotal}>{formatNaira(estTotal)}</Text>
            </View>
            <StudioBadge label="30-MIN HOLD" tone="dark" />
          </View>

          <StudioButton
            label="Lock Units for 30 Minutes & Proceed to Checkout"
            loading={busy}
            disabled={!startDate || !endDate}
            onPress={() => void handleReserveHold()}
          />
        </StudioCard>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => void loadGearAndHistory()}
        />
      }
    >
      <SectionHeader
        eyebrow="RENT EQUIPMENT"
        title="Rent Insured Cinema & Studio Equipment"
        subtitle="Multi-unit RED digital cinema packages, Hasselblad 100MP systems, Sony G-Master lenses, and Profoto lighting in Lagos & Abuja."
      />

      <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)} />

      {equipment.length === 0 ? (
        <EmptyStudioState
          title="No equipment listed right now"
          description="Check back shortly or contact our support desk for custom gear requests."
        />
      ) : (
        equipment.map((item) => (
          <StudioCard key={item.id} style={{ marginBottom: 12 }}>
            <View style={styles.gearRow}>
              <Image
                source={{ uri: getGearImage(item.photos, serverOrigin) }}
                style={styles.gearThumb}
                resizeMode="cover"
              />
              <View style={{ flex: 1 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{item.name}</Text>
                  <StudioBadge
                    label={item.condition}
                    tone={resolveStatusTone(item.condition)}
                  />
                </View>
                <Text style={styles.meta}>
                  {formatNaira(item.daily_price)} / day • {item.total_units} unit(s) in
                  vault
                </Text>
                {item.description ? (
                  <Text numberOfLines={2} style={[styles.meta, { marginTop: 4 }]}>
                    {item.description}
                  </Text>
                ) : null}
              </View>
            </View>
            <StudioButton
              label="Check Live Calendar & Reserve"
              variant="outline"
              small
              disabled={item.condition === 'under_repair'}
              onPress={() => void inspectItemAvailability(item)}
              style={{ marginTop: 12, alignSelf: 'flex-start' }}
            />
          </StudioCard>
        ))
      )}

      {myRentals.length > 0 ? (
        <View style={{ marginTop: 18 }}>
          <Text style={[styles.subHeading, { marginBottom: 10 }]}>
            Your Equipment Reservations ({myRentals.length})
          </Text>
          {myRentals.map((rt) => (
            <StudioCard key={rt.id} style={{ marginBottom: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{rt.item_name}</Text>
                <StudioBadge
                  label={rt.status}
                  tone={resolveStatusTone(rt.status)}
                />
              </View>
              <Text style={styles.meta}>
                {rt.units} unit(s) • {rt.start_date.slice(0, 10)} →{' '}
                {rt.end_date.slice(0, 10)} • {formatNaira(rt.total_amount)}
              </Text>

              {rt.status === 'held' ? (
                <View style={styles.holdStrip}>
                  <Text style={styles.holdTimer}>
                    ⏱ {formatCountdown(rt.held_until)}
                  </Text>
                  <StudioButton
                    label="Pay & Confirm"
                    small
                    loading={busy}
                    onPress={() => void handleConfirmHeldRental(rt.id)}
                  />
                </View>
              ) : null}
            </StudioCard>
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
  backText: {
    fontSize: 13,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
  },
  gearRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  gearThumb: {
    width: 78,
    height: 78,
    borderRadius: 14,
    backgroundColor: '#18181B',
  },
  heroGearImage: {
    width: '100%',
    height: 170,
    borderRadius: 14,
    backgroundColor: '#18181B',
    marginBottom: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
    flex: 1,
  },
  subHeading: {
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
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginVertical: 14,
  },
  dayChip: {
    width: '31%',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  dayChipSoldOut: {
    backgroundColor: '#F4F4F5',
    opacity: 0.65,
  },
  dayChipSelected: {
    backgroundColor: '#09090B',
    borderColor: '#09090B',
  },
  dayText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#09090B',
  },
  dayUnits: {
    fontSize: 10,
    fontWeight: '600',
    color: '#059669',
    marginTop: 2,
  },
  estimateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  estLabel: {
    fontSize: 11,
    color: '#52525B',
    fontWeight: '600',
  },
  estTotal: {
    fontSize: 17,
    fontWeight: '900',
    color: '#09090B',
    marginTop: 2,
  },
  holdStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
  },
  holdTimer: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B45309',
  },
});
