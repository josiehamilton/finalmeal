import type { ExpoConfig } from 'expo/config';
// Expo's config loader runs in plain Node, which cannot resolve the tokens package's
// extensionless TypeScript re-exports, so import the colours file directly (it has no imports).
import { colors } from '../../packages/ui-tokens/src/colors.ts';
// Same reason: both files have no imports.
import { APP_IDS } from '../../packages/core/src/app-ids.ts';
import { LINK_DOMAIN } from '../../packages/core/src/links.ts';

const CAMERA_USAGE =
  'Final Meal uses your camera to take your profile photo and photos of your dishes.';
const PHOTOS_USAGE =
  'Final Meal uses your photos so you can choose your profile photo and photos of your dishes.';
const LOCATION_USAGE = 'Final Meal uses your location to find your home city.';

/** Data the app collects, as Apple's privacy manifest names it (same list as the App Privacy table). */
const COLLECTED_DATA_TYPES = [
  'NSPrivacyCollectedDataTypeEmailAddress',
  'NSPrivacyCollectedDataTypeName',
  'NSPrivacyCollectedDataTypePhotosorVideos',
  'NSPrivacyCollectedDataTypeOtherUserContent',
  'NSPrivacyCollectedDataTypeUserID',
  'NSPrivacyCollectedDataTypeDeviceID',
  'NSPrivacyCollectedDataTypeCrashData',
  'NSPrivacyCollectedDataTypeCoarseLocation',
];

const PRODUCTION_URL_MESSAGE = 'Production builds need the production Supabase URL.';

/** Preview and production builds must point at a hosted (https, non-private) Supabase project. */
function isHostedUrl(value: string | undefined): boolean {
  if (!value) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const host = url.hostname.replace(/\.$/, '').toLowerCase();
  const local =
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'host.docker.internal' ||
    host === '0.0.0.0' ||
    host.startsWith('[') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host);
  return url.protocol === 'https:' && !local;
}

const VARIANTS = ['development', 'preview', 'production'];

/**
 * The app config for one environment. Expo calls the default export with nothing, so it reads
 * `process.env`; tests call `buildConfig` with a case's environment.
 */
