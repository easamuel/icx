import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ExpoLinking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  isValidNigerianPhone,
  LoginSchema,
  normalizeNigerianPhone,
  RegisterSchema,
} from '@icx/shared-types';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import { getApiBaseUrl, STUDIO_ENV } from '../../config/env';
import { mobileApiFetch, MobileApiError } from '../../lib/apiClient';
import { parseStudioDeepLink } from '../../lib/deepLinks';
import { useAuth } from '../../state/AuthContext';
import { OBSIDIAN, SERIF_FONT } from '../../theme/obsidianTheme';

WebBrowser.maybeCompleteAuthSession();

type AuthMode = 'login' | 'register' | 'google' | 'verify' | 'reset';

function sanitizePhoneDigits(raw: string): string {
  const digits = normalizeNigerianPhone(raw).replace(/\D/g, '');
  return digits.slice(0, 11);
}

function resolveNetworkErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof MobileApiError) {
    return err.message;
  }
  if (err instanceof Error && err.message && err.message !== 'Failed to fetch') {
    return err.message;
  }
  return fallback;
}

function EyeIcon({ visible }: { visible: boolean }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      {visible ? (
        <>
          <Path
            d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"
            stroke={OBSIDIAN.gold}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle
            cx={12}
            cy={12}
            r={3}
            stroke={OBSIDIAN.gold}
            strokeWidth={1.8}
          />
        </>
      ) : (
        <>
          <Path
            d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-6.5 0-10-7-10-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"
            stroke={OBSIDIAN.textSecondary}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M3 3l18 18"
            stroke={OBSIDIAN.textSecondary}
            strokeWidth={1.8}
            strokeLinecap="round"
          />
        </>
      )}
    </Svg>
  );
}

function MailEnvelopeIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Rect
        x={3}
        y={5}
        width={18}
        height={14}
        rx={2.5}
        stroke={OBSIDIAN.gold}
        strokeWidth={1.8}
      />
      <Path
        d="M3.5 7l8.5 6 8.5-6"
        stroke={OBSIDIAN.gold}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

interface AuthScreenProps {
  initialMode?: 'login' | 'register' | 'verify' | 'reset';
  onNavigateHome?: () => void;
  onNavigateBack?: () => void;
  initialResetToken?: string | null;
  onClearInitialResetToken?: () => void;
  initialVerifyEmail?: string;
  initialVerifyToken?: string | null;
  onClearInitialVerifyToken?: () => void;
  onVerified?: () => void;
}

