import { ApiError } from '@finalmeal/api';
import type { FinalMealClient, SharedListPick, SharedListView } from '@finalmeal/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSharedList = vi.fn();
vi.mock('@finalmeal/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@finalmeal/api')>()),
  getSharedList: (...args: unknown[]) => getSharedList(...args),
}));

import { loadSharedList } from './shared-list';

const client = {} as FinalMealClient;
const list = { slug: 'josies-vancouver', title: 'Josie’s Vancouver' } as SharedListView;
const picks = [{ id: 'p1' }] as SharedListPick[];

describe('loadSharedList', () => {
  beforeEach(() => {
    getSharedList.mockReset();
  });

  it('returns the list and its picks', async () => {
    getSharedList.mockResolvedValue({ list, picks });
    expect(await loadSharedList('josies-vancouver', client)).toEqual({ status: 'ok', list, picks });
    expect(getSharedList).toHaveBeenCalledWith(client, 'josies-vancouver');
  });

  it('answers not_found for a list that is missing, turned off or blocked', async () => {
    getSharedList.mockResolvedValue(null);
    expect(await loadSharedList('no-such-list', client)).toEqual({ status: 'not_found' });
  });

  it.each([
    ['network', () => new ApiError('down', 'network')],
    ['timeout', () => new ApiError('slow', 'timeout')],
    ['fetch failure', () => new TypeError('fetch failed')],
    ['anything unexpected', () => new Error('boom')],
  ])('answers unavailable for %s', async (_name, makeError) => {
    getSharedList.mockImplementation(async () => {
      throw makeError();
    });
    expect(await loadSharedList('josies-vancouver', client)).toEqual({ status: 'unavailable' });
  });

  it('answers unavailable without a client', async () => {
    expect(await loadSharedList('josies-vancouver', null)).toEqual({ status: 'unavailable' });
    expect(getSharedList).not.toHaveBeenCalled();
  });

  it('refuses a bad slug before any request', async () => {
    for (const slug of [
      '../x',
      'a',
      'x'.repeat(61),
      'x'.repeat(500),
      'bad%00slug',
      'bad\u0000slug',
      '',
    ]) {
      expect(await loadSharedList(slug, client)).toEqual({ status: 'not_found' });
    }
    expect(getSharedList).not.toHaveBeenCalled();
  });

  it('checks the slug before it checks for a client', async () => {
    expect(await loadSharedList('../x', null)).toEqual({ status: 'not_found' });
  });
});
