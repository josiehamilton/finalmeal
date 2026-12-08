import { colors, map as mapTokens, OPENFREEMAP_STYLE_URL } from '@finalmeal/ui-tokens';
import {
  getCachedMapStyle,
  getCachedMapStyleJson,
  loadMapStyle,
  MAP_STYLE_TIMEOUT_MS,
  resetMapStyleCache,
} from './style-cache';

const RAW = {
  version: 8,
  sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#000' } },
    { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water' },
  ],
};

function okFetch() {
  return jest.fn(
    async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(RAW)) }) as Response,
  );
}

beforeEach(() => resetMapStyleCache());

describe('the map style', () => {
  it('fetches the OpenFreeMap dark style and recolours it to the canvas palette', async () => {
    const fetcher = okFetch();
    const style = await loadMapStyle(fetcher);
    expect(fetcher).toHaveBeenCalledWith(OPENFREEMAP_STYLE_URL, {
      signal: expect.any(AbortSignal),
    });
    expect(style.layers[0]?.paint).toEqual({ 'background-color': mapTokens.land });
    expect(style.layers[1]?.paint).toEqual({ 'fill-color': mapTokens.water });
    expect(JSON.stringify(style)).not.toContain(colors.white);
  });

  it('fetches once per app run and keeps the style in memory', async () => {
    const fetcher = okFetch();
    const [a, b] = await Promise.all([loadMapStyle(fetcher), loadMapStyle(fetcher)]);
    const c = await loadMapStyle(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(c).toBe(a);
    expect(getCachedMapStyle()).toBe(a);
  });

  it('rejects when the style cannot be fetched, and tries again next time', async () => {
    const bad = jest.fn(async () => ({ ok: false, status: 503 }) as Response);
    await expect(loadMapStyle(bad)).rejects.toThrow();
    expect(getCachedMapStyle()).toBeNull();
    await expect(
      loadMapStyle(
        jest.fn(async () => {
          throw new Error('offline');
        }),
      ),
    ).rejects.toThrow();
    const good = okFetch();
    await expect(loadMapStyle(good)).resolves.toBeTruthy();
    expect(good).toHaveBeenCalledTimes(1);
  });

  it('rejects a reply that is not a style', async () => {
    const odd = jest.fn(async () => ({ ok: true, json: async () => ({ hello: 1 }) }) as Response);
    await expect(loadMapStyle(odd)).rejects.toThrow();
  });

  it('keeps the recoloured style as a JSON string too, for the native map', async () => {
    const style = await loadMapStyle(okFetch());
    expect(getCachedMapStyleJson()).toBe(JSON.stringify(style));
  });

  describe('a request that never answers', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('is given up on after the timeout, aborted, and not kept', async () => {
      let signal: AbortSignal | undefined;
      const hung = jest.fn((_url: string, init?: RequestInit) => {
        signal = init?.signal ?? undefined;
        return new Promise<Response>(() => {});
      });
      const result = loadMapStyle(hung as unknown as typeof fetch);
      const settled = expect(result).rejects.toThrow();
      await jest.advanceTimersByTimeAsync(MAP_STYLE_TIMEOUT_MS + 1);
      await settled;
      expect(signal?.aborted).toBe(true);
      const good = okFetch();
      await expect(loadMapStyle(good)).resolves.toBeTruthy();
      expect(good).toHaveBeenCalledTimes(1);
    });
  });

  it('rejects, and does not stay rejected, when the fetcher throws at once', async () => {
    const throwing = jest.fn(() => {
      throw new Error('sync');
    });
    await expect(loadMapStyle(throwing as unknown as typeof fetch)).rejects.toThrow('sync');
    const good = okFetch();
    await expect(loadMapStyle(good)).resolves.toBeTruthy();
    expect(good).toHaveBeenCalledTimes(1);
  });
});
