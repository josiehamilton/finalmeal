/** Consecutive tile errors after the style loaded that count as the map failing (a lost tile or two is not). */
export const TILE_ERROR_LIMIT = 3;

/**
 * Decides when the map has failed: any error before the style loads, or `TILE_ERROR_LIMIT` errors
 * in a row after it, with no tile loading in between (the tile server is down). Calls `onFail` once.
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
    /** A tile loaded: the tile server is answering, so the run of errors starts again. */
    tileLoaded() {
      errors = 0;
    },
    error() {
      if (!loaded) return fail();
      errors += 1;
      if (errors >= TILE_ERROR_LIMIT) fail();
    },
  };
}
