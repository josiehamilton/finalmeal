import { scrubBreadcrumb, scrubEvent } from '@finalmeal/core';
import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

function extraString(key: string): string | undefined {
  const value: unknown = Constants.expoConfig?.extra?.[key];
  return typeof value === 'string' && value ? value : undefined;
}

/**
 * Starts crash reports when the build has a Sentry DSN (`extra.sentryDsn`); without one nothing
 * starts. Reports carry no personal data: no default PII, no traces, no session replay, and every
 * event and breadcrumb goes through the shared scrubber first.
 */
export function initCrashReports(): boolean {
  const dsn = extraString('sentryDsn');
  if (!dsn) return false;
  try {
    Sentry.init({
      dsn,
      environment: extraString('appVariant') ?? 'development',
      sendDefaultPii: false,
      tracesSampleRate: 0,
      beforeSend: scrubEvent,
      beforeBreadcrumb: scrubBreadcrumb,
    });
  } catch (e) {
    // Crash reporting must never stop the app from opening.
    console.warn('Crash reports did not start.', e);
    return false;
  }
  return true;
}

/** The only user context: the profile id, set on sign-in and cleared (null) on sign-out. */
export function setCrashUser(profileId: string | null): void {
  if (!extraString('sentryDsn')) return;
  Sentry.setUser(profileId ? { id: profileId } : null);
}

/** Wraps the root component so render crashes are reported (identity when reporting is off). */
export const wrapWithCrashReports: typeof Sentry.wrap = (component) =>
  extraString('sentryDsn') ? Sentry.wrap(component) : component;
