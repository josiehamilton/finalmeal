import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  addPick,
  blockUser,
  createCustomPlace,
  createFinalMealClient,
  createMyProfile,
  searchCities,
  sendEmailCode,
  setMyHomeCity,
  shareList,
  verifyEmailCode,
} from '../../../../packages/api/src/index';
import type { FinalMealClient } from '../../../../packages/api/src/index';
import { readLatestCode } from '../../../../packages/api/src/test-support/mailpit';

/** The URL and publishable key `pnpm env:local` wrote for the web app. */
export function localEnv(): { url: string; key: string } {
  const values: Record<string, string> = {};
  for (const line of readFileSync(join(__dirname, '../../.env.local'), 'utf8').split('\n')) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match?.[1]) values[match[1]] = match[2] ?? '';
  }
  return { url: values.NEXT_PUBLIC_SUPABASE_URL ?? '', key: values.NEXT_PUBLIC_SUPABASE_KEY ?? '' };
}

/**
 * The local stack's service-role key, read from the same file as `packages/api`'s helper (which
 * Playwright's loader cannot import: it uses `import.meta`). For checking what was written; never app code.
 */
export function serviceRoleKey(): string {
  const file = join(__dirname, '../../../../packages/api/.env.test.local');
  const match = /^\s*SUPABASE_SERVICE_ROLE_KEY\s*=\s*(.*?)\s*$/m.exec(readFileSync(file, 'utf8'));
  if (!match?.[1])
    throw new Error('packages/api/.env.test.local has no SUPABASE_SERVICE_ROLE_KEY.');
  return match[1];
}

export const suffix = () => Math.random().toString(16).slice(2, 12);

export function plainClient(): FinalMealClient {
  const { url, key } = localEnv();
  return createFinalMealClient({
    url,
    key,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export interface Person {
  client: FinalMealClient;
  email: string;
  id: string;
  username: string;
  /** When the account was made (its first sign-in code went out). */
  createdAt: number;
}

export const freshEmail = () => `user_${suffix()}@example.com`;

/** Signs in through the real email-code flow (creating the account on first use). */
export async function signIn(email: string): Promise<FinalMealClient> {
  const client = plainClient();
  const sentAt = Date.now() - 2000;
  await sendEmailCode(client, email);
  await verifyEmailCode(client, email, await readLatestCode(email, sentAt));
  return client;
}

/** A fresh person with a profile and Vancouver as home city. */
export async function freshPerson(displayName = 'Fresh Person'): Promise<Person> {
  const email = freshEmail();
  const createdAt = Date.now();
  const client = await signIn(email);
  const username = `fp_${suffix()}`;
  const profile = await createMyProfile(client, { displayName, username });
  const vancouver = (await searchCities(client, 'vancouver')).find((c) => c.country === 'CA')!;
  await setMyHomeCity(client, vancouver.id);
  return { client, email, id: profile.id, username, createdAt };
}

/** Adds a pick at a new custom place in Vancouver and returns its id. */
export async function addPickAt(person: Person, dishName: string, tier: 'final' | 'honorable') {
  const vancouver = (await searchCities(person.client, 'vancouver')).find(
    (c) => c.country === 'CA',
  )!;
  const place = await createCustomPlace(person.client, {
    name: `Spot ${suffix()}`,
    cityId: vancouver.id,
    address: '3 Test St, Vancouver, BC',
  });
  const { pick } = await addPick(person.client, { placeId: place.id, dishName, tier });
  return pick;
}

/** An "everything" list titled `title`. */
export async function shareEverything(person: Person, title: string): Promise<{ slug: string }> {
  const list = await shareList(person.client, { filter: { scope: 'everything' }, title });
  return { slug: list.slug };
}

/** `blocker` blocks `blocked` (the same call the app makes). */
export async function block(blocker: Person, blocked: Person): Promise<void> {
  await blockUser(blocker.client, blocked.id);
}

/**
 * The browser's stored sign-in for `person`, as supabase-js keeps it (`sb-<host>-auth-token`), so a
 * test can open the page already signed in.
 */
export async function storedSession(person: Person): Promise<{ key: string; value: string }> {
  const { data } = await person.client.auth.getSession();
  if (!data.session) throw new Error('Not signed in');
  const host = new URL(localEnv().url).hostname.split('.')[0];
  return { key: `sb-${host}-auth-token`, value: JSON.stringify(data.session) };
}
