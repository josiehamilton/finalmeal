import type { ExpoConfig } from 'expo/config';
// Expo's config loader runs in plain Node, which cannot resolve the tokens package's
// extensionless TypeScript re-exports, so import the colours file directly (it has no imports).
import { colors } from '../../packages/ui-tokens/src/colors.ts';
// Same reason: both files have no imports.
import { APP_IDS } from '../../packages/core/src/app-ids.ts';
import { LINK_DOMAIN } from '../../packages/core/src/links.ts';

const CAMERA_USAGE = 'Final Meal uses your camera for your profile photo.';
const PHOTOS_USAGE = 'Final Meal uses your photos for your profile photo.';
const LOCATION_USAGE = 'Final Meal uses your location to find your home city.';

const PRODUCTION_URL_MESSAGE = 'Production builds need the production Supabase URL.';

/** True for a missing URL, a local host, the Android emulator's host alias or a private address. */
function isLocalUrl(value: string | undefined): boolean {
  if (!value) return true;
  let host: string;
  try {
    host = new URL(value).hostname;
  } catch {
    return true;
  }
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '10.0.2.2' ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)
  );
}

/**
 * The app config for one environment. Expo calls the default export with nothing, so it reads
 * `process.env`; tests call `buildConfig` with a case's environment.
 */
export function buildConfig(env: NodeJS.ProcessEnv): ExpoConfig {
  const appVariant = env.APP_VARIANT ?? 'development';
  if (
    (appVariant === 'preview' || appVariant === 'production') &&
    isLocalUrl(env.EXPO_PUBLIC_SUPABASE_URL)
  ) {
    throw new Error(PRODUCTION_URL_MESSAGE);
  }
  const projectId = env.EAS_PROJECT_ID;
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
      associatedDomains: [`applinks:${LINK_DOMAIN}`],
      infoPlist: {
        NSCameraUsageDescription: CAMERA_USAGE,
        NSPhotoLibraryUsageDescription: PHOTOS_USAGE,
        NSLocationWhenInUseUsageDescription: LOCATION_USAGE,
      },
    },
    android: {
      package: APP_IDS.androidPackage,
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
    },
  };
}

export default () => buildConfig(process.env);
