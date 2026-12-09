import { beforeEach, describe, expect, it, vi } from 'vitest';
import { scrubBreadcrumb, scrubEvent } from '@finalmeal/core';

const init = vi.fn();
const setUser = vi.fn();
vi.mock('@sentry/nextjs', () => ({
  init: (...a: unknown[]) => init(...a),
  setUser: (...a: unknown[]) => setUser(...a),
}));

import { DATA_COLLECTION_OFF, initCrashReports, trackCrashUser } from './crash-reports';

beforeEach(() => {
  init.mockReset();
  setUser.mockReset();
});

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
      dataCollection: DATA_COLLECTION_OFF,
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

describe('data collection', () => {
  it('turns every category off', () => {
    expect(DATA_COLLECTION_OFF).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    });
  });
});

describe('start-up failure', () => {
  it('returns false when Sentry throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    init.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(initCrashReports('https://k@o.ingest.sentry.io/2', 'production')).toBe(false);
    warn.mockRestore();
  });
});

describe('trackCrashUser', () => {
  it('sets only the id on sign-in and clears on sign-out', () => {
    let cb: (e: string, s: { user: { id: string; email?: string } } | null) => void = () => {};
    trackCrashUser({ onAuthStateChange: (c) => void (cb = c as typeof cb) });
    cb('SIGNED_IN', { user: { id: 'p1', email: 'a@b.co' } });
    expect(setUser).toHaveBeenLastCalledWith({ id: 'p1' });
    cb('SIGNED_OUT', null);
    expect(setUser).toHaveBeenLastCalledWith(null);
  });
});
