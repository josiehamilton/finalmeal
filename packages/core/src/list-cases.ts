import { LIST_FILTER_MAX_ENTRIES, type ListFilter } from './lists';

// Every row here is repeated by hand in supabase/tests/database/shared_lists.test.sql
// (_list_slug_base and _normalize_list_filter, with repeat() for the long rows).
// Keep the two in step: add a row there when you add one here.

export const SLUG_CASES: Array<[title: string, slug: string]> = [
  ['Josie’s Vancouver', 'josies-vancouver'],
  ['Sushi, around the world', 'sushi-around-the-world'],
  ['Crème brûlée', 'creme-brulee'],
  ['🍜', 'list'],
  ['ab', 'list'],
  ['  Late   night!! ', 'late-night'],
  ["Mike's NYC", 'mikes-nyc'],
  [
    'Every noodle bowl and dumpling house I have ever loved in this whole, wide world',
    'every-noodle-bowl-and-dumpling-house-i-have-ever',
  ],
  ['----', 'list'],
  // Cuts: no hyphen, and either side of the 50/51 boundary (a x 45 then words).
  ['a'.repeat(80), 'a'.repeat(50)],
  [`${'a'.repeat(45)} bcde fghij`, `${'a'.repeat(45)}-bcde`],
  [`${'a'.repeat(45)} bcdef ghij`, 'a'.repeat(45)],
  // Letters NFKD does not decompose are folded first: o/ss/ae/oe/l/d/d/th/i.
  ['Smørrebrød', 'smorrebrod'],
  ['Straße', 'strasse'],
  ['Æbleskiver', 'aebleskiver'],
  // Compatibility forms.
  ['ﬁsh tacos', 'fish-tacos'],
  ['ＲＡＭＥＮ', 'ramen'],
  ['Top 5 ramen', 'top-5-ramen'],
  ['東京ラーメン', 'list'],
  ['abc', 'abc'],
  // Other apostrophes are dropped like ' and ’.
  ['Josie‘s Vancouver', 'josies-vancouver'],
  ['Josieʼs Vancouver', 'josies-vancouver'],
  // Capitals that NFKD produces survive: fold, NFKD, strip marks, ASCII lower-case.
  ['Pizza™ Night', 'pizzatm-night'],
  ['№ 1 Noodle House', 'no-1-noodle-house'],
  ['ØL BAR', 'ol-bar'],
  ['STRASSE vs STRAẞE', 'strasse-vs-strasse'],
];

const A = '0a1b2c3d-0000-4000-8000-00000000000a';
const B = 'ffeeddcc-0000-4000-8000-00000000000b';

