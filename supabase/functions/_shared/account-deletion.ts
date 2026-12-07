// Helpers for the delete-account Edge Function. No Deno APIs, so Node can test them
// (scripts/account-deletion.test.mjs).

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
