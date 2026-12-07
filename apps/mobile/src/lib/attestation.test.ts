import { Platform } from 'react-native';
import { attestDevice } from '@finalmeal/api';
import type { FinalMealClient } from '@finalmeal/api';
import { __resetAttestationForTests, attestOncePerLaunch } from './attestation';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  attestDevice: jest.fn(),
}));
const mockAttest = jest.mocked(attestDevice);
const client = { fake: 'client' } as unknown as FinalMealClient;
const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

describe('attestOncePerLaunch', () => {
  const originalOS = Platform.OS;
  beforeEach(() => {
    jest.resetAllMocks();
    mockAttest.mockResolvedValue('unsupported');
    __resetAttestationForTests();
    setOS('ios');
  });
  afterAll(() => setOS(originalOS));

  it('calls once per person per launch, with no token, and again for a new person', () => {
    attestOncePerLaunch(client, 'u1');
    attestOncePerLaunch(client, 'u1');
    expect(mockAttest).toHaveBeenCalledTimes(1);
    expect(mockAttest).toHaveBeenCalledWith(client, 'ios', null);
    attestOncePerLaunch(client, 'u2');
    expect(mockAttest).toHaveBeenCalledTimes(2);
  });

  it('uses the android platform on Android', () => {
    setOS('android');
    attestOncePerLaunch(client, 'u1');
    expect(mockAttest).toHaveBeenCalledWith(client, 'android', null);
  });

  it('never calls on web', () => {
    setOS('web');
    attestOncePerLaunch(client, 'u1');
    expect(mockAttest).not.toHaveBeenCalled();
  });

  it('swallows a rejection (no unhandled rejection) and a synchronous throw', async () => {
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      mockAttest.mockRejectedValueOnce(new Error('offline'));
      expect(() => attestOncePerLaunch(client, 'u1')).not.toThrow();
      await new Promise((resolve) => setImmediate(resolve));
      await new Promise((resolve) => setImmediate(resolve));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
    mockAttest.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => attestOncePerLaunch(client, 'u2')).not.toThrow();
    expect(mockAttest).toHaveBeenCalledTimes(2);
  });
});
