import type { ListFilter } from '@finalmeal/core';
import { describe, expect, it } from 'vitest';
import {
  addPick,
  createCustomPlace,
  followUser,
  getMySaves,
  getSharedList,
  removePick,
  saveList,
  searchSharedLists,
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

  it('reads a list live for anyone, searches it and saves it all', async () => {
    const owner = await newPerson();
    const vancouver = (await searchCities(owner, 'vancouver')).find((c) => c.country === 'CA')!;
    const place = await createCustomPlace(owner, {
      name: `Live Kitchen ${randomSuffix()}`,
      cityId: vancouver.id,
      address: '4 Test St, Vancouver, BC',
    });
    await addPick(owner, { placeId: place.id, dishName: 'Live Dumplings', tier: 'honorable' });
    await addPick(owner, { placeId: place.id, dishName: 'Live Noodles', tier: 'final' });
    const title = `Live ${randomSuffix()} Eats`;
    const list = await shareList(owner, { filter: { scope: 'everything' }, title });

    const anon = newTestClient();
    const seen = await getSharedList(anon, list.slug);
    expect(seen).not.toBeNull();
    expect(seen!.list).toMatchObject({
      title,
      pickCount: 2,
      placeCount: 1,
      finalCount: 1,
      honorableCount: 1,
      viewerIsOwner: false,
      followState: null,
      filter: null,
    });
    expect(seen!.picks.map((p) => p.dish.name)).toEqual(['Live Noodles', 'Live Dumplings']);
    expect(seen!.picks.every((p) => p.canOpen && !p.saved && p.note === null)).toBe(true);
    expect(seen!.picks[0]!.place.name).toContain('Live Kitchen');
    expect((await getSharedList(owner, list.slug))!.list.filter).toEqual({ scope: 'everything' });

    // live: a new pick shows on the next read, a removed one goes
    const added = await addPick(owner, {
      placeId: place.id,
      dishName: 'Live Pudding',
      tier: 'honorable',
    });
    expect((await getSharedList(anon, list.slug))!.picks.map((p) => p.dish.name)).toContain(
      'Live Pudding',
    );
    await removePick(owner, added.pick.id);
    const after = await getSharedList(anon, list.slug);
    expect(after!.picks.map((p) => p.dish.name)).not.toContain('Live Pudding');
    expect(after!.list.pickCount).toBe(2);

    expect(await getSharedList(anon, 'no-such-list-here')).toBeNull();

    // a second person saves it all and finds it by title after following the owner
    const fan = await newPerson();
    expect(await searchSharedLists(fan, title)).toEqual([]);
    await followUser(fan, seen!.list.owner.id);
    expect(await searchSharedLists(fan, title)).toEqual([
      expect.objectContaining({ slug: list.slug, title, pickCount: 2 }),
    ]);
    expect(await saveList(fan, list.slug)).toBe(2);
    expect(await saveList(fan, list.slug)).toBe(0);
    expect((await getMySaves(fan)).map((s) => s.dish.name).sort()).toEqual([
      'Live Dumplings',
      'Live Noodles',
    ]);
    const asFan = await getSharedList(fan, list.slug);
    expect(asFan!.list.followState).toBe('active');
    expect(asFan!.picks.every((p) => p.saved)).toBe(true);

    // turned off: only the owner still reads it
    await updateSharedList(owner, list.id, { isActive: false });
    expect(await getSharedList(anon, list.slug)).toBeNull();
    expect(await getSharedList(owner, list.slug)).not.toBeNull();
  });
});
