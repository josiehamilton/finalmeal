import type { ListFilter } from '@finalmeal/core';
import { describe, expect, it } from 'vitest';
import {
  addPick,
  createCustomPlace,
  createMyProfile,
  getMyLists,
  searchCities,
  searchTags,
  setMyHomeCity,
  shareList,
  updateSharedList,
} from './index';
import type { FinalMealClient } from './index';
import { newTestClient, randomSuffix, signUpFreshUser } from './test-support/env';

async function newPerson(): Promise<FinalMealClient> {
  const client = newTestClient();
  await signUpFreshUser(client);
  await createMyProfile(client, { displayName: 'List Tester', username: `ls_${randomSuffix()}` });
  const vancouver = (await searchCities(client, 'vancouver')).find((c) => c.country === 'CA')!;
  await setMyHomeCity(client, vancouver.id);
  return client;
}

describe('shared lists (local Supabase)', () => {
  it('shares a city list, reuses it, renames it, and keeps it to its owner', async () => {
    const owner = await newPerson();
    const vancouver = (await searchCities(owner, 'vancouver')).find((c) => c.country === 'CA')!;
    const place = await createCustomPlace(owner, {
      name: `List Kitchen ${randomSuffix()}`,
      cityId: vancouver.id,
      address: '3 Test St, Vancouver, BC',
    });
    const noodles = (await searchTags(owner, 'food_type', 'noodles')).find(
      (t) => t.slug === 'noodles',
    )!;
    await addPick(owner, { placeId: place.id, dishName: 'Plain Rice', tier: 'honorable' });
    await addPick(owner, {
      placeId: place.id,
      dishName: 'Dan Dan Noodles',
      tier: 'final',
      tagIds: [noodles.id],
    });

    const filter: ListFilter = { scope: 'custom', cities: ['Vancouver|BC|CA'] };
    const list = await shareList(owner, { filter, title: 'My Vancouver' });
    expect(list).toMatchObject({
      slug: 'my-vancouver',
      pickCount: 2,
      placeCount: 1,
      finalCount: 1,
      isActive: true,
    });

    const again = await shareList(owner, { filter, title: 'My Vancouver', note: null });
    expect(again.id).toBe(list.id);

    const noodleList = await shareList(owner, {
      filter: { scope: 'custom', food_type_tag_ids: [noodles.id] },
      title: 'Noodles',
    });
    expect(noodleList.pickCount).toBe(1);

    const mine = await getMyLists(owner);
    expect(mine.map((l) => l.id)).toContain(list.id);
    expect(mine[0]!.id).toBe(noodleList.id);

    const renamed = await updateSharedList(owner, list.id, { title: 'Renamed', note: 'Hello' });
    expect(renamed).toMatchObject({ title: 'Renamed', slug: list.slug, note: 'Hello' });
    const cleared = await updateSharedList(owner, list.id, { note: null, isActive: false });
    expect(cleared).toMatchObject({ note: null, isActive: false });

    const other = await newPerson();
    await expect(updateSharedList(other, list.id, { title: 'Mine' })).rejects.toMatchObject({
      code: 'list_not_found',
    });
    expect(await getMyLists(other)).toEqual([]);
  });

  it('refuses a blank title and a hand-made filter', async () => {
    const client = await newPerson();
    await expect(
      shareList(client, { filter: { scope: 'everything' }, title: '   ' }),
    ).rejects.toMatchObject({ code: 'invalid_list_title' });
    await expect(
      shareList(client, { filter: { scope: 'custom', extra: 1 } as never, title: 'Bad' }),
    ).rejects.toMatchObject({ code: 'invalid_list_filter' });
  });
});
