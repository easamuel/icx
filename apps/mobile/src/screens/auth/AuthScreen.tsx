import React, { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ExpoLinking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();
import {
  isValidNigerianPhone,
  LoginSchema,
  normalizeNigerianPhone,
  RegisterSchema,
} from '@icx/shared-types';
import { ICX_COLORS } from '@icx/ui-core';
import { IcxLogoMobile } from '../../components/brand/IcxLogoMobile';
import {
  ErrorBanner,
  StudioBadge,
  StudioButton,
  StudioCard,
  StudioInput,
  SuccessBanner,
} from '../../components/common/StudioPrimitives';
import { getApiBaseUrl, STUDIO_ENV } from '../../config/env';
import { mobileApiFetch, MobileApiError } from '../../lib/apiClient';
import { parseStudioDeepLink } from '../../lib/deepLinks';
import { useAuth } from '../../state/AuthContext';

type AuthMode = 'login' | 'register' | 'reset';

const SPECIALTY_OPTIONS = [
  'Editorial & Portrait Photography',
  'Wedding & Luxury Events',
  'Commercial & Product Studio',
  'Fashion & Beauty',
  'Documentary & Lifestyle',
  'Architecture & Real Estate',
] as const;

function sanitizePhoneDigits(raw: string): string {
  const digits = normalizeNigerianPhone(raw).replace(/\D/g, '');
  return digits.slice(0, 11);
}

function validatePhoneInput(phone: string): string | null {
  if (!isValidNigerianPhone(phone)) {
    return 'Enter a valid 11-digit Nigerian phone number (e.g., 0803XXXXXXX, 0812XXXXXXX, 0703XXXXXXX, 0902XXXXXXX).';
  }
  return null;
}

function resolveNetworkErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof MobileApiError) {
    return err.message;
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = window.location?.hostname || '';
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'Browser CORS blocked http://localhost:8081 from calling https://icxora.com. Test on your phone in Expo Go (native iOS/Android has no browser CORS), or add http://localhost:8081 to CORS_ORIGINS on the server.';
    }
  }
  if (err instanceof Error && err.message && err.message !== 'Failed to fetch') {
    return err.message;
  }
  return fallback;
}

interface AuthScreenProps {
  initialMode?: AuthMode;
  onNavigateHome?: () => void;
  initialResetToken?: string | null;
  onClearInitialResetToken?: () => void;
}

