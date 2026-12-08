import { recolourStyle } from '@finalmeal/core';
import type { StyleLayer } from '@finalmeal/core';
import { OPENFREEMAP_STYLE_URL } from '@finalmeal/ui-tokens';

/** A style JSON, as much of it as the app reads. The rest passes through to the native map. */
export interface MapStyle {
  version?: number;
  layers: StyleLayer[];
  [key: string]: unknown;
}

/** How long the style request may take before the app gives up on it. */
export const MAP_STYLE_TIMEOUT_MS = 15_000;

let cached: MapStyle | null = null;
let cachedJson: string | null = null;
let pending: Promise<MapStyle> | null = null;

/** The recoloured style, if it has been fetched in this app run. */
export function getCachedMapStyle(): MapStyle | null {
  return cached;
}

/** The same style as a JSON string, which the native map takes as is (no re-stringifying per render). */
export function getCachedMapStyleJson(): string | null {
  return cachedJson;
}

/**
 * The OpenFreeMap dark style, recoloured to the canvas palette with the rules in `@finalmeal/core`.
 * Fetched once per app run and kept in memory; a failed fetch is not kept, so the next call tries
 * again. Several callers at once share one request.
 */
export function loadMapStyle(fetcher: typeof fetch = fetch): Promise<MapStyle> {
  if (cached) return Promise.resolve(cached);
  // `pending` is assigned before anything runs, so a fetcher that throws at once cannot leave
  // a rejected promise behind, and a request that never answers is aborted after the timeout.
  pending ??= Promise.resolve().then(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MAP_STYLE_TIMEOUT_MS);
    const timedOut = new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(new Error('Map style: timed out')));
    });
    try {
      const response = await Promise.race([
        fetcher(OPENFREEMAP_STYLE_URL, { signal: controller.signal }),
        timedOut,
      ]);
      if (!response.ok) throw new Error(`Map style: ${response.status}`);
      const raw = (await Promise.race([response.json(), timedOut])) as Partial<MapStyle> | null;
      if (!raw || !Array.isArray(raw.layers)) throw new Error('Map style: not a style');
      cached = recolourStyle(raw as MapStyle);
      cachedJson = JSON.stringify(cached);
      return cached;
    } finally {
      clearTimeout(timer);
      pending = null;
    }
  });
  return pending;
}

/** Tests: start from nothing. */
export function resetMapStyleCache(): void {
  cached = null;
  cachedJson = null;
  pending = null;
}

/** Tests: put a style in the cache, so no test needs the network. */
export function primeMapStyle(style: MapStyle): void {
  cached = style;
  cachedJson = JSON.stringify(style);
}
