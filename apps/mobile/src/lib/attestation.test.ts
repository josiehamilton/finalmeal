import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as AppIntegrity from '@expo/app-integrity';
import { attestDevice, getAttestationChallenge } from '@finalmeal/api';
import type { FinalMealClient } from '@finalmeal/api';
import { __resetAttestationForTests, attestOncePerLaunch, forgetAttestation } from './attestation';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  attestDevice: jest.fn(),
  getAttestationChallenge: jest.fn(),
}));
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});
const mockConstants: { expoConfig: { extra?: { playCloudProjectNumber?: string } } } = {
  expoConfig: { extra: {} },
};
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mockConstants.expoConfig;
    },
  },
}));

const mockAttest = jest.mocked(attestDevice);
const mockChallenge = jest.mocked(getAttestationChallenge);
// The manual mock (__mocks__/@expo/app-integrity.ts) typed as the real API's jest.fn()s; `isSupported` is writable.
const integrity = AppIntegrity as unknown as jest.Mocked<typeof AppIntegrity> & {
  isSupported: boolean;
};
const secureStore = SecureStore as unknown as { __store: Map<string, string> };
const client = { fake: 'client' } as unknown as FinalMealClient;
const setOS = (os: string) =>
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const flush = async () => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
};
const run = async (userId: string) => {
  attestOncePerLaunch(client, userId);
  await flush();
};
/** A new app launch: the in-memory state resets, SecureStore stays. */
const relaunch = () => __resetAttestationForTests();

