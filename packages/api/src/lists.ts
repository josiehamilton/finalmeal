import { parseListFilter } from '@finalmeal/core';
import type { ListFilter } from '@finalmeal/core';
import type { FinalMealClient } from './client';
import type { Json } from './database.types';
import { ApiError, throwIfError } from './errors';
import { toFollowState, toPersonSummary } from './people';
import type { FollowState, PersonSummary } from './people';
import { photoUrlFor, toPickFromColumns } from './picks';
import type { Pick, PickColumns } from './picks';

/** One of the signed-in person's shared lists, with live counts. */
export interface OwnedList {
  id: string;
  slug: string;
  title: string;
  note: string | null;
  filter: ListFilter;
  isActive: boolean;
  pickCount: number;
  placeCount: number;
  finalCount: number;
  /** The later of the list's last edit and the newest change to a pick in it. */
  updatedAt: string;
  createdAt: string;
}

interface OwnedListRow {
  id: string;
  slug: string;
  title: string;
  note: string | null;
  filter: unknown;
  is_active: boolean;
  pick_count: number;
  place_count: number;
  final_count: number;
  updated_at: string;
  created_at: string;
}

function toOwnedList(row: OwnedListRow): OwnedList {
  const parsed = parseListFilter(row.filter);
  // The table's check keeps every stored filter in normal form; this keeps the type honest.
  if (!parsed.ok) throw new ApiError(parsed.reason, 'invalid_list_filter');
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    note: row.note,
    filter: parsed.filter,
    isActive: row.is_active,
    pickCount: row.pick_count,
    placeCount: row.place_count,
    finalCount: row.final_count,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

function firstRow(data: unknown): OwnedListRow {
  const rows = (Array.isArray(data) ? data : [data]) as OwnedListRow[];
  const row = rows[0];
  if (!row) throw new ApiError('The server returned no list.', 'unknown');
  return row;
}

/**
 * Shares a list. Sharing a filter you already have an active list for returns that list (with the
 * new title); otherwise a new link is made. The slug comes from the title and never changes.
 */
export async function shareList(
  client: FinalMealClient,
  input: { filter: ListFilter; title: string; note?: string | null },
): Promise<OwnedList> {
  const { data, error } = await client.rpc('share_list', {
    p_filter: input.filter as unknown as Json,
    p_title: input.title,
    p_note: input.note ?? undefined,
  });
  throwIfError(error);
  return toOwnedList(firstRow(data));
}

/** Changes a list's title, note or on/off state. `note: null` clears the note. */
export async function updateSharedList(
  client: FinalMealClient,
  id: string,
  patch: { title?: string; note?: string | null; isActive?: boolean },
): Promise<OwnedList> {
  const { data, error } = await client.rpc('update_shared_list', {
    p_list_id: id,
    p_title: patch.title,
    ...(patch.note === null
      ? { p_clear_note: true }
      : patch.note !== undefined
        ? { p_note: patch.note }
        : {}),
    p_is_active: patch.isActive,
  });
  throwIfError(error);
  return toOwnedList(firstRow(data));
}

/** The signed-in person's lists, newest first. */
export async function getMyLists(client: FinalMealClient): Promise<OwnedList[]> {
  const { data, error } = await client.rpc('get_my_lists', undefined, { get: true }).retry(false);
  throwIfError(error);
  return ((data ?? []) as unknown as OwnedListRow[]).map(toOwnedList);
}

/** A shared list as someone opening its link sees it. */
export interface SharedListView {
  id: string;
  slug: string;
  title: string;
  note: string | null;
  isActive: boolean;
  updatedAt: string;
  owner: PersonSummary & { isPrivate: boolean };
  pickCount: number;
  placeCount: number;
  finalCount: number;
  honorableCount: number;
  viewerIsOwner: boolean;
  /** How the signed-in viewer follows the owner; null when signed out or for the owner. */
  followState: FollowState | null;
  /** The filter, for the owner only. */
  filter: ListFilter | null;
}

/** A row on a shared list: the owner's pick (global tags only, no note) and what it means to this viewer. */
export type SharedListPick = Pick & { canOpen: boolean; saved: boolean };

interface SharedListRow {
  id: string;
  slug: string;
  title: string;
  note: string | null;
  filter: unknown;
  is_active: boolean;
  updated_at: string;
  owner_id: string;
  owner_username: string;
  owner_display_name: string;
  owner_avatar_path: string | null;
  owner_is_private: boolean;
  pick_count: number;
  place_count: number;
  final_count: number;
  honorable_count: number;
  viewer_is_owner: boolean;
  viewer_follow_state: string | null;
}

type SharedListPickRow = PickColumns & { can_open: boolean; saved: boolean };

function toSharedListView(client: FinalMealClient, row: SharedListRow): SharedListView {
  let filter: ListFilter | null = null;
  if (row.filter !== null && row.filter !== undefined) {
    const parsed = parseListFilter(row.filter);
    if (!parsed.ok) throw new ApiError(parsed.reason, 'invalid_list_filter');
    filter = parsed.filter;
  }
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    note: row.note,
    isActive: row.is_active,
    updatedAt: row.updated_at,
    owner: {
      ...toPersonSummary(client, {
        id: row.owner_id,
        username: row.owner_username,
        display_name: row.owner_display_name,
        avatar_path: row.owner_avatar_path,
      }),
      isPrivate: row.owner_is_private,
    },
    pickCount: row.pick_count,
    placeCount: row.place_count,
    finalCount: row.final_count,
    honorableCount: row.honorable_count,
    viewerIsOwner: row.viewer_is_owner,
    followState: row.viewer_follow_state === null ? null : toFollowState(row.viewer_follow_state),
    filter,
  };
}

