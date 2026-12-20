import { useCallback, useEffect, useRef, useState } from 'react';
import { Share } from 'react-native';
import { friendlyMessage, getMyLists, shareList } from '@finalmeal/api';
import type { OwnedList } from '@finalmeal/api';
import { defaultListTitle, firstName, listFiltersEqual, listUrl } from '@finalmeal/core';
import type { ListFilter } from '@finalmeal/core';
import { appLinkOrigin } from '../lib/link-origin';
import { getSupabase } from '../lib/supabase';
import { useSession } from '../providers/SessionProvider';

/** Opens the system share sheet with the list's link. The one message every share uses. */
export async function sendListSheet(list: Pick<OwnedList, 'slug' | 'title'>): Promise<void> {
  const link = listUrl(appLinkOrigin(), list.slug);
  await Share.share({ message: `${list.title} on Final Meal: ${link}`, url: link });
}

export interface QuickShareControl {
  /** Makes (or re-uses) the list for this filter and opens the system share sheet. Never rejects; resolves true once the sheet has been shown, false on a failure. */
  share: (filter: ListFilter, labels?: { city?: string }) => Promise<boolean>;
  /** A share is in flight; a second press is ignored until it ends. */
  busy: boolean;
  /** Friendly copy for the last failure, cleared by the next try. */
  error: string | null;
}

/**
 * Share a list in one step: no screen in between. A list the person already has for this filter keeps
 * its current title (sharing never renames it); a new one starts with the default title.
 */
export function useQuickShare(): QuickShareControl {
  const { profile } = useSession();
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

  const share = useCallback(
    async (filter: ListFilter, labels: { city?: string } = {}) => {
      if (inFlight.current) return false;
      inFlight.current = true;
      setBusy(true);
      setError(null);
      try {
        const client = getSupabase();
        const lists = await getMyLists(client);
        // The server re-uses the oldest matching list, so its title is the one to keep.
        const existing = lists
          .filter((l) => l.isActive && listFiltersEqual(l.filter, filter))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
        const title =
          existing?.title ??
          defaultListTitle(
            profile ? firstName(profile.displayName, profile.username) : '',
            filter,
            labels,
          );
        const list = await shareList(client, { filter, title });
        await sendListSheet(list);
        return true;
      } catch (e) {
        if (mounted.current) setError(friendlyMessage(e));
        return false;
      } finally {
        inFlight.current = false;
        if (mounted.current) setBusy(false);
      }
    },
    [profile],
  );

  return { share, busy, error };
}
