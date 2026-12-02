import { act, renderHook } from '@testing-library/react-native';
import { ApiError, shareList } from '@finalmeal/api';
import type { OwnedList } from '@finalmeal/api';
import type { ListFilter } from '@finalmeal/core';
import {
  cityLabelFromKey,
  draftFromFilter,
  filterFromDraft,
  toCustom,
  toggleCityInDraft,
  useShareList,
} from './share-list';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  shareList: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
const mockShare = jest.mocked(shareList);

const LIST = { id: 'l1', slug: 'josies-picks', title: 'Josie’s picks' } as OwnedList;
const EVERYTHING: ListFilter = { scope: 'everything' };

describe('useShareList', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shares with the trimmed title and returns the list', async () => {
    mockShare.mockResolvedValue(LIST);
    const { result } = await renderHook(() => useShareList());
    let list: OwnedList | null = null;
    await act(async () => {
      list = await result.current.share('  Josie’s picks ', EVERYTHING);
    });
    expect(list).toBe(LIST);
    expect(mockShare).toHaveBeenCalledWith(
      { fake: 'client' },
      { filter: EVERYTHING, title: 'Josie’s picks' },
    );
    expect(result.current.busy).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('keeps friendly copy for a failure, resolves null, and clears it on the next try', async () => {
    mockShare.mockRejectedValueOnce(new ApiError('limit', 'list_limit'));
    const { result } = await renderHook(() => useShareList());
    let list: OwnedList | null = LIST;
    await act(async () => {
      list = await result.current.share('x', EVERYTHING);
    });
    expect(list).toBeNull();
    expect(result.current.error).toBe('You’ve made a lot of lists today. Try again tomorrow.');
    mockShare.mockResolvedValueOnce(LIST);
    await act(async () => {
      await result.current.share('x', EVERYTHING);
    });
    expect(result.current.error).toBeNull();
  });

  it('ignores a second press while one call is in flight', async () => {
    let finish: (l: OwnedList) => void = () => undefined;
    mockShare.mockReturnValue(new Promise<OwnedList>((resolve) => (finish = resolve)));
    const { result } = await renderHook(() => useShareList());
    let first: Promise<OwnedList | null> = Promise.resolve(null);
    await act(async () => {
      first = result.current.share('x', EVERYTHING);
    });
    expect(result.current.busy).toBe(true);
    let second: OwnedList | null = LIST;
    await act(async () => {
      second = await result.current.share('x', EVERYTHING);
    });
    expect(second).toBeNull();
    expect(mockShare).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish(LIST);
      await first;
    });
    expect(result.current.busy).toBe(false);
  });
});

describe('the share draft', () => {
  it('round-trips a filter through its normal form', () => {
    const f: ListFilter = { scope: 'custom', cities: ['Vancouver|BC|CA'], tiers: ['honorable'] };
    expect(filterFromDraft(draftFromFilter(f))).toEqual(f);
    expect(filterFromDraft(draftFromFilter({ scope: 'final_five' }))).toEqual({ scope: 'final_five' });
  });

  it('turns Final Meal and Everything into custom lists when a choice narrows them', () => {
    expect(toCustom(draftFromFilter({ scope: 'final_five' })).tiers).toEqual(['final']);
    expect(toCustom(draftFromFilter({ scope: 'everything' })).tiers).toEqual(['final', 'honorable']);
    const next = toggleCityInDraft(draftFromFilter({ scope: 'everything' }), 'Tokyo|Tokyo|JP');
    expect(filterFromDraft(next)).toEqual({ scope: 'custom', cities: ['Tokyo|Tokyo|JP'] });
  });

  it('an empty custom draft is Everything', () => {
    expect(filterFromDraft(draftFromFilter({ scope: 'custom' }))).toEqual({ scope: 'everything' });
  });

  it('labels a city key', () => {
    expect(cityLabelFromKey('Vancouver|BC|CA')).toBe('Vancouver, BC');
    expect(cityLabelFromKey('Singapore||SG')).toBe('Singapore');
  });
});