export function AuthScreen({
  initialMode = 'register',
  onNavigateHome,
  onNavigateBack,
  initialResetToken,
  onClearInitialResetToken,
  initialVerifyEmail,
  initialVerifyToken,
  onClearInitialVerifyToken,
  onVerified,
}: AuthScreenProps = {}) {
  const { signIn, signInWithGoogleCode, registerAccount, refreshProfile } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);

  // Credentials
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(initialVerifyEmail || '');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);

  // Email link verification state
  const [resendSeconds, setResendSeconds] = useState(28);

  // Reset password
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetRequested, setResetRequested] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setErrorMessage(null);
    setSuccessMessage(null);
  }, [initialMode]);

  useEffect(() => {
    if (initialVerifyEmail) {
      setEmail(initialVerifyEmail);
    }
  }, [initialVerifyEmail]);

  useEffect(() => {
    if (initialResetToken && initialResetToken.trim()) {
      setMode('reset');
      setResetToken(initialResetToken.trim());
      setResetRequested(true);
      setSuccessMessage('Enter a new password for your account.');
      onClearInitialResetToken?.();
    }
  }, [initialResetToken, onClearInitialResetToken]);

  // Automatically verify if user tapped the email verification link and returned via deep link
  useEffect(() => {
    if (!initialVerifyToken || !initialVerifyToken.trim()) return;
    const token = initialVerifyToken.trim();
    onClearInitialVerifyToken?.();
    let active = true;
    (async () => {
      setBusy(true);
      setErrorMessage(null);
      try {
        await mobileApiFetch('/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({ token }),
        });
        await refreshProfile();
        if (active) {
          setSuccessMessage('Your email has been verified.');
          onVerified?.();
        }
      } catch (err) {
        if (active) {
          setErrorMessage(
            resolveNetworkErrorMessage(err, 'Verification link is invalid or expired.')
          );
        }
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialVerifyToken, onClearInitialVerifyToken, refreshProfile, onVerified]);

  useEffect(() => {
    if (mode !== 'verify' || resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, resendSeconds]);

  function handleBack() {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (mode === 'google' || mode === 'reset') {
      setMode('register');
      return;
    }
    if (mode === 'verify') {
      if (onNavigateBack) {
        onNavigateBack();
      } else {
        setMode('login');
      }
      return;
    }
    if (onNavigateBack) {
      onNavigateBack();
    } else if (onNavigateHome) {
      onNavigateHome();
    }
  }

  async function handleLogin() {
    setErrorMessage(null);
    setSuccessMessage(null);
    const parsed = LoginSchema.safeParse({
      email: email.trim(),
      password,
      totp_code: needsTotp ? totpCode.trim() : undefined,
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message || 'Enter a valid email and password.');
      return;
    }

    setBusy(true);
    try {
      const outcome = await signIn(
        parsed.data.email,
        parsed.data.password,
        parsed.data.totp_code
      );
      if (outcome.requiresTwoFactor) {
        setNeedsTotp(true);
        setSuccessMessage(
          outcome.message || 'Enter your 6-digit authenticator code to complete sign in.'
        );
      }
    } catch (err) {
      setErrorMessage(resolveNetworkErrorMessage(err, 'Unable to sign in.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister() {
    setErrorMessage(null);
    setSuccessMessage(null);
    const cleanPhone = sanitizePhoneDigits(phone);
    if (!isValidNigerianPhone(cleanPhone)) {
      setErrorMessage('Enter a valid 11-digit Nigerian phone number (e.g., 0803XXXXXXX).');
      return;
    }

    const parsed = RegisterSchema.safeParse({
      email: email.trim(),
      password,
      full_name: fullName.trim(),
      phone: cleanPhone,
      role: 'customer',
    });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message || 'Please check your account details.');
      return;
    }

    setBusy(true);
    try {
      await registerAccount({
        email: parsed.data.email,
        password: parsed.data.password,
        full_name: parsed.data.full_name,
        phone: parsed.data.phone,
        role: 'customer',
      });
      setResendSeconds(28);
      setMode('verify');
    } catch (err) {
      setErrorMessage(resolveNetworkErrorMessage(err, 'Unable to create account.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleStartGoogleOAuth() {
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusy(true);
    try {
      const mobileRedirect = ExpoLinking.createURL('auth/google-callback');
      const authUrl = `${getApiBaseUrl()}/auth/google?intent=login&mobile_redirect=${encodeURIComponent(
        mobileRedirect
      )}`;

      if (Platform.OS === 'web') {
        await Linking.openURL(`${STUDIO_ENV.webBaseUrl}/auth/login`);
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(authUrl, mobileRedirect);
      if (result.type === 'success' && result.url) {
        const errMatch = result.url.match(/[?&]error=([^&#]+)/i);
        if (errMatch?.[1]) {
          const code = decodeURIComponent(errMatch[1]);
          const errMap: Record<string, string> = {
            admin_oauth_forbidden: 'Admin accounts must sign in with email and password.',
            account_suspended: 'This account is suspended. Contact studio support.',
            google_cancelled: 'Google sign-in was cancelled.',
          };
          setErrorMessage(
            errMap[code] || `Google sign-in could not complete (${code}). Please try again.`
          );
          return;
        }
        const parsed = parseStudioDeepLink(result.url);
        if (parsed && parsed.kind === 'google_oauth') {
          await signInWithGoogleCode(parsed.code);
          return;
        }
        setErrorMessage('Google sign-in returned without an authorization code. Please try again.');
      } else if (result.type === 'cancel' || result.type === 'dismiss') {
        // Check if OS Linking already completed sign-in in the background
        await refreshProfile();
      }
    } catch (err) {
      setErrorMessage(resolveNetworkErrorMessage(err, 'Google sign-in failed. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckEmailVerified() {
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const updated = await refreshProfile();
      if (updated?.email_verified_at) {
        setSuccessMessage('Email verified! Opening your workspace...');
        onVerified?.();
      } else {
        setErrorMessage(
          'Your email is not verified yet. Open your inbox, tap the verification link from ICXORA, then tap this button again.'
        );
      }
    } catch (err) {
      setErrorMessage(resolveNetworkErrorMessage(err, 'Unable to check verification status.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleResendVerificationLink() {
    if (resendSeconds > 0 || busy) return;
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await mobileApiFetch('/auth/verify-email/resend', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() || undefined }),
      });
      setResendSeconds(30);
      setSuccessMessage('A fresh verification link has been sent to your email.');
    } catch (err) {
      setErrorMessage(resolveNetworkErrorMessage(err, 'Unable to resend verification link.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestReset() {
    if (!email.trim()) {
      setErrorMessage('Enter your email address first.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      await mobileApiFetch('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      setResetRequested(true);
      setSuccessMessage('Password reset instructions sent to your email.');
    } catch (err) {
      setErrorMessage(resolveNetworkErrorMessage(err, 'Unable to request password reset.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReset() {
    if (!resetToken.trim() || newPassword.length < 8) {
      setErrorMessage('Enter your reset code and a new password (at least 8 characters).');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    try {
      await mobileApiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: resetToken.trim(),
          new_password: newPassword,
        }),
      });
      setSuccessMessage('Password updated. You can now sign in.');
      setMode('login');
      setPassword('');
    } catch (err) {
      setErrorMessage(resolveNetworkErrorMessage(err, 'Unable to reset password.'));
    } finally {
      setBusy(false);
    }
  }

  const formattedCountdown = `00:${String(resendSeconds).padStart(2, '0')}`;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Top Bar: Circular Back Button + ICXORA Logo */}
      <View style={styles.topBar}>
        <Pressable
          accessibilityLabel="Back"
          onPress={handleBack}
          style={({ pressed }) => [
            styles.backCircle,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.backChevron}>‹</Text>
        </Pressable>

        <IcxLogoMobile variant="light" size="sm" />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        {successMessage ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{successMessage}</Text>
          </View>
        ) : null}

        {/* SCREEN: CONTINUE WITH GOOGLE (node-id=2-33) */}
        {mode === 'google' ? (
          <View style={styles.section}>
            <Text style={styles.eyebrow}>ACCOUNT CONNECTION</Text>
            <Text style={styles.serifHeading}>{'Continue with\nGoogle'}</Text>
            <Text style={styles.subtitle}>
              Choose the account you want to use with ICXORA.
            </Text>

            <Pressable
              disabled={busy}
              onPress={() => void handleStartGoogleOAuth()}
              style={({ pressed }) => [
                styles.googleAccountCard,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.googleAvatar}>
                <Text style={styles.googleAvatarG}>G</Text>
              </View>
              <View style={styles.googleAccountMeta}>
                <Text style={styles.googleAccountTitle}>
                  {busy ? 'Opening Google...' : 'Continue with Google Account'}
                </Text>
                <Text style={styles.googleAccountSub}>
                  Sign in securely via Google OAuth
                </Text>
              </View>
              <Text style={styles.chevronGold}>›</Text>
            </Pressable>

            <Text style={styles.legalNote}>
              Google shares your name and email address, not your password.
            </Text>
          </View>
        ) : null}

        {/* SCREEN: VERIFY YOUR EMAIL VIA LINK */}
        {mode === 'verify' ? (
          <View style={styles.section}>
            <Text style={styles.eyebrow}>ACCOUNT SECURITY</Text>
            <Text style={styles.serifHeading}>Verify your email</Text>
            <Text style={styles.subtitle}>
              We sent a verification link to{' '}
              {email.trim() || 'your email address'}. Open your inbox and tap the link to activate your account.
            </Text>

            <View style={styles.verifyLinkCard}>
              <View style={styles.verifyIconWrap}>
                <MailEnvelopeIcon />
              </View>
              <View style={styles.verifyCardMeta}>
                <Text style={styles.verifyCardTitle}>Verification link sent</Text>
                <Text style={styles.verifyCardEmail} numberOfLines={1}>
                  {email.trim() || 'Check your registered email'}
                </Text>
                <Text style={styles.verifyCardHint}>
                  Tap the button inside the email from ICXORA, then return here and tap below.
                </Text>
              </View>
            </View>

            <Pressable
              disabled={resendSeconds > 0 || busy}
              onPress={() => void handleResendVerificationLink()}
              hitSlop={8}
            >
              <Text style={styles.resendText}>
                {resendSeconds > 0
                  ? `Didn't receive the link? Resend in ${formattedCountdown}.`
                  : "Didn't receive the link? Tap to resend."}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* SCREEN: CREATE AN ACCOUNT (node-id=2-23) */}
        {mode === 'register' ? (
          <View style={styles.section}>
            <Text style={styles.eyebrow}>YOUR STUDIO ACCOUNT</Text>
            <Text style={styles.serifHeading}>Create an account</Text>
            <Text style={styles.subtitle}>
              One account for retouching, bookings and gear.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Full name</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Amara Okafor"
                placeholderTextColor={OBSIDIAN.textMuted}
                autoCapitalize="words"
                style={styles.input}
                selectionColor={OBSIDIAN.gold}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Email address</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="amara@example.com"
                placeholderTextColor={OBSIDIAN.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                selectionColor={OBSIDIAN.gold}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Phone number</Text>
              <TextInput
                value={phone}
                onChangeText={(val) => setPhone(sanitizePhoneDigits(val))}
                placeholder="0803 000 0000"
                placeholderTextColor={OBSIDIAN.textMuted}
                keyboardType="phone-pad"
                maxLength={11}
                style={styles.input}
                selectionColor={OBSIDIAN.gold}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Password</Text>
              <View style={styles.passwordWrap}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="At least 8 characters"
                  placeholderTextColor={OBSIDIAN.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  style={styles.passwordInput}
                  selectionColor={OBSIDIAN.gold}
                />
                <Pressable
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeButton}
                  hitSlop={8}
                >
                  <EyeIcon visible={showPassword} />
                </Pressable>
              </View>
            </View>

            <Text style={styles.legalNote}>
              By continuing, you agree to the Terms of Service and Privacy Policy.
            </Text>

            <Pressable
              onPress={() => {
                setErrorMessage(null);
                setSuccessMessage(null);
                setMode('login');
              }}
              style={({ pressed }) => [
                styles.switchCard,
                pressed && styles.pressed,
              ]}
            >
              <View>
                <Text style={styles.switchTitle}>Already have an account?</Text>
                <Text style={styles.switchSub}>Sign in</Text>
              </View>
              <Text style={styles.chevronGold}>›</Text>
            </Pressable>
          </View>
        ) : null}

        {/* SCREEN: SIGN IN */}
        {mode === 'login' ? (
          <View style={styles.section}>
            <Text style={styles.eyebrow}>YOUR STUDIO ACCOUNT</Text>
            <Text style={styles.serifHeading}>Sign in</Text>
            <Text style={styles.subtitle}>
              One account for retouching, bookings and gear.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Email address</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="amara@example.com"
                placeholderTextColor={OBSIDIAN.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                selectionColor={OBSIDIAN.gold}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Password</Text>
              <View style={styles.passwordWrap}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  placeholderTextColor={OBSIDIAN.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  style={styles.passwordInput}
                  selectionColor={OBSIDIAN.gold}
                />
                <Pressable
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeButton}
                  hitSlop={8}
                >
                  <EyeIcon visible={showPassword} />
                </Pressable>
              </View>
            </View>

            {needsTotp ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Two-factor code</Text>
                <TextInput
                  value={totpCode}
                  onChangeText={setTotpCode}
                  placeholder="6-digit code"
                  placeholderTextColor={OBSIDIAN.textMuted}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={styles.input}
                  selectionColor={OBSIDIAN.gold}
                />
              </View>
            ) : null}

            <Pressable
              onPress={() => {
                setErrorMessage(null);
                setMode('reset');
              }}
              hitSlop={8}
            >
              <Text style={styles.forgotLink}>Forgot password?</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setErrorMessage(null);
                setSuccessMessage(null);
                setMode('register');
              }}
              style={({ pressed }) => [
                styles.switchCard,
                pressed && styles.pressed,
              ]}
            >
              <View>
                <Text style={styles.switchTitle}>New to ICXORA?</Text>
                <Text style={styles.switchSub}>Create an account</Text>
              </View>
              <Text style={styles.chevronGold}>›</Text>
            </Pressable>
          </View>
        ) : null}

        {/* SCREEN: RESET PASSWORD */}
        {mode === 'reset' ? (
          <View style={styles.section}>
            <Text style={styles.eyebrow}>ACCOUNT SECURITY</Text>
            <Text style={styles.serifHeading}>Reset password</Text>
            <Text style={styles.subtitle}>
              Enter your email address to receive a password reset link.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Email address</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="amara@example.com"
                placeholderTextColor={OBSIDIAN.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.input}
                selectionColor={OBSIDIAN.gold}
              />
            </View>

            {resetRequested ? (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Reset token</Text>
                  <TextInput
                    value={resetToken}
                    onChangeText={setResetToken}
                    placeholder="Paste reset token"
                    placeholderTextColor={OBSIDIAN.textMuted}
                    autoCapitalize="none"
                    style={styles.input}
                    selectionColor={OBSIDIAN.gold}
                  />
                </View>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>New password</Text>
                  <View style={styles.passwordWrap}>
                    <TextInput
                      value={newPassword}
                      onChangeText={setNewPassword}
                      placeholder="At least 8 characters"
                      placeholderTextColor={OBSIDIAN.textMuted}
                      secureTextEntry={!showNewPassword}
                      autoCapitalize="none"
                      style={styles.passwordInput}
                      selectionColor={OBSIDIAN.gold}
                    />
                    <Pressable
                      accessibilityLabel={showNewPassword ? 'Hide password' : 'Show password'}
                      onPress={() => setShowNewPassword((prev) => !prev)}
                      style={styles.eyeButton}
                      hitSlop={8}
                    >
                      <EyeIcon visible={showNewPassword} />
                    </Pressable>
                  </View>
                </View>
              </>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Action Dock */}
      {mode === 'register' || mode === 'login' ? (
        <View style={styles.bottomFooter}>
          <Pressable
            disabled={busy}
            onPress={() => void (mode === 'register' ? handleRegister() : handleLogin())}
            style={({ pressed }) => [
              styles.goldButton,
              (pressed || busy) && styles.pressed,
            ]}
          >
            <Text style={styles.goldButtonText}>
              {busy
                ? 'Please wait...'
                : mode === 'register'
                  ? 'Create account  →'
                  : 'Sign in  →'}
            </Text>
          </Pressable>

          <Pressable
            disabled={busy}
            onPress={() => {
              setErrorMessage(null);
              setMode('google');
            }}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.googleBadgeG}>G</Text>
            <Text style={styles.secondaryButtonText}>Continue with Google</Text>
          </Pressable>
        </View>
      ) : null}

      {mode === 'verify' ? (
        <View style={styles.bottomFooter}>
          <Pressable
            disabled={busy}
            onPress={() => void handleCheckEmailVerified()}
            style={({ pressed }) => [
              styles.goldButton,
              (pressed || busy) && styles.pressed,
            ]}
          >
            <Text style={styles.goldButtonText}>
              {busy ? 'Checking...' : "I've verified my email  →"}
            </Text>
          </Pressable>

          <Pressable
            disabled={resendSeconds > 0 || busy}
            onPress={() => void handleResendVerificationLink()}
            style={({ pressed }) => [
              styles.secondaryButton,
              (pressed || resendSeconds > 0 || busy) && styles.pressed,
            ]}
          >
            <Text style={styles.secondaryButtonText}>
              {resendSeconds > 0
                ? `Resend verification link (${formattedCountdown})`
                : 'Resend verification link'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {mode === 'reset' ? (
        <View style={styles.bottomFooter}>
          <Pressable
            disabled={busy}
            onPress={() =>
              void (resetRequested ? handleConfirmReset() : handleRequestReset())
            }
            style={({ pressed }) => [
              styles.goldButton,
              (pressed || busy) && styles.pressed,
            ]}
          >
            <Text style={styles.goldButtonText}>
              {busy
                ? 'Please wait...'
                : resetRequested
                  ? 'Update password  →'
                  : 'Send reset link  →'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </KeyboardAvoidingView>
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 28,
  },
  section: {
    gap: 14,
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
    lineHeight: 40,
    fontWeight: '400',
  },
  subtitle: {
    color: OBSIDIAN.textSecondary,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 4,
  },
  fieldGroup: {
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
  passwordWrap: {
    height: 50,
    borderRadius: 12,
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 6,
  },
  passwordInput: {
    flex: 1,
    height: '100%',
    color: OBSIDIAN.textPrimary,
    fontSize: 15,
  },
  eyeButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legalNote: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 2,
  },
  forgotLink: {
    color: OBSIDIAN.gold,
    fontSize: 13,
    fontWeight: '600',
  },
  switchCard: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  switchTitle: {
    color: OBSIDIAN.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  switchSub: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  chevronGold: {
    color: OBSIDIAN.gold,
    fontSize: 22,
    lineHeight: 22,
  },
  googleAccountCard: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 14,
    padding: 14,
  },
  googleAvatar: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: OBSIDIAN.surfaceElevated,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleAvatarG: {
    color: OBSIDIAN.gold,
    fontSize: 20,
    fontWeight: '700',
  },
  googleAccountMeta: {
    flex: 1,
  },
  googleAccountTitle: {
    color: OBSIDIAN.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  googleAccountSub: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  verifyLinkCard: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    backgroundColor: OBSIDIAN.surface,
    borderWidth: 1,
    borderColor: OBSIDIAN.border,
    borderRadius: 16,
    padding: 16,
  },
  verifyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: OBSIDIAN.goldBgTint,
    borderWidth: 1,
    borderColor: OBSIDIAN.goldBorderTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyCardMeta: {
    flex: 1,
    gap: 4,
  },
  verifyCardTitle: {
    color: OBSIDIAN.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  verifyCardEmail: {
    color: OBSIDIAN.gold,
    fontSize: 13,
    fontWeight: '600',
  },
  verifyCardHint: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  resendText: {
    color: OBSIDIAN.textSecondary,
    fontSize: 13,
    marginTop: 4,
  },
  errorBox: {
    backgroundColor: OBSIDIAN.badgeDangerBg,
    borderWidth: 1,
    borderColor: '#4A2B27',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    color: OBSIDIAN.badgeDangerText,
    fontSize: 13,
    lineHeight: 18,
  },
  successBox: {
    backgroundColor: OBSIDIAN.badgeSuccessBg,
    borderWidth: 1,
    borderColor: '#304230',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  successText: {
    color: OBSIDIAN.badgeSuccessText,
    fontSize: 13,
    lineHeight: 18,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleBadgeG: {
    color: OBSIDIAN.gold,
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryButtonText: {
    color: OBSIDIAN.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.84,
  },
});