export function buildConfig(env: NodeJS.ProcessEnv): ExpoConfig {
  const appVariant = env.APP_VARIANT ?? 'development';
  if (!VARIANTS.includes(appVariant)) throw new Error(`Unknown APP_VARIANT: ${appVariant}`);
  if (appVariant !== 'development' && !isHostedUrl(env.EXPO_PUBLIC_SUPABASE_URL)) {
    throw new Error(PRODUCTION_URL_MESSAGE);
  }
  // The Apple button stays off until Part B (the capability on the App ID and the Apple key exist):
  // `APPLE_SIGN_IN=on` shows it. The entitlement stays on every iPhone build: expo-apple-authentication
  // adds it by itself whatever this config says, so it cannot be gated here.
  const appleSignIn = env.APPLE_SIGN_IN === 'on';
  const projectId = env.EAS_PROJECT_ID;
  const playCloudProjectNumber = env.PLAY_CLOUD_PROJECT_NUMBER;
  // Google sign-in stays off until its client ids are set (Part B); the iOS URL scheme is the
  // reversed iOS client id and is only known once Josie creates it.
  const googleIosUrlScheme = env.GOOGLE_IOS_URL_SCHEME;
  if (env.GOOGLE_IOS_CLIENT_ID && !googleIosUrlScheme) {
    // Without its URL scheme the Google SDK raises an exception and crashes on iPhone.
    throw new Error('GOOGLE_IOS_URL_SCHEME is required when GOOGLE_IOS_CLIENT_ID is set.');
  }
  if (appVariant !== 'development' && env.GOOGLE_IOS_CLIENT_ID && !appleSignIn) {
    // App Review 4.8: an iPhone app offering Google sign-in must offer Sign in with Apple too.
    throw new Error('Google sign-in on iPhone needs Sign in with Apple too: set APPLE_SIGN_IN=on.');
  }
  const google = {
    ...(env.GOOGLE_WEB_CLIENT_ID ? { webClientId: env.GOOGLE_WEB_CLIENT_ID } : {}),
    ...(env.GOOGLE_IOS_CLIENT_ID ? { iosClientId: env.GOOGLE_IOS_CLIENT_ID } : {}),
  };
  // Crash reports stay off until a Sentry DSN is set. The plugin (source-map upload) is added only
  // with an org and project. Without SENTRY_AUTH_TOKEN at build time `disableAutoUpload` is true,
  // because the plugin's Xcode and Gradle steps would otherwise fail the release build on a missing
  // token. Only the boolean goes into the config, never the token.
  const sentryDsn = env.SENTRY_DSN;
  const sentryPlugin: [
    string,
    { organization: string; project: string; disableAutoUpload: boolean },
  ][] =
    env.SENTRY_ORG && env.SENTRY_PROJECT
      ? [
          [
            '@sentry/react-native',
            {
              organization: env.SENTRY_ORG,
              project: env.SENTRY_PROJECT,
              disableAutoUpload: !env.SENTRY_AUTH_TOKEN,
            },
          ],
        ]
      : [];
  return {
    name: 'Final Meal',
    slug: 'finalmeal',
    version: '0.1.0',
    scheme: APP_IDS.scheme,
    orientation: 'portrait',
    userInterfaceStyle: 'dark',
    backgroundColor: colors.night,
    icon: './assets/icon.png',
    ios: {
      supportsTablet: false,
      bundleIdentifier: APP_IDS.iosBundleId,
      // Sign in with Apple (the entitlement; its plugin is below).
      usesAppleSignIn: true,
      associatedDomains: [`applinks:${LINK_DOMAIN}`],
      // The app uses only standard HTTPS, so App Store Connect need not ask about export compliance.
      config: { usesNonExemptEncryption: false },
      // Preview and production builds use Apple's production App Attest servers (development
      // builds keep the default, the sandbox).
      ...(appVariant !== 'development'
        ? {
            entitlements: { 'com.apple.developer.devicecheck.appattest-environment': 'production' },
          }
        : {}),
      // Apple's privacy manifest (PrivacyInfo.xcprivacy). It must agree with the App Privacy answers
      // in docs/store/listing-draft.md: change both together.
      privacyManifests: {
        NSPrivacyTracking: false,
        NSPrivacyTrackingDomains: [],
        // App-level reasons for the required-reason APIs React Native and Expo use. Each SDK's own
        // reasons are merged from its pod's manifest at `pod install`.
        NSPrivacyAccessedAPITypes: [
          {
            NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
            NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
          },
          {
            NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
            NSPrivacyAccessedAPITypeReasons: ['C617.1'],
          },
          {
            NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime',
            NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
          },
          {
            NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
            NSPrivacyAccessedAPITypeReasons: ['E174.1'],
          },
        ],
        NSPrivacyCollectedDataTypes: COLLECTED_DATA_TYPES.map((type) => ({
          NSPrivacyCollectedDataType: type,
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        })),
      },
      infoPlist: {
        NSCameraUsageDescription: CAMERA_USAGE,
        NSPhotoLibraryUsageDescription: PHOTOS_USAGE,
        NSLocationWhenInUseUsageDescription: LOCATION_USAGE,
        // iPhone gives approximate location by default (the home city needs no more).
        NSLocationDefaultAccuracyReduced: true,
      },
    },
    android: {
      package: APP_IDS.androidPackage,
      // The app never uses the advertising ID, and asks only for approximate location (the home
      // city), whatever a dependency's manifest asks for.
      blockedPermissions: [
        'com.google.android.gms.permission.AD_ID',
        'android.permission.ACCESS_FINE_LOCATION',
      ],
      intentFilters: [
        {
          action: 'VIEW',
          autoVerify: true,
          data: [{ scheme: 'https', host: LINK_DOMAIN, pathPrefix: '/l/' }],
          category: ['BROWSABLE', 'DEFAULT'],
        },
      ],
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: colors.night,
      },
    },
    plugins: [
      'expo-router',
      'expo-font',
      'expo-secure-store',
      '@maplibre/maplibre-react-native',
      'expo-apple-authentication',
      ...(googleIosUrlScheme
        ? [
            ['@react-native-google-signin/google-signin', { iosUrlScheme: googleIosUrlScheme }] as [
              string,
              { iosUrlScheme: string },
            ],
          ]
        : []),
      ...sentryPlugin,
      ['expo-notifications', { color: colors.ember, defaultChannel: 'default' }],
      [
        'expo-image-picker',
        {
          cameraPermission: CAMERA_USAGE,
          photosPermission: PHOTOS_USAGE,
          microphonePermission: false,
        },
      ],
      [
        'expo-location',
        {
          locationWhenInUsePermission: LOCATION_USAGE,
          // Only while the app is open (home city). `false` keeps the plugin from adding its
          // default "always" and motion usage texts, which would read as background location.
          locationAlwaysAndWhenInUsePermission: false,
          locationAlwaysPermission: false,
          motionUsagePermission: false,
        },
      ],
      [
        'expo-splash-screen',
        {
          backgroundColor: colors.night,
          image: './assets/splash-icon.png',
          imageWidth: 120,
        },
      ],
    ],
    // Without a project id push stays off (Phase 8 sets it at build time).
    extra: {
      ...(projectId ? { eas: { projectId } } : {}),
      appVariant,
      ...(appleSignIn ? { appleSignIn: true } : {}),
      ...(Object.keys(google).length > 0 ? { google } : {}),
      // Google Play Integrity needs the Google Cloud project number; unset means no real Android check.
      ...(playCloudProjectNumber ? { playCloudProjectNumber } : {}),
      ...(sentryDsn ? { sentryDsn } : {}),
    },
  };
}

export default () => buildConfig(process.env);
