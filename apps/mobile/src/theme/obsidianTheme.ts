import { Platform } from 'react-native';

/**
 * Official ICXORA Mobile Editorial Obsidian Theme
 * Strictly derived from the client's Figma mobile prototype screenshots.
 */
export const OBSIDIAN = {
  bg: '#110F0D',
  bgDeep: '#0B0908',
  surface: '#1B1815',
  surfaceElevated: '#221E1A',
  border: '#2D2823',
  borderSoft: '#24201C',
  gold: '#DFC28D',
  goldBgTint: '#362E22',
  goldBorderTint: '#524432',
  textPrimary: '#F5F2EC',
  textSecondary: '#9E978E',
  textMuted: '#7A736A',
  badgeSuccessBg: '#222922',
  badgeSuccessText: '#A7C4A0',
  badgeAmberBg: '#2E271E',
  badgeAmberText: '#DFC28D',
  badgeDangerBg: '#2D1F1D',
  badgeDangerText: '#D99B8C',
} as const;

export const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});
