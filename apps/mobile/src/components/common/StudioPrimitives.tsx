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
import { ICX_COLORS } from '@icx/ui-core';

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
        elevated && { backgroundColor: ICX_COLORS.workspaceDark },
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
          color={variant === 'primary' || variant === 'danger' ? '#FFFFFF' : '#09090B'}
        />
      ) : (
        <Text
          style={[
            styles.btnText,
            small && { fontSize: 12 },
            (variant === 'secondary' || variant === 'outline') && {
              color: ICX_COLORS.warmSand,
            },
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
        placeholderTextColor="#A1A1AA"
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
    neutral: { bg: '#F4F4F5', border: '#E4E4E7', text: '#27272A' },
    dark: { bg: '#09090B', border: '#09090B', text: '#FFFFFF' },
    success: { bg: '#ECFDF5', border: '#A7F3D0', text: '#047857' },
    warning: { bg: '#FFFBEB', border: '#FDE68A', text: '#B45309' },
    danger: { bg: '#FEF2F2', border: '#FECACA', text: '#B91C1C' },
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
    backgroundColor: ICX_COLORS.deepSlate,
    borderWidth: 1,
    borderColor: ICX_COLORS.slateBorder,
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
    backgroundColor: ICX_COLORS.warmSand,
  },
  btnSecondary: {
    backgroundColor: ICX_COLORS.slateElevated,
  },
  btnOutline: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4D4D8',
  },
  btnDanger: {
    backgroundColor: ICX_COLORS.status.error,
  },
  btnDisabled: {
    opacity: 0.48,
  },
  btnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13.5,
    letterSpacing: 0.2,
  },
  inputWrap: {
    marginBottom: 12,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: ICX_COLORS.warmSand,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: ICX_COLORS.warmSand,
  },
  inputHint: {
    fontSize: 11,
    color: ICX_COLORS.sandMuted,
    marginTop: 4,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: ICX_COLORS.sandMuted,
    marginBottom: 3,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 12.5,
    color: ICX_COLORS.sandMuted,
    marginTop: 3,
    lineHeight: 18,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errorBannerText: {
    color: '#991B1B',
    fontSize: 12.5,
    fontWeight: '600',
  },
  successBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  successBannerText: {
    color: '#065F46',
    fontSize: 12.5,
    fontWeight: '600',
  },
  emptyBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#D4D4D8',
    backgroundColor: '#FAFAFA',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: ICX_COLORS.warmSand,
  },
  emptyDesc: {
    fontSize: 12.5,
    color: ICX_COLORS.sandMuted,
    textAlign: 'center',
    marginTop: 5,
    lineHeight: 18,
  },
});
