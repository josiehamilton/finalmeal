import { useCallback, useEffect, useRef, useState } from 'react';
import { friendlyCode } from '@finalmeal/api';
import { useSession } from '../providers/SessionProvider';
import { readCached, removeCached, saveCached } from './offline-store';
import type { CacheKey } from './offline-store';

// The storage lives in offline-store (the provider uses it too, without a cycle).
export { clearCached, readCached, removeCached, saveCached } from './offline-store';
export type { CacheKey } from './offline-store';

export interface CachedLoad<T> {
  /**
   * Runs the load. A good result is saved; a `network` failure with a saved copy returns that copy
   * (`fromCache`) instead of throwing. Any other failure, or no copy, rethrows the original error.
   */
  run(): Promise<{ value: T; fromCache: boolean }>;
  /** True while what is on screen is the saved copy: set by a fallback, cleared by the next good load. */
  offline: boolean;
}

/**
 * The one place the offline fallback lives. `key` null (or nobody signed in) is a plain load.
 * `run` keeps its identity while the person and key stay the same, so it is safe in effect deps.
 */
export function useCachedLoad<T>(key: CacheKey | null, load: () => Promise<T>): CachedLoad<T> {
  const userId = useSession().session?.user?.id ?? null;
  const loadRef = useRef(load);
  loadRef.current = load;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  // Only the newest run may touch the banner or the saved copy: an older, slower one is stale.
  const seq = useRef(0);
  const [offline, setOffline] = useState(false);

  // A different person or thing starts from "online", and what was in flight is stale.
  useEffect(() => {
    seq.current++;
    setOffline(false);
  }, [userId, key]);

  const run = useCallback(async () => {
    const mine = ++seq.current;
    // Newest run, and the same person still signed in (a sign-out must not be followed by a save).
    const current = () => mine === seq.current && userIdRef.current === userId;
    try {
      const value = await loadRef.current();
      if (current()) {
        setOffline(false);
        if (userId && key) {
          // Something missing (null) is not worth keeping, and must not be served from an old copy.
          if (value === null || value === undefined) void removeCached(userId, key);
          else void saveCached(userId, key, value);
        }
      }
      return { value, fromCache: false };
    } catch (e) {
      if (userId && key && friendlyCode(e) === 'network') {
        const cached = await readCached<T>(userId, key);
        if (cached) {
          if (current()) setOffline(true);
          return { value: cached.value, fromCache: true };
        }
      }
      throw e;
    }
  }, [userId, key]);

  return { run, offline };
}
