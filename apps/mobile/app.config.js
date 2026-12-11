// @ts-check
const APP_ENV = process.env.APP_ENV || 'production';
const IS_EAS_NATIVE_BUILD = process.env.EAS_BUILD === 'true';
const EAS_PROJECT_ID = '516aa2aa-59ab-4675-a1a3-8e0fd6fe2f46';

/** @type {Record<string, { name: string; bundleSuffix: string; defaultApiUrl: string; defaultWebUrl: string }>} */
const ENV_META = {
  development: {
    name: 'ICX Studios',
    bundleSuffix: '.dev',
    defaultApiUrl: 'https://icxora.com/api/v1',
    defaultWebUrl: 'https://icxora.com',
  },
  preview: {
    name: 'ICX Studios',
    bundleSuffix: '.preview',
    defaultApiUrl: 'https://icxora.com/api/v1',
    defaultWebUrl: 'https://icxora.com',
  },
  production: {
    name: 'ICX Studios',
    bundleSuffix: '',
    defaultApiUrl: 'https://icxora.com/api/v1',
    defaultWebUrl: 'https://icxora.com',
  },
};

/**
 * @param {import('expo/config').ConfigContext} ctx
 * @returns {import('expo/config').ExpoConfig}
 */
module.exports = ({ config }) => {
  const current = ENV_META[APP_ENV] || ENV_META.production;

  return {
    ...config,
    owner: 'extremesolutions',
    name: current.name,
    slug: 'icx-studios',
    version: '1.0.0',
    sdkVersion: '58.0.0',
    orientation: 'portrait',
    scheme: 'icxstudios',
    userInterfaceStyle: 'light',
    newArchEnabled: true,
    jsEngine: IS_EAS_NATIVE_BUILD ? 'hermes' : 'jsc',
    ...(IS_EAS_NATIVE_BUILD ? { icon: './assets/icon.png' } : {}),
    runtimeVersion: 'exposdk:58.0.0',
    updates: {
      url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
    },
    splash: {
      ...(IS_EAS_NATIVE_BUILD ? { image: './assets/splash-icon.png' } : {}),
      resizeMode: 'contain',
      backgroundColor: '#09090B',
    },
    ios: {
      supportsTablet: true,
      bundleIdentifier: `com.icxstudios.app${current.bundleSuffix}`,
      associatedDomains: ['applinks:icxora.com'],
      infoPlist: {
        NSPhotoLibraryUsageDescription:
          'ICX Studios accesses your photo library so you can upload uncompressed studio frames for retouching or shoot delivery.',
        NSPhotoLibraryAddUsageDescription:
          'ICX Studios saves unlocked master deliverables to your device after full payment verification.',
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      package: `com.icxstudios.app${current.bundleSuffix}`,
      adaptiveIcon: {
        ...(IS_EAS_NATIVE_BUILD
          ? { foregroundImage: './assets/adaptive-icon.png' }
          : {}),
        backgroundColor: '#09090B',
      },
      permissions: ['INTERNET', 'READ_MEDIA_IMAGES'],
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: [
            {
              scheme: 'https',
              host: 'icxora.com',
              pathPrefix: '/auth/verify-email',
            },
            {
              scheme: 'https',
              host: 'icxora.com',
              pathPrefix: '/auth/google-callback',
            },
            {
              scheme: 'https',
              host: 'icxora.com',
              pathPrefix: '/account/security',
            },
            {
              scheme: 'https',
              host: 'icxora.com',
              pathPrefix: '/auth/reset-password',
            },
            {
              scheme: 'https',
              host: 'icxora.com',
              pathPrefix: '/editing',
            },
            {
              scheme: 'https',
              host: 'icxora.com',
              pathPrefix: '/bookings',
            },
          ],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
    },
    web: {
      bundler: 'metro',
    },
    plugins: [
      'expo-secure-store',
      [
        'expo-image-picker',
        {
          photosPermission:
            'Allow ICX Studios to select high-resolution studio photos for editing orders and shoot deliveries.',
        },
      ],
    ],
    extra: {
      appEnv: APP_ENV,
      apiBaseUrl: process.env.EXPO_PUBLIC_API_URL || current.defaultApiUrl,
      webBaseUrl: process.env.EXPO_PUBLIC_WEB_URL || current.defaultWebUrl,
      whatsappNumber: process.env.EXPO_PUBLIC_WHATSAPP_NUMBER || '2348010000001',
      eas: {
        projectId: EAS_PROJECT_ID,
      },
    },
  };
};
