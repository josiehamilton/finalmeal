import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { attestDevice, getAttestationChallenge } from '@finalmeal/api';
import type { FinalMealClient } from '@finalmeal/api';

type AppIntegrityModule = typeof import('@expo/app-integrity');

/** People already attested (or being attested) in this app launch. */
const attested = new Set<string>();
/** The Play Integrity provider is prepared once per launch. */
let providerPrepared: Promise<void> | null = null;

// SecureStore keys may hold only letters, digits, ".", "-" and "_".
const passedKey = (userId: string) => `attest.passed.${userId}`;
const keyIdKey = (userId: string) => `attest.key.${userId}`;

/** The native module, or null in a stale build that doesn't include it (then: unsupported). */
function loadAppIntegrity(): AppIntegrityModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@expo/app-integrity') as AppIntegrityModule;
  } catch {
    return null;
  }
}

function playCloudProjectNumber(): string | null {
  const value: unknown = Constants.expoConfig?.extra?.playCloudProjectNumber;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * The stored App Attest key lives only from `generateKeyAsync` until `attestKeyAsync` settles
 * (Apple attests a key once). A key left by a launch that stopped before that is reused.
 */
async function attestIos(
  AppIntegrity: AppIntegrityModule,
  userId: string,
  challenge: string,
): Promise<{ token: string | null; keyId?: string }> {
  let keyId = await SecureStore.getItemAsync(keyIdKey(userId));
  if (!keyId) {
    keyId = await AppIntegrity.generateKeyAsync();
    await SecureStore.setItemAsync(keyIdKey(userId), keyId);
  }
  try {
    return { token: await AppIntegrity.attestKeyAsync(keyId, challenge), keyId };
  } catch {
    return { token: null, keyId };
  } finally {
    await SecureStore.deleteItemAsync(keyIdKey(userId)).catch(() => {});
  }
}

async function attestAndroid(AppIntegrity: AppIntegrityModule, challenge: string) {
  const number = playCloudProjectNumber();
  if (!number) return { token: null };
  providerPrepared ??= AppIntegrity.prepareIntegrityTokenProviderAsync(number).catch((error) => {
    providerPrepared = null;
    throw error;
  });
  await providerPrepared;
  return { token: await AppIntegrity.requestIntegrityCheckAsync(challenge) };
}

async function attest(client: FinalMealClient, userId: string, platform: 'ios' | 'android') {
  if ((await SecureStore.getItemAsync(passedKey(userId))) !== null) return;
  const challenge = await getAttestationChallenge(client);
  const AppIntegrity = loadAppIntegrity();
  let proof: { token: string | null; keyId?: string } = { token: null };
  if (AppIntegrity) {
    try {
      if (platform === 'ios') {
        if (AppIntegrity.isSupported) proof = await attestIos(AppIntegrity, userId, challenge);
      } else {
        proof = await attestAndroid(AppIntegrity, challenge);
      }
    } catch {
      proof = { token: null };
    }
  }
  const extra = proof.keyId ? { challenge, keyId: proof.keyId } : { challenge };
  const result = await attestDevice(client, platform, proof.token, extra);
  if (result === 'passed') await SecureStore.setItemAsync(passedKey(userId), '1');
}

/**
 * Tells the server this device is genuine, at most once per person per app launch, and not again
 * once it passed. iPhone uses App Attest and Android Play Integrity (through `@expo/app-integrity`);
 * a simulator, an unconfigured Android build or a stale build sends no token, which production
 * records as `unsupported` and a local stack's `dev` verifier passes. Silent: every failure
 * (including the server's challenge limit) is swallowed and tried again next launch. Web never
 * calls. Fire and forget.
 */
export function attestOncePerLaunch(client: FinalMealClient, userId: string): void {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  if (attested.has(userId)) return;
  attested.add(userId);
  try {
    attest(client, userId, Platform.OS).catch((error: unknown) => {
      if (__DEV__) console.warn('device check skipped', (error as { code?: string })?.code);
    });
  } catch {
    // Never in the person's way.
  }
}

/**
 * Forgets this person's device-check state on this phone: the "passed" mark and any half-made App
 * Attest key. Called on sign-out and when the account is deleted, so nothing about them stays in
 * SecureStore, and the next person to sign in here is checked afresh. Never throws.
 */
export async function forgetAttestation(userId: string): Promise<void> {
  attested.delete(userId);
  await Promise.all(
    [passedKey(userId), keyIdKey(userId)].map((key) =>
      SecureStore.deleteItemAsync(key).catch(() => {}),
    ),
  );
}

/** For tests: a new app launch (SecureStore is kept). */
export function __resetAttestationForTests(): void {
  attested.clear();
  providerPrepared = null;
}
