import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  isValidNigerianPhone,
  normalizeNigerianPhone,
  type PublicUserProfile,
} from '@icx/shared-types';
import { ICX_COLORS } from '@icx/ui-core';
import {
  ErrorBanner,
  SectionHeader,
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioInput,
  SuccessBanner,
} from '../../components/common/StudioPrimitives';
import { STUDIO_ENV } from '../../config/env';
import { mobileApiFetch } from '../../lib/apiClient';
import { useAuth } from '../../state/AuthContext';

interface AccountSecurityScreenProps {
  initialVerifyToken?: string | null;
  onClearInitialVerifyToken?: () => void;
  autoRedirectOnConfirm?: boolean;
  onContinueToWorkspace?: () => void;
}

function sanitizePhoneDigits(raw: string): string {
  return normalizeNigerianPhone(raw).replace(/\D/g, '').slice(0, 11);
}

/**
 * Synchronized 1:1 with apps/web/src/app/account/security/page.tsx (commit 3ea91b1):
 * - Real-time cross-device email confirmation + automatic ?verify=<token> verification
 * - Section 1: Profile Information (PATCH /auth/profile with 11-digit Nigerian phone validation)
 * - Section 2: Change Password (POST /auth/change-password)
 * - Legal & Support Desk links (Privacy Policy, Terms of Service, Support & Account Deletion Request)
 */
