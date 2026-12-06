/** Tile errors after the style loaded that count as the map failing (one lost tile is not). */
export const TILE_ERROR_LIMIT = 3;

/**
 * Decides when the map has failed: any error before the style loads, or `TILE_ERROR_LIMIT` errors
 * after it (the tile server is down). Calls `onFail` once.
 */
export function failureWatch(onFail: () => void) {
  let loaded = false;
  let errors = 0;
  let failed = false;
  const fail = () => {
    if (failed) return;
    failed = true;
    onFail();
  };
  return {
    styleLoaded() {
      loaded = true;
    },
    error() {
      if (!loaded) return fail();
      errors += 1;
      if (errors >= TILE_ERROR_LIMIT) fail();
    },
  };
}
