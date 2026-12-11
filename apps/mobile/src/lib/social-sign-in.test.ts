import * as AppleAuthentication from 'expo-apple-authentication';
import { createHash } from 'node:crypto';
import { Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { signInWithIdToken } from '@finalmeal/api';
import {
  appleAuthorizationCodeForDeletion,
  isAppleSignInAvailable,
  resetGoogleConfiguredForTests,
  isGoogleSignInAvailable,
  signInWithApple,
  signInWithGoogle,
} from './social-sign-in';

let mockExtra: Record<string, unknown> | undefined;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: mockExtra };
    },
  },
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  signInWithIdToken: jest.fn(),
}));
const mockSignIn = jest.mocked(signInWithIdToken);
const client = { fake: 'client' } as never;
const apple = jest.mocked(AppleAuthentication);
const google = jest.mocked(GoogleSignin);

function setPlatform(os: 'ios' | 'android') {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}

describe('social sign-in', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExtra = undefined;
    resetGoogleConfiguredForTests();
    google.signOut.mockResolvedValue(null);
    setPlatform('ios');
    mockSignIn.mockResolvedValue(undefined);
  });

  describe('appleAuthorizationCodeForDeletion', () => {
    beforeEach(() => {
      mockExtra = { appleSignIn: true };
      apple.isAvailableAsync.mockResolvedValue(true);
    });

    it('opens the sheet with no scopes and returns the code', async () => {
      apple.signInAsync.mockResolvedValue({ authorizationCode: 'code-1' } as never);
      await expect(appleAuthorizationCodeForDeletion()).resolves.toBe('code-1');
      expect(apple.signInAsync).toHaveBeenCalledWith({});
    });

    it('is cancelled when the sheet is cancelled', async () => {
      apple.signInAsync.mockRejectedValue({ code: 'ERR_REQUEST_CANCELED' });
      await expect(appleAuthorizationCodeForDeletion()).resolves.toBe('cancelled');
    });

    it('is null on another Apple error or when no code comes back', async () => {
      apple.signInAsync.mockRejectedValue(new Error('boom'));
      await expect(appleAuthorizationCodeForDeletion()).resolves.toBeNull();
      apple.signInAsync.mockResolvedValue({ authorizationCode: null } as never);
      await expect(appleAuthorizationCodeForDeletion()).resolves.toBeNull();
    });

    it('is null, without opening the sheet, on Android or a build without Apple sign-in', async () => {
      setPlatform('android');
      await expect(appleAuthorizationCodeForDeletion()).resolves.toBeNull();
      setPlatform('ios');
      mockExtra = {};
      await expect(appleAuthorizationCodeForDeletion()).resolves.toBeNull();
      expect(apple.signInAsync).not.toHaveBeenCalled();
    });
  });

  describe('isAppleSignInAvailable', () => {
    it('is true on iOS when the build turns it on and the system says so', async () => {
      mockExtra = { appleSignIn: true };
      apple.isAvailableAsync.mockResolvedValue(true);
      await expect(isAppleSignInAvailable()).resolves.toBe(true);
    });
    it('is false without the build flag, and never asks the system', async () => {
      apple.isAvailableAsync.mockResolvedValue(true);
      await expect(isAppleSignInAvailable()).resolves.toBe(false);
      mockExtra = { appleSignIn: false };
      await expect(isAppleSignInAvailable()).resolves.toBe(false);
      expect(apple.isAvailableAsync).not.toHaveBeenCalled();
    });
    it('is false when the system says no, and never asks on Android', async () => {
      mockExtra = { appleSignIn: true };
      apple.isAvailableAsync.mockResolvedValue(false);
      await expect(isAppleSignInAvailable()).resolves.toBe(false);
      setPlatform('android');
      apple.isAvailableAsync.mockClear();
      await expect(isAppleSignInAvailable()).resolves.toBe(false);
      expect(apple.isAvailableAsync).not.toHaveBeenCalled();
    });
    it('is false when asking throws', async () => {
      mockExtra = { appleSignIn: true };
      apple.isAvailableAsync.mockRejectedValue(new Error('no'));
      await expect(isAppleSignInAvailable()).resolves.toBe(false);
    });
  });

  describe('isGoogleSignInAvailable', () => {
    it('is false when nothing is configured', () => {
      expect(isGoogleSignInAvailable()).toBe(false);
    });
    it('needs the web client id, and on iOS the iOS one too', () => {
      mockExtra = { google: { webClientId: 'web' } };
      expect(isGoogleSignInAvailable()).toBe(false);
      mockExtra = { google: { webClientId: 'web', iosClientId: 'ios' } };
      expect(isGoogleSignInAvailable()).toBe(true);
      setPlatform('android');
      mockExtra = { google: { webClientId: 'web' } };
      expect(isGoogleSignInAvailable()).toBe(true);
      mockExtra = { google: { iosClientId: 'ios' } };
      expect(isGoogleSignInAvailable()).toBe(false);
    });
  });

  describe('signInWithApple', () => {
    it('hashes the nonce for Apple and sends the raw one to Supabase', async () => {
      apple.signInAsync.mockResolvedValue({
        identityToken: 'apple-id-token',
        fullName: { givenName: 'Josie', familyName: 'Hamilton' },
      } as never);
      const result = await signInWithApple(client);
      expect(result).toEqual({ givenName: 'Josie', familyName: 'Hamilton' });
      const options = apple.signInAsync.mock.calls[0]![0]!;
      expect(options.requestedScopes).toEqual([0, 1]);
      const sent = mockSignIn.mock.calls[0]![1];
      expect(sent).toMatchObject({ provider: 'apple', token: 'apple-id-token' });
      expect(sent.nonce).toMatch(/^[0-9a-f]{64}$/);
      expect(options.nonce).toBe(createHash('sha256').update(sent.nonce!).digest('hex'));
      expect(options.nonce).not.toBe(sent.nonce);
    });

    it('uses a fresh nonce each time', async () => {
      apple.signInAsync.mockResolvedValue({ identityToken: 't', fullName: null } as never);
      await signInWithApple(client);
      await signInWithApple(client);
      expect(mockSignIn.mock.calls[0]![1].nonce).not.toBe(mockSignIn.mock.calls[1]![1].nonce);
    });

    it('returns empty names when Apple gave none (a later sign-in)', async () => {
      apple.signInAsync.mockResolvedValue({ identityToken: 't', fullName: null } as never);
      await expect(signInWithApple(client)).resolves.toEqual({ givenName: null, familyName: null });
    });

    it('is cancelled, with no Supabase call, when the person cancels', async () => {
      apple.signInAsync.mockRejectedValue(
        Object.assign(new Error('cancelled'), { code: 'ERR_REQUEST_CANCELED' }),
      );
      await expect(signInWithApple(client)).resolves.toBe('cancelled');
      expect(mockSignIn).not.toHaveBeenCalled();
    });

    it('fails with sign_in_failed when Apple sends no token', async () => {
      apple.signInAsync.mockResolvedValue({ identityToken: null, fullName: null } as never);
      await expect(signInWithApple(client)).rejects.toMatchObject({ code: 'sign_in_failed' });
      expect(mockSignIn).not.toHaveBeenCalled();
    });

    it('fails with sign_in_failed when the sheet itself errors', async () => {
      apple.signInAsync.mockRejectedValue(Object.assign(new Error('x'), { code: 'ERR_OTHER' }));
      await expect(signInWithApple(client)).rejects.toMatchObject({ code: 'sign_in_failed' });
    });

    it('passes a Supabase failure on', async () => {
      apple.signInAsync.mockResolvedValue({ identityToken: 't', fullName: null } as never);
      mockSignIn.mockRejectedValue(new Error('nope'));
      await expect(signInWithApple(client)).rejects.toThrow('nope');
    });
  });

  describe('signInWithGoogle', () => {
    beforeEach(() => {
      mockExtra = { google: { webClientId: 'web', iosClientId: 'ios' } };
    });

    it('configures once, signs in and sends the id token', async () => {
      google.signIn.mockResolvedValue({ type: 'success', data: { idToken: 'g-token' } } as never);
      await expect(signInWithGoogle(client)).resolves.toBe('signed-in');
      await signInWithGoogle(client);
      expect(google.configure).toHaveBeenCalledTimes(1);
      expect(google.configure).toHaveBeenCalledWith({ webClientId: 'web', iosClientId: 'ios' });
      expect(google.hasPlayServices).not.toHaveBeenCalled();
      expect(mockSignIn).toHaveBeenCalledWith(client, { provider: 'google', token: 'g-token' });
    });

    it('checks Play services on Android', async () => {
      setPlatform('android');
      google.signIn.mockResolvedValue({ type: 'success', data: { idToken: 't' } } as never);
      await signInWithGoogle(client);
      expect(google.hasPlayServices).toHaveBeenCalled();
    });

    it('is cancelled, with no Supabase call, when the person cancels', async () => {
      google.signIn.mockResolvedValue({ type: 'cancelled', data: null } as never);
      await expect(signInWithGoogle(client)).resolves.toBe('cancelled');
      expect(mockSignIn).not.toHaveBeenCalled();
      expect(google.signOut).toHaveBeenCalledTimes(1);
    });

    it('ends the Google session after a successful sign-in, so the chooser shows next time', async () => {
      google.signIn.mockResolvedValue({ type: 'success', data: { idToken: 't' } } as never);
      await signInWithGoogle(client);
      expect(google.signOut).toHaveBeenCalledTimes(1);
      expect(google.signOut.mock.invocationCallOrder[0]).toBeGreaterThan(
        mockSignIn.mock.invocationCallOrder[0]!,
      );
    });

    it('ends the Google session when the token exchange fails', async () => {
      google.signIn.mockResolvedValue({ type: 'success', data: { idToken: 't' } } as never);
      mockSignIn.mockRejectedValue(new Error('nope'));
      await expect(signInWithGoogle(client)).rejects.toThrow('nope');
      expect(google.signOut).toHaveBeenCalledTimes(1);
    });

    it('ends the Google session when signIn itself throws', async () => {
      google.signIn.mockRejectedValue(new Error('x'));
      await expect(signInWithGoogle(client)).rejects.toMatchObject({ code: 'sign_in_failed' });
      expect(google.signOut).toHaveBeenCalledTimes(1);
    });

    it('does not wait for ever on a Google signOut that never settles', async () => {
      jest.useFakeTimers();
      try {
        google.signIn.mockResolvedValue({ type: 'success', data: { idToken: 't' } } as never);
        google.signOut.mockReturnValue(new Promise(() => {}));
        const done = signInWithGoogle(client);
        await jest.advanceTimersByTimeAsync(3100);
        await expect(done).resolves.toBe('signed-in');
      } finally {
        jest.useRealTimers();
      }
    });

    it('does not fail the sign-in when ending the Google session fails', async () => {
      google.signIn.mockResolvedValue({ type: 'success', data: { idToken: 't' } } as never);
      google.signOut.mockRejectedValue(new Error('x'));
      await expect(signInWithGoogle(client)).resolves.toBe('signed-in');
    });

    it('fails with sign_in_failed without a token or when the sheet throws', async () => {
      google.signIn.mockResolvedValue({ type: 'success', data: { idToken: null } } as never);
      await expect(signInWithGoogle(client)).rejects.toMatchObject({ code: 'sign_in_failed' });
      google.signIn.mockRejectedValue(new Error('x'));
      await expect(signInWithGoogle(client)).rejects.toMatchObject({ code: 'sign_in_failed' });
    });

    it('fails with sign_in_failed when Google is not configured', async () => {
      mockExtra = undefined;
      await expect(signInWithGoogle(client)).rejects.toMatchObject({ code: 'sign_in_failed' });
    });
  });
});
