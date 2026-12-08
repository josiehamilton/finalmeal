// Google Play Integrity verification (Android): decodes the app's integrity token through Google's
// API with a service account, then checks the request, the app and the device verdicts. No Deno
// APIs, only fetch and WebCrypto, so Node can test it.
import type { AttestationInput, AttestationResult } from './attestation.ts';
import type { PlatformVerifier } from './app-attest.ts';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/playintegrity';
const MAX_AGE_MS = 10 * 60_000;
const REFRESH_MARGIN_MS = 5 * 60_000;

export interface PlayIntegrityOptions {
  packageName: string;
  serviceAccount: { client_email: string; private_key: string };
  fetch: typeof fetch;
  now?: () => Date;
}

const b64url = (bytes: Uint8Array | string): string => {
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let binary = '';
  for (const b of data) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function signedJwt(
  account: PlayIntegrityOptions['serviceAccount'],
  nowSeconds: number,
): Promise<string> {
  const pem = account.private_key
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({
      iss: account.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      key,
      new TextEncoder().encode(`${header}.${claims}`),
    ),
  );
  return `${header}.${claims}.${b64url(signature)}`;
}

interface Payload {
  tokenPayloadExternal?: {
    requestDetails?: {
      requestPackageName?: string;
      requestHash?: string;
      timestampMillis?: string;
    };
    appIntegrity?: { appRecognitionVerdict?: string };
    deviceIntegrity?: { deviceRecognitionVerdict?: string[] };
  };
}

export function playIntegrityVerifier(options: PlayIntegrityOptions): PlatformVerifier {
  const now = options.now ?? (() => new Date());
  let cached: { token: string; refreshAt: number } | null = null;

  async function accessToken(): Promise<string> {
    const at = now().getTime();
    if (cached && at < cached.refreshAt) return cached.token;
    const assertion = await signedJwt(options.serviceAccount, Math.floor(at / 1000));
    const response = await options.fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
    });
    // Any failure here is on our side or Google's, never the person's: throw, record nothing.
    if (!response.ok) throw new Error(`Google token endpoint answered ${response.status}`);
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new Error('Google token endpoint gave no access token');
    const lifetime = (body.expires_in ?? 3600) * 1000;
    cached = { token: body.access_token, refreshAt: at + lifetime - REFRESH_MARGIN_MS };
    return body.access_token;
  }

  return {
    async verify(
      input: AttestationInput,
    ): Promise<{ result: AttestationResult; keyId: string | null }> {
      const failed = { result: 'failed' as const, keyId: null };
      if (!input.token || !input.challenge) return failed;
      const token = await accessToken();
      const response = await options.fetch(
        `https://playintegrity.googleapis.com/v1/${options.packageName}:decodeIntegrityToken`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ integrity_token: input.token }),
        },
      );
      // Google's trouble or ours (API not enabled, service account without access): throw so
      // nothing is recorded against the person.
      if (response.status === 401 || response.status === 403) cached = null;
      if (
        response.status === 401 ||
        response.status === 403 ||
        response.status === 404 ||
        response.status === 429 ||
        response.status >= 500
      ) {
        throw new Error(`Play Integrity answered ${response.status}`);
      }
      if (!response.ok) return failed; // a token Google can't decode
      let payload: Payload;
      try {
        payload = (await response.json()) as Payload;
      } catch {
        return failed;
      }
      const p = payload.tokenPayloadExternal;
      const details = p?.requestDetails;
      if (details?.requestPackageName !== options.packageName) return failed;
      if (details.requestHash !== input.challenge) return failed;
      const stamp = Number(details.timestampMillis);
      if (!Number.isFinite(stamp) || Math.abs(now().getTime() - stamp) > MAX_AGE_MS) return failed;
      if (p?.appIntegrity?.appRecognitionVerdict !== 'PLAY_RECOGNIZED') return failed;
      const verdicts = p?.deviceIntegrity?.deviceRecognitionVerdict;
      if (!Array.isArray(verdicts) || !verdicts.includes('MEETS_DEVICE_INTEGRITY')) return failed;
      return { result: 'passed', keyId: null };
    },
  };
}
