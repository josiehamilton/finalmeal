import { describe, expect, it } from 'vitest';
import { ApiError } from './errors';
import { getMyLists, shareList, updateSharedList } from './lists';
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
});
