// Device-attestation verifiers for the attest-device Edge Function. No Deno APIs in this file, so
// it can be imported and tested anywhere. Three verifiers:
//   dev  : a local stack accepts every device.
//   none : reports `unsupported`, so nobody is trusted by a fake check (hosted default).
//   real : App Attest on iPhone and Play Integrity on Android, each only when its secrets are set.
import { appAttestVerifier, type PlatformVerifier } from './app-attest.ts';
import { isLocalStack } from './geocoder.ts';
import { playIntegrityVerifier } from './play-integrity.ts';

export type AttestationResult = 'passed' | 'failed' | 'unsupported';

export interface AttestationInput {
  platform: 'ios' | 'android';
  token: string | null;
  challenge: string | null;
  keyId: string | null;
}

export interface Verifier {
  name: 'dev' | 'none' | 'real';
  verify(input: AttestationInput): Promise<{ result: AttestationResult; keyId: string | null }>;
}

export interface AttestationEnv {
  ATTESTATION_VERIFIER?: string;
  SUPABASE_URL?: string;
  APPLE_TEAM_ID?: string;
  IOS_BUNDLE_ID?: string;
  APP_ATTEST_ENV?: string;
  ANDROID_PACKAGE?: string;
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
}

export const devVerifier: Verifier = {
  name: 'dev',
  verify: () => Promise.resolve({ result: 'passed', keyId: null }),
};

export const noneVerifier: Verifier = {
  name: 'none',
  verify: () => Promise.resolve({ result: 'unsupported', keyId: null }),
};

const warned = new Set<string>();
function warnOnce(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(message);
}

/**
 * Whether Xcode (`appattestdevelop`) attestations may pass: only when APP_ATTEST_ENV is
 * `development` and the stack is local. On a hosted stack `development` warns once and counts as
 * production.
 */
export function allowAppAttestDevelopment(env: {
  APP_ATTEST_ENV?: string;
  SUPABASE_URL?: string;
}): boolean {
  if ((env.APP_ATTEST_ENV ?? '').trim().toLowerCase() !== 'development') return false;
  if (isLocalStack(env.SUPABASE_URL)) return true;
  warnOnce('APP_ATTEST_ENV=development only counts on a local stack; treating it as production');
  return false;
}

const unsupported = { result: 'unsupported' as const, keyId: null };

function realVerifier(env: AttestationEnv, fetchImpl: typeof fetch): Verifier {
  let ios: PlatformVerifier | null | undefined;
  let android: PlatformVerifier | null | undefined;

  const missing = (platform: string, names: Record<string, string | undefined>) => {
    const list = Object.entries(names)
      .filter(([, value]) => !value)
      .map(([name]) => name);
    warnOnce(
      `Real attestation for ${platform} is missing ${list.join(', ')}; answering unsupported`,
    );
  };

  function iosVerifier(): PlatformVerifier | null {
    if (ios !== undefined) return ios;
    if (env.APPLE_TEAM_ID && env.IOS_BUNDLE_ID) {
      ios = appAttestVerifier({
        teamId: env.APPLE_TEAM_ID,
        bundleId: env.IOS_BUNDLE_ID,
        allowDevelopment: allowAppAttestDevelopment(env),
      });
    } else {
      missing('ios', { APPLE_TEAM_ID: env.APPLE_TEAM_ID, IOS_BUNDLE_ID: env.IOS_BUNDLE_ID });
      ios = null;
    }
    return ios;
  }

  function androidVerifier(): PlatformVerifier | null {
    if (android !== undefined) return android;
    android = null;
    if (!env.ANDROID_PACKAGE || !env.GOOGLE_SERVICE_ACCOUNT_JSON) {
      missing('android', {
        ANDROID_PACKAGE: env.ANDROID_PACKAGE,
        GOOGLE_SERVICE_ACCOUNT_JSON: env.GOOGLE_SERVICE_ACCOUNT_JSON,
      });
      return android;
    }
    try {
      const account = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON) as {
        client_email?: unknown;
        private_key?: unknown;
      };
      if (typeof account.client_email !== 'string' || typeof account.private_key !== 'string') {
        throw new Error('missing fields');
      }
      android = playIntegrityVerifier({
        packageName: env.ANDROID_PACKAGE,
        serviceAccount: { client_email: account.client_email, private_key: account.private_key },
        fetch: fetchImpl,
      });
    } catch {
      warnOnce('GOOGLE_SERVICE_ACCOUNT_JSON is not a service-account key; answering unsupported');
    }
    return android;
  }

  return {
    name: 'real',
    verify(input) {
      if (input.token === null) return Promise.resolve(unsupported);
      const platform = input.platform === 'ios' ? iosVerifier() : androidVerifier();
      return platform ? platform.verify(input) : Promise.resolve(unsupported);
    },
  };
}

/**
 * Chooses the verifier from the ATTESTATION_VERIFIER secret. Unset: `dev` on a local stack,
 * `none` elsewhere. `dev` on a hosted stack gives `none` with one warning. `real` runs anywhere.
 */
export function verifierFromEnv(env: AttestationEnv, fetchImpl: typeof fetch = fetch): Verifier {
  const local = isLocalStack(env.SUPABASE_URL);
  const name = (env.ATTESTATION_VERIFIER ?? '').trim().toLowerCase();
  if (name === '') return local ? devVerifier : noneVerifier;
  if (name === 'dev') {
    if (local) return devVerifier;
    warnOnce('The dev attestation verifier only runs on a local stack; using none');
    return noneVerifier;
  }
  if (name === 'real') return realVerifier(env, fetchImpl);
  if (name !== 'none') warnOnce(`Unknown ATTESTATION_VERIFIER "${name}"; using none`);
  return noneVerifier;
}
