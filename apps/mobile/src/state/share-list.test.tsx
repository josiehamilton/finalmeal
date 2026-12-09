import { act, renderHook } from '@testing-library/react-native';
import { ApiError, shareList } from '@finalmeal/api';
import type { OwnedList } from '@finalmeal/api';
import type { ListFilter } from '@finalmeal/core';
import { seedPicks } from '../test-support/seed-picks';
import {
  cityLabelFromKey,
  draftFromFilter,
  filterFromDraft,
  rankTagChips,
  remainingSentence,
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
    expect(filterFromDraft(draftFromFilter({ scope: 'final_five' }))).toEqual({
      scope: 'final_five',
    });
  });

  it('turns Final Meal and Everything into custom lists when a choice narrows them', () => {
    expect(toCustom(draftFromFilter({ scope: 'final_five' })).tiers).toEqual(['final']);
    expect(toCustom(draftFromFilter({ scope: 'everything' })).tiers).toEqual([
      'final',
      'honorable',
    ]);
    const next = toggleCityInDraft(draftFromFilter({ scope: 'everything' }), 'Tokyo|Tokyo|JP');
    expect(filterFromDraft(next)).toEqual({ scope: 'custom', cities: ['Tokyo|Tokyo|JP'] });
  });

  it('an empty custom draft is Everything', () => {
    expect(filterFromDraft(draftFromFilter({ scope: 'custom' }))).toEqual({ scope: 'everything' });
  });

  it('labels a city key', () => {
    expect(cityLabelFromKey('Vancouver|BC|CA')).toBe('Vancouver, BC');
    expect(cityLabelFromKey('Singapore||SG')).toBe('Singapore');
    expect(cityLabelFromKey('Tokyo|Tokyo|JP')).toBe('Tokyo');
    expect(cityLabelFromKey('Portland|ME|US')).toBe('Portland, ME');
  });
});

describe('rankTagChips', () => {
  const picks = seedPicks();
  const van = draftFromFilter({ scope: 'custom', cities: ['Vancouver|BC|CA'] });

  it('puts dietary tags first, then food types, then personal tags, at most six', () => {
    const names = rankTagChips(picks, van).map((t) => `${t.kind}:${t.name}`);
    expect(names).toEqual([
      'dietary:Gluten-free',
      'dietary:Dairy-free',
      'dietary:Low-FODMAP',
      'dietary:Vegan',
      'food_type:Noodles',
      'food_type:Thai',
    ]);
  });

  it('keeps a chosen tag even when it ranks below the limit', () => {
    const spicy = picks.flatMap((p) => p.tags).find((t) => t.name === 'Spicy')!;
    const chosen = { ...van, personal: [spicy.id] };
    const names = rankTagChips(picks, chosen).map((t) => t.name);
    expect(names).toHaveLength(7);
    expect(names).toContain('Spicy');
  });

  it('counts only picks that fit the city and tiers, not the tag choice', () => {
    const vegan = picks.flatMap((p) => p.tags).find((t) => t.name === 'Vegan')!;
    const chosen = { ...van, dietary: [vegan.id] };
    expect(rankTagChips(picks, chosen).map((t) => t.name)).toContain('Gluten-free');
  });

  it('is empty for a draft that is not a filter', () => {
    expect(rankTagChips(picks, { ...van, cities: ['x'] })).toEqual([]);
  });
});

describe('remainingSentence', () => {
  const joins = 'New Vancouver picks join automatically.';
  it('is just the sentence with nothing remaining', () => {
    expect(remainingSentence([], joins)).toBe(joins);
  });
  it('names up to five remaining spots', () => {
    expect(remainingSentence(['A', 'B', 'C'], joins)).toBe(`+ A, B, C. ${joins}`);
    expect(remainingSentence(['A', 'B', 'C', 'D', 'E'], joins)).toBe(`+ A, B, C, D, E. ${joins}`);
  });
  it('names four and counts the rest beyond five', () => {
    expect(remainingSentence(['A', 'B', 'C', 'D', 'E', 'F', 'G'], joins)).toBe(
      `+ A, B, C, D and 3 more. ${joins}`,
    );
  });
});
