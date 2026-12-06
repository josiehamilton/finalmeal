import { getSharedList } from '@finalmeal/api';
import type { FinalMealClient, SharedListPick, SharedListView } from '@finalmeal/api';
import { slugFromPath } from '@finalmeal/core';

export type SharedListResult =
  | { status: 'ok'; list: SharedListView; picks: SharedListPick[] }
  | { status: 'not_found' }
  | { status: 'unavailable' };

/**
 * Reads a shared list for a signed-out visitor. A slug that cannot be one is `not_found` without a
 * request; a missing, turned-off or blocked list is `not_found`; a missing client or any failure to
 * read (the backend down, slow or broken) is `unavailable`. Never throws.
 */
export async function loadSharedList(
  slug: string,
  client: FinalMealClient | null,
): Promise<SharedListResult> {
  if (slugFromPath(`/l/${slug}`) === null) return { status: 'not_found' };
  if (!client) return { status: 'unavailable' };
  try {
    const found = await getSharedList(client, slug);
    return found ? { status: 'ok', ...found } : { status: 'not_found' };
  } catch {
    return { status: 'unavailable' };
  }
}
