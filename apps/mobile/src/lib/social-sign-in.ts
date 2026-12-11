import * as AppleAuthentication from 'expo-apple-authentication';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { ApiError, signInWithIdToken } from '@finalmeal/api';
import type { FinalMealClient } from '@finalmeal/api';

/** The names Apple shares on a person's first sign-in with it (never again), when it shares any. */
export interface AppleNames {
  givenName: string | null;
  familyName: string | null;
}

interface GoogleConfig {
  webClientId?: string;
  iosClientId?: string;
}

function googleConfig(): GoogleConfig {
  const google: unknown = Constants.expoConfig?.extra?.google;
  return typeof google === 'object' && google !== null ? (google as GoogleConfig) : {};
}

const failed = () => new ApiError('Sign-in failed', 'sign_in_failed');

/** True on an iPhone build made with `APPLE_SIGN_IN=on` (`extra.appleSignIn`) whose system offers Sign in with Apple. */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  if (Constants.expoConfig?.extra?.appleSignIn !== true) return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

/** True once the build has the Google client ids it needs (the iOS one only matters on iPhone). */
export function isGoogleSignInAvailable(): boolean {
  const { webClientId, iosClientId } = googleConfig();
  return Boolean(webClientId) && (Platform.OS !== 'ios' || Boolean(iosClientId));
}

function randomNonce(): string {
  return Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Apple's sheet, then Supabase. Apple gets the SHA-256 of a random nonce and Supabase the raw one,
 * so a token cannot be replayed. Cancelling is 'cancelled' and never touches Supabase.
 */
export async function signInWithApple(client: FinalMealClient): Promise<AppleNames | 'cancelled'> {
  const rawNonce = randomNonce();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (e) {
    if ((e as { code?: string } | null)?.code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    throw failed();
  }
  if (!credential.identityToken) throw failed();
  await signInWithIdToken(client, {
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  return {
    givenName: credential.fullName?.givenName ?? null,
    familyName: credential.fullName?.familyName ?? null,
  };
}

/**
 * For deleting an Apple account: opens Apple's sheet with no scopes and returns its one-time
 * authorization code, which the server uses to revoke the sign-in. 'cancelled' means the person
 * backed out. null means there is nothing to send (Android, a build without Apple sign-in, any
 * other Apple error, or no code), and the deletion goes ahead without revoking.
 */
export async function appleAuthorizationCodeForDeletion(): Promise<string | 'cancelled' | null> {
  if (!(await isAppleSignInAvailable())) return null;
  try {
    const credential = await AppleAuthentication.signInAsync({});
    return credential.authorizationCode || null;
  } catch (e) {
    if ((e as { code?: string } | null)?.code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    return null;
  }
}

const GOOGLE_SIGN_OUT_TIMEOUT_MS = 3000;

let googleConfigured = false;

/** Test only: forgets that the Google SDK was configured. */
export function resetGoogleConfiguredForTests(): void {
  googleConfigured = false;
}

/**
 * Google's sheet, then Supabase. Cancelling is 'cancelled' and never touches Supabase. The app only
 * uses the ID token, so the Google SDK's own session is always ended afterwards; otherwise on a
 * shared phone the next person could be signed in as the previous one with no account chooser.
 */
export async function signInWithGoogle(
  client: FinalMealClient,
): Promise<'signed-in' | 'cancelled'> {
  if (!isGoogleSignInAvailable()) throw failed();
  try {
    let idToken: string | null;
    try {
      if (!googleConfigured) {
        const { webClientId, iosClientId } = googleConfig();
        GoogleSignin.configure({ webClientId, iosClientId });
        googleConfigured = true;
      }
      if (Platform.OS === 'android') await GoogleSignin.hasPlayServices();
      const response = await GoogleSignin.signIn();
      if (response.type === 'cancelled') return 'cancelled';
      idToken = response.data.idToken;
    } catch {
      throw failed();
    }
    if (!idToken) throw failed();
    await signInWithIdToken(client, { provider: 'google', token: idToken });
    return 'signed-in';
  } finally {
    // Bounded: a native call that never settles must not leave the buttons disabled.
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      GoogleSignin.signOut().catch(() => {}),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, GOOGLE_SIGN_OUT_TIMEOUT_MS);
      }),
    ]);
    clearTimeout(timer);
  }
}
