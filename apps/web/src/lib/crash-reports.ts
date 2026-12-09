import { scrubBreadcrumb, scrubEvent } from '@finalmeal/core';
import * as Sentry from '@sentry/nextjs';

export const DATA_COLLECTION_OFF = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
};

/**
 * Starts crash reports when there is a DSN; without one nothing starts. No default PII, no
 * traces, no session replay, and every event and breadcrumb goes through the shared scrubber
 * (and `urlQueryParams` is off; the scrubber also drops the query string, so the one-time `/auth/callback?code=…` is never sent).
 */
export function initCrashReports(
  dsn: string | undefined,
  environment: string | undefined,
): boolean {
  if (!dsn) return false;
  try {
    Sentry.init({
      dsn,
      environment: environment || 'development',
      // @sentry/nextjs 11 replaced `sendDefaultPii` with `dataCollection`. Every category the 11.24
      // options type has is set to off, because several default to on.
      dataCollection: DATA_COLLECTION_OFF,
      tracesSampleRate: 0,
      beforeSend: scrubEvent,
      beforeBreadcrumb: scrubBreadcrumb,
    });
  } catch (e) {
    // Crash reporting must never take the page down.
    console.warn('Crash reports did not start.', e);
    return false;
  }
  return true;
}

interface AuthLike {
  onAuthStateChange(cb: (event: string, session: { user: { id: string } } | null) => void): unknown;
}

/** The only user context: the profile id (the account id), set on sign-in and cleared on sign-out. */
export function trackCrashUser(auth: AuthLike): void {
  auth.onAuthStateChange((_event, session) => {
    Sentry.setUser(session?.user.id ? { id: session.user.id } : null);
  });
}
