import { MONTHS } from './social';
import { cityKey, type ChipOption, type PickLike, type TagKind } from './group';

export type ListScope = 'final_five' | 'everything' | 'custom';
export type ListTier = 'final' | 'honorable';

/** What a shared list contains. Snake_case because it is stored as is. */
export interface ListFilter {
  scope: ListScope;
  cities?: string[];
  food_type_tag_ids?: string[];
  dietary_tag_ids?: string[];
  personal_tag_ids?: string[];
  tiers?: ListTier[];
}

export const LIST_FILTER_MAX_ENTRIES = 20;

const SCOPES: readonly string[] = ['final_five', 'everything', 'custom'];
const TIERS: readonly string[] = ['final', 'honorable'];
const KEYS = [
  'scope',
  'cities',
  'food_type_tag_ids',
  'dietary_tag_ids',
  'personal_tag_ids',
  'tiers',
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function compareCodePoints(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  for (let i = 0; i < Math.min(x.length, y.length); i += 1) {
    const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!;
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

function isCityKey(s: string): boolean {
  const length = [...s].length;
  if (length < 1 || length > 200) return false;
  if (/[\u0000-\u001f\u007f-\u009f]/.test(s)) return false;
  const parts = s.split('|');
  return parts.length === 3 && /[^ ]/.test(parts[0]!);
}

type ArrayResult = { ok: true; values: string[] } | { ok: false; reason: string };

function cleanArray(
  key: string,
  value: unknown,
  valid: (s: string) => boolean,
  map: (s: string) => string,
): ArrayResult {
  if (!Array.isArray(value)) return { ok: false, reason: `${key} must be a list` };
  if (value.length > LIST_FILTER_MAX_ENTRIES) {
    return { ok: false, reason: `${key} has more than ${LIST_FILTER_MAX_ENTRIES} entries` };
  }
  const out = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string' || !valid(item)) {
      return { ok: false, reason: `${key} has an invalid entry` };
    }
    out.add(map(item));
  }
  return { ok: true, values: [...out].sort(compareCodePoints) };
}

/** Validates a filter and returns its normal form (de-duplicated, sorted, empties dropped). */
export function parseListFilter(
  input: unknown,
): { ok: true; filter: ListFilter } | { ok: false; reason: string } {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, reason: 'filter must be an object' };
  }
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!KEYS.includes(key)) return { ok: false, reason: `unknown key ${key}` };
  }
  const scope = obj.scope;
  if (typeof scope !== 'string' || !SCOPES.includes(scope)) {
    return { ok: false, reason: 'scope must be final_five, everything or custom' };
  }
  const filter: ListFilter = { scope: scope as ListScope };

  const arrays: Array<[keyof ListFilter, (s: string) => boolean, (s: string) => string]> = [
    ['cities', isCityKey, (s) => s],
    ['food_type_tag_ids', (s) => UUID.test(s), (s) => s.toLowerCase()],
    ['dietary_tag_ids', (s) => UUID.test(s), (s) => s.toLowerCase()],
    ['personal_tag_ids', (s) => UUID.test(s), (s) => s.toLowerCase()],
    ['tiers', (s) => TIERS.includes(s), (s) => s],
  ];
  for (const [key, valid, map] of arrays) {
    if (obj[key] === undefined) continue;
    const r = cleanArray(key, obj[key], valid, map);
    if (!r.ok) return r;
    if (r.values.length === 0) continue;
    if (key === 'tiers') {
      if (r.values.length < 2) filter.tiers = r.values as ListTier[];
    } else {
      (filter as unknown as Record<string, string[]>)[key] = r.values;
    }
  }

  const remaining = Object.keys(filter).filter((k) => k !== 'scope');
  if (filter.scope !== 'custom') {
    if (remaining.length > 0) return { ok: false, reason: `${filter.scope} takes no other keys` };
    return { ok: true, filter };
  }
  if (remaining.length === 0) return { ok: true, filter: { scope: 'everything' } };
  return { ok: true, filter };
}