/**
 * A shared list and its picks, read live (nothing is cached), or null when there is no such list
 * for this viewer (it does not exist, it is turned off, or there is a block between the two
 * people). Works signed out. The rows come ordered: Final Meal by slot, then Honorable Mentions
 * newest first, grouped by place in first-appearance order.
 */
export async function getSharedList(
  client: FinalMealClient,
  slug: string,
): Promise<{ list: SharedListView; picks: SharedListPick[] } | null> {
  const [listRes, picksRes] = await Promise.all([
    client.rpc('get_shared_list', { p_slug: slug }, { get: true }).retry(false),
    client.rpc('get_shared_list_picks', { p_slug: slug }, { get: true }).retry(false),
  ]);
  for (const error of [listRes.error, picksRes.error]) {
    if (error && error.message === 'list_not_found') return null;
  }
  throwIfError(listRes.error);
  throwIfError(picksRes.error);
  const row = ((listRes.data ?? []) as unknown as SharedListRow[])[0];
  if (!row) return null;
  const photoUrl = photoUrlFor(client);
  return {
    list: toSharedListView(client, row),
    picks: ((picksRes.data ?? []) as unknown as SharedListPickRow[]).map((r) => ({
      ...toPickFromColumns(r, photoUrl),
      canOpen: r.can_open,
      saved: r.saved,
    })),
  };
}

/** A shared list in search results. */
export interface SharedListHit {
  slug: string;
  title: string;
  ownerId: string;
  ownerUsername: string;
  pickCount: number;
}

/** Lists whose title matches, from public trusted people and people you follow. A blank query returns nothing. */
export async function searchSharedLists(
  client: FinalMealClient,
  q: string,
  limit = 20,
): Promise<SharedListHit[]> {
  const query = q.trim();
  if (!query) return [];
  const { data, error } = await client
    .rpc('search_shared_lists', { p_q: query, p_limit: limit }, { get: true })
    .retry(false);
  throwIfError(error);
  return (
    (data ?? []) as unknown as {
      slug: string;
      title: string;
      owner_id: string;
      owner_username: string;
      pick_count: number;
    }[]
  ).map((r) => ({
    slug: r.slug,
    title: r.title,
    ownerId: r.owner_id,
    ownerUsername: r.owner_username,
    pickCount: r.pick_count,
  }));
}

/** Saves every dish on someone's list that you have not saved yet; returns how many were new. */
export async function saveList(client: FinalMealClient, slug: string): Promise<number> {
  const { data, error } = await client.rpc('save_list', { p_slug: slug });
  throwIfError(error);
  return typeof data === 'number' ? data : 0;
}
