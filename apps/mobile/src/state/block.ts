import { useCallback, useRef } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { blockUser, friendlyMessage, unblockUser } from '@finalmeal/api';
import { getSupabase } from '../lib/supabase';

/** Who a block or unblock is about. */
export interface BlockTarget {
  id: string;
  username: string;
}

export interface BlockControl {
  /** Asks, then blocks and leaves the screen (back, or the Feed when there is no history). */
  confirmBlock: (person: BlockTarget, onBlocked?: () => void) => void;
  /** Asks, then unblocks and calls `onDone` (Blocked accounts reloads its list). */
  confirmUnblock: (person: BlockTarget, onDone?: () => void) => void;
}

/** The two confirmations for blocking, shared by every screen that can block (and Blocked accounts). */
export function useBlock(): BlockControl {
  const router = useRouter();
  const inFlight = useRef(false);

  /** Runs one call at a time; a failure is shown as an alert and never rejects. */
  const run = useCallback(async (action: () => Promise<void>, then?: () => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      await action();
    } catch (e) {
      Alert.alert(friendlyMessage(e));
      return;
    } finally {
      inFlight.current = false;
    }
    then?.();
  }, []);

  const confirmBlock = useCallback(
    (person: BlockTarget, onBlocked?: () => void) => {
      Alert.alert(
        `Block @${person.username}?`,
        'You won’t see each other’s profiles, picks or lists, and any follows between you end. They won’t be told.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Block',
            style: 'destructive',
            onPress: () =>
              void run(
                () => blockUser(getSupabase(), person.id),
                () => {
                  onBlocked?.();
                  if (router.canGoBack()) router.back();
                  else router.replace('/(app)/feed');
                },
              ),
          },
        ],
      );
    },
    [router, run],
  );

  const confirmUnblock = useCallback(
    (person: BlockTarget, onDone?: () => void) => {
      Alert.alert(
        `Unblock @${person.username}?`,
        'They’ll be able to find you and follow you again. Old follows don’t come back.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Unblock',
            onPress: () => void run(() => unblockUser(getSupabase(), person.id), onDone),
          },
        ],
      );
    },
    [run],
  );

  return { confirmBlock, confirmUnblock };
}