function normal(f: ListFilter): ListFilter | null {
  const r = parseListFilter(f);
  return r.ok ? r.filter : null;
}

/** True when two filters have the same normal form. */
export function listFiltersEqual(a: ListFilter, b: ListFilter): boolean {
  const x = normal(a);
  const y = normal(b);
  return x !== null && y !== null && JSON.stringify(x) === JSON.stringify(y);
}

export interface ListPickLike extends PickLike {
  tier: ListTier;
  tags: ReadonlyArray<{ id: string; kind: TagKind; slug: string; name: string }>;
}

/** Whether a pick belongs in a list with this filter (all kinds must match; any value within a kind). */
export function matchesListFilter(pick: ListPickLike, filter: ListFilter): boolean {
  if (filter.scope === 'final_five') return pick.tier === 'final';
  if (filter.scope === 'everything') return true;
  if (filter.tiers && filter.tiers.length > 0 && !filter.tiers.includes(pick.tier)) return false;
  if (filter.cities && filter.cities.length > 0 && !filter.cities.includes(cityKey(pick.place))) {
    return false;
  }
  const hasTag = (kind: TagKind, ids: string[] | undefined) =>
    !ids || ids.length === 0 || pick.tags.some((t) => t.kind === kind && ids.includes(t.id));
  return (
    hasTag('food_type', filter.food_type_tag_ids) &&
    hasTag('dietary', filter.dietary_tag_ids) &&
    hasTag('personal', filter.personal_tag_ids)
  );
}

const TAG_KEY = {
  food_type: 'food_type_tag_ids',
  dietary: 'dietary_tag_ids',
  personal: 'personal_tag_ids',
} as const;

/** The filter a chip stands for: a city chip filters by city, a tag chip by that tag's id. */
export function filterForChip(chip: ChipOption, picks: readonly ListPickLike[]): ListFilter | null {
  if (chip.kind === 'city') return { scope: 'custom', cities: [chip.value] };
  for (const pick of picks) {
    const tag = pick.tags.find(
      (t) => t.slug === chip.value && (chip.tagKind === undefined || t.kind === chip.tagKind),
    );
    if (tag) return { scope: 'custom', [TAG_KEY[tag.kind]]: [tag.id] };
  }
  return null;
}

/** JSON of the normal form; throws on an invalid filter. */
export function encodeListFilter(f: ListFilter): string {
  const n = normal(f);
  if (!n) throw new Error('invalid list filter');
  return JSON.stringify(n);
}

export function decodeListFilter(s: string): ListFilter | null {
  try {
    return normal(JSON.parse(s) as ListFilter);
  } catch {
    return null;
  }
}

// Letters NFKD does not decompose, folded (both cases) before it.
const FOLD: Record<string, string> = {
  Ø: 'o',
  ø: 'o',
  ß: 'ss',
  ẞ: 'ss',
  Æ: 'ae',
  æ: 'ae',
  Œ: 'oe',
  œ: 'oe',
  Ł: 'l',
  ł: 'l',
  Đ: 'd',
  đ: 'd',
  Ð: 'd',
  ð: 'd',
  Þ: 'th',
  þ: 'th',
  ı: 'i',
};

/** Lower-cased ASCII slug of a title, matching the server's rules. */
export function slugifyListTitle(title: string): string {
  let s = title
    .replace(/[ØøßẞÆæŒœŁłĐđÐðÞþı]/g, (c) => FOLD[c] ?? c)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[A-Z]/g, (c) => c.toLowerCase())
    .replace(/['\u2018\u2019\u02bc]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (s.length > 50) {
    const cut = s.slice(0, 51).lastIndexOf('-');
    s = (cut > 0 ? s.slice(0, cut) : s.slice(0, 50)).replace(/^-+|-+$/g, '');
  }
  return s.length < 3 ? 'list' : s;
}

