// Helpers for the delete-account Edge Function. No Deno APIs, so Node can test them
// (scripts/account-deletion.test.mjs).
import { appleClientSecret, revokeAppleAuthorization } from './apple-revoke.ts';

/** The newest `otp` sign-in time (seconds since the epoch) in a token's `amr` claim, or null. */
export function lastOtpAt(jwtPayload: unknown): number | null {
  if (typeof jwtPayload !== 'object' || jwtPayload === null) return null;
  const amr = (jwtPayload as { amr?: unknown }).amr;
  if (!Array.isArray(amr)) return null;
  let newest: number | null = null;
  for (const entry of amr) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { method, timestamp } = entry as { method?: unknown; timestamp?: unknown };
    if (method !== 'otp' || typeof timestamp !== 'number' || !Number.isFinite(timestamp)) continue;
    if (newest === null || timestamp > newest) newest = timestamp;
  }
  return newest;
}

/** True when the person entered an emailed code no more than `maxAgeSeconds` ago (default 10 minutes). */
export function isFreshSignIn(payload: unknown, nowSeconds: number, maxAgeSeconds = 600): boolean {
  const at = lastOtpAt(payload);
  if (at === null) return false;
  return nowSeconds - at <= maxAgeSeconds;
}

export interface DeletionDeps {
  fetch: typeof fetch;
  url: string;
  serviceKey: string;
}

const BUCKETS = ['avatars', 'pick-photos'] as const;
const BATCH = 100;

function headers(serviceKey: string): Record<string, string> {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };
}

/**
 * Removes every file in the person's folder of both buckets (batches of 100, until a listing is
 * empty). Returns how many files were removed; throws on any failed request. Running it again
 * after a partial failure picks up where it stopped.
 */
export async function removeUserFiles(deps: DeletionDeps, userId: string): Promise<number> {
  let removed = 0;
  for (const bucket of BUCKETS) {
    for (;;) {
      const listed = await deps.fetch(`${deps.url}/storage/v1/object/list/${bucket}`, {
        method: 'POST',
        headers: headers(deps.serviceKey),
        body: JSON.stringify({ prefix: `${userId}/`, limit: BATCH, offset: 0 }),
      });
      if (!listed.ok) throw new Error(`list ${bucket} failed: ${listed.status}`);
      const entries = (await listed.json()) as { name?: unknown; id?: unknown }[];
      if (entries.length === 0) break;
      // Folder entries (id null) are not files and a delete would not remove them: skip them.
      const prefixes = entries
        .filter((e) => e.id !== null && typeof e.name === 'string' && e.name !== '')
        .map((e) => `${userId}/${e.name as string}`);
      if (prefixes.length === 0) throw new Error(`no progress in ${bucket}: only folders listed`);
      const deleted = await deps.fetch(`${deps.url}/storage/v1/object/${bucket}`, {
        method: 'DELETE',
        headers: headers(deps.serviceKey),
        body: JSON.stringify({ prefixes }),
      });
      if (!deleted.ok) throw new Error(`delete from ${bucket} failed: ${deleted.status}`);
      const gone = (await deleted.json()) as unknown;
      const count = Array.isArray(gone) ? gone.length : 0;
      if (count === 0) throw new Error(`no progress in ${bucket}: delete removed nothing`);
      removed += count;
    }
  }
  return removed;
}

/**
 * Counts what `removeUserFiles` would remove, without removing anything: the same buckets, the
 * same `${userId}/` prefix, and only entries it would delete (folder entries are not files).
 * Pages through each listing with an offset, since nothing is deleted between requests.
 */
export async function countUserFiles(deps: DeletionDeps, userId: string): Promise<number> {
  let count = 0;
  for (const bucket of BUCKETS) {
    for (let offset = 0; ;) {
      const listed = await deps.fetch(`${deps.url}/storage/v1/object/list/${bucket}`, {
        method: 'POST',
        headers: headers(deps.serviceKey),
        body: JSON.stringify({ prefix: `${userId}/`, limit: BATCH, offset }),
      });
      if (!listed.ok) throw new Error(`list ${bucket} failed: ${listed.status}`);
      const entries = (await listed.json()) as { name?: unknown; id?: unknown }[];
      if (entries.length === 0) break;
      count += entries.filter(
        (e) => e.id !== null && typeof e.name === 'string' && e.name !== '',
      ).length;
      if (entries.length < BATCH) break;
      offset += entries.length;
    }
  }
  return count;
}

