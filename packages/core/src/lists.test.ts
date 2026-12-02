import { describe, expect, it } from 'vitest';
import { chipOptions } from './group';
import { FILTER_CASES, SLUG_CASES } from './list-cases';
import {
  decodeListFilter,
  defaultListTitle,
  encodeListFilter,
  everythingLabel,
  filterForChip,
  firstName,
  joinsAutomatically,
  listCountsLabel,
  listFiltersEqual,
  listOwnerLine,
  matchesListFilter,
  parseListFilter,
  slugifyListTitle,
  tierBreakdown,
  updatedAgo,
  type ListFilter,
  type ListPickLike,
  type ListTier,
} from './lists';

const T = {
  sushi: {
    id: '00000000-0000-4000-8000-000000000001',
    kind: 'food_type',
    slug: 'sushi',
    name: 'Sushi',
  },
  noodles: {
    id: '00000000-0000-4000-8000-000000000002',
    kind: 'food_type',
    slug: 'noodles',
    name: 'Noodles',
  },
  vegan: {
    id: '00000000-0000-4000-8000-000000000003',
    kind: 'dietary',
    slug: 'vegan',
    name: 'Vegan',
  },
  rainy: {
    id: '00000000-0000-4000-8000-000000000004',
    kind: 'personal',
    slug: 'rainy-day',
    name: 'Rainy day',
  },
} as const;

const CITIES = {
  van: { city: 'Vancouver', region: 'BC', country: 'CA' },
  tokyo: { city: 'Tokyo', region: null, country: 'JP' },
  bangkok: { city: 'Bangkok', region: null, country: 'TH' },
  lisbon: { city: 'Lisbon', region: null, country: 'PT' },
  mexico: { city: 'Mexico City', region: null, country: 'MX' },
  seoul: { city: 'Seoul', region: null, country: 'KR' },
  naples: { city: 'Naples', region: null, country: 'IT' },
};

let n = 0;
function pick(
  city: keyof typeof CITIES,
  tier: ListTier,
  tags: Array<(typeof T)[keyof typeof T]> = [],
): ListPickLike {
  n += 1;
  return {
    id: `p${n}`,
    tier,
    place: { id: `${city}-${n % 3}`, ...CITIES[city] },
    tags,
  } as ListPickLike & {
    id: string;
  };
}

// Josie-shaped: 17 picks, 7 cities, 8 in Vancouver, 4 Finals, 7 sushi or noodles, one vegan noodle dish.
const JOSIE: ListPickLike[] = [
  pick('van', 'final', [T.noodles, T.vegan]),
  pick('van', 'final', [T.sushi]),
  pick('tokyo', 'final', [T.sushi]),
  pick('naples', 'final'),
  pick('van', 'honorable', [T.sushi, T.rainy]),
  pick('van', 'honorable', [T.noodles]),
  pick('van', 'honorable'),
  pick('van', 'honorable'),
  pick('van', 'honorable'),
  pick('van', 'honorable'),
  pick('tokyo', 'honorable', [T.sushi]),
  pick('tokyo', 'honorable'),
  pick('bangkok', 'honorable', [T.noodles]),
  pick('bangkok', 'honorable'),
  pick('lisbon', 'honorable'),
  pick('mexico', 'honorable'),
  pick('seoul', 'honorable'),
];

const matches = (f: ListFilter) => JOSIE.filter((p) => matchesListFilter(p, f));

describe('slugifyListTitle', () => {
  it.each(SLUG_CASES)('%s -> %s', (title, slug) => {
    expect(slugifyListTitle(title)).toBe(slug);
  });
  it('keeps long titles to whole words within 50', () => {
    const slug = slugifyListTitle(SLUG_CASES[7]![0]);
    expect(slug.length).toBeLessThanOrEqual(50);
    expect(slug.endsWith('-')).toBe(false);
  });
  it('cuts at 50 when there is no hyphen', () => {
    expect(slugifyListTitle('a'.repeat(80))).toBe('a'.repeat(50));
  });
});

describe('parseListFilter', () => {
  it.each(FILTER_CASES)('$name', ({ input, normal }) => {
    const r = parseListFilter(input);
    if (normal === null) expect(r.ok).toBe(false);
    else expect(r).toEqual({ ok: true, filter: normal });
  });
  it('rejects a city with an empty name', () => {
    expect(parseListFilter({ scope: 'custom', cities: ['|BC|CA'] }).ok).toBe(false);
  });
  it('compares normal forms', () => {
    expect(
      listFiltersEqual(
        { scope: 'custom', cities: ['B|x|y', 'A|x|y'] },
        { scope: 'custom', cities: ['A|x|y', 'B|x|y', 'A|x|y'] },
      ),
    ).toBe(true);
    expect(listFiltersEqual({ scope: 'custom' }, { scope: 'everything' })).toBe(true);
    expect(listFiltersEqual({ scope: 'final_five' }, { scope: 'everything' })).toBe(false);
  });
});