export function firstName(displayName: string, username: string): string {
  return displayName.trim().split(/\s+/)[0] || username;
}

/** The title a new list starts with. */
export function defaultListTitle(
  first: string,
  filter: ListFilter,
  labels: { city?: string; tags?: string[] },
): string {
  return [...rawTitle(first, filter, labels)].slice(0, 80).join('');
}

function rawTitle(
  first: string,
  filter: ListFilter,
  labels: { city?: string; tags?: string[] },
): string {
  const fallback = `${first}’s list`;
  if (filter.scope === 'final_five') return `${first}’s Final Meal`;
  if (filter.scope === 'everything') return `${first}’s picks`;
  if (filter.tiers?.length) return fallback;
  const cities = filter.cities?.length ?? 0;
  const tagCount =
    (filter.food_type_tag_ids?.length ?? 0) +
    (filter.dietary_tag_ids?.length ?? 0) +
    (filter.personal_tag_ids?.length ?? 0);
  const tags = labels.tags ?? [];
  if (cities === 1 && tagCount === 0 && labels.city) return `${first}’s ${labels.city}`;
  if (cities === 0 && tagCount === 1 && tags.length === 1) return `${first}’s ${tags[0]}`;
  if (cities === 1 && labels.city && tagCount >= 1 && tagCount <= 2 && tags.length === tagCount) {
    return `${tags.join(' & ')} in ${labels.city}`;
  }
  return fallback;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function listCountsLabel(picks: number, spots: number): string {
  return `${plural(picks, 'pick', 'picks')} at ${plural(spots, 'spot', 'spots')}`;
}

export function tierBreakdown(finals: number, honorables: number): string {
  const parts: string[] = [];
  if (finals > 0) parts.push(plural(finals, 'Final Meal', 'Final Meals'));
  if (honorables > 0) parts.push(`${honorables} Honorable`);
  return parts.join(' · ');
}

export function everythingLabel(picks: readonly PickLike[]): string {
  const cities = new Set(picks.map((p) => cityKey(p.place)));
  return `${plural(picks.length, 'pick', 'picks')} · ${plural(cities.size, 'city', 'cities')}`;
}

export function updatedAgo(iso: string, now: Date): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  const elapsed = now.getTime() - then.getTime();
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  if (elapsed < MIN) return 'updated just now';
  if (elapsed < HOUR)
    return `updated ${plural(Math.floor(elapsed / MIN), 'minute', 'minutes')} ago`;
  if (elapsed < DAY) return `updated ${plural(Math.floor(elapsed / HOUR), 'hour', 'hours')} ago`;
  if (elapsed < 2 * DAY) return 'updated yesterday';
  if (elapsed < 30 * DAY) return `updated ${Math.floor(elapsed / DAY)} days ago`;
  return `updated on ${then.getDate()} ${MONTHS[then.getMonth()]}`;
}

export function listOwnerLine(username: string, picks: number): string {
  return `@${username} · ${plural(picks, 'pick', 'picks')}`;
}

export function joinsAutomatically(
  filter: ListFilter,
  labels: { city?: string; tag?: string },
): string {
  if (filter.scope === 'final_five') return 'Swap a dish and the list changes too.';
  if (filter.scope === 'everything') return 'New picks join automatically.';
  const cities = filter.cities?.length ?? 0;
  const tagCount =
    (filter.food_type_tag_ids?.length ?? 0) +
    (filter.dietary_tag_ids?.length ?? 0) +
    (filter.personal_tag_ids?.length ?? 0);
  if (!filter.tiers?.length) {
    if (cities === 1 && tagCount === 0 && labels.city) {
      return `New ${labels.city} picks join automatically.`;
    }
    if (cities === 0 && tagCount === 1 && labels.tag) {
      return `New ${labels.tag} picks join automatically.`;
    }
  }
  return 'New picks that match join automatically.';
}
