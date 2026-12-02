import { useCallback, useEffect, useRef, useState } from 'react';
import { friendlyMessage, shareList } from '@finalmeal/api';
import type { OwnedList, Pick, Tag } from '@finalmeal/api';
import { parseListFilter } from '@finalmeal/core';
import type { ListFilter, ListScope, ListTier } from '@finalmeal/core';
import { getSupabase } from '../lib/supabase';

export interface ShareListControl {
  /** Makes (or finds) the list for this filter, with this title. Resolves null on failure, never rejects. */
  share: (title: string, filter: ListFilter) => Promise<OwnedList | null>;
  /** A call is in flight; a second press is ignored until it ends. */
  busy: boolean;
  /** Friendly copy for the last failure, cleared by the next try. */
  error: string | null;
  clearError: () => void;
}

/** `shareList` for the Share a list screen: one call at a time, friendly errors, and the buttons stay usable. */
export function useShareList(): ShareListControl {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const share = useCallback(async (title: string, filter: ListFilter) => {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      return await shareList(getSupabase(), { filter, title: title.trim() });
    } catch (e) {
      if (mounted.current) setError(friendlyMessage(e));
      return null;
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);
  return { share, busy, error, clearError };
}

/** What the person has chosen on Share a list. Tag ids are the picks' own tag ids. */
export interface ShareDraft {
  scope: ListScope;
  cities: string[];
  foodTypes: string[];
  dietary: string[];
  personal: string[];
  tiers: ListTier[];
}

const BOTH: ListTier[] = ['final', 'honorable'];

export function draftFromFilter(filter: ListFilter): ShareDraft {
  return {
    scope: filter.scope,
    cities: filter.cities ?? [],
    foodTypes: filter.food_type_tag_ids ?? [],
    dietary: filter.dietary_tag_ids ?? [],
    personal: filter.personal_tag_ids ?? [],
    tiers: filter.tiers ?? (filter.scope === 'final_five' ? ['final'] : BOTH),
  };
}

/** The list's normal filter, or null when the draft cannot be one. */
export function filterFromDraft(draft: ShareDraft): ListFilter | null {
  if (draft.scope !== 'custom') return { scope: draft.scope };
  const input: ListFilter = { scope: 'custom' };
  if (draft.cities.length > 0) input.cities = draft.cities;
  if (draft.foodTypes.length > 0) input.food_type_tag_ids = draft.foodTypes;
  if (draft.dietary.length > 0) input.dietary_tag_ids = draft.dietary;
  if (draft.personal.length > 0) input.personal_tag_ids = draft.personal;
  if (draft.tiers.length === 1) input.tiers = draft.tiers;
  const parsed = parseListFilter(input);
  return parsed.ok ? parsed.filter : null;
}

/** A choice narrows the list, so Final Meal and Everything become a custom list that starts from the same picks. */
export function toCustom(draft: ShareDraft): ShareDraft {
  if (draft.scope === 'custom') return draft;
  return { ...draft, scope: 'custom', tiers: draft.scope === 'final_five' ? ['final'] : BOTH };
}

export type DraftTagKey = 'foodTypes' | 'dietary' | 'personal';

export function draftKeyForTag(tag: Pick['tags'][number]): DraftTagKey {
  return tag.kind === 'food_type' ? 'foodTypes' : tag.kind === 'dietary' ? 'dietary' : 'personal';
}

function toggled(list: readonly string[], value: string): string[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function toggleTagInDraft(draft: ShareDraft, tag: Tag): ShareDraft {
  const next = toCustom(draft);
  const key = draftKeyForTag(tag);
  return { ...next, [key]: toggled(next[key], tag.id) };
}

export function toggleCityInDraft(draft: ShareDraft, city: string): ShareDraft {
  const next = toCustom(draft);
  return { ...next, cities: toggled(next.cities, city) };
}

/** The tag a chip stands for, found on the person's picks (null when none of them has it). */
export function findTag(picks: readonly Pick[], kind: Tag['kind'], slug: string): Tag | null {
  for (const pick of picks) {
    const tag = pick.tags.find((t) => t.kind === kind && t.slug === slug);
    if (tag) return tag;
  }
  return null;
}

/** `Vancouver, BC` from a city key (`city|region|country`). */
export function cityLabelFromKey(key: string): string {
  const [city = '', region = ''] = key.split('|');
  return region ? `${city}, ${region}` : city;
}

/** `Vancouver` from a city key. */
export function cityNameFromKey(key: string): string {
  return key.split('|')[0] ?? '';
}
