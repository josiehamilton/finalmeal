import type { Page } from '@playwright/test';

/** The style URL both maps load (the tile host the tests keep off the network). */
export const TILE_HOST = 'https://tiles.openfreemap.org/**';

/** Answers the OpenFreeMap style with a one-layer background style, so the map loads without the network. */
export async function stubMap(page: Page): Promise<void> {
  await page.route(TILE_HOST, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        version: 8,
        name: 'stub',
        sources: {},
        layers: [
          { id: 'background', type: 'background', paint: { 'background-color': '#141210' } },
        ],
      }),
    }),
  );
}