describe('matchesListFilter', () => {
  it('matches a city', () => {
    expect(matches({ scope: 'custom', cities: ['Vancouver|BC|CA'] })).toHaveLength(8);
  });
  it('needs every kind, any value within a kind', () => {
    const both = matches({
      scope: 'custom',
      food_type_tag_ids: [T.noodles.id],
      dietary_tag_ids: [T.vegan.id],
    });
    expect(both).toHaveLength(1);
    expect(both[0]!.tags.map((t) => t.slug)).toEqual(['noodles', 'vegan']);
    expect(
      matches({ scope: 'custom', food_type_tag_ids: [T.sushi.id, T.noodles.id] }),
    ).toHaveLength(7);
  });
  it('final_five is the Finals; everything is all', () => {
    expect(matches({ scope: 'final_five' })).toHaveLength(4);
    expect(matches({ scope: 'everything' })).toHaveLength(17);
  });
  it('matches a personal tag and tiers', () => {
    expect(matches({ scope: 'custom', personal_tag_ids: [T.rainy.id] })).toHaveLength(1);
    expect(matches({ scope: 'custom', tiers: ['final'] })).toHaveLength(4);
    expect(matches({ scope: 'custom', tiers: ['honorable'], cities: ['Tokyo||JP'] })).toHaveLength(
      2,
    );
  });
  it('does not take a food type id for dietary', () => {
    expect(matches({ scope: 'custom', dietary_tag_ids: [T.sushi.id] })).toHaveLength(0);
  });
});

describe('filterForChip', () => {
  const chips = chipOptions(JOSIE);
  it('makes a city filter', () => {
    const chip = chips.find((c) => c.kind === 'city' && c.label === 'Vancouver')!;
    expect(filterForChip(chip, JOSIE)).toEqual({ scope: 'custom', cities: ['Vancouver|BC|CA'] });
  });
  it('makes a tag filter by kind', () => {
    expect(
      filterForChip(
        chips.find((c) => c.label === 'Sushi')!,
        JOSIE,
      ),
    ).toEqual({
      scope: 'custom',
      food_type_tag_ids: [T.sushi.id],
    });
    expect(
      filterForChip(
        chips.find((c) => c.label === 'Vegan')!,
        JOSIE,
      ),
    ).toEqual({
      scope: 'custom',
      dietary_tag_ids: [T.vegan.id],
    });
    expect(
      filterForChip(
        chips.find((c) => c.label === 'Rainy day')!,
        JOSIE,
      ),
    ).toEqual({
      scope: 'custom',
      personal_tag_ids: [T.rainy.id],
    });
  });
  it('returns null for a tag that is not in the picks', () => {
    const gone = {
      kind: 'tag' as const,
      value: 'gone',
      label: 'Gone',
      count: 0,
      tagKind: 'food_type' as const,
    };
    expect(filterForChip(gone, JOSIE)).toBeNull();
  });
});

describe('defaultListTitle', () => {
  const t = (f: ListFilter, labels = {}) => defaultListTitle('Josie', f, labels);
  it('names the cases', () => {
    expect(t({ scope: 'final_five' })).toBe('Josie’s Final Meal');
    expect(t({ scope: 'everything' })).toBe('Josie’s picks');
    expect(t({ scope: 'custom', cities: ['Vancouver|BC|CA'] }, { city: 'Vancouver' })).toBe(
      'Josie’s Vancouver',
    );
    expect(t({ scope: 'custom', food_type_tag_ids: ['x'] }, { tags: ['Sushi'] })).toBe(
      'Josie’s Sushi',
    );
    expect(t({ scope: 'custom', personal_tag_ids: ['x'] }, { tags: ['Rainy day'] })).toBe(
      'Josie’s Rainy day',
    );
    expect(
      t(
        { scope: 'custom', cities: ['Tokyo||JP'], dietary_tag_ids: ['x'] },
        { city: 'Tokyo', tags: ['Vegan'] },
      ),
    ).toBe('Vegan in Tokyo');
    expect(
      t(
        { scope: 'custom', cities: ['Tokyo||JP'], dietary_tag_ids: ['x', 'y'] },
        { city: 'Tokyo', tags: ['Vegan', 'Gluten-free'] },
      ),
    ).toBe('Vegan & Gluten-free in Tokyo');
  });
  it('falls back to Josie’s list', () => {
    expect(t({ scope: 'custom', tiers: ['final'] })).toBe('Josie’s list');
    expect(t({ scope: 'custom', cities: ['A||B', 'C||D'] }, { city: 'A' })).toBe('Josie’s list');
    expect(t({ scope: 'custom', food_type_tag_ids: ['a', 'b'] }, { tags: ['A', 'B'] })).toBe(
      'Josie’s list',
    );
  });
  it('clamps the title to 80 characters', () => {
    expect([...defaultListTitle('x'.repeat(100), { scope: 'everything' }, {})]).toHaveLength(80);
    expect([...defaultListTitle('🍜'.repeat(100), { scope: 'everything' }, {})]).toHaveLength(80);
  });
  it('takes the first name', () => {
    expect(firstName('Josie Hamilton', 'jh')).toBe('Josie');
    expect(firstName('  ', 'josiehamilton')).toBe('josiehamilton');
  });
});

