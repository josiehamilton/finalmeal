import { beforeAll, describe, expect, it } from 'vitest';
import {
  addPick,
  ApiError,
  createCustomPlace,
  createMyProfile,
  deleteMyAccount,
  followUser,
  reportContent,
  searchCities,
  shareList,
  updateMyProfile,
  uploadMyAvatar,
} from './index';
import type { FinalMealClient, Place } from './index';
import {
  apiUrl,
  newTestClient,
  randomSuffix,
  serviceRoleKey,
  signUpFreshUser,
} from './test-support/env';

const JOSIE = '00000000-0000-4000-8000-000000000001';
const SKIP_HINT =
  'The delete-account function is not being served. Run: pnpm exec supabase functions serve';

const TINY_JPEG = Uint8Array.from(
  atob(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  ),
  (c) => c.charCodeAt(0),
).buffer;
const jpeg = (): ArrayBuffer => TINY_JPEG.slice(0);

const service = () => {
  const key = serviceRoleKey();
  return { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
};

async function rest(path: string): Promise<unknown[]> {
  const response = await fetch(`${apiUrl()}/rest/v1/${path}`, { headers: service() });
  expect(response.status).toBe(200);
  return (await response.json()) as unknown[];
}

async function filesIn(bucket: string, uid: string): Promise<number> {
  const response = await fetch(`${apiUrl()}/storage/v1/object/list/${bucket}`, {
    method: 'POST',
    headers: service(),
    body: JSON.stringify({ prefix: `${uid}/`, limit: 100, offset: 0 }),
  });
  expect(response.status).toBe(200);
  return ((await response.json()) as unknown[]).length;
}

async function newPerson(): Promise<{ client: FinalMealClient; uid: string; place: Place }> {
  const client = newTestClient();
  await signUpFreshUser(client);
  const suffix = randomSuffix();
  await createMyProfile(client, { displayName: 'Delete Me', username: `del_${suffix}` });
  await updateMyProfile(client, { visibility: 'public' });
  const uid = (await client.auth.getUser()).data.user?.id ?? '';
  expect(uid).not.toBe('');
  const vancouver = (await searchCities(client, 'vancouver')).find((c) => c.country === 'CA')!;
  const place = await createCustomPlace(client, {
    name: `Delete Kitchen ${suffix}`,
    cityId: vancouver.id,
    address: '2 Test St, Vancouver, BC',
  });
  return { client, uid, place };
}

describe('delete-account (local Supabase)', () => {
  const title = `Gone ${randomSuffix().replace(/[0-9]/g, 'x')} list`;
  let client: FinalMealClient;
  let uid = '';
  let slug = '';

  beforeAll(async () => {
    let place: Place;
    ({ client, uid, place } = await newPerson());
    await uploadMyAvatar(client, jpeg());
    await addPick(client, {
      placeId: place.id,
      dishName: 'Doomed Noodles',
      tier: 'final',
      photo: jpeg(),
    });
    await addPick(client, { placeId: place.id, dishName: 'Doomed Rice', tier: 'honorable' });
    slug = (await shareList(client, { filter: { scope: 'everything' }, title })).slug;
    await followUser(client, JOSIE);
    await reportContent(client, { targetType: 'profile', targetId: JOSIE, reason: 'spam' });
    expect(await filesIn('avatars', uid)).toBe(1);
    expect(await filesIn('pick-photos', uid)).toBe(1);
  });

  it('refuses a signed-out client', async () => {
    await expect(deleteMyAccount(newTestClient())).rejects.toBeInstanceOf(ApiError);
  });

  it('deletes the account, its files and its links for good', async () => {
    try {
      await deleteMyAccount(client);
    } catch (error) {
      throw new Error(`${SKIP_HINT} (${String(error)})`);
    }

    expect(await filesIn('avatars', uid)).toBe(0);
    expect(await filesIn('pick-photos', uid)).toBe(0);
    expect(await rest(`profiles?id=eq.${uid}&select=id`)).toEqual([]);
    expect(await rest(`picks?user_id=eq.${uid}&select=id`)).toEqual([]);
    expect(await rest(`follows?follower_id=eq.${uid}&select=follower_id`)).toEqual([]);
    expect(await rest(`reports?reporter_id=eq.${uid}&select=id`)).toEqual([]);
    expect(await rest(`reports?target_id=eq.${JOSIE}&reporter_id=is.null&select=id`)).not.toEqual(
      [],
    );
    const admin = await fetch(`${apiUrl()}/auth/v1/admin/users/${uid}`, { headers: service() });
    expect(admin.status).toBe(404);
    expect(await rest(`retired_list_slugs?slug=eq.${slug}&select=slug`)).toHaveLength(1);
  });

  it('stops the old token writing anything', async () => {
    await expect(
      shareList(client, { filter: { scope: 'final_five' }, title: 'Ghost' }),
    ).rejects.toMatchObject({
      code: expect.stringMatching(/^(not_authenticated|profile_not_found|42501)$/),
    });
    await expect(uploadMyAvatar(client, jpeg())).rejects.toBeInstanceOf(ApiError);
    const photo = await client.storage.from('pick-photos').upload(`${uid}/pick-1.jpg`, jpeg(), {
      contentType: 'image/jpeg',
    });
    expect(photo.error).not.toBeNull();
    expect(await filesIn('avatars', uid)).toBe(0);
    expect(await filesIn('pick-photos', uid)).toBe(0);
  });

  it('never hands the address out again', async () => {
    const other = await newPerson();
    const list = await shareList(other.client, { filter: { scope: 'everything' }, title });
    expect(slug).not.toMatch(/-2$/);
    expect(list.slug).toBe(`${slug}-2`);
  });
});
