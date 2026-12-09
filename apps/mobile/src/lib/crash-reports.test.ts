import { scrubBreadcrumb, scrubEvent } from '@finalmeal/core';

const mockInit = jest.fn();
const mockSetUser = jest.fn();
jest.mock('@sentry/react-native', () => ({
  init: (...a: unknown[]) => mockInit(...a),
  setUser: (...a: unknown[]) => mockSetUser(...a),
  wrap: (c: unknown) => c,
}));

let mockExtra: Record<string, unknown> | undefined;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: mockExtra };
    },
  },
}));

import { initCrashReports, setCrashUser } from './crash-reports';

beforeEach(() => {
  jest.clearAllMocks();
  mockExtra = undefined;
});

describe('initCrashReports', () => {
  it('does nothing without a DSN', () => {
    mockExtra = { appVariant: 'production' };
    expect(initCrashReports()).toBe(false);
    expect(mockInit).not.toHaveBeenCalled();
  });

  it('starts Sentry with the scrubber and no personal data when there is a DSN', () => {
    mockExtra = { sentryDsn: 'https://k@o.ingest.sentry.io/1', appVariant: 'preview' };
    expect(initCrashReports()).toBe(true);
    expect(mockInit).toHaveBeenCalledWith({
      dsn: 'https://k@o.ingest.sentry.io/1',
      environment: 'preview',
      sendDefaultPii: false,
      tracesSampleRate: 0,
      beforeSend: scrubEvent,
      beforeBreadcrumb: scrubBreadcrumb,
    });
  });

  it('records no session replay', () => {
    mockExtra = { sentryDsn: 'https://k@o.ingest.sentry.io/1' };
    initCrashReports();
    const options = mockInit.mock.calls[0][0] as Record<string, unknown>;
    expect(options.replaysSessionSampleRate).toBeUndefined();
    expect(options.integrations).toBeUndefined();
    expect(options.environment).toBe('development');
  });
});

describe('start-up failure', () => {
  it('returns false when Sentry throws', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockExtra = { sentryDsn: 'https://k@o.ingest.sentry.io/1' };
    mockInit.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(initCrashReports()).toBe(false);
    warn.mockRestore();
  });
});

describe('setCrashUser', () => {
  it('sets only the profile id once started, and clears on sign-out', () => {
    mockExtra = { sentryDsn: 'https://k@o.ingest.sentry.io/1' };
    initCrashReports();
    setCrashUser('p1');
    expect(mockSetUser).toHaveBeenLastCalledWith({ id: 'p1' });
    setCrashUser(null);
    expect(mockSetUser).toHaveBeenLastCalledWith(null);
  });

  it('does nothing when reporting is off', () => {
    mockExtra = {};
    setCrashUser('p1');
    expect(mockSetUser).not.toHaveBeenCalled();
  });
});