describe('attestOncePerLaunch', () => {
  const originalOS = Platform.OS;
  beforeEach(() => {
    jest.clearAllMocks();
    secureStore.__store.clear();
    __resetAttestationForTests();
    setOS('ios');
    mockConstants.expoConfig = { extra: {} };
    integrity.isSupported = true;
    integrity.generateKeyAsync.mockResolvedValue('key-1');
    integrity.attestKeyAsync.mockResolvedValue('attestation-1');
    integrity.prepareIntegrityTokenProviderAsync.mockResolvedValue(undefined);
    integrity.requestIntegrityCheckAsync.mockResolvedValue('integrity-1');
    mockChallenge.mockResolvedValue('challenge-1');
    mockAttest.mockResolvedValue('passed');
  });
  afterAll(() => setOS(originalOS));

  describe('iPhone', () => {
    it('generates a key, attests it with the challenge and sends token, challenge and key id', async () => {
      await run('u1');
      expect(integrity.generateKeyAsync).toHaveBeenCalledTimes(1);
      expect(integrity.attestKeyAsync).toHaveBeenCalledWith('key-1', 'challenge-1');
      expect(mockAttest).toHaveBeenCalledWith(client, 'ios', 'attestation-1', {
        challenge: 'challenge-1',
        keyId: 'key-1',
      });
    });

    it('calls once per person per launch and again for a new person', async () => {
      await run('u1');
      await run('u1');
      expect(mockAttest).toHaveBeenCalledTimes(1);
      await run('u2');
      expect(mockAttest).toHaveBeenCalledTimes(2);
    });

    it('sends a null token when the device cannot attest (simulator)', async () => {
      integrity.isSupported = false;
      await run('u1');
      expect(integrity.generateKeyAsync).not.toHaveBeenCalled();
      expect(mockAttest).toHaveBeenCalledWith(client, 'ios', null, { challenge: 'challenge-1' });
    });

    it('reuses a key stored by a launch that stopped before attestKeyAsync settled', async () => {
      await SecureStore.setItemAsync('attest.key.u1', 'old-key');
      await run('u1');
      expect(integrity.generateKeyAsync).not.toHaveBeenCalled();
      expect(integrity.attestKeyAsync).toHaveBeenCalledWith('old-key', 'challenge-1');
    });

    it('deletes the key once attestKeyAsync returns, so the next launch makes a new one', async () => {
      mockAttest.mockResolvedValue('failed');
      await run('u1');
      expect(secureStore.__store.has('attest.key.u1')).toBe(false);
      relaunch();
      integrity.generateKeyAsync.mockResolvedValue('key-2');
      await run('u1');
      expect(integrity.generateKeyAsync).toHaveBeenCalledTimes(2);
      expect(integrity.attestKeyAsync).toHaveBeenLastCalledWith('key-2', 'challenge-1');
    });

    it('deletes the key when attestKeyAsync throws and still sends a null token', async () => {
      integrity.attestKeyAsync.mockRejectedValue(new Error('apple said no'));
      await run('u1');
      expect(secureStore.__store.has('attest.key.u1')).toBe(false);
      expect(mockAttest).toHaveBeenCalledWith(client, 'ios', null, {
        challenge: 'challenge-1',
        keyId: 'key-1',
      });
    });
  });

  describe('once per launch', () => {
    it('spends one challenge, one key and one check for repeated calls in the same launch', async () => {
      attestOncePerLaunch(client, 'u1');
      attestOncePerLaunch(client, 'u1');
      await flush();
      expect(mockChallenge).toHaveBeenCalledTimes(1);
      expect(integrity.generateKeyAsync).toHaveBeenCalledTimes(1);
      expect(mockAttest).toHaveBeenCalledTimes(1);
    });

    it('does not retry within the launch after a failed result', async () => {
      mockAttest.mockResolvedValue('failed');
      attestOncePerLaunch(client, 'u1');
      await flush();
      attestOncePerLaunch(client, 'u1');
      await flush();
      expect(mockChallenge).toHaveBeenCalledTimes(1);
      expect(mockAttest).toHaveBeenCalledTimes(1);
    });

    it('does not retry within the launch after a challenge error', async () => {
      mockChallenge.mockRejectedValue(new Error('attest_limit'));
      attestOncePerLaunch(client, 'u1');
      await flush();
      attestOncePerLaunch(client, 'u1');
      await flush();
      expect(mockChallenge).toHaveBeenCalledTimes(1);
    });
  });

  describe('Android', () => {
    beforeEach(() => setOS('android'));

    it('prepares the provider once per launch with the configured number', async () => {
      mockConstants.expoConfig = { extra: { playCloudProjectNumber: '123456' } };
      await run('u1');
      await run('u2');
      expect(integrity.prepareIntegrityTokenProviderAsync).toHaveBeenCalledTimes(1);
      expect(integrity.prepareIntegrityTokenProviderAsync).toHaveBeenCalledWith('123456');
      expect(integrity.requestIntegrityCheckAsync).toHaveBeenCalledWith('challenge-1');
      expect(mockAttest).toHaveBeenCalledWith(client, 'android', 'integrity-1', {
        challenge: 'challenge-1',
      });
    });

    it('prepares again after a relaunch', async () => {
      mockConstants.expoConfig = { extra: { playCloudProjectNumber: '123456' } };
      await run('u1');
      relaunch();
      await run('u2');
      expect(integrity.prepareIntegrityTokenProviderAsync).toHaveBeenCalledTimes(2);
    });

    it('retries a failed prepare for the next person and sends a null token meanwhile', async () => {
      mockConstants.expoConfig = { extra: { playCloudProjectNumber: '123456' } };
      integrity.prepareIntegrityTokenProviderAsync.mockRejectedValueOnce(new Error('play down'));
      await run('u1');
      expect(mockAttest).toHaveBeenCalledWith(client, 'android', null, {
        challenge: 'challenge-1',
      });
      await run('u2');
      expect(integrity.prepareIntegrityTokenProviderAsync).toHaveBeenCalledTimes(2);
      expect(mockAttest).toHaveBeenLastCalledWith(client, 'android', 'integrity-1', {
        challenge: 'challenge-1',
      });
    });

    it('makes no integrity call without a configured number and sends a null token', async () => {
      await run('u1');
      expect(integrity.prepareIntegrityTokenProviderAsync).not.toHaveBeenCalled();
      expect(integrity.requestIntegrityCheckAsync).not.toHaveBeenCalled();
      expect(mockAttest).toHaveBeenCalledWith(client, 'android', null, {
        challenge: 'challenge-1',
      });
    });
  });

  describe('results', () => {
    it('passed: no call next launch for that person, but another person on the phone attests', async () => {
      await run('u1');
      expect(secureStore.__store.get('attest.passed.u1')).toBe('1');
      relaunch();
      await run('u1');
      expect(mockAttest).toHaveBeenCalledTimes(1);
      await run('u2');
      expect(mockAttest).toHaveBeenCalledTimes(2);
    });

    it('failed: attests again on the next launch', async () => {
      mockAttest.mockResolvedValue('failed');
      await run('u1');
      relaunch();
      await run('u1');
      expect(mockAttest).toHaveBeenCalledTimes(2);
    });
  });

  it('uses SecureStore-safe key names', async () => {
    await run('0a1b2c3d-1111-2222-3333-444455556666');
    const keys = jest.mocked(SecureStore.setItemAsync).mock.calls.map((c) => c[0]);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) expect(key).toMatch(/^[\w.-]+$/);
    expect(keys).toContain('attest.passed.0a1b2c3d-1111-2222-3333-444455556666');
    expect(keys).toContain('attest.key.0a1b2c3d-1111-2222-3333-444455556666');
  });

  it('never calls on web', async () => {
    setOS('web');
    await run('u1');
    expect(mockChallenge).not.toHaveBeenCalled();
    expect(mockAttest).not.toHaveBeenCalled();
  });

  it('a challenge error (attest_limit or any other) sends nothing and does not throw', async () => {
    mockChallenge.mockRejectedValue(new Error('attest_limit'));
    expect(() => attestOncePerLaunch(client, 'u1')).not.toThrow();
    await flush();
    expect(mockAttest).not.toHaveBeenCalled();
    expect(integrity.attestKeyAsync).not.toHaveBeenCalled();
  });

  it('swallows a rejection and a synchronous throw (no unhandled rejection)', async () => {
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      mockAttest.mockRejectedValueOnce(new Error('offline'));
      expect(() => attestOncePerLaunch(client, 'u1')).not.toThrow();
      await flush();
      mockChallenge.mockImplementationOnce(() => {
        throw new Error('boom');
      });
      expect(() => attestOncePerLaunch(client, 'u2')).not.toThrow();
      await flush();
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('acts as unsupported when the native module is missing (stale build)', async () => {
    await jest.isolateModulesAsync(async () => {
      jest.doMock('@expo/app-integrity', () => {
        throw new Error('Cannot find native module');
      });
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const fresh: typeof import('./attestation') = require('./attestation');
        fresh.attestOncePerLaunch(client, 'u1');
        await flush();
        expect(mockAttest).toHaveBeenCalledWith(client, 'ios', null, { challenge: 'challenge-1' });
      } finally {
        // doMock outlives isolateModules: put the manual mock back for later tests.
        jest.doMock('@expo/app-integrity', () => integrity);
      }
    });
  });

  it('still uses the manual mock after the stale-build test', async () => {
    await run('u1');
    expect(integrity.generateKeyAsync).toHaveBeenCalledTimes(1);
  });
});

describe('forgetAttestation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    secureStore.__store.clear();
    __resetAttestationForTests();
  });

  it('deletes the passed mark and any half-made key for that person only', async () => {
    secureStore.__store.set('attest.passed.u1', '1');
    secureStore.__store.set('attest.key.u1', 'key-1');
    secureStore.__store.set('attest.passed.u2', '1');
    await forgetAttestation('u1');
    expect([...secureStore.__store.keys()]).toEqual(['attest.passed.u2']);
  });

  it('lets the same person be checked again in this launch, and never throws', async () => {
    setOS('android');
    mockChallenge.mockResolvedValue('challenge');
    mockAttest.mockResolvedValue('unsupported');
    await run('u1');
    expect(mockAttest).toHaveBeenCalledTimes(1);
    (SecureStore.deleteItemAsync as jest.Mock).mockRejectedValueOnce(new Error('locked'));
    await expect(forgetAttestation('u1')).resolves.toBeUndefined();
    await run('u1');
    expect(mockAttest).toHaveBeenCalledTimes(2);
  });
});
