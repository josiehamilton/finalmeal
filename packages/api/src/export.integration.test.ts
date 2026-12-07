import { describe, expect, it } from 'vitest';
import {
  addPick,
  createCustomPlace,
  createMyProfile,
  exportMyData,
  searchCities,
  shareList,
} from './index';
import { newTestClient, randomSuffix, signUpFreshUser } from './test-support/env';

describe('exportMyData', () => {
  it('gives a fresh person their one pick and a working list link', async () => {
    const client = newTestClient();
    await signUpFreshUser(client);
    const username = `ex_${randomSuffix()}`;
    await createMyProfile(client, { displayName: 'Export Tester', username });
    const vancouver = (await searchCities(client, 'vancouver')).find((c) => c.country === 'CA')!;
    const place = await createCustomPlace(client, {
      name: `Export Kitchen ${randomSuffix()}`,
      cityId: vancouver.id,
      address: '4 Test St, Vancouver, BC',
    });
    await addPick(client, { placeId: place.id, dishName: 'Export Noodles', tier: 'honorable' });
    const list = await shareList(client, { filter: { scope: 'everything' }, title: 'Export list' });

    const data = await exportMyData(client, 'http://localhost:3000');
    expect(data.format).toBe('final-meal-export');
    expect(data.profile.username).toBe(username);
    expect(data.picks).toHaveLength(1);
    expect(data.picks[0]?.dish).toBe('Export Noodles');
    expect(data.custom_spots_added).toHaveLength(1);
    expect(data.shared_lists).toHaveLength(1);
    expect(data.shared_lists[0]?.link).toBe(`http://localhost:3000/l/${list.slug}`);
    expect(JSON.stringify(data)).not.toContain('trust_level');
  });

  it('refuses a signed-out client', async () => {
    await expect(exportMyData(newTestClient(), 'http://localhost:3000')).rejects.toMatchObject({
      name: 'ApiError',
      code: '42501',
    });
  });
});
