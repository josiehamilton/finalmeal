import { beforeAll, describe, expect, it } from 'vitest';
import {
  createMyProfile,
  getMyPicks,
  getMyProfile,
  getProfilePicks,
  getFoundationStats,
} from './index';
import type { FinalMealClient } from './index';
import { apiUrl, newTestClient, randomSuffix, signUpFreshUser } from './test-support/env';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PRIYA = '00000000-0000-4000-8000-000000000007';
const JOSIE = '00000000-0000-4000-8000-000000000001';

function anonKey(): string {
  const file = fileURLToPath(new URL('../.env.test.local', import.meta.url));
  const match = /^\s*SUPABASE_KEY\s*=\s*(.*?)\s*$/m.exec(readFileSync(file, 'utf8'));
  if (!match?.[1]) throw new Error('SUPABASE_KEY missing from packages/api/.env.test.local');
  return match[1];
}

/** A raw PostgREST call, the way a script with the anon key (or someone's token) would make it. */
async function rest(path: string, token?: string): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${apiUrl()}/rest/v1/${path}`, {
    headers: { apikey: anonKey(), authorization: `Bearer ${token ?? anonKey()}` },
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

describe('private accounts and blocks on the tables themselves (local Supabase)', () => {
  const client: FinalMealClient = newTestClient();
  let token: string;

  beforeAll(async () => {
    await signUpFreshUser(client);
    const suffix = randomSuffix();
    await createMyProfile(client, { displayName: 'Reader', username: `rd_${suffix}` });
    const { data } = await client.auth.getSession();
    token = data.session?.access_token ?? '';
    expect(token).not.toBe('');
  });

  it('shows no pick of a private account to the anon key or to a signed-in stranger', async () => {
    for (const bearer of [undefined, token]) {
      const picks = await rest(`picks?user_id=eq.${PRIYA}&select=id`, bearer);
      expect(picks).toEqual({ status: 200, body: [] });
    }
    // A public account's picks are still readable.
    const josie = await rest(`picks?user_id=eq.${JOSIE}&select=id`);
    expect((josie.body as unknown[]).length).toBeGreaterThan(0);
  });

  it('refuses the private profile columns to everyone but exposes the five public ones', async () => {
    for (const bearer of [undefined, token]) {
      const bio = await rest('profiles?select=bio', bearer);
      expect([401, 403]).toContain(bio.status);
      const trust = await rest('profiles?select=trust_level', bearer);
      expect([401, 403]).toContain(trust.status);
      const star = await rest('profiles?select=*', bearer);
      expect([401, 403]).toContain(star.status);
      const open = await rest(
        'profiles?select=id,username,display_name,avatar_path,visibility',
        bearer,
      );
      expect(open.status).toBe(200);
      expect((open.body as unknown[]).length).toBeGreaterThanOrEqual(7);
    }
  });

  it('does not expose the policy helpers or the private schema through PostgREST', async () => {
    const response = await fetch(`${apiUrl()}/rest/v1/rpc/can_see`, {
      method: 'POST',
      headers: {
        apikey: anonKey(),
        authorization: `Bearer ${anonKey()}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ p_owner: PRIYA }),
    });
    expect(response.status).toBe(404);
  });

  it('keeps the app reads working for a fresh account', async () => {
    const profile = await getMyProfile(client);
    expect(profile).toMatchObject({ displayName: 'Reader', homeCity: null, bio: null });
    expect(await getMyPicks(client)).toEqual([]);
  });

  it('returns a private account’s picks to nobody who does not follow it, and a public one’s to anyone', async () => {
    expect(await getProfilePicks(client, PRIYA)).toEqual([]);
    const josie = await getProfilePicks(client, JOSIE);
    expect(josie.length).toBe(17);
    expect(josie.every((p) => p.tags.every((t) => t.kind !== 'personal'))).toBe(true);
  });

  it('counts only public people’s picks for a signed-out visitor', async () => {
    const stats = await getFoundationStats(newTestClient());
    const priyaPicks = await rest(`picks?user_id=eq.${PRIYA}&select=id`);
    expect(priyaPicks.body).toEqual([]);
    expect(stats.picks).toBeGreaterThanOrEqual(32);
  });
});