describe('encode and decode', () => {
  it('round-trips', () => {
    const f: ListFilter = { scope: 'custom', cities: ['Vancouver|BC|CA'], tiers: ['final'] };
    expect(decodeListFilter(encodeListFilter(f))).toEqual(f);
  });
  it('normalises before encoding and throws on an invalid filter', () => {
    expect(encodeListFilter({ scope: 'custom' })).toBe('{"scope":"everything"}');
    expect(() => encodeListFilter({ scope: 'x' } as unknown as ListFilter)).toThrow();
  });
  it('rejects bad input', () => {
    expect(decodeListFilter('{"scope":"x"}')).toBeNull();
    expect(decodeListFilter('not json')).toBeNull();
  });
});

describe('labels', () => {
  it('counts', () => {
    expect(listCountsLabel(8, 6)).toBe('8 picks at 6 spots');
    expect(listCountsLabel(1, 1)).toBe('1 pick at 1 spot');
  });
  it('tiers', () => {
    expect(tierBreakdown(1, 7)).toBe('1 Final Meal · 7 Honorable');
    expect(tierBreakdown(2, 0)).toBe('2 Final Meals');
    expect(tierBreakdown(0, 3)).toBe('3 Honorable');
  });
  it('everything', () => {
    expect(everythingLabel(JOSIE)).toBe('17 picks · 7 cities');
    expect(everythingLabel(JOSIE.slice(0, 1))).toBe('1 pick · 1 city');
  });
  it('owner line', () => {
    expect(listOwnerLine('josiehamilton', 2)).toBe('@josiehamilton · 2 picks');
    expect(listOwnerLine('josiehamilton', 1)).toBe('@josiehamilton · 1 pick');
  });
});

describe('updatedAgo', () => {
  const now = new Date(2026, 10, 20, 12, 0, 0);
  const ago = (ms: number) => updatedAgo(new Date(now.getTime() - ms).toISOString(), now);
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  it('covers every band', () => {
    expect(ago(30_000)).toBe('updated just now');
    expect(ago(-5000)).toBe('updated just now');
    expect(ago(MIN)).toBe('updated 1 minute ago');
    expect(ago(5 * MIN)).toBe('updated 5 minutes ago');
    expect(ago(HOUR)).toBe('updated 1 hour ago');
    expect(ago(3 * HOUR)).toBe('updated 3 hours ago');
    expect(ago(DAY + HOUR)).toBe('updated yesterday');
    expect(ago(2 * DAY)).toBe('updated 2 days ago');
    expect(ago(29 * DAY)).toBe('updated 29 days ago');
    expect(updatedAgo(new Date(2026, 10, 3, 9).toISOString(), new Date(2026, 11, 20))).toBe(
      'updated on 3 Nov',
    );
  });
});

describe('updatedAgo with a bad date', () => {
  it('returns an empty string', () => {
    expect(updatedAgo('not a date', new Date())).toBe('');
  });
});

describe('joinsAutomatically', () => {
  it('covers every branch', () => {
    expect(joinsAutomatically({ scope: 'custom', cities: ['V||C'] }, { city: 'Vancouver' })).toBe(
      'New Vancouver picks join automatically.',
    );
    expect(
      joinsAutomatically({ scope: 'custom', food_type_tag_ids: ['x'] }, { tag: 'Sushi' }),
    ).toBe('New Sushi picks join automatically.');
    expect(joinsAutomatically({ scope: 'everything' }, {})).toBe('New picks join automatically.');
    expect(joinsAutomatically({ scope: 'final_five' }, {})).toBe(
      'Swap a dish and the list changes too.',
    );
    expect(
      joinsAutomatically(
        { scope: 'custom', cities: ['V||C'], tiers: ['final'] },
        { city: 'Vancouver' },
      ),
    ).toBe('New picks that match join automatically.');
  });
});
