import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { clearCached, readCached, saveCached, useCachedLoad } from './offline-cache';
import type { CacheKey } from './offline-cache';

let mockUserId: string | null = 'A';
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({ session: mockUserId ? { user: { id: mockUserId } } : null }),
}));

async function keys() {
  return (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('cache:v1:')).sort();
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockUserId = 'A';
});

describe('the offline cache', () => {
  it('saves and reads per person under cache:v1:<userId>:<key>', async () => {
    await saveCached('A', 'feed', [1, 2]);
    await saveCached('B', 'feed', [9]);
    expect(await keys()).toEqual(['cache:v1:A:feed', 'cache:v1:B:feed']);
    const a = await readCached<number[]>('A', 'feed');
    expect(a?.value).toEqual([1, 2]);
    expect(Number.isNaN(Date.parse(a!.savedAt))).toBe(false);
    expect((await readCached<number[]>('B', 'feed'))?.value).toEqual([9]);
    expect(await readCached('A', 'profile')).toBeNull();
  });

  it('keeps five lists, dropping the least recently saved', async () => {
    jest.useFakeTimers();
    try {
      for (let i = 1; i <= 6; i++) {
        jest.setSystemTime(new Date(2026, 11, 1, 10, i));
        await saveCached('A', `list:s${i}` as CacheKey, { i });
      }
      await saveCached('A', 'feed', 'f');
    } finally {
      jest.useRealTimers();
    }
    expect(await readCached('A', 'list:s1')).toBeNull();
    for (let i = 2; i <= 6; i++) expect(await readCached('A', `list:s${i}` as CacheKey)).not.toBeNull();
    expect(await readCached('A', 'feed')).not.toBeNull();
  });

  it('re-saving a list refreshes it instead of adding a sixth', async () => {
    for (let i = 1; i <= 5; i++) await saveCached('A', `list:s${i}` as CacheKey, i);
    await saveCached('A', 'list:s3', 33);
    expect((await keys()).filter((k) => k.includes(':list:'))).toHaveLength(5);
  });

  it('reads corrupt JSON as null', async () => {
    await AsyncStorage.setItem('cache:v1:A:feed', '{nope');
    expect(await readCached('A', 'feed')).toBeNull();
    await AsyncStorage.setItem('cache:v1:A:profile', JSON.stringify({ value: 1 }));
    expect(await readCached('A', 'profile')).toBeNull();
  });

  it('clearCached removes only cache:v1: keys, for one person or for all', async () => {
    await AsyncStorage.setItem('sb-auth-token', 'keep');
    await saveCached('A', 'feed', 1);
    await saveCached('B', 'feed', 2);
    await clearCached('A');
    expect(await keys()).toEqual(['cache:v1:B:feed']);
    await clearCached();
    expect(await keys()).toEqual([]);
    expect(await AsyncStorage.getItem('sb-auth-token')).toBe('keep');
  });
});

describe('useCachedLoad', () => {
  let last: { run: () => Promise<unknown>; offline: boolean };
  function Probe({ cacheKey, load }: { cacheKey: CacheKey | null; load: () => Promise<unknown> }) {
    last = useCachedLoad(cacheKey, load);
    return <Text>{last.offline ? 'offline' : 'online'}</Text>;
  }
  const down = () => Promise.reject(new TypeError('Network request failed'));

  async function runIt() {
    let out: unknown;
    await act(async () => {
      out = await last.run().catch((e: unknown) => ({ rejected: e }));
    });
    return out;
  }

  it('saves each good load and reports it is not from the cache', async () => {
    await render(<Probe cacheKey="feed" load={() => Promise.resolve('fresh')} />);
    expect(await runIt()).toEqual({ value: 'fresh', fromCache: false });
    expect((await readCached('A', 'feed'))?.value).toBe('fresh');
    expect(screen.getByText('online')).toBeOnTheScreen();
  });

  it('on a network failure with a cache, returns the cached value and goes offline; a good load clears it', async () => {
    await saveCached('A', 'feed', 'old');
    const view = await render(<Probe cacheKey="feed" load={down} />);
    expect(await runIt()).toEqual({ value: 'old', fromCache: true });
    expect(screen.getByText('offline')).toBeOnTheScreen();
    await view.rerender(<Probe cacheKey="feed" load={() => Promise.resolve('new')} />);
    expect(await runIt()).toEqual({ value: 'new', fromCache: false });
    expect(screen.getByText('online')).toBeOnTheScreen();
  });

  it('without a cache, or for any other error, rethrows the original error', async () => {
    await render(<Probe cacheKey="feed" load={down} />);
    expect(await runIt()).toEqual({ rejected: expect.any(TypeError) });
    await saveCached('A', 'feed', 'old');
    const boom = new Error('boom');
    await render(<Probe cacheKey="feed" load={() => Promise.reject(boom)} />);
    expect(await runIt()).toEqual({ rejected: boom });
  });

  it('does not cache without a key or a signed-in person, and never saves null', async () => {
    await render(<Probe cacheKey={null} load={() => Promise.resolve('x')} />);
    await runIt();
    mockUserId = null;
    await render(<Probe cacheKey="feed" load={() => Promise.resolve('x')} />);
    await runIt();
    mockUserId = 'A';
    await render(<Probe cacheKey="list:s" load={() => Promise.resolve(null)} />);
    await runIt();
    expect(await keys()).toEqual([]);
  });
});
