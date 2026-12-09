import { expect, test } from '@playwright/test';
import { OAUTH_URL } from '../playwright.config';
import { freshPerson, storedSession } from './support/accounts';
import { stubMap } from './support/stub-map';

const NARROW = { width: 390, height: 844 };
const ERROR_COPY = 'That didn’t work. Try again, or use your email.';

test.beforeEach(async ({ page }) => {
  await stubMap(page);
});

test.describe('Apple and Google buttons are off by default', () => {
  test.use({ viewport: NARROW });

  test('the sheet shows only email', async ({ page }) => {
    await page.goto('/l/josies-vancouver');
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('link', { name: 'Continue with email' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /Continue with (Apple|Google)/ })).toHaveCount(
      0,
    );
  });
});

test.describe('with the providers switched on', () => {
  test.use({ viewport: NARROW, baseURL: OAUTH_URL });

  test('both buttons show above email, and Google starts a redirect sign-in', async ({ page }) => {
    // No real provider: the browser's trip to Supabase's authorize address is caught and answered.
    let authorize: URL | null = null;
    await page.route('**/auth/v1/authorize**', (route) => {
      authorize = new URL(route.request().url());
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>provider</p>' });
    });
    await page.goto('/l/josies-vancouver');
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Continue with Apple' })).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Continue with email' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Continue with Google' }).click();
    await expect.poll(() => authorize !== null).toBe(true);
    const url = authorize as unknown as URL;
    expect(url.pathname).toBe('/auth/v1/authorize');
    expect(url.searchParams.get('provider')).toBe('google');
    expect(url.searchParams.get('redirect_to')).toMatch(
      new RegExp(`^${OAUTH_URL}/auth/callback\\?next=%2Fl%2Fjosies-vancouver&do=follow\\.`),
    );
    expect(url.searchParams.get('code_challenge')).toBeTruthy();
  });

  test('a callback with no code goes back to the list and the sheet shows the error', async ({
    page,
  }) => {
    await page.goto('/auth/callback?next=/l/josies-vancouver');
    await expect(page).toHaveURL(/\/l\/josies-vancouver$/);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(ERROR_COPY)).toBeVisible();
    // Shown once: the message is out of the address and gone after a reload.
    await page.reload();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('a code that does not exchange is the same failure', async ({ page }) => {
    await page.goto('/auth/callback?code=not-a-real-code&next=/l/josies-vancouver');
    await expect(page.getByRole('dialog').getByText(ERROR_COPY)).toBeVisible();
    expect(page.url()).not.toContain('not-a-real-code');
  });

  test('backing out at the provider returns quietly', async ({ page }) => {
    await page.goto('/auth/callback?error=access_denied&next=/l/josies-vancouver');
    await expect(page).toHaveURL(/\/l\/josies-vancouver$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  for (const next of ['https://evil.com', '//evil.com', '/\\evil.com', '/u/x', '']) {
    test(`next=${JSON.stringify(next)} never leaves the site`, async ({ page }) => {
      await page.goto(`/auth/callback?next=${encodeURIComponent(next)}`);
      await expect(page).toHaveURL(`${OAUTH_URL}/?auth_error=1`);
    });
  }

  test('someone already signed in with a profile finishes at once and returns to the list', async ({
    page,
  }) => {
    const person = await freshPerson();
    const session = await storedSession(person);
    await page.addInitScript(
      ([key, value]) => localStorage.setItem(key!, value!),
      [session.key, session.value],
    );
    await page.goto('/join?next=%2Fl%2Fjosies-vancouver&do=join');
    await expect(page).toHaveURL(/\/l\/josies-vancouver\?joined=none|\/l\/josies-vancouver$/);
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  });
});
