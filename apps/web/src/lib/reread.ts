import { getSharedList } from '@finalmeal/api';
import type { FinalMealClient, SharedListPick, SharedListView } from '@finalmeal/api';

export type Reread =
  | { status: 'ok'; list: SharedListView; picks: SharedListPick[] }
  | { status: 'missing' }
  | { status: 'keep' };

/**
 * What a signed-in browser's own read of the list means for the page. `null` (the viewer is blocked
 * by the owner or has blocked them) is the same answer as an unknown link, so the page becomes the
 * not-found page. A failed read keeps what the server rendered.
 */
export async function resolveReread(
  read: () => Promise<{ list: SharedListView; picks: SharedListPick[] } | null>,
): Promise<Reread> {
  try {
    const found = await read();
    return found ? { status: 'ok', ...found } : { status: 'missing' };
  } catch {
    return { status: 'keep' };
  }
}

export const rereadList = (client: FinalMealClient, slug: string) =>
  resolveReread(() => getSharedList(client, slug));
