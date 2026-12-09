import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useRef, useState } from 'react';
import { friendlyCode } from '@finalmeal/api';
// A cycle with the provider (it reads and saves the profile), but both only call each other at
// run time, never while loading.
import { useSession } from '../providers/SessionProvider';

/** What can be kept for offline viewing: the first feed page, the profile, your picks, shared lists. */
export type CacheKey = 'feed' | 'profile' | 'picks' | `list:${string}`;

const PREFIX = 'cache:v1:';
/** Shared lists kept per person; the least recently saved goes first. */
const MAX_LISTS = 5;

const keyFor = (userId: string, key: CacheKey) => `${PREFIX}${userId}:${key}`;

interface Stored<T> {
  value: T;
  savedAt: string;
}

function parse<T>(raw: string | null): Stored<T> | null {
  if (raw === null) return null;
  try {
    const stored = JSON.parse(raw) as Partial<Stored<T>> | null;
    if (stored && typeof stored === 'object' && 'value' in stored && typeof stored.savedAt === 'string') {
      return stored as Stored<T>;
    }
  } catch {
    // Falls through: damaged data reads as nothing.
  }
  return null;
}

export async function readCached<T>(
  userId: string,
  key: CacheKey,
): Promise<{ value: T; savedAt: string } | null> {
  try {
    return parse<T>(await AsyncStorage.getItem(keyFor(userId, key)));
  } catch {
    return null;
  }
}

/** Keeps at most MAX_LISTS `list:` entries for the person: the oldest saves are dropped. */
async function trimLists(userId: string) {
  const listPrefix = `${PREFIX}${userId}:list:`;
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(listPrefix));
  if (keys.length <= MAX_LISTS) return;
  const dated = await Promise.all(
    keys.map(async (k) => ({
      k,
      at: Date.parse(parse<unknown>(await AsyncStorage.getItem(k))?.savedAt ?? '') || 0,
    })),
  );
  dated.sort((a, b) => b.at - a.at);
  await AsyncStorage.multiRemove(dated.slice(MAX_LISTS).map((d) => d.k));
}

/** Never rejects: a cache that cannot be written is just a cache that is not there. */
export async function saveCached<T>(userId: string, key: CacheKey, value: T): Promise<void> {
  try {
    const stored: Stored<T> = { value, savedAt: new Date().toISOString() };
    await AsyncStorage.setItem(keyFor(userId, key), JSON.stringify(stored));
    if (key.startsWith('list:')) await trimLists(userId);
  } catch (e) {
    console.warn('Could not save the offline copy.', e);
  }
}

/** Removes the offline copies of one person, or of everyone. Other app storage is untouched. */
export async function clearCached(userId?: string): Promise<void> {
  try {
    const prefix = userId === undefined ? PREFIX : `${PREFIX}${userId}:`;
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
    if (keys.length > 0) await AsyncStorage.multiRemove(keys);
  } catch (e) {
    console.warn('Could not clear the offline copies.', e);
  }
}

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
  const [offline, setOffline] = useState(false);

  const run = useCallback(async () => {
    try {
      const value = await loadRef.current();
      setOffline(false);
      // A missing thing (null) is not worth keeping.
      if (userId && key && value !== null && value !== undefined) {
        void saveCached(userId, key, value);
      }
      return { value, fromCache: false };
    } catch (e) {
      if (userId && key && friendlyCode(e) === 'network') {
        const cached = await readCached<T>(userId, key);
        if (cached) {
          setOffline(true);
          return { value: cached.value, fromCache: true };
        }
      }
      throw e;
    }
  }, [userId, key]);

  return { run, offline };
}