export function AuthScreen({
  initialMode = 'login',
  onNavigateHome,
  initialResetToken,
  onClearInitialResetToken,
}: AuthScreenProps = {}) {
  const { signIn, signInWithGoogleCode, registerAccount } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);

  useEffect(() => {
    setMode(initialMode);
    setErrorMessage(null);
    setSuccessMessage(null);
  }, [initialMode]);

  // Shared credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);

  // Registration state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [role, setRole] = useState<'customer' | 'photographer'>('customer');

  // Photographer application state (matches apps/web/src/app/auth/register/page.tsx)
  const [location, setLocation] = useState('Lagos, Nigeria');
  const [specialty, setSpecialty] = useState<string>(SPECIALTY_OPTIONS[0]);
  const [yearsExperience, setYearsExperience] = useState('3');
  const [bio, setBio] = useState('');
  const [portfolioUrls, setPortfolioUrls] = useState<string[]>([]);
  const [uploadingProof, setUploadingProof] = useState(false);

  // Password reset state
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetRequested, setResetRequested] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialResetToken && initialResetToken.trim()) {
      setMode('reset');
      setResetToken(initialResetToken.trim());
      setResetRequested(true);
      setSuccessMessage('Enter a new password for your account.');
      onClearInitialResetToken?.();
    }
  }, [initialResetToken, onClearInitialResetToken]);

  function handlePhoneChange(val: string) {
    const sanitized = sanitizePhoneDigits(val);
    setPhone(sanitized);
    if (sanitized.length === 11) {
      setPhoneError(validatePhoneInput(sanitized));
    } else {
      setPhoneError(null);
    }
  }

  async function handlePickProofImages() {
    const remainingSlots = 10 - portfolioUrls.length;
    if (remainingSlots <= 0) {
      setErrorMessage('You can upload a maximum of 10 proof-of-work images.');
      return;
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setErrorMessage('Photo library permission is required to upload portfolio images.');
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: remainingSlots,
      quality: 0.88,
    });

    if (picked.canceled || !picked.assets?.length) return;

    setUploadingProof(true);
    setErrorMessage(null);

    try {
      const uploaded: string[] = [];
      for (const asset of picked.assets.slice(0, remainingSlots)) {
        const mime = asset.mimeType || 'image/jpeg';
        let dataUri: string;

        if (Platform.OS === 'web' && asset.uri.startsWith('data:image/')) {
          dataUri = asset.uri;
        } else {
          const b64 = await FileSystem.readAsStringAsync(asset.uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          dataUri = `data:${mime};base64,${b64}`;
        }

        const res = await mobileApiFetch<{ url: string }>('/uploads/portfolio-proof', {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ base64Data: dataUri }),
        });
        uploaded.push(res.url);
      }
      setPortfolioUrls((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setErrorMessage(
        resolveNetworkErrorMessage(err, 'Failed to upload proof-of-work image.')
      );
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleGoogleOAuth(intent: 'login' | 'register') {
    setErrorMessage(null);
    const mobileCallback = ExpoLinking.createURL('auth/google-callback');
    const oauthUrl =
      Platform.OS === 'web'
        ? `${getApiBaseUrl()}/auth/google?intent=${intent}`
        : `${getApiBaseUrl()}/auth/google?intent=${intent}&mobile_redirect=${encodeURIComponent(
            mobileCallback
          )}`;

    try {
      if (Platform.OS === 'web') {
        await Linking.openURL(oauthUrl);
        return;
      }
      const res = await WebBrowser.openAuthSessionAsync(oauthUrl, mobileCallback);
      if (res.type === 'success' && res.url) {
        const parsed = parseStudioDeepLink(res.url);
        let code = parsed?.kind === 'google_oauth' ? parsed.code : '';
        if (!code) {
          const match = res.url.match(/[?&]code=([^&]+)/i);
          if (match?.[1]) code = decodeURIComponent(match[1]);
        }
        if (code) {
          setBusy(true);
          await signInWithGoogleCode(code);
        } else {
          setErrorMessage('Google sign-in did not return an authorization code. Please try again.');
        }
      }
    } catch (err) {
      setErrorMessage(
        resolveNetworkErrorMessage(err, 'Unable to complete Google sign-in.')
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin() {
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsed = LoginSchema.safeParse({
      email,
      password,
      totp_code: needsTotp && totpCode.trim() ? totpCode.trim() : undefined,
    });

    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message || 'Enter a valid email and password.'
      );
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
          outcome.message || 'Enter your 6-digit verification code.'
        );
      }
    } catch (err) {
      setErrorMessage(
        resolveNetworkErrorMessage(
          err,
          'Unable to connect to ICX Studios right now. Please check your internet connection.'
        )
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister() {
    setErrorMessage(null);
    setSuccessMessage(null);

    const pErr = validatePhoneInput(phone);
    if (pErr) {
      setPhoneError(pErr);
      setErrorMessage(pErr);
      return;
    }

    const candidatePayload = {
      email,
      password,
      full_name: fullName,
      phone,
      role,
      ...(role === 'photographer'
        ? {
            location: location.trim(),
            specialty,
            years_experience: Number(yearsExperience) || 0,
            bio: bio.trim(),
            portfolio_urls: portfolioUrls,
          }
        : {}),
    };

    const parsed = RegisterSchema.safeParse(candidatePayload);

    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message || 'Please complete all required fields.'
      );
      return;
    }

    setBusy(true);
    try {
      await registerAccount(parsed.data);
    } catch (err) {
      setErrorMessage(
        resolveNetworkErrorMessage(err, 'Unable to create your account.')
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestReset() {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!email.trim()) {
      setErrorMessage('Enter your email address first.');
      return;
    }

    setBusy(true);
    try {
      const res = await mobileApiFetch<{
        message: string;
        resetTokenPreview?: string;
      }>('/auth/password-reset/request', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });

      setResetRequested(true);
      if (res.resetTokenPreview) {
        setResetToken(res.resetTokenPreview);
      }
      setSuccessMessage(res.message);
    } catch (err) {
      setErrorMessage(
        resolveNetworkErrorMessage(err, 'Could not send password reset email.')
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReset() {
    setErrorMessage(null);
    setSuccessMessage(null);

    setBusy(true);
    try {
      await mobileApiFetch('/auth/password-reset/confirm', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          token: resetToken.trim(),
          new_password: newPassword,
        }),
      });
      setSuccessMessage('Password updated. You can now sign in.');
      setResetRequested(false);
      setMode('login');
      setPassword('');
    } catch (err) {
      setErrorMessage(
        resolveNetworkErrorMessage(err, 'Could not update password.')
      );
    } finally {
      setBusy(false);
    }
  }

  const serverOrigin = getApiBaseUrl().replace(/\/api\/v1\/?$/, '');

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Official Studio Header Bar (1:1 with apps/web AppNavbar) */}
      <View style={styles.headerBar}>
        <Pressable
          onPress={() => {
            if (onNavigateHome) {
              onNavigateHome();
            } else {
              setMode('login');
              setErrorMessage(null);
              setSuccessMessage(null);
            }
          }}
        >
          <IcxLogoMobile variant="light" />
        </Pressable>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => {
              setMode('login');
              setErrorMessage(null);
              setSuccessMessage(null);
            }}
            style={[
              styles.headerBtnOutline,
              mode === 'login' && styles.headerBtnActive,
            ]}
          >
            <Text
              style={[
                styles.headerBtnOutlineText,
                mode === 'login' && styles.headerBtnActiveText,
              ]}
            >
              Sign In
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setMode('register');
              setErrorMessage(null);
              setSuccessMessage(null);
            }}
            style={[
              styles.headerBtnSolid,
              mode === 'register' && styles.headerBtnRegisterActive,
            ]}
          >
            <Text style={styles.headerBtnSolidText}>Create Account</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.headline}>
          {mode === 'login'
            ? 'Sign in to ICX Studios'
            : mode === 'register'
              ? 'Create Your ICXORA Account'
              : 'Reset Your Password'}
        </Text>
        <Text style={styles.subhead}>
          {mode === 'login'
            ? 'Enter your studio credentials to access your workspace.'
            : mode === 'register'
              ? 'Join as a client or apply as a verified partner photographer.'
              : 'We will send a password reset link to your email address.'}
        </Text>

        {/* Mode Switcher */}
        <View style={styles.modeTabs}>
          {(
            [
              { key: 'login', label: 'Sign In' },
              { key: 'register', label: 'Create Account' },
              { key: 'reset', label: 'Forgot Password' },
            ] as const
          ).map((tab) => (
            <Pressable
              key={tab.key}
              onPress={() => {
                setMode(tab.key);
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              style={[styles.modeTab, mode === tab.key && styles.modeTabActive]}
            >
              <Text
                style={[
                  styles.modeTabText,
                  mode === tab.key && styles.modeTabTextActive,
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <ErrorBanner
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
        <SuccessBanner
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
        />

        <StudioCard>
          {mode === 'login' ? (
            <>
              <StudioInput
                label="Email Address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="you@company.com"
              />
              <View>
                <StudioInput
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  placeholder="••••••••••••"
                />
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  style={styles.eyeToggle}
                >
                  <Text style={styles.eyeToggleText}>
                    {showPassword ? 'Hide' : 'Show'}
                  </Text>
                </Pressable>
              </View>

              {needsTotp ? (
                <StudioInput
                  label="6-Digit Authenticator Code (2FA Required)"
                  value={totpCode}
                  onChangeText={setTotpCode}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="000000"
                />
              ) : null}

              <StudioButton
                label="Sign In to Studio →"
                loading={busy}
                onPress={() => void handleLogin()}
                style={{ marginTop: 4 }}
              />

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>OR CONTINUE WITH</Text>
                <View style={styles.dividerLine} />
              </View>

              <StudioButton
                label="Continue with Google"
                variant="outline"
                onPress={() => void handleGoogleOAuth('login')}
              />
            </>
          ) : null}

          {mode === 'register' ? (
            <>
              <View style={styles.roleToggleBar}>
                {(
                  [
                    { id: 'customer', label: 'Client Account' },
                    { id: 'photographer', label: 'Photographer' },
                  ] as const
                ).map((opt) => {
                  const active = role === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => {
                        setRole(opt.id);
                        setErrorMessage(null);
                      }}
                      style={[
                        styles.roleToggleItem,
                        active &&
                          (opt.id === 'photographer'
                            ? styles.roleToggleDark
                            : styles.roleToggleLight),
                      ]}
                    >
                      <Text
                        style={[
                          styles.roleToggleText,
                          active &&
                            (opt.id === 'photographer'
                              ? styles.roleToggleTextLight
                              : styles.roleToggleTextDark),
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {role === 'customer' ? (
                <>
                  <StudioButton
                    label="Sign up with Google"
                    variant="outline"
                    onPress={() => void handleGoogleOAuth('register')}
                  />
                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>OR REGISTER WITH EMAIL</Text>
                    <View style={styles.dividerLine} />
                  </View>
                </>
              ) : null}

              <StudioInput
                label="Full Name"
                value={fullName}
                onChangeText={setFullName}
                placeholder="Firstname Lastname"
              />
              <StudioInput
                label="Phone Number"
                value={phone}
                onChangeText={handlePhoneChange}
                keyboardType="number-pad"
                maxLength={11}
                placeholder="08031234567"
                hint={phoneError || '11-digit Nigerian number (e.g. 0803XXXXXXX)'}
              />
              <StudioInput
                label="Email Address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="you@domain.com"
              />
              <View>
                <StudioInput
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  placeholder="Min 8 chars, 1 upper, 1 number"
                />
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  style={styles.eyeToggle}
                >
                  <Text style={styles.eyeToggleText}>
                    {showPassword ? 'Hide' : 'Show'}
                  </Text>
                </Pressable>
              </View>

              {role === 'photographer' ? (
                <View style={styles.photogSection}>
                  <View style={styles.photogHeader}>
                    <Text style={styles.photogSectionTitle}>
                      Photographer Application &amp; Proof of Work
                    </Text>
                    <StudioBadge label="Admin Review Required" tone="warning" />
                  </View>

                  <StudioInput
                    label="City / Location"
                    value={location}
                    onChangeText={setLocation}
                    placeholder="Lagos, Nigeria"
                  />

                  <Text style={styles.fieldLabel}>Specialty</Text>
                  <View style={styles.specialtyGrid}>
                    {SPECIALTY_OPTIONS.map((item) => {
                      const active = specialty === item;
                      return (
                        <Pressable
                          key={item}
                          onPress={() => setSpecialty(item)}
                          style={[
                            styles.specialtyPill,
                            active && styles.specialtyPillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.specialtyPillText,
                              active && styles.specialtyPillTextActive,
                            ]}
                          >
                            {item}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <StudioInput
                    label="Years of Experience"
                    value={yearsExperience}
                    onChangeText={setYearsExperience}
                    keyboardType="number-pad"
                    placeholder="3"
                  />

                  <StudioInput
                    label="Professional Bio (Min 20 characters)"
                    multiline
                    value={bio}
                    onChangeText={setBio}
                    placeholder="Describe your photography background, studio equipment, and notable shoots..."
                  />

                  <View style={styles.proofBox}>
                    <View style={styles.proofHeaderRow}>
                      <Text style={styles.fieldLabel}>
                        Proof-of-Work Portfolio ({portfolioUrls.length}/10 — Min 3 Required)
                      </Text>
                    </View>
                    <StudioButton
                      label={
                        uploadingProof
                          ? 'Uploading Portfolio Images...'
                          : 'Upload Proof-of-Work Images (3–10)'
                      }
                      variant="outline"
                      small
                      loading={uploadingProof}
                      onPress={() => void handlePickProofImages()}
                    />
                    {portfolioUrls.length > 0 ? (
                      <View style={styles.proofThumbGrid}>
                        {portfolioUrls.map((url, idx) => {
                          const resolvedUri = url.startsWith('http')
                            ? url
                            : `${serverOrigin}${url}`;
                          return (
                            <View key={`${url}-${idx}`} style={styles.proofThumbWrap}>
                              <Image
                                source={{ uri: resolvedUri }}
                                style={styles.proofThumb}
                                resizeMode="cover"
                              />
                              <Pressable
                                onPress={() =>
                                  setPortfolioUrls((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                style={styles.proofRemoveBtn}
                              >
                                <Text style={styles.proofRemoveText}>×</Text>
                              </Pressable>
                            </View>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                </View>
              ) : null}

              <StudioButton
                label={
                  role === 'photographer'
                    ? 'Submit Photographer Application →'
                    : 'Create Account →'
                }
                loading={busy}
                onPress={() => void handleRegister()}
              />
            </>
          ) : null}

          {mode === 'reset' ? (
            <>
              <StudioInput
                label="Email Address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="you@company.com"
              />
              {!resetRequested ? (
                <StudioButton
                  label="Send Reset Link"
                  loading={busy}
                  onPress={() => void handleRequestReset()}
                />
              ) : (
                <>
                  <StudioInput
                    label="Reset Code"
                    value={resetToken}
                    onChangeText={setResetToken}
                    autoCapitalize="none"
                    placeholder="Enter code from your email"
                  />
                  <StudioInput
                    label="New Password"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    secureTextEntry={!showPassword}
                    placeholder="At least 8 characters"
                  />
                  <StudioButton
                    label="Save New Password"
                    loading={busy}
                    onPress={() => void handleConfirmReset()}
                  />
                </>
              )}
            </>
          ) : null}
        </StudioCard>

        {/* Official Footer matching apps/web AppFooter (3ea91b1) */}
        <View style={styles.footerInfo}>
          <Text style={styles.footerTagline}>
            Professional photo editing, trusted photographers, and camera &amp; lighting
            rentals in Lagos and Abuja.
          </Text>
          <Text style={styles.footerContact}>
            Victoria Island &amp; Lekki Phase 1, Lagos • Maitama, Abuja
          </Text>
          <Text style={styles.footerContact}>
            +234 (0) 801 000 0001 • support@icxora.com
          </Text>
          <View style={styles.legalLinksRow}>
            <Pressable
              onPress={() => void Linking.openURL(`${STUDIO_ENV.webBaseUrl}/privacy`)}
            >
              <Text style={styles.legalLink}>Privacy Policy</Text>
            </Pressable>
            <Text style={styles.legalDot}>•</Text>
            <Pressable
              onPress={() => void Linking.openURL(`${STUDIO_ENV.webBaseUrl}/terms`)}
            >
              <Text style={styles.legalLink}>Terms of Service</Text>
            </Pressable>
            <Text style={styles.legalDot}>•</Text>
            <Pressable
              onPress={() => void Linking.openURL(`${STUDIO_ENV.webBaseUrl}/support`)}
            >
              <Text style={styles.legalLink}>Support Desk</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ICX_COLORS.deepSlate,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 11,
    backgroundColor: '#09090B',
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerBtnOutline: {
    borderWidth: 1,
    borderColor: '#3F3F46',
    backgroundColor: '#18181B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  headerBtnActive: {
    borderColor: '#FFFFFF',
    backgroundColor: '#FFFFFF',
  },
  headerBtnOutlineText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerBtnActiveText: {
    color: '#09090B',
  },
  headerBtnSolid: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  headerBtnRegisterActive: {
    backgroundColor: '#E4E4E7',
  },
  headerBtnSolidText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#09090B',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 48,
  },
  headline: {
    fontSize: 23,
    fontWeight: '900',
    color: ICX_COLORS.warmSand,
    letterSpacing: -0.4,
  },
  subhead: {
    fontSize: 13,
    color: ICX_COLORS.sandMuted,
    marginTop: 4,
    marginBottom: 18,
    lineHeight: 19,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: '#F4F4F5',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  modeTabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#71717A',
  },
  modeTabTextActive: {
    color: '#09090B',
  },
  eyeToggle: {
    position: 'absolute',
    right: 12,
    top: 32,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  eyeToggleText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#52525B',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E4E4E7',
  },
  dividerText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A1A1AA',
    marginHorizontal: 10,
    letterSpacing: 0.8,
  },
  roleToggleBar: {
    flexDirection: 'row',
    backgroundColor: '#F4F4F5',
    borderRadius: 14,
    padding: 4,
    gap: 6,
    marginBottom: 16,
  },
  roleToggleItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  roleToggleLight: {
    backgroundColor: '#FFFFFF',
  },
  roleToggleDark: {
    backgroundColor: '#09090B',
  },
  roleToggleText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#52525B',
  },
  roleToggleTextDark: {
    color: '#09090B',
  },
  roleToggleTextLight: {
    color: '#FFFFFF',
  },
  photogSection: {
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
    paddingTop: 14,
    marginTop: 6,
    marginBottom: 12,
  },
  photogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  photogSectionTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#09090B',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
    marginBottom: 6,
  },
  specialtyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  specialtyPill: {
    borderWidth: 1,
    borderColor: '#D4D4D8',
    backgroundColor: '#FAFAFA',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  specialtyPillActive: {
    borderColor: '#09090B',
    backgroundColor: '#09090B',
  },
  specialtyPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#27272A',
  },
  specialtyPillTextActive: {
    color: '#FFFFFF',
  },
  proofBox: {
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: '#E4E4E7',
    borderRadius: 14,
    padding: 12,
    marginTop: 4,
  },
  proofHeaderRow: {
    marginBottom: 6,
  },
  proofThumbGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  proofThumbWrap: {
    width: 68,
    height: 68,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#D4D4D8',
  },
  proofThumb: {
    width: '100%',
    height: '100%',
  },
  proofRemoveBtn: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(9,9,11,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofRemoveText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 15,
  },
  footerInfo: {
    marginTop: 28,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
    alignItems: 'center',
    gap: 4,
  },
  footerTagline: {
    fontSize: 11.5,
    color: '#52525B',
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 4,
  },
  footerContact: {
    fontSize: 11,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 16,
  },
  legalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  legalLink: {
    fontSize: 11,
    fontWeight: '700',
    color: '#27272A',
    textDecorationLine: 'underline',
  },
  legalDot: {
    fontSize: 11,
    color: '#A1A1AA',
  },
});
