import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  CreateAvailabilitySlotSchema,
  type AvailabilitySlotRecord,
  type PhotographerProfileRecord,
} from '@icx/shared-types';
import { formatNaira, ICX_COLORS } from '@icx/ui-core';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import { TabNavIcon, type TabIconName } from '../../components/common/TabNavIcon';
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
import { MobileTusUploaderCard } from '../../components/upload/MobileTusUploaderCard';
import { MobilePhotographerBankingPanel } from '../../components/photographer/MobilePhotographerBankingPanel';
import { getApiBaseUrl } from '../../config/env';
import { mobileApiFetch } from '../../lib/apiClient';
import { useAuth } from '../../state/AuthContext';
import { AccountSecurityScreen } from '../shared/AccountSecurityScreen';

type PhotographerTab = 'inbox' | 'schedule' | 'banking' | 'profile' | 'security';

interface PhotographerInboxBooking {
  id: string;
  service_title: string;
  price: string;
  commission_rate: string;
  commission_amount: string;
  status: string;
  created_at: string;
  customer_name: string;
  start_time: string;
  end_time: string;
  deliverables_count: number;
}

interface WorkspacePayload {
  profile: PhotographerProfileRecord & {
    rejection_reason?: string | null;
    specialty?: string | null;
  };
  slots: AvailabilitySlotRecord[];
  bookings: PhotographerInboxBooking[];
  earningsSummary: {
    completedCount: number;
    grossEarningsKobo: string;
    totalCommissionKobo: string;
    netPayableKobo: string;
  };
}

const WEEKDAY_PILLS = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
] as const;

const PRESET_TIME_BLOCKS = [
  '09:00-13:00',
  '13:30-17:30',
  '18:00-21:00',
] as const;

/**
 * Synchronized 1:1 with apps/web/src/app/portal/photographer/page.tsx
 * and apps/web/src/app/photographer/status/page.tsx (commit 3ea91b1):
 * - Pending/Rejected Photographer Verification Pipeline status view
 * - Bulk Days & Hours Publisher (POST /bookings/photographer/slots/bulk) + Single Slot + Delete Free Slot
 * - Portfolio Upload via POST /uploads/media + Multi-Package Pricing
 */
