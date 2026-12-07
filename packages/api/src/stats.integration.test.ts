import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { ApiError, createFinalMealClient, getFoundationStats, throwIfError } from './index';
import type { FinalMealClient } from './index';
import { restCount, serviceRoleKey } from './test-support/env';

const ENV_FILE = fileURLToPath(new URL('../.env.test.local', import.meta.url));

function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) {
    throw new Error(
      `Missing packages/api/.env.test.local. Start Supabase (pnpm db:start) and run pnpm env:local first.`,
    );
  }
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match?.[1] && match[2] !== undefined) values[match[1]] = match[2];
  }
  return values;
}

describe('against local Supabase (seeded)', () => {
  let client: FinalMealClient;

  beforeAll(() => {
    const env = readEnvFile(ENV_FILE);
    const url = env.SUPABASE_URL;
    const key = env.SUPABASE_KEY;
    if (!url || !key) {
      throw new Error(
        'packages/api/.env.test.local is missing SUPABASE_URL or SUPABASE_KEY. Run pnpm env:local with Supabase running.',
      );
    }
    client = createFinalMealClient({ url, key });
  });

  it('counts the seeded people, places, dishes and picks', async () => {
    // The sign-up and pick tests in this package add people, places, dishes and picks while they
    // run (and leave them behind until the next `pnpm db:reset`), so each count is "at least the
    // seeded ones".
    const stats = await getFoundationStats(client);
    expect(stats.people).toBeGreaterThanOrEqual(6);
    expect(stats.places).toBeGreaterThanOrEqual(14);
    expect(stats.dishes).toBeGreaterThanOrEqual(17);
    // A signed-out visitor counts only public people's picks since Phase 7: Priya (private) has
    // picks, yet none of them count.
    expect(stats.picks).toBeGreaterThanOrEqual(28);
    const priya = await client
      .from('picks')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', '00000000-0000-4000-8000-000000000007');
    expect(priya.count).toBe(0);
    expect(
      await restCount(
        `picks?user_id=eq.00000000-0000-4000-8000-000000000007&select=id`,
        serviceRoleKey(),
      ),
    ).toBeGreaterThanOrEqual(2);
  });

  it('rejects an anonymous insert into picks with the RLS error code', async () => {
    const attempt = client
      .from('picks')
      .insert({
        user_id: '00000000-0000-4000-8000-000000000001',
        dish_id: '00000000-0000-4000-8000-000000000001',
        tier: 'final',
        slot: 1,
        original_dish_name: 'Anonymous attempt',
      })
      .then(({ error }) => throwIfError(error));
    await expect(attempt).rejects.toMatchObject({ name: 'ApiError', code: '42501' });
  });
});

describe('when the backend is unreachable', () => {
  it('rejects with an ApiError within 3s instead of retrying for several seconds', async () => {
    const client = createFinalMealClient({ url: 'http://127.0.0.1:1', key: 'unused' });
    const started = Date.now();
    await expect(getFoundationStats(client)).rejects.toBeInstanceOf(ApiError);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});
