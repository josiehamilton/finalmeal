import type { FinalMealClient } from './client';
import { ApiError, isFetchFailure, throwIfError } from './errors';

/** What the device check said. Silent in the app: nothing shows it to the person. */
export type AttestationResult = 'passed' | 'failed' | 'unsupported';

/**
 * Asks the server to check this device and record the answer (one input to earning trust). Safe
 * to repeat: a device that already passed today adds nothing. `token` is the platform's
 * attestation token (null on a local stack). With a real verifier the token comes with the
 * one-time `challenge` from `getAttestationChallenge` and, on iPhone, the App Attest `keyId`.
 */
export async function attestDevice(
  client: FinalMealClient,
  platform: 'ios' | 'android',
  token?: string | null,
  extra?: { challenge: string; keyId?: string },
): Promise<AttestationResult> {
  const body: Record<string, unknown> = { platform, token: token ?? null };
  if (extra) {
    body.challenge = extra.challenge;
    body.keyId = extra.keyId ?? null;
  }
  const { data, error } = await client.functions.invoke('attest-device', { body });
  if (error) {
    const lostNetwork =
      error.name === 'FunctionsFetchError' || isFetchFailure(`${error.name}: ${error.message}`);
    throw new ApiError(error.message, lostNetwork ? 'network' : 'unknown');
  }
  const result = (data as { result?: unknown } | null)?.result;
  if (result === 'passed' || result === 'failed' || result === 'unsupported') return result;
  throw new ApiError('attest-device gave no result', 'unknown');
}

/**
 * A fresh one-time challenge for a device check (valid 5 minutes, used once, at most 20 a day).
 * The app hands it to App Attest or Play Integrity, then sends the result to `attestDevice`.
 * Never retried: a repeat would just spend another challenge.
 */
export async function getAttestationChallenge(client: FinalMealClient): Promise<string> {
  const { data, error } = await client.rpc('issue_attestation_challenge').retry(false);
  throwIfError(error);
  if (typeof data !== 'string' || data === '') {
    throw new ApiError('issue_attestation_challenge gave no challenge', 'unknown');
  }
  return data;
}
