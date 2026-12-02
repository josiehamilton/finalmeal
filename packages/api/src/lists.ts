import { parseListFilter } from '@finalmeal/core';
import type { ListFilter } from '@finalmeal/core';
import type { FinalMealClient } from './client';
import type { Json } from './database.types';
import { ApiError, throwIfError } from './errors';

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
