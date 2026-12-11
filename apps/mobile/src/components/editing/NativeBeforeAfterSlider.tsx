import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  type LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getApiBaseUrl } from '../../config/env';
import { mobileTokenStorage } from '../../lib/secureStorage';
import { PreviewSecurityGuard } from '../../security/PreviewSecurityGuard';

interface NativeBeforeAfterSliderProps {
  orderId: string;
  photoId: string;
  hasEdit: boolean;
}

/**
 * Native tactile Before/After studio proof comparison slider matching
 * apps/web/src/components/editing/BeforeAfterSlider.tsx with Bearer stream auth
 * and PreviewSecurityGuard (FLAG_SECURE + iOS screenshot audit + background privacy shield).
 */
export function NativeBeforeAfterSlider({
  orderId,
  photoId,
  hasEdit,
}: NativeBeforeAfterSliderProps) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(320);
  const [sliderPct, setSliderPct] = useState<number>(50);
  const startPctRef = useRef<number>(50);
  const widthRef = useRef<number>(320);

  useEffect(() => {
    let active = true;
    void mobileTokenStorage.getAccessToken().then((token) => {
      if (active) setAccessToken(token);
    });
    return () => {
      active = false;
    };
  }, [photoId]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => hasEdit,
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          hasEdit && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderGrant: () => {
          startPctRef.current = sliderPct;
        },
        onPanResponderMove: (_evt, gesture) => {
          const w = Math.max(1, widthRef.current);
          const deltaPct = (gesture.dx / w) * 100;
          const next = Math.max(0, Math.min(100, startPctRef.current + deltaPct));
          setSliderPct(next);
        },
      }),
    [hasEdit, sliderPct]
  );

  function handleLayout(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    if (w > 0) {
      widthRef.current = w;
      setContainerWidth(w);
    }
  }

  const baseUrl = getApiBaseUrl();
  const beforeUri = `${baseUrl}/uploads/preview/${photoId}?variant=before`;
  const afterUri = `${baseUrl}/uploads/preview/${photoId}?variant=edit`;
  const authHeaders = accessToken
    ? { Authorization: `Bearer ${accessToken}` }
    : undefined;

  if (!accessToken) {
    return (
      <View style={styles.loadingFrame}>
        <ActivityIndicator color="#FFFFFF" />
        <Text style={styles.loadingText}>Authenticating studio proof stream...</Text>
      </View>
    );
  }

  const clipWidth = (containerWidth * sliderPct) / 100;

  return (
    <PreviewSecurityGuard targetEntity="edit_orders" targetId={orderId}>
      <View style={styles.wrapper}>
        <View
          style={styles.canvas}
          onLayout={handleLayout}
          {...(hasEdit ? panResponder.panHandlers : {})}
        >
          {/* Base Layer: Retouched Master Proof (or Original if not yet edited) */}
          <Image
            source={{
              uri: hasEdit ? afterUri : beforeUri,
              headers: authHeaders,
              cache: 'reload',
            }}
            style={styles.fullImage}
            resizeMode="contain"
          />

          {/* Clipped Foreground Layer: Original Capture */}
          {hasEdit ? (
            <View style={[styles.beforeClipBox, { width: clipWidth }]}>
              <Image
                source={{
                  uri: beforeUri,
                  headers: authHeaders,
                  cache: 'reload',
                }}
                style={[styles.fullImage, { width: containerWidth }]}
                resizeMode="contain"
              />
            </View>
          ) : null}

          <View style={styles.badgeLeft}>
            <Text style={styles.badgeLeftText}>ORIGINAL CAPTURE</Text>
          </View>
          <View style={styles.badgeRight}>
            <Text style={styles.badgeRightText}>
              {hasEdit ? 'MASTER RETOUCH' : 'IN STUDIO QUEUE'}
            </Text>
          </View>

          {hasEdit ? (
            <View style={[styles.dividerLine, { left: clipWidth }]}>
              <View style={styles.handleKnob}>
                <Text style={styles.handleArrows}>‹ ›</Text>
              </View>
            </View>
          ) : null}
        </View>

        {hasEdit ? (
          <View style={styles.controlBar}>
            <Text style={styles.controlHint}>Drag proof or tap preset:</Text>
            <View style={styles.presetPills}>
              {[
                { label: 'Before', pct: 100 },
                { label: '50 / 50', pct: 50 },
                { label: 'After', pct: 0 },
              ].map((p) => (
                <Pressable
                  key={p.label}
                  onPress={() => setSliderPct(p.pct)}
                  style={[
                    styles.pill,
                    Math.round(sliderPct) === p.pct && styles.pillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      Math.round(sliderPct) === p.pct && styles.pillTextActive,
                    ]}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </PreviewSecurityGuard>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#27272A',
  },
  loadingFrame: {
    height: 290,
    borderRadius: 16,
    backgroundColor: '#09090B',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    color: '#A1A1AA',
    fontSize: 12,
  },
  canvas: {
    height: 300,
    width: '100%',
    position: 'relative',
    backgroundColor: '#09090B',
  },
  fullImage: {
    width: '100%',
    height: 300,
  },
  beforeClipBox: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  badgeLeft: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(0,0,0,0.78)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  badgeLeftText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  badgeRight: {
    position: 'absolute',
    top: 12,
    right: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeRightText: {
    color: '#09090B',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  dividerLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#FFFFFF',
    marginLeft: -1,
  },
  handleKnob: {
    position: 'absolute',
    top: '50%',
    marginTop: -18,
    marginLeft: -18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 5,
  },
  handleArrows: {
    color: '#09090B',
    fontSize: 13,
    fontWeight: '900',
  },
  controlBar: {
    backgroundColor: '#18181B',
    borderTopWidth: 1,
    borderTopColor: '#27272A',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  controlHint: {
    color: '#A1A1AA',
    fontSize: 11,
    fontWeight: '600',
  },
  presetPills: {
    flexDirection: 'row',
    gap: 6,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#27272A',
  },
  pillActive: {
    backgroundColor: '#FFFFFF',
  },
  pillText: {
    color: '#E4E4E7',
    fontSize: 10.5,
    fontWeight: '700',
  },
  pillTextActive: {
    color: '#09090B',
  },
});
