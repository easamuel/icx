import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { STUDIO_ENV } from '../../config/env';

interface WhatsAppConciergeProps {
  contextMessage?: string;
}

export function WhatsAppConcierge({
  contextMessage = 'Hello ICX Studios Support, I would like assistance with a project.',
}: WhatsAppConciergeProps) {
  async function handleOpenConcierge() {
    const phone = STUDIO_ENV.whatsappNumber;
    const encoded = encodeURIComponent(contextMessage);
    const nativeUrl = `whatsapp://send?phone=${phone}&text=${encoded}`;
    const webFallback = `https://wa.me/${phone}?text=${encoded}`;

    try {
      const supported = await Linking.canOpenURL(nativeUrl);
      if (supported) {
        await Linking.openURL(nativeUrl);
        return;
      }
    } catch {
      // Fallback to HTTPS wa.me
    }
    await Linking.openURL(webFallback).catch(() => undefined);
  }

  return (
    <Pressable
      onPress={() => void handleOpenConcierge()}
      accessibilityRole="button"
      accessibilityLabel="Chat with ICX Studios Concierge on WhatsApp"
      style={({ pressed }) => [styles.fab, pressed && { opacity: 0.88 }]}
    >
      <View style={styles.dot}>
        <Text style={styles.dotIcon}>W</Text>
      </View>
      <Text style={styles.label}>Studio Support</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 84,
    zIndex: 40,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#09090B',
    borderWidth: 1,
    borderColor: '#27272A',
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 7,
  },
  dotIcon: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
