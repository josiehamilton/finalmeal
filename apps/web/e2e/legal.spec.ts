import { expect, test } from '@playwright/test';
import { stubMap } from './support/stub-map';

const PAGES = [
  ['/privacy', 'Privacy Policy', '8 December 2026'],
  ['/terms', 'Terms of Service', '12 December 2026'],
  ['/help', 'Help', '8 December 2026'],
  ['/delete-account', 'Delete your Final Meal account', '8 December 2026'],
] as const;

for (const [path, title, updated] of PAGES) {
  test(`${path} answers with its title and the draft date`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByText(`Last updated ${updated}`)).toBeVisible();
    await expect(page.getByRole('link', { name: 'hello@finalmeal.app' }).first()).toHaveAttribute(
      'href',
      'mailto:hello@finalmeal.app',
    );
  });
}

test('the deletion page shows the in-app path and the email', async ({ page }) => {
  await page.goto('/delete-account');
  await expect(page.getByText('Settings → Privacy & safety → Delete account')).toBeVisible();
  await expect(page.getByText(/Can’t open the app\? Email/)).toBeVisible();
  await expect(page.getByText(/within 30 days/)).toBeVisible();
});

test('the privacy policy describes location and private accounts accurately', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByText('Use my current location')).toBeVisible();
  await expect(page.getByText(/doesn’t keep it/)).toBeVisible();
  await expect(page.getByText('Your name, @username and photo are always visible.')).toBeVisible();
  await expect(page.getByText(/open for anyone with the link/)).toBeVisible();
});

test('the privacy policy names what sign-in providers share and what crash reports carry', async ({
  page,
}) => {
  await page.goto('/privacy');
  await expect(
    page.getByText(/Google or Apple, the provider shares your name and email/),
  ).toBeVisible();
  await expect(
    page.getByText(/your account ID, the device model and operating system/),
  ).toBeVisible();
  await expect(page.getByText(/any details the reporter wrote/)).toBeVisible();
  await page.goto('/delete-account');
  await expect(page.getByText(/any\s+details the reporter wrote/)).toBeVisible();
});

test('the Terms carry the zero-tolerance line', async ({ page }) => {
  await page.goto('/terms');
  await expect(
    page.getByText('No hate speech, slurs or harassment. We remove it and may close the account.'),
  ).toBeVisible();
});

test('the footer on a list links to Terms and Privacy', async ({ page }) => {
  await stubMap(page);
  await page.goto('/l/josies-vancouver');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
  await expect(footer.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
  await expect(footer.getByText('© Final Meal')).toBeVisible();
  await footer.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible();
});

test('no legal page loads a map or asks for location', async ({ page }) => {
  const asked: string[] = [];
  await page.addInitScript(() => {
    const geo = navigator.geolocation as unknown as Record<string, unknown>;
    for (const name of ['getCurrentPosition', 'watchPosition']) {
      geo[name] = () => {
        (window as unknown as { __geo?: boolean }).__geo = true;
        return 0;
      };
    }
  });
  page.on('request', (request) => {
    if (/openfreemap|maplibre|\.pbf/.test(request.url())) asked.push(request.url());
  });
  for (const [path] of PAGES) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __geo?: boolean }).__geo)).toBeFalsy();
  }
  expect(asked).toEqual([]);
});
