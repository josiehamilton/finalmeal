import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createFinalMealClient } from '../client';
import type { FinalMealClient } from '../client';
import { readLatestCode } from './mailpit';
import { sendEmailCode, verifyEmailCode } from '../auth';

const ENV_FILE = fileURLToPath(new URL('../../.env.test.local', import.meta.url));

function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) {
    throw new Error(
      'Missing packages/api/.env.test.local. Start Supabase (pnpm db:start) and run pnpm env:local first.',
    );
  }
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match?.[1] && match[2] !== undefined) values[match[1]] = match[2];
  }
  return values;
}

/** A client with its own in-memory session, so several people can be signed in at once. */
export function newTestClient(): FinalMealClient {
  const env = readEnvFile(ENV_FILE);
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_KEY;
  if (!url || !key) {
    throw new Error(
      'packages/api/.env.test.local is missing SUPABASE_URL or SUPABASE_KEY. Run pnpm env:local with Supabase running.',
    );
  }
  return createFinalMealClient({
    url,
    key,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** The local stack's anon key, for raw REST calls that act like a script with only the public key. */
export function anonKey(): string {
  const key = readEnvFile(ENV_FILE).SUPABASE_KEY;
  if (!key) {
    throw new Error(
      'packages/api/.env.test.local is missing SUPABASE_KEY. Run pnpm env:local with Supabase running.',
    );
  }
  return key;
}

/** A head count of rows through PostgREST with the given key (RLS applies unless it is the service role). */
export async function restCount(path: string, key: string): Promise<number> {
  const response = await fetch(`${apiUrl()}/rest/v1/${path}`, {
    method: 'HEAD',
    headers: { apikey: key, authorization: `Bearer ${key}`, prefer: 'count=exact' },
  });
  const range = response.headers.get('content-range') ?? '';
  const total = Number(range.split('/')[1]);
  if (!Number.isFinite(total)) throw new Error(`No count for ${path}: ${response.status} ${range}`);
  return total;
}

/** The local stack's service-role key, for tests that call service-only endpoints. Never use it in app code. */
export function serviceRoleKey(): string {
  const key = readEnvFile(ENV_FILE).SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      'packages/api/.env.test.local is missing SUPABASE_SERVICE_ROLE_KEY. Run pnpm env:local with Supabase running.',
    );
  }
  return key;
}

/** The local stack's API URL (the same one the test client uses). */
export function apiUrl(): string {
  const url = readEnvFile(ENV_FILE).SUPABASE_URL;
  if (!url) {
    throw new Error(
      'packages/api/.env.test.local is missing SUPABASE_URL. Run pnpm env:local with Supabase running.',
    );
  }
  return url;
}

/** Short random lowercase hex, for fresh emails and usernames on every run. */
export function randomSuffix(): string {
  return Math.random().toString(16).slice(2, 12);
}

/** Signs a brand-new person in through the real email-code flow. Costs one email. */
export async function signUpFreshUser(
  client: FinalMealClient,
  email = `user_${randomSuffix()}@example.com`,
): Promise<string> {
  const sentAt = Date.now() - 2000;
  await sendEmailCode(client, email);
  await verifyEmailCode(client, email, await readLatestCode(email, sentAt));
  return email;
}
