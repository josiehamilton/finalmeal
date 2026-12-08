import { colors, map as mapTokens, OPENFREEMAP_STYLE_URL } from '@finalmeal/ui-tokens';
import { getCachedMapStyle, loadMapStyle, resetMapStyleCache } from './style-cache';

const RAW = {
  version: 8,
  sources: { openmaptiles: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#000' } },
    { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water' },
  ],
};

function okFetch() {
  return jest.fn(async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(RAW)) }) as Response);
}

beforeEach(() => resetMapStyleCache());

describe('the map style', () => {
  it('fetches the OpenFreeMap dark style and recolours it to the canvas palette', async () => {
    const fetcher = okFetch();
    const style = await loadMapStyle(fetcher);
    expect(fetcher).toHaveBeenCalledWith(OPENFREEMAP_STYLE_URL);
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
    await expect(loadMapStyle(jest.fn(async () => { throw new Error('offline'); }))).rejects.toThrow();
    const good = okFetch();
    await expect(loadMapStyle(good)).resolves.toBeTruthy();
    expect(good).toHaveBeenCalledTimes(1);
  });

  it('rejects a reply that is not a style', async () => {
    const odd = jest.fn(async () => ({ ok: true, json: async () => ({ hello: 1 }) }) as Response);
    await expect(loadMapStyle(odd)).rejects.toThrow();
  });
});
