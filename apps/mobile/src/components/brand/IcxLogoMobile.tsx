import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

interface IcxLogoMobileProps {
  variant?: 'sand-on-slate' | 'slate-on-sand' | 'dark' | 'light';
  mark?: 'slash' | 'reel';
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const ICXORA_LOGO_SOURCE = require('../../../assets/icxora-logo.png');

/**
 * Official ICXORA Brand Logo (Mobile)
 * Renders the canonical CEO-approved ICXORA transparent wordmark across all mobile screens.
 */
export function IcxLogoMobile({
  variant = 'light',
  size = 'md',
}: IcxLogoMobileProps) {
  const isDarkBadge = variant === 'dark' || variant === 'slate-on-sand';
  const dimensions =
    size === 'lg'
      ? { width: 176, height: 34 }
      : size === 'sm'
        ? { width: 96, height: 19 }
        : { width: 118, height: 23 };

  const logoImage = (
    <Image
      source={ICXORA_LOGO_SOURCE}
      style={dimensions}
      resizeMode="contain"
      accessibilityLabel="ICXORA"
    />
  );

  if (isDarkBadge) {
    return <View style={styles.obsidianBadge}>{logoImage}</View>;
  }

  return <View style={styles.brandRow}>{logoImage}</View>;
}

const styles = StyleSheet.create({
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  obsidianBadge: {
    backgroundColor: '#09090B',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignSelf: 'flex-start',
  },
});
