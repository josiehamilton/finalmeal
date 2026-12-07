import { Platform } from 'react-native';
import { attestDevice } from '@finalmeal/api';
import type { FinalMealClient } from '@finalmeal/api';

/** People already attested in this app launch. */
const attested = new Set<string>();

/**
 * Tells the server this device exists, at most once per person per app launch. Expo Go has no App
 * Attest or Play Integrity, so the token is null: production records that as `unsupported`, while
 * a local stack's `dev` verifier passes every device. Phase 8 passes a real token from a
 * development build. Silent: every failure is swallowed, and web never calls. Fire and forget.
 */
export function attestOncePerLaunch(client: FinalMealClient, userId: string): void {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  if (attested.has(userId)) return;
  attested.add(userId);
  try {
    attestDevice(client, Platform.OS, null).catch(() => {});
  } catch {
    // Never in the person's way.
  }
}

/** For tests. */
export function __resetAttestationForTests(): void {
  attested.clear();
}
