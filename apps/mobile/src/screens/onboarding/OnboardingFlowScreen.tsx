import React, { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import { OBSIDIAN, SERIF_FONT } from '../../theme/obsidianTheme';

const HERO_EDITORIAL = require('../../../assets/onboarding/hero-editorial.jpg');
const ONBOARDING_PHOTOGRAPHER = require('../../../assets/onboarding/onboarding-photographer.jpg');
const ONBOARDING_EQUIPMENT = require('../../../assets/onboarding/onboarding-equipment.jpg');

interface OnboardingFlowScreenProps {
  onCreateAccount: () => void;
  onSignIn: () => void;
}

const SLIDES = [
  {
    step: '01 / 03',
    category: 'POST-PRODUCTION',
    title: 'Every frame,\nfinished.',
    subtitle: 'Magazine-grade retouching with true-to-life texture and color.',
    image: HERO_EDITORIAL,
    primaryLabel: 'Continue',
    secondaryLabel: 'Skip to sign in',
  },
  {
    step: '02 / 03',
    category: 'PHOTOGRAPHY',
    title: 'Find your eye.',
    subtitle:
      'Book vetted photographers in Lagos and Abuja, from studio portraits to full campaigns.',
    image: ONBOARDING_PHOTOGRAPHER,
    primaryLabel: 'Continue',
    secondaryLabel: 'Skip to sign in',
  },
  {
    step: '03 / 03',
    category: 'EQUIPMENT',
    title: 'Bring the right kit.',
    subtitle:
      'Reserve production-ready cameras, lenses and lighting for your next shoot.',
    image: ONBOARDING_EQUIPMENT,
    primaryLabel: 'Create an account',
    secondaryLabel: 'I already have an account',
  },
] as const;

export function OnboardingFlowScreen({
  onCreateAccount,
  onSignIn,
}: OnboardingFlowScreenProps) {
  // 0 = Welcome hero screen, 1..3 = 01/03..03/03 onboarding steps
  const [page, setPage] = useState<number>(0);

  if (page === 0) {
    return (
      <View style={styles.root}>
        <View style={styles.welcomeHeroWrap}>
          <Image
            source={HERO_EDITORIAL}
            style={styles.welcomeImage}
            resizeMode="cover"
          />
          <Svg
            style={StyleSheet.absoluteFill}
            width="100%"
            height="100%"
            preserveAspectRatio="none"
          >
            <Defs>
              <LinearGradient id="welcomeFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={OBSIDIAN.bg} stopOpacity="0.15" />
                <Stop offset="0.48" stopColor={OBSIDIAN.bg} stopOpacity="0.45" />
                <Stop offset="0.82" stopColor={OBSIDIAN.bg} stopOpacity="0.92" />
                <Stop offset="1" stopColor={OBSIDIAN.bg} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#welcomeFade)" />
          </Svg>

          <View style={styles.welcomeOverlay}>
            <IcxLogoMobile variant="light" size="md" />
            <Text style={styles.welcomeEyebrow}>
              THE CREATIVE PRODUCTION MARKETPLACE
            </Text>
            <Text style={styles.welcomeTitle}>
              {'For the work\nbehind the\nimage.'}
            </Text>
            <Text style={styles.welcomeSubtitle}>Retouch. Book. Rent.</Text>
          </View>
        </View>

        <View style={styles.bottomFooter}>
          <Pressable
            onPress={() => setPage(1)}
            style={({ pressed }) => [
              styles.goldButton,
              pressed && styles.buttonPressed,
            ]}
          >
            <Text style={styles.goldButtonText}>Enter ICXORA  →</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const slideIndex = page - 1;
  const slide = SLIDES[slideIndex]!;
  const isLast = slideIndex === SLIDES.length - 1;

  return (
    <View style={styles.root}>
      {/* Top Bar: Back Circle + SKIP */}
      <View style={styles.topBar}>
        <Pressable
          accessibilityLabel="Back"
          onPress={() => setPage((prev) => Math.max(0, prev - 1))}
          style={({ pressed }) => [
            styles.backCircle,
            pressed && styles.buttonPressed,
          ]}
        >
          <Text style={styles.backChevron}>‹</Text>
        </Pressable>

        <Pressable onPress={onSignIn} hitSlop={10}>
          <Text style={styles.skipText}>SKIP</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.slideScroll}
        contentContainerStyle={styles.slideContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.imageCard}>
          <Image
            source={slide.image}
            style={styles.slideImage}
            resizeMode="cover"
          />
        </View>

        {/* Progress Indicators */}
        <View style={styles.dotsRow}>
          {SLIDES.map((s, idx) => {
            const active = idx === slideIndex;
            return (
              <View
                key={s.step}
                style={[styles.dot, active ? styles.dotActive : styles.dotIdle]}
              />
            );
          })}
        </View>

        <View style={styles.eyebrowRow}>
          <Text style={styles.eyebrowStep}>{slide.step}</Text>
          <Text style={styles.eyebrowCategory}>{slide.category}</Text>
        </View>

        <Text style={styles.slideTitle}>{slide.title}</Text>
        <Text style={styles.slideSubtitle}>{slide.subtitle}</Text>
      </ScrollView>

      {/* Bottom Action Dock */}
      <View style={styles.bottomFooter}>
        <Pressable
          onPress={() => {
            if (isLast) {
              onCreateAccount();
            } else {
              setPage((prev) => prev + 1);
            }
          }}
          style={({ pressed }) => [
            styles.goldButton,
            pressed && styles.buttonPressed,
          ]}
        >
          <Text style={styles.goldButtonText}>{slide.primaryLabel}  →</Text>
        </Pressable>

        <Pressable
          onPress={onSignIn}
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed && styles.buttonPressed,
          ]}
        >
          <Text style={styles.secondaryButtonText}>{slide.secondaryLabel}</Text>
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
  welcomeHeroWrap: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  welcomeImage: {
    width: '100%',
    height: '100%',
  },
  welcomeOverlay: {
    position: 'absolute',
    left: 22,
    right: 22,
    bottom: 24,
    gap: 12,
  },
  welcomeEyebrow: {
    color: OBSIDIAN.gold,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.5,
    marginTop: 4,
  },
  welcomeTitle: {
    fontFamily: SERIF_FONT,
    color: OBSIDIAN.textPrimary,
    fontSize: 42,
    lineHeight: 46,
    fontWeight: '400',
  },
  welcomeSubtitle: {
    color: OBSIDIAN.textSecondary,
    fontSize: 15,
    marginTop: 2,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 12,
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
  skipText: {
    color: OBSIDIAN.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.4,
  },
  slideScroll: {
    flex: 1,
  },
  slideContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  imageCard: {
    width: '100%',
    aspectRatio: 1.05,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    marginTop: 6,
  },
  slideImage: {
    width: '100%',
    height: '100%',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 18,
  },
  dot: {
    height: 3,
    borderRadius: 2,
  },
  dotActive: {
    width: 22,
    backgroundColor: OBSIDIAN.gold,
  },
  dotIdle: {
    width: 6,
    backgroundColor: '#4A433B',
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  eyebrowStep: {
    color: OBSIDIAN.gold,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.4,
  },
  eyebrowCategory: {
    color: OBSIDIAN.gold,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.4,
  },
  slideTitle: {
    fontFamily: SERIF_FONT,
    color: OBSIDIAN.textPrimary,
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '400',
    marginTop: 10,
  },
  slideSubtitle: {
    color: OBSIDIAN.textSecondary,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  bottomFooter: {
    borderTopWidth: 1,
    borderTopColor: OBSIDIAN.borderSoft,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 10,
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
    color: '#110F0D',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    height: 50,
    borderRadius: 12,
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: OBSIDIAN.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.85,
  },
});
