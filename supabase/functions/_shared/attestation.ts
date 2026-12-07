// Device-attestation verifiers for the attest-device Edge Function. No Deno APIs in this file, so
// it can be imported and tested anywhere. Real App Attest / Play Integrity checks need
// development builds and come in Phase 8; until then a local stack accepts every device (`dev`)
// and a hosted project reports `unsupported` (`none`), so nobody is trusted by a fake check.
import { isLocalStack } from './geocoder.ts';

export type AttestationResult = 'passed' | 'failed' | 'unsupported';

export interface Verifier {
  name: 'dev' | 'none';
  verify(input: { platform: string; token: string | null }): Promise<AttestationResult>;
}

export const devVerifier: Verifier = {
  name: 'dev',
  verify: () => Promise.resolve('passed'),
};

export const noneVerifier: Verifier = {
  name: 'none',
  verify: () => Promise.resolve('unsupported'),
};

const warned = new Set<string>();
function warnOnce(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(message);
}

/**
 * Chooses the verifier from the ATTESTATION_VERIFIER secret. Unset: `dev` on a local stack,
 * `none` elsewhere. `dev` on a hosted stack gives `none` with one warning.
 */
export function verifierFromEnv(env: {
  ATTESTATION_VERIFIER?: string;
  SUPABASE_URL?: string;
}): Verifier {
  const local = isLocalStack(env.SUPABASE_URL);
  const name = (env.ATTESTATION_VERIFIER ?? '').trim().toLowerCase();
  if (name === '') return local ? devVerifier : noneVerifier;
  if (name === 'dev') {
    if (local) return devVerifier;
    warnOnce('The dev attestation verifier only runs on a local stack; using none');
    return noneVerifier;
  }
  if (name !== 'none') warnOnce(`Unknown ATTESTATION_VERIFIER "${name}"; using none`);
  return noneVerifier;
}
