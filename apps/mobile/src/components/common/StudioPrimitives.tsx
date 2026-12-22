import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import { OBSIDIAN, SERIF_FONT } from '../../theme/obsidianTheme';

export function StudioCard({
  children,
  style,
  elevated = false,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  elevated?: boolean;
}) {
  return (
    <View
      style={[
        styles.card,
        elevated && { backgroundColor: OBSIDIAN.surfaceElevated },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function StudioButton({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  small = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  style?: ViewStyle;
}) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.btnBase,
        small ? styles.btnSmall : styles.btnRegular,
        variant === 'primary' && styles.btnPrimary,
        variant === 'secondary' && styles.btnSecondary,
        variant === 'outline' && styles.btnOutline,
        variant === 'danger' && styles.btnDanger,
        isDisabled && styles.btnDisabled,
        pressed && !isDisabled && { opacity: 0.85 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? OBSIDIAN.bg : OBSIDIAN.textPrimary}
        />
      ) : (
        <Text
          style={[
            styles.btnText,
            small && { fontSize: 12 },
            variant === 'primary' && { color: OBSIDIAN.bg },
            (variant === 'secondary' || variant === 'outline') && {
              color: OBSIDIAN.textPrimary,
            },
            variant === 'danger' && { color: OBSIDIAN.badgeDangerText },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function StudioInput({
  label,
  hint,
  ...inputProps
}: TextInputProps & {
  label?: string;
  hint?: string;
}) {
  return (
    <View style={styles.inputWrap}>
      {label ? <Text style={styles.inputLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={OBSIDIAN.textMuted}
        selectionColor={OBSIDIAN.gold}
        {...inputProps}
        style={[
          styles.input,
          inputProps.multiline && { minHeight: 84, textAlignVertical: 'top' },
          inputProps.style,
        ]}
      />
      {hint ? <Text style={styles.inputHint}>{hint}</Text> : null}
    </View>
  );
}

export function StudioBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'dark' | 'success' | 'warning' | 'danger';
}) {
  const palette = {
    neutral: { bg: OBSIDIAN.surfaceElevated, border: OBSIDIAN.border, text: OBSIDIAN.textSecondary },
    dark: { bg: OBSIDIAN.goldBgTint, border: OBSIDIAN.goldBorderTint, text: OBSIDIAN.gold },
    success: { bg: OBSIDIAN.badgeSuccessBg, border: '#304230', text: OBSIDIAN.badgeSuccessText },
    warning: { bg: OBSIDIAN.badgeAmberBg, border: OBSIDIAN.goldBorderTint, text: OBSIDIAN.badgeAmberText },
    danger: { bg: OBSIDIAN.badgeDangerBg, border: '#4A2B27', text: OBSIDIAN.badgeDangerText },
  }[tone];

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.badgeText, { color: palette.text }]}>
        {label.replace(/_/g, ' ').toUpperCase()}
      </Text>
    </View>
  );
}

export function resolveStatusTone(
  status: string
): 'neutral' | 'dark' | 'success' | 'warning' | 'danger' {
  const s = status.toLowerCase();
  if (
    ['fully_paid', 'delivered', 'completed', 'confirmed', 'approved', 'active', 'free'].includes(
      s
    )
  ) {
    return 'success';
  }
  if (
    [
      'deposit_paid',
      'awaiting_payment',
      'ready_for_review',
      'requested',
      'accepted',
      'held',
      'pending',
      'in_editing',
      'in_queue',
      'out',
      'revision',
    ].includes(s)
  ) {
    return 'warning';
  }
  if (
    ['declined', 'expired', 'cancelled', 'suspended', 'rejected', 'unpaid'].includes(s)
  ) {
    return 'danger';
  }
  return 'neutral';
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  rightAction,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {rightAction ? <View style={{ marginLeft: 12 }}>{rightAction}</View> : null}
    </View>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  return (
    <Pressable onPress={onDismiss} style={styles.errorBanner}>
      <Text style={styles.errorBannerText}>{message}</Text>
    </Pressable>
  );
}

export function SuccessBanner({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  return (
    <Pressable onPress={onDismiss} style={styles.successBanner}>
      <Text style={styles.successBannerText}>{message}</Text>
    </Pressable>
  );
}

export function EmptyStudioState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDesc}>{description}</Text>
      {actionLabel && onAction ? (
        <StudioButton
          label={actionLabel}
          onPress={onAction}
          small
          style={{ marginTop: 14 }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 16,
    padding: 16,
  },
  btnBase: {
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  btnRegular: {
    paddingVertical: 13,
    paddingHorizontal: 18,
  },
  btnSmall: {
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 10,
  },
  btnPrimary: {
    backgroundColor: OBSIDIAN.gold,
  },
  btnSecondary: {
    backgroundColor: OBSIDIAN.surfaceElevated,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
  },
  btnOutline: {
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
  },
  btnDanger: {
    backgroundColor: OBSIDIAN.badgeDangerBg,
    borderWidth: 1,
    borderColor: '#4A2B27',
  },
  btnDisabled: {
    opacity: 0.48,
  },
  btnText: {
    color: OBSIDIAN.bg,
    fontWeight: '700',
    fontSize: 13.5,
    letterSpacing: 0.2,
  },
  inputWrap: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: OBSIDIAN.textPrimary,
    marginBottom: 6,
  },
  input: {
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14.5,
    color: OBSIDIAN.textPrimary,
  },
  inputHint: {
    fontSize: 11.5,
    color: OBSIDIAN.textSecondary,
    marginTop: 4,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: OBSIDIAN.gold,
    marginBottom: 5,
  },
  sectionTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '400',
    color: OBSIDIAN.textPrimary,
  },
  sectionSubtitle: {
    fontSize: 13.5,
    color: OBSIDIAN.textSecondary,
    marginTop: 5,
    lineHeight: 20,
  },
  errorBanner: {
    backgroundColor: OBSIDIAN.badgeDangerBg,
    borderWidth: 1,
    borderColor: '#4A2B27',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errorBannerText: {
    color: OBSIDIAN.badgeDangerText,
    fontSize: 12.5,
    fontWeight: '600',
  },
  successBanner: {
    backgroundColor: OBSIDIAN.badgeSuccessBg,
    borderWidth: 1,
    borderColor: '#304230',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  successBannerText: {
    color: OBSIDIAN.badgeSuccessText,
    fontSize: 12.5,
    fontWeight: '600',
  },
  emptyBox: {
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    backgroundColor: OBSIDIAN.surface,
    borderRadius: 16,
    padding: 22,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: OBSIDIAN.textPrimary,
  },
  emptyDesc: {
    fontSize: 13,
    color: OBSIDIAN.textSecondary,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 19,
  },
});
