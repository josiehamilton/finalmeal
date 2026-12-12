import type { ExpoConfig } from 'expo/config';
import { buildConfig } from './app.config';

const PROD_URL = 'https://abc.supabase.co';

function build(env: Record<string, string | undefined> = {}): ExpoConfig {
  return buildConfig(env as NodeJS.ProcessEnv);
}

describe('app config', () => {
  it('has the real identity', () => {
    const c = build();
    expect(c.scheme).toBe('finalmeal');
    expect(c.ios?.bundleIdentifier).toBe('app.finalmeal');
    expect(c.android?.package).toBe('app.finalmeal');
  });

  it('blocks the advertising ID permission whatever a dependency merges in', () => {
    expect(build().android?.blockedPermissions).toContain(
      'com.google.android.gms.permission.AD_ID',
    );
  });

  it('asks Android for approximate location only', () => {
    expect(build().android?.blockedPermissions).toContain(
      'android.permission.ACCESS_FINE_LOCATION',
    );
  });

  it('gives iPhone approximate location by default', () => {
    expect(build().ios?.infoPlist?.NSLocationDefaultAccuracyReduced).toBe(true);
  });

  it('words the camera and photo messages to cover profile and dish photos', () => {
    const plist = build().ios?.infoPlist;
    expect(plist?.NSCameraUsageDescription).toBe(
      'Final Meal uses your camera to take your profile photo and photos of your dishes.',
    );
    expect(plist?.NSPhotoLibraryUsageDescription).toBe(
      'Final Meal uses your photos so you can choose your profile photo and photos of your dishes.',
    );
  });

  it('declares that the app uses no non-exempt encryption', () => {
    expect(build().ios?.config?.usesNonExemptEncryption).toBe(false);
  });

  describe('privacy manifest', () => {
    const manifest = () => build().ios?.privacyManifests;

    it('declares no tracking', () => {
      expect(manifest()?.NSPrivacyTracking).toBe(false);
      expect(manifest()?.NSPrivacyTrackingDomains).toEqual([]);
    });

    it('declares the required-reason API categories with their reasons', () => {
      const reasons = Object.fromEntries(
        (manifest()?.NSPrivacyAccessedAPITypes ?? []).map((t) => [
          t.NSPrivacyAccessedAPIType,
          t.NSPrivacyAccessedAPITypeReasons,
        ]),
      );
      expect(reasons).toEqual({
        NSPrivacyAccessedAPICategoryUserDefaults: ['CA92.1'],
        NSPrivacyAccessedAPICategoryFileTimestamp: ['C617.1'],
        NSPrivacyAccessedAPICategorySystemBootTime: ['35F9.1'],
        NSPrivacyAccessedAPICategoryDiskSpace: ['E174.1'],
      });
    });

    it('declares the eight collected data types, linked and not for tracking', () => {
      const collected = manifest()?.NSPrivacyCollectedDataTypes ?? [];
      expect(collected.map((c) => c.NSPrivacyCollectedDataType)).toEqual([
        'NSPrivacyCollectedDataTypeEmailAddress',
        'NSPrivacyCollectedDataTypeName',
        'NSPrivacyCollectedDataTypePhotosorVideos',
        'NSPrivacyCollectedDataTypeOtherUserContent',
        'NSPrivacyCollectedDataTypeUserID',
        'NSPrivacyCollectedDataTypeDeviceID',
        'NSPrivacyCollectedDataTypeCrashData',
        'NSPrivacyCollectedDataTypeCoarseLocation',
      ]);
      for (const c of collected) {
        expect(c.NSPrivacyCollectedDataTypeLinked).toBe(true);
        expect(c.NSPrivacyCollectedDataTypeTracking).toBe(false);
        expect(c.NSPrivacyCollectedDataTypePurposes).toEqual([
          'NSPrivacyCollectedDataTypePurposeAppFunctionality',
        ]);
      }
    });
  });

  it('opens finalmeal.app list links in the app', () => {
    const c = build();
    expect(c.ios?.associatedDomains).toEqual(['applinks:finalmeal.app']);
    expect(c.android?.intentFilters).toEqual([
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: 'finalmeal.app', pathPrefix: '/l/' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ]);
  });

  it('adds the notifications plugin with the default channel and the ember colour', () => {
    const plugin = build().plugins?.find((p) => Array.isArray(p) && p[0] === 'expo-notifications');
    expect(plugin).toEqual(['expo-notifications', { color: '#C04B28', defaultChannel: 'default' }]);
  });

  it('asks for location only while the app is open', () => {
    const plugin = build().plugins?.find((p) => Array.isArray(p) && p[0] === 'expo-location');
    expect(plugin).toEqual([
      'expo-location',
      expect.objectContaining({
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
      }),
    ]);
  });

  it('leaves out the EAS project (push off) unless EAS_PROJECT_ID is set', () => {
    expect(build().extra?.eas).toBeUndefined();
    expect(build({ EAS_PROJECT_ID: '' }).extra?.eas).toBeUndefined();
    expect(build({ EAS_PROJECT_ID: 'proj-1' }).extra?.eas).toEqual({ projectId: 'proj-1' });
  });

  it('leaves out the Play Integrity project number unless PLAY_CLOUD_PROJECT_NUMBER is set', () => {
    expect(build().extra?.playCloudProjectNumber).toBeUndefined();
    expect(build({ PLAY_CLOUD_PROJECT_NUMBER: '' }).extra?.playCloudProjectNumber).toBeUndefined();
    expect(build({ PLAY_CLOUD_PROJECT_NUMBER: '123456' }).extra?.playCloudProjectNumber).toBe(
      '123456',
    );
  });

  it('sets the production App Attest environment on preview and production builds only', () => {
    const key = 'com.apple.developer.devicecheck.appattest-environment';
    expect(build().ios?.entitlements?.[key]).toBeUndefined();
    for (const APP_VARIANT of ['preview', 'production']) {
      const config = build({ APP_VARIANT, EXPO_PUBLIC_SUPABASE_URL: PROD_URL });
      expect(config.ios?.entitlements?.[key]).toBe('production');
    }
  });

  it('defaults the variant to development', () => {
    expect(build().extra?.appVariant).toBe('development');
    expect(
      build({ APP_VARIANT: 'preview', EXPO_PUBLIC_SUPABASE_URL: PROD_URL }).extra?.appVariant,
    ).toBe('preview');
  });

  it('refuses an unknown variant', () => {
    expect(() => build({ APP_VARIANT: 'prod', EXPO_PUBLIC_SUPABASE_URL: PROD_URL })).toThrow(
      'Unknown APP_VARIANT: prod',
    );
    expect(() => build({ APP_VARIANT: '' })).toThrow('Unknown APP_VARIANT: ');
  });

  describe('production safety check', () => {
    const MESSAGE = 'Production builds need the production Supabase URL.';
    it.each(['preview', 'production'])('refuses local URLs in a %s build', (APP_VARIANT) => {
      for (const url of [
        undefined,
        '',
        'http://127.0.0.1:54321',
        'http://localhost:54321',
        'http://10.0.2.2:54321',
        'http://192.168.1.20:54321',
        'http://172.16.0.5:54321',
        'http://[::1]:54321',
        'http://0.0.0.0:54321',
        'http://127.0.0.2:54321',
        'http://localhost.:54321',
        'http://mac.local:54321',
        'http://host.docker.internal:54321',
        'https://localhost',
        'http://abc.supabase.co',
        'http://10.1.2.3:54321',
      ]) {
        expect(() => build({ APP_VARIANT, EXPO_PUBLIC_SUPABASE_URL: url })).toThrow(MESSAGE);
      }
    });

    it('accepts the hosted URL', () => {
      expect(() =>
        build({ APP_VARIANT: 'production', EXPO_PUBLIC_SUPABASE_URL: PROD_URL }),
      ).not.toThrow();
    });

    it('does not check development builds', () => {
      expect(() => build({ EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321' })).not.toThrow();
      expect(() => build({ APP_VARIANT: 'development' })).not.toThrow();
    });
  });
});

describe('sign in with Apple and Google', () => {
  it('keeps the Sign in with Apple capability and plugin on every iPhone build', () => {
    for (const env of [{}, { APPLE_SIGN_IN: 'on' }]) {
      const c = build(env);
      expect(c.ios?.usesAppleSignIn).toBe(true);
      expect(c.plugins).toContain('expo-apple-authentication');
    }
  });

  it('leaves the Apple button flag out until APPLE_SIGN_IN=on', () => {
    for (const env of [
      {},
      { APPLE_SIGN_IN: 'off' },
      { APPLE_SIGN_IN: '1' },
      { APPLE_SIGN_IN: '' },
    ]) {
      expect(build(env).extra).not.toHaveProperty('appleSignIn');
    }
    expect(build({ APPLE_SIGN_IN: 'on' }).extra?.appleSignIn).toBe(true);
  });

  it('leaves the Google plugin and ids out until they are set', () => {
    const c = build();
    expect(c.plugins?.some((p) => Array.isArray(p) && String(p[0]).includes('google-signin'))).toBe(
      false,
    );
    expect(c.extra).not.toHaveProperty('google');
  });

  it('adds the Google plugin with its iOS URL scheme only when that is set', () => {
    const scheme = 'com.googleusercontent.apps.test';
    const plugin = build({ GOOGLE_IOS_URL_SCHEME: scheme }).plugins?.find(
      (p) => Array.isArray(p) && p[0] === '@react-native-google-signin/google-signin',
    );
    expect(plugin).toEqual(['@react-native-google-signin/google-signin', { iosUrlScheme: scheme }]);
  });

  it('passes the Google client ids to the app, leaving out any that are unset', () => {
    expect(
      build({
        GOOGLE_WEB_CLIENT_ID: 'web',
        GOOGLE_IOS_CLIENT_ID: 'ios',
        GOOGLE_IOS_URL_SCHEME: 'com.googleusercontent.apps.x',
      }).extra?.google,
    ).toEqual({ webClientId: 'web', iosClientId: 'ios' });
    expect(build({ GOOGLE_WEB_CLIENT_ID: 'web' }).extra?.google).toEqual({ webClientId: 'web' });
  });

  it('keeps the production App Attest entitlement alongside', () => {
    const c = build({
      APP_VARIANT: 'production',
      EXPO_PUBLIC_SUPABASE_URL: PROD_URL,
    });
    expect(c.ios?.usesAppleSignIn).toBe(true);
    expect(c.ios?.entitlements).toEqual({
      'com.apple.developer.devicecheck.appattest-environment': 'production',
    });
  });
});

describe('Google sign-in on iPhone', () => {
  it('refuses a build with the iOS client id but no URL scheme (the SDK would crash)', () => {
    expect(() => build({ GOOGLE_IOS_CLIENT_ID: 'ios-id' })).toThrow(
      'GOOGLE_IOS_URL_SCHEME is required when GOOGLE_IOS_CLIENT_ID is set.',
    );
    try {
      build({ GOOGLE_IOS_CLIENT_ID: 'ios-secret-id' });
    } catch (e) {
      expect((e as Error).message).not.toContain('ios-secret-id');
    }
  });

  it('accepts both together on a development build', () => {
    expect(() =>
      build({
        GOOGLE_IOS_CLIENT_ID: 'ios-id',
        GOOGLE_IOS_URL_SCHEME: 'com.googleusercontent.apps.x',
      }),
    ).not.toThrow();
  });

  describe('needs Sign in with Apple beside it on release builds (App Review 4.8)', () => {
    const google = {
      GOOGLE_IOS_CLIENT_ID: 'ios-id',
      GOOGLE_IOS_URL_SCHEME: 'com.googleusercontent.apps.x',
      EXPO_PUBLIC_SUPABASE_URL: PROD_URL,
    };

    it.each(['preview', 'production'])('refuses %s without APPLE_SIGN_IN=on', (APP_VARIANT) => {
      expect(() => build({ ...google, APP_VARIANT })).toThrow(
        'Google sign-in on iPhone needs Sign in with Apple too: set APPLE_SIGN_IN=on',
      );
    });

    it.each(['preview', 'production'])('accepts %s with APPLE_SIGN_IN=on', (APP_VARIANT) => {
      expect(() => build({ ...google, APP_VARIANT, APPLE_SIGN_IN: 'on' })).not.toThrow();
    });

    it('leaves a development build alone', () => {
      expect(() => build(google)).not.toThrow();
    });
  });

  describe('crash reports', () => {
    const sentryPlugin = (c: ExpoConfig) =>
      c.plugins?.find((p) => Array.isArray(p) && p[0] === '@sentry/react-native');

    it('is off with no Sentry variables', () => {
      const c = build();
      expect(sentryPlugin(c)).toBeUndefined();
      expect(c.extra).not.toHaveProperty('sentryDsn');
    });

    it('adds the plugin only with both an org and a project', () => {
      expect(sentryPlugin(build({ SENTRY_ORG: 'o' }))).toBeUndefined();
      expect(sentryPlugin(build({ SENTRY_PROJECT: 'p' }))).toBeUndefined();
      expect(sentryPlugin(build({ SENTRY_ORG: 'o', SENTRY_PROJECT: 'p' }))).toEqual([
        '@sentry/react-native',
        { organization: 'o', project: 'p', disableAutoUpload: true },
      ]);
    });

    it('uploads source maps only with an auth token, and never stores the token', () => {
      const c = build({ SENTRY_ORG: 'o', SENTRY_PROJECT: 'p', SENTRY_AUTH_TOKEN: 'secret' });
      expect(sentryPlugin(c)).toEqual([
        '@sentry/react-native',
        { organization: 'o', project: 'p', disableAutoUpload: false },
      ]);
      expect(JSON.stringify(c)).not.toContain('secret');
    });

    it('passes the DSN through extra, and never the auth token', () => {
      const c = build({
        SENTRY_DSN: 'https://k@o.ingest.sentry.io/1',
        SENTRY_AUTH_TOKEN: 'secret',
      });
      expect(c.extra?.sentryDsn).toBe('https://k@o.ingest.sentry.io/1');
      expect(JSON.stringify(c)).not.toContain('secret');
    });
  });
});
