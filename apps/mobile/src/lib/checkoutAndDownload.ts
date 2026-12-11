import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { PaymentTargetType, PaymentType } from '@icx/shared-types';
import { getApiBaseUrl, STUDIO_ENV } from '../config/env';
import { mobileApiFetch } from './apiClient';

function buildCanonicalReturnUrl(
  targetType: PaymentTargetType,
  targetId: string
): string {
  const base = STUDIO_ENV.webBaseUrl;
  if (targetType === 'edit_order') {
    return `${base}/editing/${targetId}`;
  }
  if (targetType === 'booking') {
    return `${base}/bookings/${targetId}`;
  }
  return `${base}/dashboard`;
}

export async function launchPaystackMobileCheckout(params: {
  targetType: PaymentTargetType;
  targetId: string;
  paymentType?: PaymentType;
}): Promise<{ reference: string; amountInKobo: string }> {
  const callbackUrl =
    Platform.OS === 'web'
      ? window.location.href
      : buildCanonicalReturnUrl(params.targetType, params.targetId);

  const session = await mobileApiFetch<{
    authorizationUrl: string;
    reference: string;
    accessCode: string;
    amountInKobo: string;
    paymentType: PaymentType;
  }>('/payments/initialize', {
    method: 'POST',
    body: JSON.stringify({
      target_type: params.targetType,
      target_id: params.targetId,
      payment_type: params.paymentType,
      callback_url: callbackUrl,
    }),
  });

  if (Platform.OS === 'web') {
    await Linking.openURL(session.authorizationUrl);
  } else {
    await WebBrowser.openAuthSessionAsync(
      session.authorizationUrl,
      callbackUrl
    ).catch(async () => {
      await WebBrowser.openBrowserAsync(session.authorizationUrl);
    });
  }

  return {
    reference: session.reference,
    amountInKobo: session.amountInKobo,
  };
}

export async function unlockAndShareCleanDeliverable(params: {
  targetType: 'edit_order' | 'booking';
  targetId: string;
  photoId?: string | 'zip';
}): Promise<{ expiresAt: string }> {
  const signed = await mobileApiFetch<{
    downloadUrl: string;
    token: string;
    expiresAt: string;
  }>('/uploads/clean-link', {
    method: 'POST',
    body: JSON.stringify({
      targetType: params.targetType,
      targetId: params.targetId,
      photoId: params.photoId || 'zip',
    }),
  });

  const serverOrigin = getApiBaseUrl().replace(/\/api\/v1\/?$/, '');
  const fullStreamUrl = signed.downloadUrl.startsWith('http')
    ? signed.downloadUrl
    : `${serverOrigin}${signed.downloadUrl}`;

  if (Platform.OS === 'web' || !FileSystem.cacheDirectory) {
    await Linking.openURL(fullStreamUrl);
    return { expiresAt: signed.expiresAt };
  }

  const ext = params.photoId && params.photoId !== 'zip' ? 'jpg' : 'zip';
  const localPath = `${FileSystem.cacheDirectory}ICX_${params.targetType}_${params.targetId.slice(0, 8)}.${ext}`;

  const downloadRes = await FileSystem.downloadAsync(fullStreamUrl, localPath);
  if (downloadRes.status !== 200) {
    throw new Error(
      `Download rejected by server (HTTP ${downloadRes.status}). Ensure full payment is settled.`
    );
  }

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(downloadRes.uri);
  } else {
    await Linking.openURL(fullStreamUrl);
  }

  return { expiresAt: signed.expiresAt };
}
