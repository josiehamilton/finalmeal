import { describe, expect, it } from 'vitest';
import { ApiError } from './errors';
import {
  getMyLists,
  getSharedList,
  saveList,
  searchSharedLists,
  shareList,
  updateSharedList,
} from './lists';
import { fakeClient } from './test-support/fake-client';

const ROW = {
  id: 'l1',
  slug: 'josies-vancouver',
  title: 'Josie’s Vancouver',
  note: 'Kin Kao first.',
  filter: { scope: 'custom', cities: ['Vancouver|BC|CA'] },
  is_active: true,
  pick_count: 8,
  place_count: 6,
  final_count: 1,
  updated_at: '2026-11-26T10:00:00+00:00',
  created_at: '2026-11-20T10:00:00+00:00',
};

const OWNED = {
  id: 'l1',
  slug: 'josies-vancouver',
  title: 'Josie’s Vancouver',
  note: 'Kin Kao first.',
  filter: { scope: 'custom', cities: ['Vancouver|BC|CA'] },
  isActive: true,
  pickCount: 8,
  placeCount: 6,
  finalCount: 1,
  updatedAt: '2026-11-26T10:00:00+00:00',
  createdAt: '2026-11-20T10:00:00+00:00',
};

describe('list wrappers', () => {
  it('shareList sends the filter, title and note and maps the row', async () => {
    const { client, calls } = fakeClient(() => ({ data: [ROW] }));
    const list = await shareList(client, {
      filter: { scope: 'custom', cities: ['Vancouver|BC|CA'] },
      title: 'Josie’s Vancouver',
      note: 'Kin Kao first.',
    });
    expect(list).toEqual(OWNED);
    expect(calls).toEqual([
      {
        name: 'share_list',
        args: {
          p_filter: { scope: 'custom', cities: ['Vancouver|BC|CA'] },
          p_title: 'Josie’s Vancouver',
          p_note: 'Kin Kao first.',
        },
        options: undefined,
      },
    ]);
  });

  it('shareList sends no note when there is none', async () => {
    const { client, calls } = fakeClient(() => ({ data: [ROW] }));
    await shareList(client, { filter: { scope: 'everything' }, title: 'All' });
    expect(calls[0]!.args).toEqual({
      p_filter: { scope: 'everything' },
      p_title: 'All',
      p_note: undefined,
    });
  });

  it('updateSharedList sends p_clear_note and no p_note for note: null', async () => {
    const { client, calls } = fakeClient(() => ({ data: [ROW] }));
    await updateSharedList(client, 'l1', { note: null });
    expect(calls[0]!.name).toBe('update_shared_list');
    expect(calls[0]!.args).toMatchObject({ p_list_id: 'l1', p_clear_note: true });
    expect(calls[0]!.args).not.toHaveProperty('p_note');
  });

  it('updateSharedList sends the title, note and on/off state it is given', async () => {
    const { client, calls } = fakeClient(() => ({ data: [ROW] }));
    await updateSharedList(client, 'l1', { title: 'New', note: 'Hi', isActive: false });
    expect(calls[0]!.args).toEqual({
      p_list_id: 'l1',
      p_title: 'New',
      p_note: 'Hi',
      p_is_active: false,
    });
  });

  it('getMyLists reads with GET and maps each row', async () => {
    const { client, calls } = fakeClient(() => ({ data: [ROW, { ...ROW, id: 'l2', note: null }] }));
    const lists = await getMyLists(client);
    expect(lists).toHaveLength(2);
    expect(lists[0]).toEqual(OWNED);
    expect(lists[1]!.note).toBeNull();
    expect(calls[0]).toEqual({ name: 'get_my_lists', args: undefined, options: { get: true } });
  });

  it('getMyLists answers an empty list', async () => {
    const { client } = fakeClient(() => ({ data: null }));
    expect(await getMyLists(client)).toEqual([]);
  });

  it('throws invalid_list_filter for a row whose filter is not valid', async () => {
    const { client } = fakeClient(() => ({ data: [{ ...ROW, filter: { scope: 'all' } }] }));
    await expect(getMyLists(client)).rejects.toMatchObject({
      name: 'ApiError',
      code: 'invalid_list_filter',
    });
  });

  it('maps backend failures to friendly codes', async () => {
    const { client } = fakeClient(() => ({ error: { message: 'list_limit', code: 'P0001' } }));
    const error = await shareList(client, { filter: { scope: 'everything' }, title: 'x' }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('list_limit');
  });

  describe('reading a shared list', () => {
    const LIST_ROW = {
      id: 'l1',
      slug: 'josies-vancouver',
      title: 'Josie’s Vancouver',
      note: 'Kin Kao first.',
      filter: null,
      is_active: true,
      updated_at: '2026-11-26T10:00:00+00:00',
      owner_id: 'u1',
      owner_username: 'josiehamilton',
      owner_display_name: 'Josie Hamilton',
      owner_avatar_path: 'u1/a.jpg',
      owner_is_private: false,
      pick_count: 8,
      place_count: 6,
      final_count: 1,
      honorable_count: 7,
      viewer_is_owner: false,
      viewer_follow_state: 'active',
    };
    const PLACE = {
      id: 'pl1',
      name: 'Skewers',
      area: null,
      address: null,
      city: 'Vancouver',
      region: 'BC',
      country: 'CA',
      source: 'seed',
      location: { type: 'Point', coordinates: [-123.1, 49.28] },
      location_precision: 'exact',
    };
    const PICK_ROW = {
      pick_id: 'k1',
      tier: 'final',
      slot: 1,
      note: null,
      photo_path: 'u1/gyro.jpg',
      original_dish_name: 'Pork Gyro',
      created_at: '2026-11-01T10:00:00+00:00',
      dish_id: 'd1',
      dish_name: 'Pork Gyro',
      place: PLACE,
      tags: [{ id: 't1', kind: 'food_type', name: 'Greek', slug: 'greek', is_featured: false }],
      can_open: true,
      saved: true,
    };

    it('maps the list row and the pick rows, reading both with GET', async () => {
      const { client, calls } = fakeClient((call) => ({
        data: call.name === 'get_shared_list' ? [LIST_ROW] : [PICK_ROW],
      }));
      const result = await getSharedList(client, 'josies-vancouver');
      expect(result).not.toBeNull();
      expect(result!.list).toEqual({
        id: 'l1',
        slug: 'josies-vancouver',
        title: 'Josie’s Vancouver',
        note: 'Kin Kao first.',
        isActive: true,
        updatedAt: '2026-11-26T10:00:00+00:00',
        owner: {
          id: 'u1',
          username: 'josiehamilton',
          displayName: 'Josie Hamilton',
          avatarUrl: expect.stringContaining('u1/a.jpg'),
          isPrivate: false,
        },
        pickCount: 8,
        placeCount: 6,
        finalCount: 1,
        honorableCount: 7,
        viewerIsOwner: false,
        followState: 'active',
        filter: null,
      });
      expect(result!.picks).toHaveLength(1);
      expect(result!.picks[0]).toMatchObject({
        id: 'k1',
        tier: 'final',
        slot: 1,
        photoUrl: 'https://files.test/pick-photos/u1/gyro.jpg',
        canOpen: true,
        saved: true,
        dish: { id: 'd1', name: 'Pork Gyro' },
      });
      expect(result!.picks[0]!.tags.map((t) => t.slug)).toEqual(['greek']);
      expect(calls.map((c) => [c.name, c.args, c.options])).toEqual([
        ['get_shared_list', { p_slug: 'josies-vancouver' }, { get: true }],
        ['get_shared_list_picks', { p_slug: 'josies-vancouver' }, { get: true }],
      ]);
    });

    it('parses the owner’s filter and leaves a null follow state null', async () => {
      const { client } = fakeClient((call) => ({
        data:
          call.name === 'get_shared_list'
            ? [
                {
                  ...LIST_ROW,
                  filter: { scope: 'custom', cities: ['Vancouver|BC|CA'] },
                  viewer_is_owner: true,
                  viewer_follow_state: null,
                  owner_is_private: true,
                },
              ]
            : [],
      }));
      const result = await getSharedList(client, 'x');
      expect(result!.list.filter).toEqual({ scope: 'custom', cities: ['Vancouver|BC|CA'] });
      expect(result!.list.followState).toBeNull();
      expect(result!.list.owner.isPrivate).toBe(true);
      expect(result!.picks).toEqual([]);
    });

    it('resolves null for list_not_found and rethrows other failures', async () => {
      const missing = fakeClient(() => ({ error: { message: 'list_not_found', code: 'P0001' } }));
      expect(await getSharedList(missing.client, 'nope')).toBeNull();
      const down = fakeClient(() => ({ error: { message: 'Failed to fetch', code: '' } }));
      await expect(getSharedList(down.client, 'x')).rejects.toMatchObject({ code: 'network' });
    });

    it('searchSharedLists maps hits and makes no call for a blank query', async () => {
      const blank = fakeClient(() => ({ data: [] }));
      expect(await searchSharedLists(blank.client, '  ')).toEqual([]);
      expect(blank.calls).toEqual([]);
      const { client, calls } = fakeClient(() => ({
        data: [
          {
            slug: 'josies-ramen',
            title: 'Ramen',
            owner_id: 'u1',
            owner_username: 'j',
            pick_count: 2,
          },
        ],
      }));
      expect(await searchSharedLists(client, ' ramen ', 5)).toEqual([
        { slug: 'josies-ramen', title: 'Ramen', ownerId: 'u1', ownerUsername: 'j', pickCount: 2 },
      ]);
      expect(calls[0]).toEqual({
        name: 'search_shared_lists',
        args: { p_q: 'ramen', p_limit: 5 },
        options: { get: true },
      });
    });

    it('saveList returns how many were saved', async () => {
      const { client, calls } = fakeClient(() => ({ data: 6 }));
      expect(await saveList(client, 'josies-vancouver')).toBe(6);
      expect(calls[0]).toEqual({
        name: 'save_list',
        args: { p_slug: 'josies-vancouver' },
        options: undefined,
      });
      const none = fakeClient(() => ({ data: null }));
      expect(await saveList(none.client, 'x')).toBe(0);
    });
  });
});
