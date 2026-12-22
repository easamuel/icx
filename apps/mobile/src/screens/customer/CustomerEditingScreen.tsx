import React, { useEffect, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { formatNaira } from '@icx/ui-core';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import { STUDIO_ENV } from '../../config/env';
import { mobileApiFetch } from '../../lib/apiClient';
import { OBSIDIAN, SERIF_FONT } from '../../theme/obsidianTheme';

interface RetouchingPackage {
  id: string;
  name: string;
  pricePerImageKobo: number;
  summary: string;
}

const DEFAULT_PACKAGES: RetouchingPackage[] = [
  {
    id: 'essential',
    name: 'Essential studio color',
    pricePerImageKobo: 250000,
    summary: 'Exposure, color and crop · 24h',
  },
  {
    id: 'editorial',
    name: 'Editorial retouching',
    pricePerImageKobo: 600000,
    summary: 'Skin texture, color grade and cleanup · 48h',
  },
  {
    id: 'campaign',
    name: 'Campaign composite',
    pricePerImageKobo: 1200000,
    summary: 'Compositing and detailed cleanup · 72h',
  },
];

function UploadTrayIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 15V4M12 4L8 8M12 4L16 8"
        stroke={OBSIDIAN.gold}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16"
        stroke={OBSIDIAN.gold}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CustomerEditingScreen({
  initialOrderId,
  onClearInitialOrder,
}: {
  initialOrderId?: string | null;
  onClearInitialOrder?: () => void;
} = {}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [packages, setPackages] = useState<RetouchingPackage[]>(DEFAULT_PACKAGES);
  const [selectedId, setSelectedId] = useState<string>('editorial');

  useEffect(() => {
    if (initialOrderId) {
      onClearInitialOrder?.();
    }
  }, [initialOrderId, onClearInitialOrder]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await mobileApiFetch<{
          packages?: Array<{
            id: string;
            name: string;
            price_per_picture: string | number;
            turnaround_hours?: number;
            description?: string;
          }>;
        }>('/editing/packages', { skipAuth: true });

        if (!active || !Array.isArray(res.packages) || res.packages.length === 0) {
          return;
        }

        const mapped: RetouchingPackage[] = res.packages.slice(0, 3).map((pkg, idx) => {
          const fallback = DEFAULT_PACKAGES[idx] || DEFAULT_PACKAGES[0]!;
          const priceKobo = Number(pkg.price_per_picture) || fallback.pricePerImageKobo;
          return {
            id: pkg.id,
            name: fallback.name,
            pricePerImageKobo: priceKobo,
            summary: fallback.summary,
          };
        });
        setPackages(mapped);
        setSelectedId(mapped[1]?.id || mapped[0]!.id);
      } catch {
        // Keep canonical default packages
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const selectedPkg =
    packages.find((p) => p.id === selectedId) || packages[0]!;

  async function handleOpenWhatsAppTransfer() {
    const phone = STUDIO_ENV.whatsappNumber;
    const message = `Hello ICXORA Studio Desk, I would like to submit photographs for retouching.\n\nSelected Package: ${selectedPkg.name} (${formatNaira(selectedPkg.pricePerImageKobo)} / image — ${selectedPkg.summary}).\n\nPlease share the studio transfer link for my originals.`;
    const encoded = encodeURIComponent(message);
    const nativeUrl = `whatsapp://send?phone=${phone}&text=${encoded}`;
    const webFallback = `https://wa.me/${phone}?text=${encoded}`;

    try {
      const canOpen = await Linking.canOpenURL(nativeUrl);
      await Linking.openURL(canOpen ? nativeUrl : webFallback);
    } catch {
      await Linking.openURL(webFallback).catch(() => undefined);
    }
  }

  // STEP 2 OF 4: UPLOAD PHOTOGRAPHS -> WHATSAPP HANDOFF (node-id=2-80)
  if (step === 2) {
    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <Pressable
            accessibilityLabel="Back to Choose a package"
            onPress={() => setStep(1)}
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
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.eyebrow}>STEP 2 OF 4</Text>
          <Text style={styles.serifHeading}>Upload photographs</Text>
          <Text style={styles.subtitle}>
            Add originals from Photos or Files. Up to 100 images per order.
          </Text>

          <Pressable
            onPress={() => void handleOpenWhatsAppTransfer()}
            style={({ pressed }) => [
              styles.uploadDropzone,
              pressed && styles.pressed,
            ]}
          >
            <UploadTrayIcon />
            <Text style={styles.uploadTitle}>Select from your device</Text>
            <Text style={styles.uploadSub}>
              RAW, TIFF, HEIC or JPEG · Up to 50 MB each
            </Text>
          </Pressable>

          <Text style={styles.subSectionTitle}>Studio transfer</Text>

          <View style={styles.infoStack}>
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>Resumable uploads</Text>
              <Text style={styles.infoSub}>
                If your connection drops, transfer resumes where it stopped.
              </Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>Keep your originals</Text>
              <Text style={styles.infoSub}>
                Upload full-resolution images for the best results.
              </Text>
            </View>
          </View>
        </ScrollView>

        <View style={styles.bottomFooter}>
          <Pressable
            onPress={() => void handleOpenWhatsAppTransfer()}
            style={({ pressed }) => [
              styles.goldButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.goldButtonText}>Continue on WhatsApp  →</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // STEP 1 OF 4: CHOOSE A PACKAGE (node-id=2-75)
  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>STEP 1 OF 4</Text>
        <Text style={styles.serifHeading}>Choose a package</Text>
        <Text style={styles.subtitle}>
          Rates are per image, with a proof before final delivery.
        </Text>

        <View style={styles.packageStack}>
          {packages.map((pkg) => {
            const selected = pkg.id === selectedId;
            return (
              <Pressable
                key={pkg.id}
                onPress={() => setSelectedId(pkg.id)}
                style={({ pressed }) => [
                  styles.packageCard,
                  selected && styles.packageCardSelected,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.packageTopRow}>
                  <Text style={styles.packageName}>{pkg.name}</Text>
                  <View
                    style={[
                      styles.radioCircle,
                      selected && styles.radioCircleSelected,
                    ]}
                  >
                    {selected ? <Text style={styles.radioCheck}>✓</Text> : null}
                  </View>
                </View>

                <Text style={styles.packagePrice}>
                  {formatNaira(pkg.pricePerImageKobo)} / image
                </Text>
                <Text style={styles.packageSummary}>{pkg.summary}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.bottomFooter}>
        <Pressable
          onPress={() => setStep(2)}
          style={({ pressed }) => [
            styles.goldButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.goldButtonText}>Continue  →</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: OBSIDIAN.bg,
  },
  topBar: {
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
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
    lineHeight: 21,
    marginTop: 6,
  },
  packageStack: {
    marginTop: 22,
    gap: 14,
  },
  packageCard: {
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  packageCardSelected: {
    borderColor: OBSIDIAN.gold,
    backgroundColor: '#1F1B16',
  },
  packageTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  packageName: {
    color: OBSIDIAN.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: OBSIDIAN.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleSelected: {
    backgroundColor: OBSIDIAN.gold,
    borderColor: OBSIDIAN.gold,
  },
  radioCheck: {
    color: OBSIDIAN.bg,
    fontSize: 13,
    fontWeight: '800',
  },
  packagePrice: {
    color: OBSIDIAN.gold,
    fontSize: 20,
    fontWeight: '600',
  },
  packageSummary: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
  },
  uploadDropzone: {
    marginTop: 20,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: OBSIDIAN.goldBorderTint,
    backgroundColor: OBSIDIAN.surface,
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  uploadTitle: {
    color: OBSIDIAN.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 4,
  },
  uploadSub: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
  },
  subSectionTitle: {
    color: OBSIDIAN.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    marginTop: 24,
    marginBottom: 12,
  },
  infoStack: {
    gap: 12,
  },
  infoCard: {
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 14,
    padding: 16,
    gap: 4,
  },
  infoTitle: {
    color: OBSIDIAN.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  infoSub: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  bottomFooter: {
    borderTopWidth: 1,
    borderTopColor: OBSIDIAN.borderSoft,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
    backgroundColor: OBSIDIAN.bg,
  },
  goldButton: {
    height: 52,
    borderRadius: 12,
    backgroundColor: OBSIDIAN.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldButtonText: {
    color: OBSIDIAN.bg,
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.84,
  },
});
