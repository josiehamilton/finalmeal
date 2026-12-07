import { describe, expect, it } from 'vitest';
import { exportFileName, exportMyData } from './export';
import { fakeClient } from './test-support/fake-client';

const RAW = {
  format: 'final-meal-export',
  version: 1,
  exported_at: '2026-12-07T10:00:00+00:00',
  profile: {
    username: 'josiehamilton',
    display_name: 'Josie Hamilton',
    bio: 'Chasing the perfect meal.',
    avatar_path: 'u1/avatar-1.jpg',
    home_city: 'Vancouver, BC, Canada',
    show_home_city: true,
    visibility: 'public',
    created_at: '2026-10-27T00:00:00+00:00',
  },
  picks: [
    {
      tier: 'final',
      slot: 1,
      dish: 'Pork Gyro',
      original_dish_name: 'Pork Gyro',
      place: {
        name: 'Skewers',
        address: null,
        area: '4th Ave',
        city: 'Vancouver',
        region: 'BC',
        country: 'CA',
      },
      note: null,
      tags: [{ kind: 'personal', name: 'Late night' }],
      photo_path: 'u1/pick-1.jpg',
      created_at: '2026-12-01T00:00:00+00:00',
      updated_at: '2026-12-01T00:00:00+00:00',
    },
    {
      tier: 'honorable',
      slot: null,
      dish: 'Banh Mi',
      original_dish_name: 'Banh Mi',
      place: {
        name: 'Bao',
        address: null,
        area: null,
        city: 'Vancouver',
        region: 'BC',
        country: 'CA',
      },
      note: null,
      tags: [],
      photo_path: null,
      created_at: '2026-12-02T00:00:00+00:00',
      updated_at: '2026-12-02T00:00:00+00:00',
    },
  ],
  personal_tags: ['Late night'],
  followers: [],
  following: [],
  saves: [],
  shared_lists: [
    {
      title: 'Josie’s Vancouver',
      slug: 'josies-vancouver',
      note: null,
      filter: { scope: 'everything' },
      is_active: true,
      created_at: '2026-12-01T00:00:00+00:00',
    },
  ],
  blocked: [],
  notification_settings: {
    push_dethroned: true,
    push_new_followers: true,
    push_saves: true,
    push_friends_finals: true,
  },
  reports_filed: [],
  custom_spots_added: [],
  devices: [],
};

describe('exportMyData', () => {
  it('calls export_my_data and adds avatar_url, photo_url and link', async () => {
    const { client, calls } = fakeClient(() => ({ data: RAW }));
    const result = await exportMyData(client, 'http://localhost:3000');
    expect(calls[0]?.name).toBe('export_my_data');
    expect(calls[0]?.options?.get).not.toBe(true);
    expect(result.profile.avatar_url).toBe('https://files.test/avatars/u1/avatar-1.jpg');
    expect(result.picks[0]?.photo_url).toBe('https://files.test/pick-photos/u1/pick-1.jpg');
    expect(result.picks[1]?.photo_url).toBeNull();
    expect(result.shared_lists[0]?.link).toBe('http://localhost:3000/l/josies-vancouver');
    expect(result.picks[0]?.dish).toBe('Pork Gyro');
  });

  it('gives a null avatar_url when there is no avatar', async () => {
    const { client } = fakeClient(() => ({
      data: { ...RAW, profile: { ...RAW.profile, avatar_path: null } },
    }));
    expect((await exportMyData(client, 'https://finalmeal.app')).profile.avatar_url).toBeNull();
  });

  it('throws export_limit as an ApiError', async () => {
    const { client } = fakeClient(() => ({ error: { message: 'export_limit', code: 'P0001' } }));
    await expect(exportMyData(client, 'https://finalmeal.app')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'export_limit',
    });
  });
});

describe('exportFileName', () => {
  it('names the file with the username and the date', () => {
    expect(exportFileName('josiehamilton', new Date(2026, 11, 7))).toBe(
      'final-meal-josiehamilton-2026-12-07.json',
    );
  });

  it('pads the month and day', () => {
    expect(exportFileName('sam', new Date(2027, 0, 3))).toBe('final-meal-sam-2027-01-03.json');
  });
});
