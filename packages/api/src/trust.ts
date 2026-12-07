import type { FinalMealClient } from './client';
import { ApiError, isFetchFailure } from './errors';

/** What the device check said. Silent in the app: nothing shows it to the person. */
export type AttestationResult = 'passed' | 'failed' | 'unsupported';

/**
 * Asks the server to check this device and record the answer (one input to earning trust). Safe
 * to repeat: a device that already passed today adds nothing. `token` is the platform's
 * attestation token once real checks exist (Phase 8); local stacks accept null.
 */
export async function attestDevice(
  client: FinalMealClient,
  platform: 'ios' | 'android',
  token?: string | null,
): Promise<AttestationResult> {
  const { data, error } = await client.functions.invoke('attest-device', {
    body: { platform, token: token ?? null },
  });
  if (error) {
    const lostNetwork =
      error.name === 'FunctionsFetchError' || isFetchFailure(`${error.name}: ${error.message}`);
    throw new ApiError(error.message, lostNetwork ? 'network' : 'unknown');
  }
  const result = (data as { result?: unknown } | null)?.result;
  if (result === 'passed' || result === 'failed' || result === 'unsupported') return result;
  throw new ApiError('attest-device gave no result', 'unknown');
}