export function PhotographerWorkspaceScreen({
  deepLinkVerifyToken,
  onClearDeepLinkVerifyToken,
}: {
  deepLinkVerifyToken?: string | null;
  onClearDeepLinkVerifyToken?: () => void;
} = {}) {
  const { user, justRegistered, clearJustRegistered } = useAuth();
  const [tab, setTab] = useState<PhotographerTab>('inbox');
  const [pendingVerifyToken, setPendingVerifyToken] = useState<string | null>(null);
  const [autoRedirectConfirm, setAutoRedirectConfirm] = useState(false);

  useEffect(() => {
    if (justRegistered) {
      setAutoRedirectConfirm(true);
      setTab('security');
      clearJustRegistered();
    }
  }, [justRegistered, clearJustRegistered]);

  useEffect(() => {
    if (deepLinkVerifyToken) {
      setPendingVerifyToken(deepLinkVerifyToken);
      setAutoRedirectConfirm(true);
      setTab('security');
      onClearDeepLinkVerifyToken?.();
    }
  }, [deepLinkVerifyToken, onClearDeepLinkVerifyToken]);

  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [deliveringBookingId, setDeliveringBookingId] = useState<string | null>(
    null
  );

  // Bulk Slot Publisher State (matches Web /portal/photographer)
  const [slotMode, setSlotMode] = useState<'bulk' | 'single'>('bulk');
  const [bulkStartDate, setBulkStartDate] = useState<string>(() => {
    const d = new Date(Date.now() + 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [bulkEndDate, setBulkEndDate] = useState<string>(() => {
    const d = new Date(Date.now() + 14 * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const [bulkWeekdays, setBulkWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [bulkBlocks, setBulkBlocks] = useState<string[]>([
    '09:00-13:00',
    '13:30-17:30',
  ]);

  // Single Slot Creator State
  const [slotDate, setSlotDate] = useState<string>(() => {
    const tomorrow = new Date(Date.now() + 86_400_000);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [startHour, setStartHour] = useState<string>('10:00');
  const [endHour, setEndHour] = useState<string>('14:00');

  // Profile & Portfolio State
  const [bio, setBio] = useState<string>('');
  const [location, setLocation] = useState<string>('');
  const [portfolioUrls, setPortfolioUrls] = useState<string[]>([]);
  const [uploadingPortfolio, setUploadingPortfolio] = useState(false);
  const [svcTitle, setSvcTitle] = useState<string>('');
  const [svcPriceNaira, setSvcPriceNaira] = useState<string>('150000');
  const [svcHours, setSvcHours] = useState<string>('2');

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await mobileApiFetch<WorkspacePayload>(
        '/bookings/photographer/workspace'
      );
      setWorkspace(res);
      setBio(res.profile.bio || '');
      setLocation(res.profile.location || '');
      setPortfolioUrls(
        Array.isArray(res.profile.portfolio_urls) ? res.profile.portfolio_urls : []
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load photographer portal.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  async function handleRespond(bookingId: string, decision: 'accept' | 'decline') {
    setBusy(true);
    setErrorMsg(null);
    try {
      await mobileApiFetch(`/bookings/${bookingId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setSuccessMsg(
        decision === 'accept'
          ? 'Booking accepted. The client has been notified to complete payment.'
          : 'Booking declined and time slot reopened.'
      );
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update booking.');
    } finally {
      setBusy(false);
    }
  }

  function buildBulkSlotPayloads(): Array<{ start_time: string; end_time: string }> {
    if (!bulkStartDate || !bulkEndDate || bulkWeekdays.length === 0 || bulkBlocks.length === 0) {
      return [];
    }
    const startD = new Date(`${bulkStartDate}T00:00:00`);
    const endD = new Date(`${bulkEndDate}T00:00:00`);
    if (isNaN(startD.getTime()) || isNaN(endD.getTime()) || endD < startD) return [];

    const out: Array<{ start_time: string; end_time: string }> = [];
    const cursor = new Date(startD);
    let safety = 0;
    while (cursor <= endD && safety < 60 && out.length < 120) {
      safety += 1;
      if (bulkWeekdays.includes(cursor.getDay())) {
        const ymd = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
          2,
          '0'
        )}-${String(cursor.getDate()).padStart(2, '0')}`;
        for (const block of bulkBlocks) {
          const [sTime, eTime] = block.split('-');
          if (!sTime || !eTime) continue;
          const sDt = new Date(`${ymd}T${sTime}:00`);
          const eDt = new Date(`${ymd}T${eTime}:00`);
          if (!isNaN(sDt.getTime()) && !isNaN(eDt.getTime()) && eDt > sDt) {
            out.push({
              start_time: sDt.toISOString(),
              end_time: eDt.toISOString(),
            });
          }
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return out;
  }

  async function handleBulkPublishSlots() {
    setErrorMsg(null);
    setSuccessMsg(null);
    const payloads = buildBulkSlotPayloads();
    if (payloads.length === 0) {
      setErrorMsg(
        'Select a valid date range, at least one weekday, and at least one time block.'
      );
      return;
    }

    setBusy(true);
    try {
      const res = await mobileApiFetch<{ createdCount: number; skippedCount: number }>(
        '/bookings/photographer/slots/bulk',
        {
          method: 'POST',
          body: JSON.stringify({ slots: payloads }),
        }
      );
      setSuccessMsg(
        `Published ${res.createdCount} availability slot${
          res.createdCount === 1 ? '' : 's'
        }${res.skippedCount > 0 ? ` (${res.skippedCount} overlapping skipped)` : ''}.`
      );
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to publish bulk slots.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSingleSlot() {
    setErrorMsg(null);
    const startIso = `${slotDate.trim()}T${startHour.trim()}:00.000Z`;
    const endIso = `${slotDate.trim()}T${endHour.trim()}:00.000Z`;

    const parsed = CreateAvailabilitySlotSchema.safeParse({
      start_time: startIso,
      end_time: endIso,
    });

    if (!parsed.success) {
      setErrorMsg('Enter date as YYYY-MM-DD and hours as HH:MM (e.g. 10:00).');
      return;
    }

    setBusy(true);
    try {
      await mobileApiFetch('/bookings/photographer/slots', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setSuccessMsg('Available time slot published.');
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add time slot.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSlot(slotId: string) {
    setErrorMsg(null);
    setBusy(true);
    try {
      await mobileApiFetch(`/bookings/photographer/slots/${slotId}`, {
        method: 'DELETE',
      });
      setSuccessMsg('Slot removed.');
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove slot.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadPortfolioPhotos() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg('Photo library permission is required to upload portfolio works.');
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 8,
      quality: 0.88,
    });

    if (picked.canceled || !picked.assets?.length) return;

    setUploadingPortfolio(true);
    setErrorMsg(null);
    const newUrls: string[] = [];

    for (const asset of picked.assets) {
      try {
        const mime = asset.mimeType || 'image/jpeg';
        let dataUri: string;
        if (Platform.OS === 'web' && asset.uri.startsWith('data:image/')) {
          dataUri = asset.uri;
        } else {
          const b64 = await FileSystem.readAsStringAsync(asset.uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          dataUri = `data:${mime};base64,${b64}`;
        }

        const res = await mobileApiFetch<{ url: string }>('/uploads/media', {
          method: 'POST',
          body: JSON.stringify({
            base64Data: dataUri,
            filename: asset.fileName || `portfolio_${Date.now()}.jpg`,
          }),
        });
        if (res.url) newUrls.push(res.url);
      } catch {
        // Continue with remaining files
      }
    }

    if (newUrls.length > 0) {
      const combined = [...portfolioUrls, ...newUrls];
      setPortfolioUrls(combined);
      try {
        await mobileApiFetch('/bookings/photographer/profile', {
          method: 'PUT',
          body: JSON.stringify({
            bio: bio.trim() || workspace?.profile.bio || 'Professional photographer at ICX Studios.',
            location: location.trim() || workspace?.profile.location || 'Lagos, Nigeria',
            portfolio_urls: combined,
            services_and_prices: workspace?.profile.services_and_prices?.length
              ? workspace.profile.services_and_prices
              : [{ title: 'Standard Studio Session', price: 15000000, duration_hours: 2 }],
          }),
        });
        setSuccessMsg(
          `Added ${newUrls.length} photo${newUrls.length > 1 ? 's' : ''} to your portfolio.`
        );
        await loadWorkspace();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to update portfolio.');
      }
    }
    setUploadingPortfolio(false);
  }

  async function handleSaveProfile() {
    if (!workspace) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const existingServices = workspace.profile.services_and_prices || [];
    const updatedServices = svcTitle.trim()
      ? [
          ...existingServices,
          {
            title: svcTitle.trim(),
            price: Math.round(Number(svcPriceNaira) * 100),
            duration_hours: Number(svcHours) || 2,
          },
        ]
      : existingServices;

    setBusy(true);
    try {
      await mobileApiFetch('/bookings/photographer/profile', {
        method: 'PUT',
        body: JSON.stringify({
          bio: bio.trim() || 'Professional photographer at ICX Studios.',
          location: location.trim() || 'Lagos, Nigeria',
          portfolio_urls: portfolioUrls,
          services_and_prices:
            updatedServices.length > 0
              ? updatedServices
              : [
                  {
                    title: 'Standard Studio Session',
                    price: 15000000,
                    duration_hours: 2,
                  },
                ],
        }),
      });
      setSvcTitle('');
      setSuccessMsg('Studio profile & service pricing updated.');
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Profile update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveService(idxToRemove: number) {
    if (!workspace) return;
    const remaining = (workspace.profile.services_and_prices || []).filter(
      (_, i) => i !== idxToRemove
    );
    setBusy(true);
    try {
      await mobileApiFetch('/bookings/photographer/profile', {
        method: 'PUT',
        body: JSON.stringify({
          bio: bio.trim() || workspace.profile.bio || 'Studio photography specialist.',
          location: location.trim() || workspace.profile.location || 'Lagos, Nigeria',
          portfolio_urls: portfolioUrls,
          services_and_prices:
            remaining.length > 0
              ? remaining
              : [{ title: 'Standard Studio Session', price: 15000000, duration_hours: 2 }],
        }),
      });
      setSuccessMsg('Shoot package updated.');
      await loadWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update packages.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResendVerification() {
    setResendingEmail(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await mobileApiFetch<{ message: string }>('/auth/resend-verification', {
        method: 'POST',
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to resend verification email.'
      );
    } finally {
      setResendingEmail(false);
    }
  }

  const approvalStatus = workspace?.profile.approval_status || 'pending';
  const serverOrigin = getApiBaseUrl().replace(/\/api\/v1\/?$/, '');

  return (
    <View style={styles.root}>
      {/* Official Studio Header Bar */}
      <View style={styles.header}>
        <Pressable onPress={() => setTab('inbox')}>
          <IcxLogoMobile variant="light" />
        </Pressable>
        <View style={styles.headerRight}>
          <StudioBadge
            label={approvalStatus}
            tone={resolveStatusTone(approvalStatus)}
          />
          <Pressable onPress={() => setTab('security')} style={styles.syncChip}>
            <View style={[styles.syncDot, { backgroundColor: '#34D399' }]} />
            <Text style={styles.syncText}>
              {user?.full_name?.split(' ')[0] || 'Account'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Main Content */}
      <View style={{ flex: 1 }}>
        {tab === 'security' ? (
          <AccountSecurityScreen
            initialVerifyToken={pendingVerifyToken}
            onClearInitialVerifyToken={() => setPendingVerifyToken(null)}
            autoRedirectOnConfirm={autoRedirectConfirm}
            onContinueToWorkspace={() => {
              setAutoRedirectConfirm(false);
              setTab('inbox');
            }}
          />
        ) : workspace && approvalStatus !== 'approved' ? (
          /* Pending / Rejected Photographer Application Status View (matches Web /photographer/status) */
          <ScrollView
            contentContainerStyle={styles.container}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={() => void loadWorkspace()}
              />
            }
          >
            <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
            <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)} />

            <StudioCard>
              <Text style={styles.pipelineEyebrow}>
                PHOTOGRAPHER VERIFICATION PIPELINE
              </Text>
              <Text style={styles.pipelineTitle}>
                Application Status: {user?.full_name || 'Photographer'}
              </Text>

              <View style={styles.pipelineStepBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>
                    Step 1: Email Verification{' '}
                    {user?.email_verified_at ? '(Completed)' : '(Action Required)'}
                  </Text>
                  <StudioBadge
                    label={user?.email_verified_at ? 'Verified' : 'Pending'}
                    tone={user?.email_verified_at ? 'success' : 'warning'}
                  />
                </View>
                <Text style={styles.meta}>
                  {user?.email_verified_at
                    ? `Verified for ${user.email}.`
                    : `Check ${user?.email} for your verification link.`}
                </Text>
                {!user?.email_verified_at ? (
                  <StudioButton
                    label={
                      resendingEmail
                        ? 'Sending...'
                        : 'Resend Verification Email'
                    }
                    small
                    loading={resendingEmail}
                    onPress={() => void handleResendVerification()}
                    style={{ marginTop: 10, alignSelf: 'flex-start' }}
                  />
                ) : null}
              </View>

              <View style={styles.pipelineStepBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>
                    Step 2: Admin Proof-of-Work Review
                  </Text>
                  <StudioBadge
                    label={approvalStatus}
                    tone={resolveStatusTone(approvalStatus)}
                  />
                </View>
                <Text style={styles.meta}>
                  {approvalStatus === 'rejected'
                    ? `Application rejected: ${
                        workspace.profile.rejection_reason ||
                        'Please contact support@icxora.com.'
                      }`
                    : 'Our curation team is reviewing your portfolio submission. You will be notified by email as soon as your profile is approved.'}
                </Text>
              </View>
            </StudioCard>
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={styles.container}
            refreshControl={
              <RefreshControl
                refreshing={loading}
                onRefresh={() => void loadWorkspace()}
              />
            }
          >
            <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
            <SuccessBanner
              message={successMsg}
              onDismiss={() => setSuccessMsg(null)}
            />

            {tab === 'inbox' ? (
              <>
                <SectionHeader
                  eyebrow="PHOTOGRAPHER PORTAL"
                  title="Bookings & Earnings"
                  subtitle="Manage booking requests, earnings, and client photo deliveries."
                />

                {workspace ? (
                  <View style={styles.ledgerRow}>
                    <StudioCard elevated style={{ flex: 1 }}>
                      <Text style={styles.ledgerLabel}>TOTAL EARNED</Text>
                      <Text style={styles.ledgerValue}>
                        {formatNaira(workspace.earningsSummary.grossEarningsKobo)}
                      </Text>
                    </StudioCard>
                    <StudioCard elevated style={{ flex: 1 }}>
                      <Text style={styles.ledgerLabel}>NET PAYOUT</Text>
                      <Text style={styles.ledgerValue}>
                        {formatNaira(workspace.earningsSummary.netPayableKobo)}
                      </Text>
                    </StudioCard>
                  </View>
                ) : null}

                {!workspace || workspace.bookings.length === 0 ? (
                  <EmptyStudioState
                    title="No booking requests yet"
                    description="Publish your available dates in the Schedule tab so clients can book you."
                    actionLabel="Publish Open Dates"
                    onAction={() => setTab('schedule')}
                  />
                ) : (
                  workspace.bookings.map((bk) => (
                    <StudioCard key={bk.id} style={{ marginBottom: 12 }}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.cardTitle}>{bk.service_title}</Text>
                        <StudioBadge
                          label={bk.status}
                          tone={resolveStatusTone(bk.status)}
                        />
                      </View>
                      <Text style={styles.meta}>
                        Client: {bk.customer_name} • Fee: {formatNaira(bk.price)}{' '}
                        • Commission ({bk.commission_rate}%):{' '}
                        {formatNaira(bk.commission_amount)}
                      </Text>
                      <Text style={styles.meta}>
                        Date:{' '}
                        {bk.start_time
                          ? new Date(bk.start_time).toLocaleString()
                          : 'Scheduled'}{' '}
                        • {bk.deliverables_count} photo(s) delivered
                      </Text>

                      {bk.status === 'requested' ? (
                        <View style={styles.actionRow}>
                          <StudioButton
                            label="Accept Booking"
                            small
                            loading={busy}
                            onPress={() => void handleRespond(bk.id, 'accept')}
                          />
                          <StudioButton
                            label="Decline"
                            variant="danger"
                            small
                            loading={busy}
                            onPress={() => void handleRespond(bk.id, 'decline')}
                          />
                        </View>
                      ) : null}

                      {['confirmed', 'delivered'].includes(bk.status) ? (
                        <View style={{ marginTop: 12 }}>
                          <StudioButton
                            label={
                              deliveringBookingId === bk.id
                                ? 'Hide Photo Uploader'
                                : 'Upload Finished Photos'
                            }
                            variant="outline"
                            small
                            onPress={() =>
                              setDeliveringBookingId(
                                deliveringBookingId === bk.id ? null : bk.id
                              )
                            }
                          />

                          {deliveringBookingId === bk.id ? (
                            <View style={{ marginTop: 12 }}>
                              <MobileTusUploaderCard
                                uploadType="booking_delivery"
                                targetId={bk.id}
                                buttonLabel="Select Finished Shoot Photos"
                                onUploadComplete={() => void loadWorkspace()}
                              />
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </StudioCard>
                  ))
                )}
              </>
            ) : null}

            {tab === 'schedule' ? (
              <>
                <SectionHeader
                  eyebrow="SCHEDULE"
                  title="Publish Availability"
                  subtitle="Publish bulk weekly schedules or single shoot slots for client bookings."
                />

                <View style={styles.modeSwitchRow}>
                  <Pressable
                    onPress={() => setSlotMode('bulk')}
                    style={[
                      styles.modeSwitchBtn,
                      slotMode === 'bulk' && styles.modeSwitchBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeSwitchText,
                        slotMode === 'bulk' && styles.modeSwitchTextActive,
                      ]}
                    >
                      Bulk Days &amp; Hours
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setSlotMode('single')}
                    style={[
                      styles.modeSwitchBtn,
                      slotMode === 'single' && styles.modeSwitchBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeSwitchText,
                        slotMode === 'single' && styles.modeSwitchTextActive,
                      ]}
                    >
                      Single Slot
                    </Text>
                  </Pressable>
                </View>

                {slotMode === 'bulk' ? (
                  <StudioCard elevated style={{ marginBottom: 16 }}>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <StudioInput
                          label="Start Date (YYYY-MM-DD)"
                          value={bulkStartDate}
                          onChangeText={setBulkStartDate}
                          placeholder="2026-11-17"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <StudioInput
                          label="End Date (YYYY-MM-DD)"
                          value={bulkEndDate}
                          onChangeText={setBulkEndDate}
                          placeholder="2026-11-30"
                        />
                      </View>
                    </View>

                    <Text style={styles.fieldLabel}>Available Weekdays</Text>
                    <View style={styles.pillRow}>
                      {WEEKDAY_PILLS.map((w) => {
                        const active = bulkWeekdays.includes(w.day);
                        return (
                          <Pressable
                            key={w.day}
                            onPress={() =>
                              setBulkWeekdays((prev) =>
                                prev.includes(w.day)
                                  ? prev.filter((d) => d !== w.day)
                                  : [...prev, w.day]
                              )
                            }
                            style={[styles.pillChip, active && styles.pillChipActive]}
                          >
                            <Text
                              style={[
                                styles.pillChipText,
                                active && styles.pillChipTextActive,
                              ]}
                            >
                              {w.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Text style={styles.fieldLabel}>Daily Session Time Blocks</Text>
                    <View style={styles.pillRow}>
                      {PRESET_TIME_BLOCKS.map((blk) => {
                        const active = bulkBlocks.includes(blk);
                        return (
                          <Pressable
                            key={blk}
                            onPress={() =>
                              setBulkBlocks((prev) =>
                                prev.includes(blk)
                                  ? prev.filter((b) => b !== blk)
                                  : [...prev, blk]
                              )
                            }
                            style={[styles.pillChip, active && styles.pillChipActive]}
                          >
                            <Text
                              style={[
                                styles.pillChipText,
                                active && styles.pillChipTextActive,
                              ]}
                            >
                              {blk}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <StudioButton
                      label={`Publish ${buildBulkSlotPayloads().length} Availability Slots`}
                      loading={busy}
                      onPress={() => void handleBulkPublishSlots()}
                    />
                  </StudioCard>
                ) : (
                  <StudioCard elevated style={{ marginBottom: 16 }}>
                    <StudioInput
                      label="Shoot Date (YYYY-MM-DD)"
                      value={slotDate}
                      onChangeText={setSlotDate}
                      placeholder="2026-11-20"
                    />
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <StudioInput
                          label="Start Time (HH:MM)"
                          value={startHour}
                          onChangeText={setStartHour}
                          placeholder="10:00"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <StudioInput
                          label="End Time (HH:MM)"
                          value={endHour}
                          onChangeText={setEndHour}
                          placeholder="14:00"
                        />
                      </View>
                    </View>
                    <StudioButton
                      label="Add Available Slot"
                      loading={busy}
                      onPress={() => void handleAddSingleSlot()}
                    />
                  </StudioCard>
                )}

                {workspace?.slots.map((s) => (
                  <StudioCard key={s.id} style={{ marginBottom: 8 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>
                        {new Date(s.start_time).toLocaleDateString()} •{' '}
                        {new Date(s.start_time).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        –{' '}
                        {new Date(s.end_time).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <StudioBadge
                          label={s.status}
                          tone={resolveStatusTone(s.status)}
                        />
                        {s.status === 'free' ? (
                          <Pressable onPress={() => void handleDeleteSlot(s.id)}>
                            <Text style={styles.deleteText}>Remove</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  </StudioCard>
                ))}
              </>
            ) : null}

            {tab === 'profile' ? (
              <>
                <SectionHeader
                  eyebrow="PROFILE"
                  title="Profile, Portfolio & Packages"
                  subtitle="Update your location, bio, portfolio showcase, and shoot packages."
                />

                <StudioCard style={{ marginBottom: 16 }}>
                  <StudioInput
                    label="City / Location"
                    value={location}
                    onChangeText={setLocation}
                    placeholder="Victoria Island, Lagos"
                  />
                  <StudioInput
                    label="Bio"
                    multiline
                    value={bio}
                    onChangeText={setBio}
                    placeholder="Portrait, wedding, and commercial photographer in Lagos..."
                  />

                  <Text style={styles.fieldLabel}>
                    Portfolio Showcase ({portfolioUrls.length} Photos)
                  </Text>
                  <StudioButton
                    label={
                      uploadingPortfolio
                        ? 'Uploading Photos...'
                        : 'Upload New Portfolio Photos'
                    }
                    variant="outline"
                    small
                    loading={uploadingPortfolio}
                    onPress={() => void handleUploadPortfolioPhotos()}
                  />

                  {portfolioUrls.length > 0 ? (
                    <View style={styles.portfolioGrid}>
                      {portfolioUrls.map((url, idx) => {
                        const resolvedUri = url.startsWith('http')
                          ? url
                          : `${serverOrigin}${url}`;
                        return (
                          <View key={`${url}-${idx}`} style={styles.portfolioThumbWrap}>
                            <Image
                              source={{ uri: resolvedUri }}
                              style={styles.portfolioThumb}
                              resizeMode="cover"
                            />
                            {idx === 0 ? (
                              <View style={styles.coverBadge}>
                                <Text style={styles.coverBadgeText}>COVER</Text>
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  <View style={styles.divider} />

                  <Text style={styles.fieldLabel}>Published Shoot Packages</Text>
                  {(workspace?.profile.services_and_prices || []).map((svc, idx) => (
                    <View key={`${svc.title}-${idx}`} style={styles.serviceRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{svc.title}</Text>
                        <Text style={styles.meta}>
                          {formatNaira(svc.price)} • {svc.duration_hours}h session
                        </Text>
                      </View>
                      <Pressable onPress={() => void handleRemoveService(idx)}>
                        <Text style={styles.deleteText}>Remove</Text>
                      </Pressable>
                    </View>
                  ))}

                  <StudioInput
                    label="Add New Package Title (Optional)"
                    value={svcTitle}
                    onChangeText={setSvcTitle}
                    placeholder="e.g. Full Day Event Coverage"
                  />
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <StudioInput
                        label="Package Price (NGN ₦)"
                        keyboardType="number-pad"
                        value={svcPriceNaira}
                        onChangeText={setSvcPriceNaira}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <StudioInput
                        label="Duration (Hours)"
                        keyboardType="number-pad"
                        value={svcHours}
                        onChangeText={setSvcHours}
                      />
                    </View>
                  </View>

                  <StudioButton
                    label="Save Profile & Pricing"
                    loading={busy}
                    onPress={() => void handleSaveProfile()}
                  />
                </StudioCard>
              </>
            ) : null}

            {tab === 'banking' ? <MobilePhotographerBankingPanel /> : null}
          </ScrollView>
        )}
      </View>

      {/* Photographer Bottom Tabs (Sleek Icon-Only Bar) */}
      <View style={styles.tabBar}>
        {(
          [
            { key: 'inbox', label: 'Bookings', icon: 'bookings' as TabIconName },
            { key: 'schedule', label: 'Schedule', icon: 'schedule' as TabIconName },
            { key: 'banking', label: 'Wallet', icon: 'wallet' as TabIconName },
            { key: 'profile', label: 'Profile', icon: 'profile' as TabIconName },
            { key: 'security', label: 'Account', icon: 'security' as TabIconName },
          ] as const
        ).map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              onPress={() => setTab(item.key)}
              style={styles.tabBtn}
            >
              <View style={[styles.tabPill, active && styles.tabPillActive]}>
                <TabNavIcon name={item.icon} active={active} />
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
    paddingHorizontal: 18,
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
  syncChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#27272A',
    backgroundColor: '#18181B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  syncDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 6,
  },
  syncText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#E4E4E7',
  },
  container: {
    padding: 18,
    paddingBottom: 90,
  },
  pipelineEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: '#71717A',
    letterSpacing: 1,
  },
  pipelineTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#09090B',
    marginTop: 4,
    marginBottom: 14,
  },
  pipelineStepBox: {
    borderWidth: 1,
    borderColor: '#E4E4E7',
    backgroundColor: '#FAFAFA',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  ledgerRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  ledgerLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#71717A',
    letterSpacing: 0.8,
  },
  ledgerValue: {
    fontSize: 17,
    fontWeight: '900',
    color: '#09090B',
    marginTop: 4,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    backgroundColor: '#F4F4F5',
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  modeSwitchBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  modeSwitchBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  modeSwitchText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#71717A',
  },
  modeSwitchTextActive: {
    color: '#09090B',
    fontWeight: '800',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
    marginBottom: 8,
    marginTop: 4,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  pillChip: {
    borderWidth: 1,
    borderColor: '#D4D4D8',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  pillChipActive: {
    backgroundColor: '#09090B',
    borderColor: '#09090B',
  },
  pillChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#27272A',
  },
  pillChipTextActive: {
    color: '#FFFFFF',
  },
  deleteText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#DC2626',
  },
  portfolioGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  portfolioThumbWrap: {
    width: 72,
    height: 72,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#D4D4D8',
  },
  portfolioThumb: {
    width: '100%',
    height: '100%',
  },
  coverBadge: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(9,9,11,0.82)',
    paddingVertical: 2,
    alignItems: 'center',
  },
  coverBadgeText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  divider: {
    height: 1,
    backgroundColor: '#E4E4E7',
    marginVertical: 14,
  },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
    flex: 1,
  },
  meta: {
    fontSize: 12,
    color: ICX_COLORS.sandMuted,
    marginTop: 4,
    lineHeight: 17,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: ICX_COLORS.slateBorder,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
  },
  tabPill: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  tabPillActive: {
    backgroundColor: '#09090B',
  },
  tabText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#71717A',
  },
  tabTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
