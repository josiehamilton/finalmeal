import type { ListFilter } from './lists';

// The same rows are repeated by hand in Task 2's pgTAP test
// (supabase/tests, the slug and filter case tables). Keep the two in step.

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
];

const A = '0a1b2c3d-0000-4000-8000-00000000000a';
const B = 'ffeeddcc-0000-4000-8000-00000000000b';
const TEN = 20;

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
  { name: 'empty custom becomes everything', input: { scope: 'custom' }, normal: { scope: 'everything' } },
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
      cities: Array.from({ length: TEN + 1 }, (_, i) => `City${i}|BC|CA`),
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
  { name: 'array instead of object', input: [], normal: null },
  { name: 'null', input: null, normal: null },
];
