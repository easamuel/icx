import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { IcxLogoMobile } from '../brand/IcxLogoMobile';

const PREFETCH_URLS = [
  'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=1200&q=90',
  'https://images.unsplash.com/photo-1523824921871-d6f1a15151f1?auto=format&fit=crop&w=1200&q=90',
  'https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&w=1200&q=90',
  'https://images.unsplash.com/photo-1589872307379-0ffdf9829123?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=900&q=85',
];

interface StudioPreloaderProps {
  /** True once auth session bootstrap completes. */
  ready: boolean;
}

/**
 * Luxury non-blocking studio pre-loader overlay:
 * Prefetches hero photography and smoothly fades out into the live Home screen.
 */
export function StudioPreloader({ ready }: StudioPreloaderProps) {
  const [visible, setVisible] = useState(true);
  const [minElapsed, setMinElapsed] = useState(false);
  const [assetsDone, setAssetsDone] = useState(false);

  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const brandOpacity = useRef(new Animated.Value(0)).current;
  const brandScale = useRef(new Animated.Value(0.94)).current;
  const barProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(brandOpacity, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(brandScale, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(barProgress, {
        toValue: 1,
        duration: 1050,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();

    const minTimer = setTimeout(() => setMinElapsed(true), 1000);
    const maxCapTimer = setTimeout(() => setAssetsDone(true), 1450);

    Promise.allSettled(PREFETCH_URLS.map((url) => Image.prefetch(url)))
      .catch(() => undefined)
      .finally(() => setAssetsDone(true));

    return () => {
      clearTimeout(minTimer);
      clearTimeout(maxCapTimer);
    };
  }, [barProgress, brandOpacity, brandScale]);

  useEffect(() => {
    if (!ready || !minElapsed || !assetsDone) return;

    Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: 320,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setVisible(false);
    });
  }, [ready, minElapsed, assetsDone, overlayOpacity]);

  if (!visible) return null;

  const barWidth = barProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['8%', '100%'],
  });

  return (
    <Animated.View
      pointerEvents="auto"
      style={[styles.overlay, { opacity: overlayOpacity }]}
    >
      <Animated.View
        style={[
          styles.centerBlock,
          { opacity: brandOpacity, transform: [{ scale: brandScale }] },
        ]}
      >
        <IcxLogoMobile variant="light" size="lg" />

        <View style={styles.track}>
          <Animated.View style={[styles.fill, { width: barWidth }]} />
        </View>

        <Text style={styles.caption}>PRECISION PRODUCTION STUDIO</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    backgroundColor: '#09090B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  centerBlock: {
    alignItems: 'center',
    gap: 18,
    width: '100%',
    maxWidth: 240,
  },
  track: {
    width: 148,
    height: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(230, 216, 195, 0.16)',
    overflow: 'hidden',
    marginTop: 4,
  },
  fill: {
    height: '100%',
    backgroundColor: '#E6D8C3',
    borderRadius: 999,
  },
  caption: {
    color: '#A1A1AA',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 2.4,
    textAlign: 'center',
  },
});