/** Hard-deletes the auth user (the database rows cascade). A user that is already gone counts as done. */
export async function deleteAuthUser(deps: DeletionDeps, userId: string): Promise<void> {
  const response = await deps.fetch(`${deps.url}/auth/v1/admin/users/${userId}`, {
    method: 'DELETE',
    headers: headers(deps.serviceKey),
    body: JSON.stringify({ should_soft_delete: false }),
  });
  if (response.status === 404) return;
  if (!response.ok) throw new Error(`delete user failed: ${response.status}`);
}

export interface HandlerDeps extends Omit<DeletionDeps, 'url' | 'serviceKey'> {
  url: string | undefined;
  serviceKey: string | undefined;
  /** The current time in whole seconds since the epoch. */
  nowSeconds: number;
  /** Sign in with Apple values; undefined when not fully configured (revocation is then skipped). */
  apple?: AppleConfig;
  /** Per-request timeout for the Apple calls (tests shorten it). */
  appleTimeoutMs?: number;
}

export interface AppleConfig {
  teamId: string;
  keyId: string;
  privateKeyPem: string;
  /** The iPhone app's bundle id. */
  clientId: string;
}

/** The body's `appleAuthorizationCode`; a missing, unreadable, non-string or empty one is null. */
async function appleCodeFrom(request: Request): Promise<string | null> {
  try {
    const body = (await request.json()) as { appleAuthorizationCode?: unknown } | null;
    const code = body?.appleAuthorizationCode;
    return typeof code === 'string' && code !== '' ? code : null;
  } catch {
    return null;
  }
}

/**
 * Revokes the person's Sign in with Apple grant. Never throws and never logs the code, secret or
 * tokens: an Apple failure must not stop someone deleting their account.
 */
async function revokeApple(deps: HandlerDeps, code: string): Promise<void> {
  const apple = deps.apple;
  if (!apple) {
    console.error('apple revoke skipped: not configured');
    return;
  }
  try {
    const clientSecret = await appleClientSecret({ ...apple, nowSeconds: deps.nowSeconds });
    const result = await revokeAppleAuthorization(
      { fetch: deps.fetch, timeoutMs: deps.appleTimeoutMs },
      { authorizationCode: code, clientId: apple.clientId, clientSecret },
    );
    if (result !== 'revoked')
      console.error(`apple revoke failed: ${result.failed.replace(':', ' ')}`);
  } catch {
    console.error('apple revoke failed: error');
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function jwtPayload(authorization: string): unknown {
  try {
    const part = authorization.slice('Bearer '.length).split('.')[1] ?? '';
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
  } catch {
    return null;
  }
}

/**
 * The whole delete-account request: who is calling, a fresh sign-in code, the Apple revoke (when
 * the body carries an authorization code), then storage files and the auth user. Always answers
 * JSON. Apple failures (including timeouts) are logged and skipped; any other network error is a
 * 500 `delete_failed` (nothing is lost; the person can try again).
 */
export async function handleDeleteAccount(request: Request, deps: HandlerDeps): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const { url, serviceKey } = deps;
  if (!url || !serviceKey) return json({ error: 'not_configured' }, 500);
  const authorization = request.headers.get('Authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401);

  try {
    const who = await deps.fetch(`${url}/auth/v1/user`, {
      headers: { apikey: serviceKey, Authorization: authorization },
    });
    if (!who.ok) return json({ error: 'unauthorized' }, 401);
    let userId: string | undefined;
    try {
      userId = ((await who.json()) as { id?: string }).id;
    } catch {
      return json({ error: 'unauthorized' }, 401);
    }
    if (!userId) return json({ error: 'unauthorized' }, 401);

    if (!isFreshSignIn(jwtPayload(authorization), deps.nowSeconds)) {
      return json({ error: 'reauth_required' }, 403);
    }

    const appleCode = await appleCodeFrom(request);
    if (appleCode !== null) await revokeApple(deps, appleCode);

    const configured = { fetch: deps.fetch, url, serviceKey };
    await removeUserFiles(configured, userId);
    await deleteAuthUser(configured, userId);
    // An upload already in flight may have landed after the first sweep: sweep once more. Best
    // effort; the account is already gone, so a failure here never fails the request.
    try {
      await removeUserFiles(configured, userId);
    } catch (error) {
      console.error('delete-account second sweep failed', error);
    }
    return json({ deleted: true });
  } catch (error) {
    console.error('delete-account failed', error);
    return json({ error: 'delete_failed' }, 500);
  }
}