export function AccountSecurityScreen({
  initialVerifyToken,
  onClearInitialVerifyToken,
  autoRedirectOnConfirm = false,
  onContinueToWorkspace,
}: AccountSecurityScreenProps = {}) {
  const {
    user,
    refreshProfile,
    syncUserProfile,
    signOut,
  } = useAuth();

  const [verifyingLink, setVerifyingLink] = useState(false);
  const [verifiedSuccess, setVerifiedSuccess] = useState(
    Boolean(user?.email_verified_at)
  );
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Profile Editor State (PATCH /auth/profile)
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password Change State (POST /auth/change-password)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.full_name || '');
      setPhone((prev) => prev || user.phone || '');
      if (user.email_verified_at) {
        setVerifiedSuccess(true);
      }
    }
  }, [user]);

  const checkLiveVerification = useCallback(async (): Promise<boolean> => {
    try {
      const liveProfile = await refreshProfile();
      if (liveProfile?.email_verified_at) {
        setVerifiedSuccess(true);
        return true;
      }
    } catch {
      // Fallback to public verification-status check
    }

    if (!user?.email && !user?.id) return false;

    try {
      const qs = new URLSearchParams();
      if (user?.email) qs.set('email', user.email);
      if (user?.id) qs.set('userId', user.id);

      const statusRes = await mobileApiFetch<{
        verified: boolean;
        email_verified_at: string | null;
        user?: Partial<PublicUserProfile>;
      }>(`/auth/verification-status?${qs.toString()}`, {
        method: 'GET',
        skipAuth: true,
      });

      if (statusRes.verified) {
        await syncUserProfile({
          email_verified_at: (statusRes.email_verified_at ||
            new Date().toISOString()) as unknown as Date,
        });
        setVerifiedSuccess(true);
        return true;
      }
    } catch {
      // Ignore transient network errors while polling
    }

    return false;
  }, [refreshProfile, syncUserProfile, user?.email, user?.id]);

  // 1. Handle incoming ?verify=<token> deep link automatically
  useEffect(() => {
    if (!initialVerifyToken || !initialVerifyToken.trim()) return;

    const token = initialVerifyToken.trim();
    onClearInitialVerifyToken?.();
    setVerifyingLink(true);
    setErrorMsg(null);
    setNotice(null);

    mobileApiFetch<{
      status: string;
      user?: Partial<PublicUserProfile> | null;
    }>('/auth/verify-email', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        if (res.user) {
          await syncUserProfile(res.user);
        } else {
          await refreshProfile();
        }
        setVerifiedSuccess(true);
        setNotice('Your email address has been confirmed and verified.');
      })
      .catch(async (err) => {
        const alreadyOk = await checkLiveVerification();
        if (!alreadyOk) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'This confirmation link has expired. Tap below to send a new email.'
          );
        }
      })
      .finally(() => {
        setVerifyingLink(false);
      });
  }, [
    initialVerifyToken,
    onClearInitialVerifyToken,
    syncUserProfile,
    refreshProfile,
    checkLiveVerification,
  ]);

  // 2. Real-time cross-device verification polling (every 2s + AppState focus)
  useEffect(() => {
    if (verifiedSuccess || Boolean(user?.email_verified_at)) return;

    let stopped = false;

    const tick = async () => {
      if (stopped) return;
      const confirmed = await checkLiveVerification();
      if (confirmed) {
        stopped = true;
      }
    };

    void tick();
    const intervalId = setInterval(() => {
      void tick();
    }, 2000);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void tick();
      }
    });

    return () => {
      stopped = true;
      clearInterval(intervalId);
      appStateSub.remove();
    };
  }, [verifiedSuccess, user?.email_verified_at, checkLiveVerification]);

  // 3. Auto-redirect to workspace 2.5s after email confirmation
  useEffect(() => {
    if (!verifiedSuccess || !autoRedirectOnConfirm || !onContinueToWorkspace) {
      return;
    }
    const timer = setTimeout(() => {
      onContinueToWorkspace();
    }, 2500);
    return () => clearTimeout(timer);
  }, [verifiedSuccess, autoRedirectOnConfirm, onContinueToWorkspace]);

  async function handleResendEmail() {
    setErrorMsg(null);
    setNotice(null);
    setResending(true);
    try {
      const res = await mobileApiFetch<{ status: string; message?: string }>(
        '/auth/resend-verification',
        { method: 'POST' }
      );
      if (res.status === 'already_verified') {
        await checkLiveVerification();
      } else {
        setNotice(
          res.message || `Confirmation email sent to ${user?.email || 'your inbox'}.`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to send confirmation email.'
      );
    } finally {
      setResending(false);
    }
  }

  async function handleSaveProfile() {
    setErrorMsg(null);
    setNotice(null);

    if (phone.trim() && !isValidNigerianPhone(phone.trim())) {
      setErrorMsg(
        'Enter a valid 11-digit Nigerian phone number (e.g., 0803XXXXXXX, 0812XXXXXXX).'
      );
      return;
    }

    setSavingProfile(true);
    try {
      const res = await mobileApiFetch<{ user: PublicUserProfile }>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: fullName.trim(),
          phone: phone.trim(),
        }),
      });
      await syncUserProfile(res.user);
      setNotice('Account profile updated successfully.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to update profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword() {
    setErrorMsg(null);
    setNotice(null);

    if (newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New passwords do not match. Please verify and retype.');
      return;
    }

    setChangingPassword(true);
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
      setConfirmPassword('');
      setNotice('Your password has been changed successfully.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to change password.'
      );
    } finally {
      setChangingPassword(false);
    }
  }

  const isConfirmed = verifiedSuccess || Boolean(user?.email_verified_at);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <SectionHeader
        eyebrow="ACCOUNT SETTINGS"
        title="Account Profile & Settings"
        subtitle="Manage your personal information, email verification, and password."
      />

      <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      <SuccessBanner message={notice} onDismiss={() => setNotice(null)} />

      {/* Email Verification Banner / Card when unverified or just confirmed */}
      {(!isConfirmed || verifyingLink || autoRedirectOnConfirm) ? (
        <StudioCard style={styles.confirmCard}>
          {verifyingLink ? (
            <View style={styles.centerBlock}>
              <ActivityIndicator size="large" color="#09090B" />
              <Text style={styles.heroTitle}>Confirming your email...</Text>
              <Text style={styles.heroBody}>
                Please wait a moment while we verify your account.
              </Text>
            </View>
          ) : isConfirmed ? (
            <View style={styles.centerBlock}>
              <View style={styles.successCircle}>
                <Text style={styles.successCheck}>✓</Text>
              </View>
              <Text style={styles.heroTitle}>Email confirmed</Text>
              <Text style={styles.heroBody}>
                {user?.email
                  ? `Your email address ${user.email} is confirmed and your account is ready.`
                  : 'Your email address has been confirmed and your account is ready.'}
              </Text>
              {onContinueToWorkspace ? (
                <View style={{ width: '100%', marginTop: 8 }}>
                  <StudioButton
                    label="Continue to Workspace →"
                    onPress={onContinueToWorkspace}
                  />
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.centerBlock}>
              <View style={styles.mailCircle}>
                <Text style={styles.mailIcon}>✉</Text>
              </View>
              <Text style={styles.heroTitle}>Check your email</Text>
              <Text style={styles.heroBody}>
                We sent a confirmation link to{' '}
                <Text style={styles.boldEmail}>{user?.email}</Text>. Click the
                link in that email to confirm your account.
              </Text>

              <View style={styles.waitingBox}>
                <ActivityIndicator size="small" color="#71717A" />
                <Text style={styles.waitingText}>
                  Waiting for confirmation — this screen updates automatically as
                  soon as you click the link on any device.
                </Text>
              </View>

              <View style={{ width: '100%', gap: 10, marginTop: 4 }}>
                <StudioButton
                  label={resending ? 'Sending email...' : 'Resend confirmation email'}
                  loading={resending}
                  onPress={() => void handleResendEmail()}
                />
                {onContinueToWorkspace ? (
                  <StudioButton
                    label="Go to Workspace"
                    variant="outline"
                    onPress={onContinueToWorkspace}
                  />
                ) : null}
              </View>
            </View>
          )}
        </StudioCard>
      ) : null}

      {/* SECTION 1: Personal Profile (Mirrors Web /account/security) */}
      <StudioCard style={{ marginBottom: 16 }}>
        <View style={styles.sectionHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Profile Information</Text>
            <Text style={styles.sectionSub}>
              Your public identity and contact details.
            </Text>
          </View>
          <StudioBadge label={user?.role || 'customer'} tone="dark" />
        </View>

        <StudioInput
          label="Full Name"
          value={fullName}
          onChangeText={setFullName}
          placeholder="Your full name"
        />

        <StudioInput
          label="Phone Number"
          value={phone}
          onChangeText={(txt) => setPhone(sanitizePhoneDigits(txt))}
          keyboardType="number-pad"
          maxLength={11}
          placeholder="08031234567"
          hint={
            !user?.phone
              ? 'Add your 11-digit Nigerian phone number for bookings & gear rentals.'
              : undefined
          }
        />

        <View style={styles.readOnlyBox}>
          <View style={{ flex: 1 }}>
            <Text style={styles.readOnlyLabel}>ACCOUNT EMAIL ADDRESS</Text>
            <Text style={styles.readOnlyValue}>{user?.email}</Text>
          </View>
          {isConfirmed ? (
            <StudioBadge label="Verified" tone="success" />
          ) : (
            <Pressable onPress={() => void handleResendEmail()}>
              <StudioBadge label="Unverified (Resend)" tone="warning" />
            </Pressable>
          )}
        </View>

        <StudioButton
          label={savingProfile ? 'Saving...' : 'Save Profile Changes'}
          loading={savingProfile}
          onPress={() => void handleSaveProfile()}
        />
      </StudioCard>

      {/* SECTION 2: Change Password */}
      <StudioCard style={{ marginBottom: 16 }}>
        <Text style={styles.sectionTitle}>Change Password</Text>
        <Text style={[styles.sectionSub, { marginBottom: 12 }]}>
          Ensure your account uses a strong, confidential password.
        </Text>

        <StudioInput
          label="Current Password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          placeholder="••••••••••••"
        />
        <StudioInput
          label="New Password"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          placeholder="Min 8 characters"
        />
        <StudioInput
          label="Confirm New Password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          placeholder="Retype new password"
        />

        <StudioButton
          label={changingPassword ? 'Updating Password...' : 'Update Password'}
          variant="outline"
          loading={changingPassword}
          onPress={() => void handleChangePassword()}
        />
      </StudioCard>

      {/* SECTION 3: Support, Legal & Data Privacy */}
      <StudioCard style={{ marginBottom: 16 }}>
        <Text style={styles.sectionTitle}>Support, Legal &amp; Data Privacy</Text>
        <Text style={[styles.sectionSub, { marginBottom: 12 }]}>
          Review ICX Studios policies or contact our support desk to request permanent account deletion.
        </Text>

        <View style={styles.linksList}>
          <Pressable
            onPress={() => void Linking.openURL(`${STUDIO_ENV.webBaseUrl}/support`)}
            style={styles.linkRow}
          >
            <Text style={styles.linkRowText}>Support &amp; Help Desk (icxora.com/support)</Text>
            <Text style={styles.linkRowArrow}>→</Text>
          </Pressable>
          <Pressable
            onPress={() => void Linking.openURL(`${STUDIO_ENV.webBaseUrl}/privacy`)}
            style={styles.linkRow}
          >
            <Text style={styles.linkRowText}>Privacy Policy (icxora.com/privacy)</Text>
            <Text style={styles.linkRowArrow}>→</Text>
          </Pressable>
          <Pressable
            onPress={() => void Linking.openURL(`${STUDIO_ENV.webBaseUrl}/terms`)}
            style={styles.linkRow}
          >
            <Text style={styles.linkRowText}>Terms of Service (icxora.com/terms)</Text>
            <Text style={styles.linkRowArrow}>→</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              void Linking.openURL(
                `mailto:support@icxora.com?subject=${encodeURIComponent(
                  'Account Deletion Request'
                )}&body=${encodeURIComponent(
                  `Please permanently delete my ICX Studios account (${user?.email || ''}).`
                )}`
              )
            }
            style={styles.linkRow}
          >
            <Text style={[styles.linkRowText, { color: '#DC2626' }]}>
              Request Permanent Account Deletion
            </Text>
            <Text style={[styles.linkRowArrow, { color: '#DC2626' }]}>→</Text>
          </Pressable>
        </View>
      </StudioCard>

      <StudioButton
        label="Sign Out"
        variant="danger"
        onPress={() => void signOut()}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 18,
    paddingBottom: 110,
  },
  confirmCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
  },
  centerBlock: {
    alignItems: 'center',
    gap: 10,
  },
  successCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successCheck: {
    fontSize: 26,
    fontWeight: '900',
    color: '#047857',
  },
  mailCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#F4F4F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mailIcon: {
    fontSize: 24,
    color: '#09090B',
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#09090B',
    textAlign: 'center',
  },
  heroBody: {
    fontSize: 13,
    color: '#52525B',
    textAlign: 'center',
    lineHeight: 19,
  },
  boldEmail: {
    fontWeight: '800',
    color: '#09090B',
  },
  waitingBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 14,
    padding: 12,
    marginVertical: 4,
  },
  waitingText: {
    flex: 1,
    fontSize: 11.5,
    color: '#52525B',
    lineHeight: 17,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#09090B',
  },
  sectionSub: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 2,
  },
  readOnlyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F4F4F5',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    gap: 8,
  },
  readOnlyLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#71717A',
    letterSpacing: 0.7,
  },
  readOnlyValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#18181B',
    marginTop: 2,
  },
  linksList: {
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  linkRowText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#18181B',
  },
  linkRowArrow: {
    fontSize: 14,
    fontWeight: '800',
    color: '#71717A',
  },
});
