import { scrubBreadcrumb, scrubEvent } from '@finalmeal/core';
import * as Sentry from '@sentry/nextjs';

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
  Sentry.init({
    dsn,
    environment: environment || 'development',
    // @sentry/nextjs 11 replaced `sendDefaultPii` with `dataCollection`; every category is off.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
  return true;
}
