import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { BROKEN_API_URL } from '../playwright.config';
import { shareHostileList } from './support/make-list';
import { TILE_HOST, stubMap } from './support/stub-map';

const NARROW = { width: 390, height: 844 };
const WIDE = { width: 1280, height: 900 };

/** The page is laid out for both widths at once; only the visible copy counts. */
const seen = (page: Page, text: string | RegExp) => page.getByText(text).locator('visible=true');

test.beforeEach(async ({ page }) => {
  await stubMap(page);
});

test.describe('a shared list on a phone', () => {
  test.use({ viewport: NARROW });

  test('shows the list, its owner, counts and note', async ({ page }) => {
    const response = await page.goto('/l/josies-vancouver');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Josie’s Vancouver' })).toBeVisible();
    await expect(seen(page, '@josiehamilton shared a list')).toBeVisible();
    await expect(seen(page, 'Live')).toBeVisible();
    await expect(seen(page, /8 picks at 6 spots/)).toBeVisible();
    await expect(seen(page, '“Kin Kao first. Trust me.”')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create your Final Meal' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Create your Final Meal' })).toBeVisible();
    await expect(seen(page, '© Final Meal')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Terms' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Report this list' })).toBeVisible();
  });

  test('groups picks by restaurant, Final Meal first, with a directions link', async ({ page }) => {
    await page.goto('/l/josies-vancouver');
    const groups = page
      .getByRole('listitem')
      .filter({ has: page.getByRole('link', { name: /^Directions to / }) });
    await expect(groups.first()).toContainText('Skewers');
    await expect(groups.first()).toContainText('Final Meal #1');
    await expect(groups.first()).toContainText('Pork Gyro');
    const directions = page.getByRole('link', { name: 'Directions to Skewers' });
    await expect(directions).toHaveAttribute('target', '_blank');
    await expect(directions).toHaveAttribute(
      'href',
      /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Skewers/,
    );
    await expect(page.getByRole('button', { name: 'Save Pork Gyro' })).toBeVisible();
  });

  test('filters rows by a global tag on the client', async ({ page }) => {
    await page.goto('/l/josies-vancouver');
    await page.getByRole('button', { name: 'Noodles', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Directions to Marutama' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Directions to Kin Kao' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Directions to Lotus Noodle Bar' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Directions to Skewers' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Directions to Miku' })).toHaveCount(0);
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Directions to Skewers' })).toBeVisible();
  });

  test('opens the same list for a mixed-case address', async ({ page }) => {
    await page.goto('/l/Josies-Vancouver');
    await expect(page.getByRole('heading', { level: 1, name: 'Josie’s Vancouver' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Directions to Skewers' })).toBeVisible();
  });

  test('shows the map view with one pin per spot and a card for the selected one', async ({
    page,
  }) => {
    await page.goto('/l/josies-vancouver');
    await page.getByRole('link', { name: 'Map', exact: true }).click();
    await expect(page).toHaveURL(/\/l\/josies-vancouver\?view=map$/);
    await expect(page.getByRole('region', { name: 'Map of picks' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Final Meal pick' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Honorable Mention pick' })).toHaveCount(5);
    await expect(page.getByRole('button', { name: 'Join free' })).toBeVisible();
    await expect(seen(page, 'Save these to your own list')).toBeVisible();

    await page.getByRole('button', { name: 'Honorable Mention pick' }).first().click();
    const card = page.getByTestId('pin-card');
    await expect(card).toBeVisible();
    await expect(card.getByRole('button', { name: /^Save / })).toBeVisible();
    await expect(card).not.toContainText('km');
    await expect(card).toContainText('·');
  });

  test('goes back to the list from the toggle', async ({ page }) => {
    await page.goto('/l/josies-vancouver?view=map');
    await page.getByRole('link', { name: 'List', exact: true }).click();
    await expect(page).toHaveURL(/\/l\/josies-vancouver$/);
    await expect(page.getByRole('link', { name: 'Directions to Skewers' })).toBeVisible();
  });
});

test.describe('a shared list on a wide screen', () => {
  test.use({ viewport: WIDE });

  test('shows the list and the map side by side', async ({ page }) => {
    await page.goto('/l/josies-vancouver');
    await expect(seen(page, 'Josie Hamilton shared a list')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Directions to Skewers' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Map of picks' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Final Meal pick' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create your list' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open in app' })).toHaveCount(0);
    await expect(seen(page, 'Honorable').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'List', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Map', exact: true })).toHaveCount(0);
    await expect(seen(page, /1 Final Meal/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create your Final Meal' })).toBeVisible();
    await expect(
      seen(page, 'Save Josie’s picks, follow live lists, and choose your own Final Meal. Free.'),
    ).toBeVisible();
    await expect(page.getByText('Get the app')).toHaveCount(0);
  });
});

test.describe('link previews', () => {
  test('sets the title, description and an absolute preview image', async ({ page, request }) => {
    await page.goto('/l/josies-vancouver');
    const meta = (property: string) =>
      page
        .locator(`meta[property="${property}"], meta[name="${property}"]`)
        .first()
        .getAttribute('content');
    expect(await meta('og:title')).toBe('Josie’s Vancouver');
    expect(await meta('og:description')).toBe(
      '8 picks at 6 spots, shared by @josiehamilton on Final Meal.',
    );
    expect(await meta('twitter:card')).toBe('summary_large_image');
    expect(await meta('og:image:alt')).toBe('Josie’s Vancouver on Final Meal');
    expect(await meta('og:image:width')).toBe('1200');
    expect(await meta('og:image:height')).toBe('630');
    const image = await meta('og:image');
    expect(image).toMatch(/^https?:\/\//);
    const png = await request.get(image!.replace(/^https?:\/\/[^/]+/, ''));
    expect(png.status()).toBe(200);
    expect(png.headers()['content-type']).toContain('image/png');
  });

  test('the preview image of a missing list is the brand card', async ({ request }) => {
    const png = await request.get('/l/no-such-list/preview');
    expect(png.status()).toBe(200);
    expect(png.headers()['content-type']).toContain('image/png');
  });
});

test.describe('lists that are not there', () => {
  test('a turned-off list and an unknown list answer 404', async ({ page }) => {
    for (const slug of ['josies-old-list', 'no-such-list']) {
      const response = await page.goto(`/l/${slug}`);
      expect(response?.status()).toBe(404);
      await expect(page.getByText('This list isn’t available.')).toBeVisible();
      await expect(
        page.getByText('The link may have been turned off, or the list was removed.'),
      ).toBeVisible();
      await expect(page.getByRole('link', { name: 'Get Final Meal' })).toHaveAttribute(
        'href',
        '/join',
      );
    }
  });

  test('a 500-character slug and a %00 slug are refused as not found', async ({ page }) => {
    for (const slug of ['x'.repeat(500), 'bad%00slug']) {
      const response = await page.goto(`/l/${slug}`);
      expect(response?.status()).toBe(404);
      await expect(page.getByText('This list isn’t available.')).toBeVisible();
    }
  });
});

test.describe('other people’s lists', () => {
  test.use({ viewport: NARROW });

  test('renders Priya’s list', async ({ page }) => {
    await page.goto('/l/priyas-vancouver');
    await expect(page.getByRole('heading', { level: 1, name: 'Priya’s Vancouver' })).toBeVisible();
    await expect(seen(page, '@priyashah shared a list')).toBeVisible();
  });

  test('a private owner’s page is noindex; a public owner’s is not', async ({ page }) => {
    await page.goto('/l/priyas-vancouver');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await page.goto('/l/josies-vancouver');
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  });
});

test.describe('app-link files', () => {
  test('serves the Apple association', async ({ request }) => {
    const response = await request.get('/.well-known/apple-app-site-association', {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    const body = JSON.stringify(await response.json());
    expect(body).toContain('/l/*');
    // The preview image (/l/<slug>/preview) is excluded, and the exclusion comes first.
    expect(body.indexOf('"/l/*/*"')).toBeGreaterThan(-1);
    expect(body.indexOf('"/l/*/*"')).toBeLessThan(body.indexOf('"/l/*"'));
    expect(body).toContain('"exclude":true');
  });

  test('serves the Android asset links', async ({ request }) => {
    const response = await request.get('/.well-known/assetlinks.json', { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    expect(await response.text()).toContain('delegate_permission/common.handle_all_urls');
  });
});

test.describe('when the API is unreachable', () => {
  test('answers quickly with the kitchen message, never the 404', async ({ page }) => {
    // Compile the route first: the clock below is about the backend, not the dev server.
    await page.goto(`${BROKEN_API_URL}/l/josies-vancouver`);
    const started = Date.now();
    const response = await page.goto(`${BROKEN_API_URL}/l/josies-vancouver`);
    expect(response?.status()).toBe(200);
    await expect(page.getByText('Can’t reach the kitchen right now.')).toBeVisible();
    expect(Date.now() - started).toBeLessThan(3000);
    await expect(page.getByText('This list isn’t available.')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Josie’s Vancouver' })).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('the preview image falls back to the brand card', async ({ request }) => {
    const png = await request.get(`${BROKEN_API_URL}/l/josies-vancouver/preview`);
    expect(png.status()).toBe(200);
    expect(png.headers()['content-type']).toContain('image/png');
  });
});

test.describe('when the map cannot load', () => {
  test.use({ viewport: NARROW });

  test('says so, keeps the list working, and offers Try again', async ({ page }) => {
    await page.unroute(TILE_HOST);
    await page.route(TILE_HOST, (route) => route.abort());
    await page.goto('/l/josies-vancouver?view=map');
    await expect(page.getByText('The map didn’t load.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await page.getByRole('link', { name: 'List', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Directions to Skewers' })).toBeVisible();
  });
});

test.describe('when the tiles fail after the style loads', () => {
  test.use({ viewport: NARROW });

  test('says the map didn’t load once several tiles have failed', async ({ page }) => {
    await page.unroute(TILE_HOST);
    await page.route(TILE_HOST, (route) => {
      if (route.request().url().includes('/tile/')) {
        return route.fulfill({
          status: 500,
          headers: { 'access-control-allow-origin': '*' },
          body: 'no',
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          version: 8,
          sources: {
            raster: {
              type: 'raster',
              tiles: ['https://tiles.openfreemap.org/tile/{z}/{x}/{y}.png'],
              tileSize: 256,
            },
          },
          layers: [
            { id: 'background', type: 'background', paint: { 'background-color': '#141210' } },
            { id: 'raster', type: 'raster', source: 'raster' },
          ],
        }),
      });
    });
    await page.goto('/l/josies-vancouver?view=map');
    await expect(page.getByText('The map didn’t load.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  });
});

test.describe('hostile titles', () => {
  test.use({ viewport: WIDE });

  test('renders markup in a title, a note and a dish as text', async ({ page, request }) => {
    const title = '<script>window.__pwned=1</script> Picks';
    const list = await shareHostileList({
      title,
      note: '<img src=x onerror="window.__pwned=2">',
      dish: '<i>Italic</i> Rice',
      place: `<u>Hot</u> Kitchen ${Math.random().toString(16).slice(2, 8)}`,
    });

    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/l/${list.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(seen(page, '“<img src=x onerror="window.__pwned=2">”')).toBeVisible();
    await expect(page.getByText('<i>Italic</i> Rice')).toBeVisible();
    expect(
      await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned),
    ).toBeUndefined();
    await expect(page.locator('main img[src="x"]')).toHaveCount(0);
    await expect(page.locator('main i')).toHaveCount(0);
    expect(errors).toEqual([]);

    const png = await request.get(`/l/${list.slug}/preview`);
    expect(png.status()).toBe(200);
    expect(png.headers()['content-type']).toContain('image/png');
  });
});
