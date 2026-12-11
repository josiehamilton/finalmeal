// Sign in with Apple token revocation for account deletion. No Deno APIs (WebCrypto only), so Node
// can test it (scripts/apple-revoke.test.mjs). Nothing here logs: the caller decides what to say,
// and the authorization code, client secret and tokens must never be logged.

const APPLE = 'https://appleid.apple.com';
/** How long each Apple request may take before it is abandoned. */
export const TIMEOUT_MS = 8000;

export interface AppleClientSecretInput {
  teamId: string;
  keyId: string;
  /** The Sign in with Apple key (.p8 contents, PKCS#8 PEM). Literal `\n` sequences are accepted. */
  privateKeyPem: string;
  /** The app's bundle id (the `sub` claim). */
  clientId: string;
  nowSeconds: number;
}

const b64url = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const encodeJson = (value: unknown): string =>
  b64url(new TextEncoder().encode(JSON.stringify(value)));

/** The PEM body as DER bytes. */
function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(body);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/**
 * Apple's client secret: an ES256 JWT valid for 5 minutes, made fresh for each request so the
 * 6-month expiry of a stored secret never applies here.
 */
export async function appleClientSecret(input: AppleClientSecretInput): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    'pkcs8',
    pemToDer(input.privateKeyPem),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const header = encodeJson({ alg: 'ES256', kid: input.keyId });
  const claims = encodeJson({
    iss: input.teamId,
    iat: input.nowSeconds,
    exp: input.nowSeconds + 300,
    aud: APPLE,
    sub: input.clientId,
  });
  const signed = `${header}.${claims}`;
  // WebCrypto's ECDSA signature is already the raw r||s form JOSE wants.
  const signature = await globalThis.crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(signed),
  );
  return `${signed}.${b64url(new Uint8Array(signature))}`;
}

export interface AppleRevokeInput {
  authorizationCode: string;
  clientId: string;
  clientSecret: string;
}

export type AppleRevokeResult = 'revoked' | { failed: string };

const form = (fields: Record<string, string>, timeoutMs: number) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields).toString(),
  signal: AbortSignal.timeout(timeoutMs),
});

/**
 * Exchanges the one-time authorization code for tokens, then revokes the refresh token (or the
 * access token when Apple sent no refresh token). Never throws for an HTTP error; a failure is
 * `{ failed: '<stage>:<status>' }`. A network error from `fetch` does throw: the caller catches it.
 */
export async function revokeAppleAuthorization(
  deps: { fetch: typeof fetch; timeoutMs?: number },
  input: AppleRevokeInput,
): Promise<AppleRevokeResult> {
  const timeoutMs = deps.timeoutMs ?? TIMEOUT_MS;
  const exchanged = await deps.fetch(
    `${APPLE}/auth/token`,
    form(
      {
        client_id: input.clientId,
        client_secret: input.clientSecret,
        code: input.authorizationCode,
        grant_type: 'authorization_code',
      },
      timeoutMs,
    ),
  );
  if (!exchanged.ok) return { failed: `exchange:${exchanged.status}` };
  let tokens: { refresh_token?: unknown; access_token?: unknown } | null;
  try {
    tokens = (await exchanged.json()) as { refresh_token?: unknown; access_token?: unknown } | null;
  } catch {
    tokens = null;
  }
  const refresh = typeof tokens?.refresh_token === 'string' && tokens.refresh_token;
  const access = typeof tokens?.access_token === 'string' && tokens.access_token;
  const token = refresh || access;
  if (!token) return { failed: 'exchange:no_token' };
  const revoked = await deps.fetch(
    `${APPLE}/auth/revoke`,
    form(
      {
        client_id: input.clientId,
        client_secret: input.clientSecret,
        token,
        token_type_hint: refresh ? 'refresh_token' : 'access_token',
      },
      timeoutMs,
    ),
  );
  if (!revoked.ok) return { failed: `revoke:${revoked.status}` };
  return 'revoked';
}