export const FILTER_CASES: Array<{ name: string; input: unknown; normal: ListFilter | null }> = [
  { name: 'everything stays', input: { scope: 'everything' }, normal: { scope: 'everything' } },
  { name: 'final_five stays', input: { scope: 'final_five' }, normal: { scope: 'final_five' } },
  {
    name: 'duplicates and both tiers drop',
    input: {
      scope: 'custom',
      cities: ['Vancouver|BC|CA', 'Vancouver|BC|CA'],
      tiers: ['honorable', 'final'],
    },
    normal: { scope: 'custom', cities: ['Vancouver|BC|CA'] },
  },
  {
    name: 'empty custom becomes everything',
    input: { scope: 'custom' },
    normal: { scope: 'everything' },
  },
  {
    name: 'one tier stays',
    input: { scope: 'custom', tiers: ['honorable'] },
    normal: { scope: 'custom', tiers: ['honorable'] },
  },
  {
    name: 'uuids are lower-cased and sorted',
    input: { scope: 'custom', food_type_tag_ids: [B.toUpperCase(), A.toUpperCase()] },
    normal: { scope: 'custom', food_type_tag_ids: [A, B] },
  },
  {
    name: 'empty arrays are dropped',
    input: { scope: 'custom', tiers: [], cities: [] },
    normal: { scope: 'everything' },
  },
  { name: 'missing scope', input: { cities: ['Vancouver|BC|CA'] }, normal: null },
  { name: 'unknown scope', input: { scope: 'all' }, normal: null },
  { name: 'unknown key', input: { scope: 'custom', extra: 1 }, normal: null },
  { name: 'city without parts', input: { scope: 'custom', cities: ['Vancouver'] }, normal: null },
  { name: 'number in an array', input: { scope: 'custom', cities: [1] }, normal: null },
  {
    name: '21 entries',
    input: {
      scope: 'custom',
      cities: Array.from({ length: LIST_FILTER_MAX_ENTRIES + 1 }, (_, i) => `City${i}|BC|CA`),
    },
    normal: null,
  },
  { name: 'bad tier', input: { scope: 'custom', tiers: ['gold'] }, normal: null },
  { name: 'bad uuid', input: { scope: 'custom', dietary_tag_ids: ['nope'] }, normal: null },
  { name: 'final_five with a key', input: { scope: 'final_five', tiers: ['final'] }, normal: null },
  {
    name: 'everything with a key',
    input: { scope: 'everything', cities: ['Vancouver|BC|CA'] },
    normal: null,
  },
  {
    name: 'sorted by code point',
    input: { scope: 'custom', cities: ['b|x|y', 'B|x|y', 'É|x|y', '🍜|x|y', 'ｚ|x|y'] },
    normal: { scope: 'custom', cities: ['B|x|y', 'b|x|y', 'É|x|y', 'ｚ|x|y', '🍜|x|y'] },
  },
  {
    name: 'duplicates count toward the 20',
    input: { scope: 'custom', cities: Array.from({ length: 21 }, () => 'Vancouver|BC|CA') },
    normal: null,
  },
  {
    name: 'uuid without hyphens',
    input: { scope: 'custom', dietary_tag_ids: ['0a1b2c3d00004000800000000000000a'] },
    normal: null,
  },
  {
    name: 'uuid in braces',
    input: { scope: 'custom', dietary_tag_ids: ['{0a1b2c3d-0000-4000-8000-00000000000a}'] },
    normal: null,
  },
  {
    name: 'same uuid in two cases is one entry',
    input: {
      scope: 'custom',
      personal_tag_ids: [
        '0A1B2C3D-0000-4000-8000-00000000000A',
        '0a1b2c3d-0000-4000-8000-00000000000a',
      ],
    },
    normal: { scope: 'custom', personal_tag_ids: ['0a1b2c3d-0000-4000-8000-00000000000a'] },
  },
  { name: 'cities null', input: { scope: 'custom', cities: null }, normal: null },
  { name: 'cities a string', input: { scope: 'custom', cities: 'V|B|C' }, normal: null },
  {
    name: 'final_five with both tiers is final_five',
    input: { scope: 'final_five', tiers: ['final', 'honorable'] },
    normal: { scope: 'final_five' },
  },
  {
    name: 'everything with empty cities',
    input: { scope: 'everything', cities: [] },
    normal: { scope: 'everything' },
  },
  {
    name: 'city key of 200 characters',
    input: { scope: 'custom', cities: [`${'a'.repeat(194)}|BC|CA`] },
    normal: { scope: 'custom', cities: [`${'a'.repeat(194)}|BC|CA`] },
  },
  {
    name: 'city key of 201 characters',
    input: { scope: 'custom', cities: [`${'a'.repeat(195)}|BC|CA`] },
    normal: null,
  },
  {
    name: 'city key counted in characters, not code units',
    input: { scope: 'custom', cities: [`${'🍜'.repeat(100)}||JP`] },
    normal: { scope: 'custom', cities: [`${'🍜'.repeat(100)}||JP`] },
  },
  {
    name: 'control character in a city',
    input: { scope: 'custom', cities: ['Van\u0001|BC|CA'] },
    normal: null,
  },
  {
    name: 'whitespace-only city name',
    input: { scope: 'custom', cities: ['  |BC|CA'] },
    normal: null,
  },
  {
    // Blank means ASCII spaces only, as in SQL; a no-break space is a name.
    name: 'no-break-space city name is not blank',
    input: { scope: 'custom', cities: ['\u00a0|BC|CA'] },
    normal: { scope: 'custom', cities: ['\u00a0|BC|CA'] },
  },
  {
    name: 'C1 control character in a city',
    input: { scope: 'custom', cities: ['Van\u0085|BC|CA'] },
    normal: null,
  },
  { name: 'array instead of object', input: [], normal: null },
  { name: 'null', input: null, normal: null },
];
