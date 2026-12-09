import { beforeEach, describe, expect, it, vi } from 'vitest';
import { scrubBreadcrumb, scrubEvent } from '@finalmeal/core';

const init = vi.fn();
vi.mock('@sentry/nextjs', () => ({ init: (...a: unknown[]) => init(...a) }));

import { initCrashReports } from './crash-reports';

beforeEach(() => init.mockClear());

describe('initCrashReports (web)', () => {
  it('does nothing without a DSN', () => {
    expect(initCrashReports(undefined, 'production')).toBe(false);
    expect(initCrashReports('', 'production')).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });

  it('starts Sentry with the scrubber and no personal data', () => {
    expect(initCrashReports('https://k@o.ingest.sentry.io/2', 'production')).toBe(true);
    expect(init).toHaveBeenCalledWith({
      dsn: 'https://k@o.ingest.sentry.io/2',
      environment: 'production',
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
  });

  it('defaults the environment to development', () => {
    initCrashReports('https://k@o.ingest.sentry.io/2', undefined);
    expect(init.mock.calls[0][0].environment).toBe('development');
  });

  it('never records a sign-in code from the callback page', () => {
    initCrashReports('https://k@o.ingest.sentry.io/2', 'production');
    const beforeSend = init.mock.calls[0][0].beforeSend as typeof scrubEvent;
    const out = beforeSend({
      request: {
        url: 'https://finalmeal.app/auth/callback?code=ONE-TIME',
        query_string: 'code=ONE-TIME',
      },
    });
    expect(JSON.stringify(out)).not.toContain('ONE-TIME');
  });
});
