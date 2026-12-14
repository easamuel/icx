import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  CreateRevisionRequestSchema,
  type EditOrderRecord,
  type EditPackageRecord,
  type RevisionRequestRecord,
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
import { NativeBeforeAfterSlider } from '../../components/editing/NativeBeforeAfterSlider';
import { MobileTusUploaderCard } from '../../components/upload/MobileTusUploaderCard';
import { STUDIO_ENV } from '../../config/env';
import { mobileApiFetch } from '../../lib/apiClient';
import {
  launchPaystackMobileCheckout,
  unlockAndShareCleanDeliverable,
} from '../../lib/checkoutAndDownload';

interface SafeOrderPhoto {
  id: string;
  order_id: string;
  version: number;
  created_at: string;
  hasEdit: boolean;
  hasPreview: boolean;
  revisions: RevisionRequestRecord[];
}

interface OrderDetailPayload {
  order: EditOrderRecord & {
    package_name: string;
    free_revisions: number;
    turnaround_hours: number;
  };
  photos: SafeOrderPhoto[];
  canDownloadClean: boolean;
}

/**
 * Synchronized 1:1 with apps/web/src/app/editing/page.tsx (commit 3ea91b1):
 * - Step 01: Choose Retouching Standard (cards with turnaround_hours & free_revisions)
 * - Step 02: Direct Studio Desk WhatsApp Handoff with pre-filled brief
 * - Plus Proof Room inspection for existing orders opened from the Client Dashboard
 */
