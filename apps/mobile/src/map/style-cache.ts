import { recolourStyle } from '@finalmeal/core';
import type { StyleLayer } from '@finalmeal/core';
import { OPENFREEMAP_STYLE_URL } from '@finalmeal/ui-tokens';

/** A style JSON, as much of it as the app reads. The rest passes through to the native map. */
export interface MapStyle {
  version?: number;
  layers: StyleLayer[];
  [key: string]: unknown;
}

let cached: MapStyle | null = null;
let pending: Promise<MapStyle> | null = null;

/** The recoloured style, if it has been fetched in this app run. */
export function getCachedMapStyle(): MapStyle | null {
  return cached;
}

/**
 * The OpenFreeMap dark style, recoloured to the canvas palette with the rules in `@finalmeal/core`.
 * Fetched once per app run and kept in memory; a failed fetch is not kept, so the next call tries
 * again. Several callers at once share one request.
 */
export function loadMapStyle(fetcher: typeof fetch = fetch): Promise<MapStyle> {
  if (cached) return Promise.resolve(cached);
  pending ??= (async () => {
    try {
      const response = await fetcher(OPENFREEMAP_STYLE_URL);
      if (!response.ok) throw new Error(`Map style: ${response.status}`);
      const raw = (await response.json()) as Partial<MapStyle> | null;
      if (!raw || !Array.isArray(raw.layers)) throw new Error('Map style: not a style');
      cached = recolourStyle(raw as MapStyle);
      return cached;
    } finally {
      pending = null;
    }
  })();
  return pending;
}

/** Tests: start from nothing. */
export function resetMapStyleCache(): void {
  cached = null;
  pending = null;
}

/** Tests: put a style in the cache, so no test needs the network. */
export function primeMapStyle(style: MapStyle): void {
  cached = style;
}
