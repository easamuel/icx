import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { normalizeNigerianPhone } from '@icx/shared-types';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import { mobileApiFetch } from '../../lib/apiClient';
import { useAuth } from '../../state/AuthContext';
import { OBSIDIAN, SERIF_FONT } from '../../theme/obsidianTheme';

interface AccountSecurityScreenProps {
  initialVerifyToken?: string | null;
  onClearInitialVerifyToken?: () => void;
  autoRedirectOnConfirm?: boolean;
  onContinueToWorkspace?: () => void;
  onOpenOrders?: () => void;
  onOpenPhotographers?: () => void;
  onOpenRentals?: () => void;
}

type AccountView = 'menu' | 'profile' | 'security';

export function AccountSecurityScreen({
  initialVerifyToken,
  onClearInitialVerifyToken,
  onContinueToWorkspace,
  onOpenOrders,
  onOpenPhotographers,
  onOpenRentals,
}: AccountSecurityScreenProps = {}) {
  const { user, signOut, refreshProfile, syncUserProfile } = useAuth();
  const [view, setView] = useState<AccountView>('menu');

  // Profile fields
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');

  // Password change fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user?.full_name || '');
    setPhone(user?.phone || '');
  }, [user?.full_name, user?.phone]);

  // Handle email verification deep link automatically if present
  useEffect(() => {
    if (!initialVerifyToken || !initialVerifyToken.trim()) return;
    const token = initialVerifyToken.trim();
    onClearInitialVerifyToken?.();
    void (async () => {
      try {
        await mobileApiFetch('/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });
        await refreshProfile();
        setSuccessMsg('Your email has been verified.');
        onContinueToWorkspace?.();
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to verify email link.'
        );
      }
    })();
  }, [initialVerifyToken, onClearInitialVerifyToken, refreshProfile, onContinueToWorkspace]);

  async function handleSaveProfile() {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const cleanPhone = normalizeNigerianPhone(phone).replace(/\D/g, '').slice(0, 11);
      const res = await mobileApiFetch<{ user: typeof user }>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: cleanPhone || undefined,
        }),
      });
      if (res.user) {
        await syncUserProfile(res.user);
      } else {
        await refreshProfile();
      }
      setSuccessMsg('Profile updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword() {
    if (!currentPassword || newPassword.length < 8) {
      setErrorMsg('Enter your current password and a new password (at least 8 characters).');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      await mobileApiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setSuccessMsg('Password updated successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setBusy(false);
    }
  }

  const initials = (user?.full_name || 'IC')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  // SUBVIEW: MANAGE PROFILE
  if (view === 'profile') {
    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => {
              setErrorMsg(null);
              setSuccessMsg(null);
              setView('menu');
            }}
            style={styles.backCircle}
          >
            <Text style={styles.backChevron}>‹</Text>
          </Pressable>
          <IcxLogoMobile variant="light" size="sm" />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.eyebrow}>YOUR ACCOUNT</Text>
          <Text style={styles.serifHeading}>Manage profile</Text>
          <Text style={styles.subtitle}>Name, photo and contact details.</Text>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}
          {successMsg ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{successMsg}</Text>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Full name</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder="Your full name"
              placeholderTextColor={OBSIDIAN.textMuted}
              style={styles.input}
              selectionColor={OBSIDIAN.gold}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Phone number</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              placeholder="0803 000 0000"
              placeholderTextColor={OBSIDIAN.textMuted}
              keyboardType="phone-pad"
              maxLength={11}
              style={styles.input}
              selectionColor={OBSIDIAN.gold}
            />
          </View>

          <Pressable
            disabled={busy}
            onPress={() => void handleSaveProfile()}
            style={({ pressed }) => [
              styles.goldButton,
              (pressed || busy) && styles.pressed,
            ]}
          >
            <Text style={styles.goldButtonText}>
              {busy ? 'Saving...' : 'Save changes  →'}
            </Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  // SUBVIEW: ACCOUNT SECURITY
  if (view === 'security') {
    return (
      <View style={styles.root}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => {
              setErrorMsg(null);
              setSuccessMsg(null);
              setView('menu');
            }}
            style={styles.backCircle}
          >
            <Text style={styles.backChevron}>‹</Text>
          </Pressable>
          <IcxLogoMobile variant="light" size="sm" />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.eyebrow}>ACCOUNT SECURITY</Text>
          <Text style={styles.serifHeading}>Security</Text>
          <Text style={styles.subtitle}>Password and sign-in methods.</Text>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}
          {successMsg ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>{successMsg}</Text>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Current password</Text>
            <TextInput
              value={currentPassword}
              onChangeText={setCurrentPassword}
              placeholder="Enter current password"
              placeholderTextColor={OBSIDIAN.textMuted}
              secureTextEntry={!showPasswords}
              style={styles.input}
              selectionColor={OBSIDIAN.gold}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>New password</Text>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="At least 8 characters"
              placeholderTextColor={OBSIDIAN.textMuted}
              secureTextEntry={!showPasswords}
              style={styles.input}
              selectionColor={OBSIDIAN.gold}
            />
          </View>

          <Pressable
            onPress={() => setShowPasswords((v) => !v)}
            style={styles.toggleRow}
          >
            <Text style={styles.toggleText}>
              {showPasswords ? 'Hide passwords' : 'Show passwords'}
            </Text>
          </Pressable>

          <Pressable
            disabled={busy}
            onPress={() => void handleChangePassword()}
            style={({ pressed }) => [
              styles.goldButton,
              (pressed || busy) && styles.pressed,
            ]}
          >
            <Text style={styles.goldButtonText}>
              {busy ? 'Updating...' : 'Update password  →'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => void signOut()}
            style={({ pressed }) => [
              styles.signOutButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  // MAIN ACCOUNT DASHBOARD SCREEN (Matches Figma node-id=2-314 strictly)
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.eyebrow}>YOUR ACCOUNT</Text>
      <Text style={styles.serifHeading}>{user?.full_name || 'Studio Member'}</Text>
      <Text style={styles.subtitle}>{user?.email || ''}</Text>

      <View style={styles.cardsStack}>
        <Pressable
          onPress={() => setView('profile')}
          style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]}
        >
          <View style={styles.avatarBox}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.menuMeta}>
            <Text style={styles.menuTitle}>Manage profile</Text>
            <Text style={styles.menuSub}>Name, photo and contact details</Text>
          </View>
          <Text style={styles.chevronGold}>›</Text>
        </Pressable>

        <Pressable
          onPress={() => setView('security')}
          style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]}
        >
          <View style={styles.menuMeta}>
            <Text style={styles.menuTitle}>Account security</Text>
            <Text style={styles.menuSub}>Password and sign-in methods</Text>
          </View>
          <Text style={styles.chevronGold}>›</Text>
        </Pressable>

        <Pressable
          onPress={() => onOpenOrders?.()}
          style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]}
        >
          <View style={styles.menuMeta}>
            <Text style={styles.menuTitle}>Transactions &amp; receipts</Text>
            <Text style={styles.menuSub}>Payment history</Text>
          </View>
          <Text style={styles.chevronGold}>›</Text>
        </Pressable>

        <Pressable
          onPress={() => onOpenPhotographers?.()}
          style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]}
        >
          <View style={styles.menuMeta}>
            <Text style={styles.menuTitle}>Saved photographers</Text>
            <Text style={styles.menuSub}>Your creative shortlist</Text>
          </View>
          <Text style={styles.chevronGold}>›</Text>
        </Pressable>

        <Pressable
          onPress={() => onOpenRentals?.()}
          style={({ pressed }) => [styles.menuCard, pressed && styles.pressed]}
        >
          <View style={styles.menuMeta}>
            <Text style={styles.menuTitle}>Favourite equipment</Text>
            <Text style={styles.menuSub}>Your saved gear</Text>
          </View>
          <Text style={styles.chevronGold}>›</Text>
        </Pressable>
      </View>
    </ScrollView>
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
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
    lineHeight: 20,
    marginTop: 4,
  },
  cardsStack: {
    marginTop: 22,
    gap: 12,
  },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: OBSIDIAN.goldBgTint,
    borderWidth: 1,
    borderColor: OBSIDIAN.goldBorderTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: OBSIDIAN.gold,
    fontSize: 15,
    fontWeight: '700',
  },
  menuMeta: {
    flex: 1,
    gap: 3,
  },
  menuTitle: {
    color: OBSIDIAN.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  menuSub: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
  },
  chevronGold: {
    color: OBSIDIAN.gold,
    fontSize: 22,
    lineHeight: 22,
  },
  fieldGroup: {
    marginTop: 14,
    gap: 7,
  },
  fieldLabel: {
    color: OBSIDIAN.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    height: 50,
    borderRadius: 12,
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    paddingHorizontal: 14,
    color: OBSIDIAN.textPrimary,
    fontSize: 15,
  },
  toggleRow: {
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  toggleText: {
    color: OBSIDIAN.gold,
    fontSize: 13,
    fontWeight: '600',
  },
  goldButton: {
    marginTop: 20,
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
  signOutButton: {
    marginTop: 12,
    height: 48,
    borderRadius: 12,
    backgroundColor: OBSIDIAN.badgeDangerBg,
    borderWidth: 1,
    borderColor: '#4A2B27',
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: {
    color: OBSIDIAN.badgeDangerText,
    fontSize: 14,
    fontWeight: '600',
  },
  errorBox: {
    marginTop: 14,
    backgroundColor: OBSIDIAN.badgeDangerBg,
    borderWidth: 1,
    borderColor: '#4A2B27',
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    color: OBSIDIAN.badgeDangerText,
    fontSize: 13,
  },
  successBox: {
    marginTop: 14,
    backgroundColor: OBSIDIAN.badgeSuccessBg,
    borderWidth: 1,
    borderColor: '#304230',
    borderRadius: 12,
    padding: 12,
  },
  successText: {
    color: OBSIDIAN.badgeSuccessText,
    fontSize: 13,
  },
  pressed: {
    opacity: 0.84,
  },
});