export function CustomerEditingScreen({
  initialOrderId,
  onClearInitialOrder,
}: {
  initialOrderId?: string | null;
  onClearInitialOrder?: () => void;
}) {
  const [packages, setPackages] = useState<EditPackageRecord[]>([]);
  const [depositPct, setDepositPct] = useState<number>(70);
  const [selectedPkgId, setSelectedPkgId] = useState<string>('');
  const [handoffTriggered, setHandoffTriggered] = useState(false);

  const [orders, setOrders] = useState<
    Array<EditOrderRecord & { package_name: string; photo_count_uploaded: string }>
  >([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
    initialOrderId || null
  );
  const [orderDetail, setOrderDetail] = useState<OrderDetailPayload | null>(null);

  // Revision Request State
  const [revisionPhotoId, setRevisionPhotoId] = useState<string | null>(null);
  const [revisionNotes, setRevisionNotes] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadCatalogAndOrders = useCallback(async () => {
    setLoading(true);
    try {
      const [pkgRes, ordRes] = await Promise.all([
        mobileApiFetch<{ packages: EditPackageRecord[]; depositPercentage?: number }>(
          '/editing/packages'
        ),
        mobileApiFetch<{
          orders: Array<
            EditOrderRecord & { package_name: string; photo_count_uploaded: string }
          >;
        }>('/editing/orders').catch(() => ({ orders: [] })),
      ]);

      const pkgList = pkgRes.packages || [];
      setPackages(pkgList);
      if (pkgRes.depositPercentage) {
        setDepositPct(pkgRes.depositPercentage);
      }
      const defaultPkg = pkgList[1] ?? pkgList[0];
      if (defaultPkg) {
        setSelectedPkgId((prev) => prev || defaultPkg.id);
      }
      setOrders(ordRes.orders || []);
    } catch {
      setErrorMsg('Unable to load retouching standards. Please pull down to refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOrderDetail = useCallback(async (orderId: string) => {
    setLoading(true);
    try {
      const detail = await mobileApiFetch<OrderDetailPayload>(
        `/editing/orders/${orderId}`
      );
      setOrderDetail(detail);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load order details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogAndOrders();
  }, [loadCatalogAndOrders]);

  useEffect(() => {
    if (initialOrderId) {
      setSelectedOrderId(initialOrderId);
      onClearInitialOrder?.();
    }
  }, [initialOrderId, onClearInitialOrder]);

  useEffect(() => {
    if (selectedOrderId) {
      void loadOrderDetail(selectedOrderId);
    } else {
      setOrderDetail(null);
    }
  }, [selectedOrderId, loadOrderDetail]);

  const selectedPkg = useMemo(
    () => packages.find((p) => p.id === selectedPkgId) || null,
    [packages, selectedPkgId]
  );

  const whatsappUrl = useMemo(() => {
    const phone = STUDIO_ENV.whatsappNumber.replace(/\D/g, '') || '2348010000001';
    const standardName = selectedPkg?.name || 'Retouching Standard';
    const priceLabel = selectedPkg
      ? `${formatNaira(selectedPkg.price_per_picture)}/frame`
      : '';
    const message = selectedPkg
      ? `Hello ICXORA Studio! I would like to book the "${standardName}" photo retouching standard (${priceLabel}, ${selectedPkg.turnaround_hours}h turnaround). Please share next steps for sending my frames.`
      : 'Hello ICXORA Studio! I would like to start a photo retouching order.';
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  }, [selectedPkg]);

  async function handleWhatsAppHandoff() {
    if (!selectedPkg) return;
    setHandoffTriggered(true);
    await Linking.openURL(whatsappUrl).catch(() => undefined);
  }

  async function handlePayOrder(type: 'deposit' | 'balance' | 'full') {
    if (!orderDetail) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await launchPaystackMobileCheckout({
        targetType: 'edit_order',
        targetId: orderDetail.order.id,
        paymentType: type,
      });
      await loadOrderDetail(orderDetail.order.id);
      await loadCatalogAndOrders();
      setSuccessMsg('Payment status updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitRevision() {
    if (!orderDetail || !revisionPhotoId) return;
    const parsed = CreateRevisionRequestSchema.safeParse({
      photo_id: revisionPhotoId,
      notes: revisionNotes.trim(),
    });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ||
          'Provide at least 5 characters describing the retouching adjustment.'
      );
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      await mobileApiFetch(`/editing/orders/${orderDetail.order.id}/revisions`, {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setRevisionPhotoId(null);
      setRevisionNotes('');
      setSuccessMsg('Revision request sent to your assigned editor.');
      await loadOrderDetail(orderDetail.order.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Revision request failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadClean(photoId: string | 'zip') {
    if (!orderDetail) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await unlockAndShareCleanDeliverable({
        targetType: 'edit_order',
        targetId: orderDetail.order.id,
        photoId,
      });
      setSuccessMsg('Clean unwatermarked file unlocked.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Clean file download blocked.');
    } finally {
      setBusy(false);
    }
  }

  // =========================================================================
  // ORDER DETAIL & NATIVE BEFORE/AFTER PROOF VIEW
  // =========================================================================
  if (selectedOrderId && orderDetail) {
    const { order, photos, canDownloadClean } = orderDetail;

    return (
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadOrderDetail(order.id)}
          />
        }
      >
        <Pressable
          onPress={() => setSelectedOrderId(null)}
          style={styles.backButton}
        >
          <Text style={styles.backText}>← Back to Retouching Standards</Text>
        </Pressable>

        <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
        <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)} />

        <StudioCard style={{ marginBottom: 14 }}>
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{order.package_name}</Text>
            <StudioBadge label={order.status} tone={resolveStatusTone(order.status)} />
          </View>
          <Text style={styles.meta}>
            Order #{order.id.slice(0, 8)} • {photos.length}/{order.picture_count} frames
            uploaded • {order.free_revisions} revisions
          </Text>
          <Text style={styles.meta}>
            Total: {formatNaira(order.total_amount)} • Paid:{' '}
            {formatNaira(order.amount_paid)} • Balance:{' '}
            {formatNaira(order.balance_amount)}
          </Text>

          <View style={styles.actionRow}>
            {order.payment_state === 'unpaid' ? (
              <>
                <StudioButton
                  label={`Pay ${depositPct}% Deposit`}
                  small
                  loading={busy}
                  onPress={() => void handlePayOrder('deposit')}
                />
                <StudioButton
                  label="Pay 100% Full"
                  variant="outline"
                  small
                  loading={busy}
                  onPress={() => void handlePayOrder('full')}
                />
              </>
            ) : null}

            {order.payment_state === 'deposit_paid' ? (
              <StudioButton
                label={`Settle Balance (${formatNaira(order.balance_amount)})`}
                small
                loading={busy}
                onPress={() => void handlePayOrder('balance')}
              />
            ) : null}

            {canDownloadClean && photos.length > 0 ? (
              <StudioButton
                label="Download Clean ZIP"
                small
                loading={busy}
                onPress={() => void handleDownloadClean('zip')}
              />
            ) : null}
          </View>
        </StudioCard>

        {photos.length < order.picture_count ? (
          <StudioCard style={{ marginBottom: 16 }}>
            <Text style={styles.cardTitle}>
              Upload Photos ({photos.length}/{order.picture_count})
            </Text>
            <Text style={[styles.meta, { marginBottom: 12 }]}>
              Upload high-resolution photos (JPG, PNG, HEIC, TIFF, or WebP up to 50 MB each).
            </Text>
            <MobileTusUploaderCard
              uploadType="order_original"
              targetId={order.id}
              maxFiles={order.picture_count - photos.length}
              onUploadComplete={() => void loadOrderDetail(order.id)}
            />
          </StudioCard>
        ) : null}

        <Text style={[styles.cardTitle, { marginBottom: 10 }]}>
          Photo Previews ({photos.length})
        </Text>

        {photos.length === 0 ? (
          <EmptyStudioState
            title="No photos uploaded yet"
            description="Select your photos above to begin editing."
          />
        ) : (
          photos.map((photo, idx) => (
            <StudioCard key={photo.id} style={{ marginBottom: 16 }}>
              <View style={[styles.rowBetween, { marginBottom: 10 }]}>
                <Text style={styles.photoLabel}>
                  Frame #{idx + 1} • Version v{photo.version}
                </Text>
                <StudioBadge
                  label={photo.hasEdit ? 'Retouched Proof' : 'Awaiting Retouch'}
                  tone={photo.hasEdit ? 'success' : 'warning'}
                />
              </View>

              <NativeBeforeAfterSlider
                orderId={order.id}
                photoId={photo.id}
                hasEdit={photo.hasEdit}
              />

              <View style={styles.actionRow}>
                {photo.hasEdit ? (
                  <StudioButton
                    label={`Request Revision (${photo.revisions.length}/${order.free_revisions})`}
                    variant="outline"
                    small
                    disabled={photo.revisions.length >= order.free_revisions}
                    onPress={() =>
                      setRevisionPhotoId(
                        revisionPhotoId === photo.id ? null : photo.id
                      )
                    }
                  />
                ) : null}

                {canDownloadClean && photo.hasEdit ? (
                  <StudioButton
                    label="Save Clean Photo"
                    small
                    loading={busy}
                    onPress={() => void handleDownloadClean(photo.id)}
                  />
                ) : null}
              </View>

              {revisionPhotoId === photo.id ? (
                <View style={styles.revisionForm}>
                  <StudioInput
                    label="Retouching Revision Notes"
                    multiline
                    value={revisionNotes}
                    onChangeText={setRevisionNotes}
                    placeholder="Describe exact skin tone, exposure, or composite adjustments..."
                  />
                  <StudioButton
                    label="Submit Revision"
                    small
                    loading={busy}
                    onPress={() => void handleSubmitRevision()}
                  />
                </View>
              ) : null}
            </StudioCard>
          ))
        )}
      </ScrollView>
    );
  }

  // =========================================================================
  // 2-STEP RETOUCHING STANDARD & WHATSAPP STUDIO DESK HANDOFF (1:1 WITH WEB)
  // =========================================================================
  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => void loadCatalogAndOrders()}
        />
      }
    >
      <View style={styles.heroHeader}>
        <Text style={styles.heroHeading}>Select Your Retouching Standard.</Text>
        <Text style={styles.heroSub}>
          Choose the finishing tier that fits your shoot, then continue directly to our
          studio desk on WhatsApp with your selected standard pre-filled.
        </Text>
      </View>

      <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg(null)} />

      {/* Step 01 Header */}
      <View style={styles.stepHeaderRow}>
        <View style={styles.stepCircleDark}>
          <Text style={styles.stepCircleDarkText}>01</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.stepTitle}>Choose Retouching Standard</Text>
          <Text style={styles.stepSub}>Select one tier below to unlock Step 02.</Text>
        </View>
      </View>

      {selectedPkg ? (
        <View style={{ alignSelf: 'flex-start', marginBottom: 12 }}>
          <StudioBadge label={`${selectedPkg.name} selected`} tone="success" />
        </View>
      ) : null}

      {loading && packages.length === 0 ? (
        <StudioCard>
          <Text style={styles.meta}>Loading studio retouching standards...</Text>
        </StudioCard>
      ) : null}

      {/* Package Cards */}
      {packages.map((pkg) => {
        const isSelected = pkg.id === selectedPkgId;
        return (
          <Pressable
            key={pkg.id}
            onPress={() => {
              setSelectedPkgId(pkg.id);
              setHandoffTriggered(false);
            }}
            style={[styles.pkgCard, isSelected && styles.pkgCardSelected]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.tierPill}>
                <Text style={styles.tierPillText}>RETOUCHING TIER</Text>
              </View>
              <View
                style={[
                  styles.selectPill,
                  isSelected && styles.selectPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.selectPillText,
                    isSelected && styles.selectPillTextActive,
                  ]}
                >
                  {isSelected ? '✓ SELECTED' : 'SELECT'}
                </Text>
              </View>
            </View>

            <Text style={styles.pkgName}>{pkg.name}</Text>
            {pkg.description ? (
              <Text style={styles.pkgDesc}>{pkg.description}</Text>
            ) : null}

            <View style={styles.pkgFooter}>
              <View style={styles.priceBaseline}>
                <Text style={styles.pkgPrice}>
                  {formatNaira(pkg.price_per_picture)}
                </Text>
                <Text style={styles.perFrameText}>PER FRAME</Text>
              </View>
              <View style={styles.pkgMetaRow}>
                <Text style={styles.pkgMetaText}>
                  ⏱ {pkg.turnaround_hours}h turnaround
                </Text>
                <Text style={styles.pkgMetaText}>
                  ↺ {pkg.free_revisions} revisions
                </Text>
              </View>
            </View>
          </Pressable>
        );
      })}

      {/* Step 02 — Direct Studio Desk Handoff on WhatsApp */}
      <View style={styles.step2Card}>
        <View style={styles.step2TopRow}>
          <View style={styles.stepCircleLight}>
            <Text style={styles.stepCircleLightText}>02</Text>
          </View>
          <Text style={styles.step2Eyebrow}>DIRECT STUDIO DESK HANDOFF</Text>
        </View>

        <Text style={styles.step2Title}>
          {selectedPkg
            ? `Continue with ${selectedPkg.name} on WhatsApp`
            : 'Select a Retouching Standard Above'}
        </Text>
        <Text style={styles.step2Body}>
          {selectedPkg
            ? `You have selected ${selectedPkg.name} (${formatNaira(
                selectedPkg.price_per_picture
              )}/frame • ${
                selectedPkg.turnaround_hours
              }h turnaround). Tap below to open WhatsApp with your order brief pre-filled.`
            : 'Choose one of the retouching standards in Step 01 to continue.'}
        </Text>

        <Pressable
          disabled={!selectedPkg}
          onPress={() => void handleWhatsAppHandoff()}
          style={[
            styles.whatsappBtn,
            !selectedPkg && { opacity: 0.4 },
          ]}
        >
          <Text style={styles.whatsappBtnText}>Continue on WhatsApp ↗</Text>
        </Pressable>

        {handoffTriggered && selectedPkg ? (
          <View style={styles.handoffNotice}>
            <Text style={styles.handoffNoticeText}>
              WhatsApp opened with your {selectedPkg.name} brief.
            </Text>
          </View>
        ) : null}
      </View>

      {/* Existing Active Orders List */}
      {orders.length > 0 ? (
        <View style={{ marginTop: 22 }}>
          <Text style={[styles.cardTitle, { marginBottom: 10 }]}>
            Your Active Editing Orders ({orders.length})
          </Text>
          {orders.map((ord) => (
            <Pressable
              key={ord.id}
              onPress={() => setSelectedOrderId(ord.id)}
              style={styles.orderRowCard}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.orderTitle}>{ord.package_name}</Text>
                <StudioBadge label={ord.status} tone={resolveStatusTone(ord.status)} />
              </View>
              <Text style={styles.meta}>
                #{ord.id.slice(0, 8)} • {ord.photo_count_uploaded}/{ord.picture_count} frames
                • {formatNaira(ord.total_amount)} ({ord.payment_state.replace(/_/g, ' ')})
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
    paddingBottom: 12,
    marginBottom: 14,
  },
  heroHeading: {
    fontSize: 23,
    fontWeight: '900',
    color: '#09090B',
    letterSpacing: -0.4,
  },
  heroSub: {
    fontSize: 13,
    color: '#52525B',
    lineHeight: 19,
    marginTop: 6,
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  stepCircleDark: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#09090B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleDarkText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  stepTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#09090B',
  },
  stepSub: {
    fontSize: 11.5,
    color: '#71717A',
  },
  pkgCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 22,
    padding: 18,
    marginBottom: 12,
  },
  pkgCardSelected: {
    borderColor: '#09090B',
    borderWidth: 2,
  },
  tierPill: {
    backgroundColor: '#F4F4F5',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tierPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#3F3F46',
    letterSpacing: 0.6,
  },
  selectPill: {
    backgroundColor: '#F4F4F5',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  selectPillActive: {
    backgroundColor: '#09090B',
  },
  selectPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#71717A',
    letterSpacing: 0.6,
  },
  selectPillTextActive: {
    color: '#FFFFFF',
  },
  pkgName: {
    fontSize: 18,
    fontWeight: '900',
    color: '#09090B',
    marginTop: 12,
  },
  pkgDesc: {
    fontSize: 13,
    color: '#52525B',
    lineHeight: 19,
    marginTop: 6,
  },
  pkgFooter: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
    gap: 8,
  },
  priceBaseline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  pkgPrice: {
    fontSize: 24,
    fontWeight: '900',
    color: '#09090B',
  },
  perFrameText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#71717A',
    letterSpacing: 0.7,
  },
  pkgMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  pkgMetaText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#52525B',
  },
  step2Card: {
    backgroundColor: '#09090B',
    borderRadius: 24,
    padding: 22,
    marginTop: 8,
  },
  step2TopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  stepCircleLight: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleLightText: {
    color: '#09090B',
    fontSize: 11,
    fontWeight: '900',
  },
  step2Eyebrow: {
    color: '#A1A1AA',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  step2Title: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 26,
  },
  step2Body: {
    color: '#D4D4D8',
    fontSize: 12.5,
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 16,
  },
  whatsappBtn: {
    backgroundColor: '#10B981',
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whatsappBtnText: {
    color: '#09090B',
    fontSize: 14,
    fontWeight: '900',
  },
  handoffNotice: {
    marginTop: 12,
    backgroundColor: 'rgba(16,185,129,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.35)',
    borderRadius: 12,
    padding: 10,
  },
  handoffNoticeText: {
    color: '#D1FAE5',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  backButton: {
    marginBottom: 12,
    alignSelf: 'flex-start',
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
    fontSize: 16,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
  },
  orderTitle: {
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
  orderRowCard: {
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
  photoLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
  },
  revisionForm: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
  },
});
