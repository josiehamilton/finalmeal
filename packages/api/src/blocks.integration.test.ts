import { describe, expect, it } from 'vitest';
import {
  addPick,
  blockUser,
  createCustomPlace,
  createMyProfile,
  followUser,
  getBlockedAccounts,
  getMyProfile,
  getProfile,
  getProfilePicks,
  respondToFollowRequest,
  searchCities,
  setMyHomeCity,
  unblockUser,
  updateMyProfile,
} from './index';
import type { FinalMealClient } from './index';
import { newTestClient, randomSuffix, signUpFreshUser } from './test-support/env';

async function newPerson(
  opts: { isPrivate?: boolean } = {},
): Promise<{ client: FinalMealClient; id: string; username: string }> {
  const client = newTestClient();
  await signUpFreshUser(client);
  const username = `bk_${randomSuffix()}`;
  await createMyProfile(client, { displayName: 'Block Tester', username });
  const vancouver = (await searchCities(client, 'vancouver')).find((c) => c.country === 'CA')!;
  await setMyHomeCity(client, vancouver.id);
  if (opts.isPrivate) await updateMyProfile(client, { visibility: 'private' });
  const id = (await getMyProfile(client))!.id;
  return { client, id, username };
}

async function addAPick(client: FinalMealClient): Promise<void> {
  const vancouver = (await searchCities(client, 'vancouver')).find((c) => c.country === 'CA')!;
  const place = await createCustomPlace(client, {
    name: `Block Kitchen ${randomSuffix()}`,
    cityId: vancouver.id,
    address: '4 Test St, Vancouver, BC',
  });
  await addPick(client, { placeId: place.id, dishName: 'Block Noodles', tier: 'honorable' });
}

describe('blocking people', () => {
  it('hides both people from each other, ends the follow, and unblocking brings the profiles back', async () => {
    const a = await newPerson();
    const b = await newPerson();
    await addAPick(b.client);
    await addAPick(a.client);
    await followUser(a.client, b.id);
    expect((await getProfilePicks(a.client, b.id)).length).toBe(1);
    expect((await getProfilePicks(b.client, a.id)).length).toBe(1);

    await blockUser(b.client, a.id);

    expect(await getProfile(a.client, b.id)).toBeNull();
    expect(await getProfile(b.client, a.id)).toBeNull();
    expect(await getProfilePicks(a.client, b.id)).toEqual([]);
    expect(await getProfilePicks(b.client, a.id)).toEqual([]);
    await expect(followUser(a.client, b.id)).rejects.toMatchObject({ code: 'profile_unavailable' });
    expect((await getBlockedAccounts(b.client)).map((p) => p.id)).toEqual([a.id]);
    expect(await getBlockedAccounts(a.client)).toEqual([]);

    await unblockUser(b.client, a.id);
    expect(await getBlockedAccounts(b.client)).toEqual([]);
    const back = await getProfile(a.client, b.id);
    expect(back?.id).toBe(b.id);
    // The follow was ended by the block and is not restored.
    expect(back?.viewerFollow).toBe('none');
  });

  it('removes a pending request, so it cannot be accepted any more', async () => {
    const a = await newPerson();
    const b = await newPerson({ isPrivate: true });
    expect(await followUser(a.client, b.id)).toBe('requested');

    await blockUser(b.client, a.id);

    await expect(respondToFollowRequest(b.client, a.id, true)).rejects.toMatchObject({
      code: 'profile_unavailable',
    });
    await expect(respondToFollowRequest(b.client, a.id, false)).rejects.toMatchObject({
      code: 'request_not_found',
    });
  });

  it('refuses to block yourself or someone who does not exist', async () => {
    const a = await newPerson();
    await expect(blockUser(a.client, a.id)).rejects.toMatchObject({ code: 'cannot_block_self' });
    await expect(blockUser(a.client, '99999999-0000-4000-8000-000000000009')).rejects.toMatchObject(
      {
        code: 'profile_unavailable',
      },
    );
  });
});
