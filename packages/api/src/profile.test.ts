import { describe, expect, it } from 'vitest';
import type { FinalMealClient } from './client';
import { getMyProfile } from './profile';

/** A query builder that answers a head count, with the `.retry` the wrappers call on reads. */
function countQuery(count: number) {
  const result = Promise.resolve({ count, error: null });
  const query: Record<string, unknown> = {};
  for (const m of ['select', 'eq']) query[m] = () => query;
  query.retry = () => result;
  return query;
}

/** A client for `getMyProfile`: a signed-in session, one rpc answer, and three head counts. */
function profileClient(row: Record<string, unknown> | null) {
  const rpcCalls: Array<{ name: string; options: unknown }> = [];
  const tables: string[] = [];
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }) },
    rpc: (name: string, _args: unknown, options?: unknown) => {
      rpcCalls.push({ name, options });
      const result = Promise.resolve({ data: row ? [row] : [], error: null });
      return Object.assign(result, { retry: () => result });
    },
    from: (table: string) => {
      tables.push(table);
      return countQuery(table === 'picks' ? 5 : table === 'follows' ? 3 : 0);
    },
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://files.test/${bucket}/${path}` },
        }),
      }),
    },
  } as unknown as FinalMealClient;
  return { client, rpcCalls, tables };
}

describe('getMyProfile', () => {
  it('maps the get_my_profile row (home city id and label become homeCity)', async () => {
    const { client, rpcCalls, tables } = profileClient({
      id: 'u1',
      username: 'priyashah',
      display_name: 'Priya Shah',
      bio: 'Dumplings are a personality.',
      avatar_path: 'u1/avatar-1.jpg',
      home_city_id: 'c1',
      home_city_label: 'Vancouver, BC, Canada',
      show_home_city: true,
      visibility: 'private',
      onboarded_at: '2026-12-01T00:00:00Z',
    });
    const profile = await getMyProfile(client);
    expect(profile).toEqual({
      id: 'u1',
      username: 'priyashah',
      displayName: 'Priya Shah',
      bio: 'Dumplings are a personality.',
      avatarUrl: 'https://files.test/avatars/u1/avatar-1.jpg',
      homeCity: { id: 'c1', label: 'Vancouver, BC, Canada' },
      showHomeCity: true,
      visibility: 'private',
      onboarded: true,
      counts: { followers: 3, following: 3, dishes: 5 },
    });
    expect(rpcCalls).toEqual([{ name: 'get_my_profile', options: { get: true } }]);
    expect(tables).not.toContain('profiles');
  });

  it('has no home city when none is set, and null when there is no profile row', async () => {
    const none = profileClient({
      id: 'u1',
      username: 'a_b',
      display_name: 'A',
      bio: null,
      avatar_path: null,
      home_city_id: null,
      home_city_label: null,
      show_home_city: true,
      visibility: 'public',
      onboarded_at: null,
    });
    const profile = await getMyProfile(none.client);
    expect(profile?.homeCity).toBeNull();
    expect(profile?.onboarded).toBe(false);
    expect(await getMyProfile(profileClient(null).client)).toBeNull();
  });
});
