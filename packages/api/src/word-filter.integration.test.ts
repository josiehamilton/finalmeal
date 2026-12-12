import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addPick,
  createCustomPlace,
  createMyProfile,
  friendlyMessage,
  searchCities,
  setMyHomeCity,
  shareList,
  updateMyProfile,
} from './index';
import type { ApiError } from './index';
import { newTestClient, randomSuffix, signUpFreshUser } from './test-support/env';

// A harmless stand-in made only of letters no real text uses. The shipped list is never named here.
const STAND_IN = 'zqxjvplorb';
const DB_CONTAINER = 'supabase_db_finalmeal';

function sql(statement: string): string {
  return execFileSync(
    'docker',
    ['exec', DB_CONTAINER, 'psql', '-U', 'postgres', '-tA', '-c', statement],
    { encoding: 'utf8' },
  ).trim();
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (e) {
    return (e as ApiError).code;
  }
  return 'no error';
}

describe('word filter (local Supabase)', () => {
  beforeAll(() => {
    sql(`insert into private.blocked_terms (term) values ('${STAND_IN}')`);
  });
  afterAll(() => {
    sql(`delete from private.blocked_terms where term = '${STAND_IN}'`);
  });

  it('shipped a loaded list', () => {
    expect(Number(sql('select count(*) from private.blocked_terms'))).toBeGreaterThan(1);
  });

  it('refuses a bio, a pick note and a shared list title, with the friendly copy', async () => {
    const client = newTestClient();
    await signUpFreshUser(client);
    await createMyProfile(client, {
      displayName: 'Filter Tester',
      username: `wf_${randomSuffix()}`,
    });
    const vancouver = (await searchCities(client, 'vancouver')).find((c) => c.country === 'CA')!;
    await setMyHomeCity(client, vancouver.id);
    const place = await createCustomPlace(client, {
      name: `Filter Kitchen ${randomSuffix()}`,
      cityId: vancouver.id,
      address: '5 Test St, Vancouver, BC',
    });

    expect(await codeOf(updateMyProfile(client, { bio: `hello ${STAND_IN} there` }))).toBe(
      'blocked_words',
    );
    expect(
      await codeOf(
        addPick(client, {
          placeId: place.id,
          dishName: 'Plain Rice',
          tier: 'honorable',
          note: STAND_IN,
        }),
      ),
    ).toBe('blocked_words');
    expect(
      await codeOf(
        shareList(client, { filter: { scope: 'everything' }, title: `My ${STAND_IN} list` }),
      ),
    ).toBe('blocked_words');

    let caught: unknown;
    try {
      await updateMyProfile(client, { bio: STAND_IN });
    } catch (e) {
      caught = e;
    }
    expect(friendlyMessage(caught)).toBe('That includes a word we don’t allow on Final Meal.');

    // Ordinary text still goes through.
    await updateMyProfile(client, { bio: 'Loves noodles' });
  });
});
