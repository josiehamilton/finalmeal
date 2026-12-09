import { expect, test } from '@playwright/test';
import { OAUTH_URL } from '../playwright.config';
import { freshEmail, freshPerson, signIn, storedSession } from './support/accounts';
import type { Person } from './support/accounts';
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

  for (const reason of ['access_denied', 'user_cancelled_authorize']) {
    test(`backing out at the provider (${reason}) returns quietly`, async ({ page }) => {
      await page.goto(`/auth/callback?error=${reason}&next=/l/josies-vancouver`);
      await expect(page).toHaveURL(/\/l\/josies-vancouver$/);
      await page.waitForTimeout(500);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  }

  test('the button is usable again when the page returns from the back/forward cache', async ({
    page,
  }) => {
    // A 204 leaves this page where it is, as if the person came back: the button is still busy.
    await page.route('**/auth/v1/authorize**', (route) => route.fulfill({ status: 204 }));
    await page.goto('/l/josies-vancouver', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    const google = page.locator('button', { hasText: 'Continue with Google' });
    // A navigation that never commits would make click() wait for it.
    await google.click({ noWaitAfter: true });
    const busy = () =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('button')].find((b) =>
            b.textContent?.includes('Continue with Google'),
          )?.disabled,
      );
    await expect.poll(busy).toBe(true);
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await expect.poll(busy).toBe(false);
  });

  test('the sheet stacks Apple, Google and email with 10px between them', async ({ page }) => {
    await page.goto('/l/josies-vancouver');
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const boxes = await Promise.all(
      [
        dialog.getByRole('button', { name: 'Continue with Apple' }),
        dialog.getByRole('button', { name: 'Continue with Google' }),
        dialog.getByRole('link', { name: 'Continue with email' }),
      ].map((l) => l.boundingBox()),
    );
    expect(boxes[1]!.y - (boxes[0]!.y + boxes[0]!.height)).toBe(10);
    expect(boxes[2]!.y - (boxes[1]!.y + boxes[1]!.height)).toBe(10);
  });

  /** Signed in with the email code but no profile yet, as someone is after a first Apple or Google sign-in. */
  async function withoutProfile(page: import('@playwright/test').Page, fullName?: string) {
    const client = await signIn(freshEmail());
    if (fullName) await client.auth.updateUser({ data: { full_name: fullName } });
    const session = await storedSession({ client } as Person);
    await page.addInitScript(
      ([key, value]) => localStorage.setItem(key!, value!),
      [session.key, session.value],
    );
  }

  test('a new person lands on the name step with the provider name filled in', async ({ page }) => {
    await withoutProfile(page, 'Jo Tester');
    await page.goto('/join?next=%2Fl%2Fjosies-vancouver&do=join');
    await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
    await expect(page.getByLabel('First name')).toHaveValue('Jo');
    await expect(page.getByLabel('Last name')).toHaveValue('Tester');
  });

  test('Back from the resumed name step returns to the list', async ({ page }) => {
    await withoutProfile(page);
    await page.goto('/join?next=%2Fl%2Fjosies-vancouver&do=join');
    await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page).toHaveURL(/\/l\/josies-vancouver/);
  });

  test('a returning person with do=follow finishes the follow', async ({ page }) => {
    const owner = await freshPerson('Follow Target');
    const person = await freshPerson();
    const session = await storedSession(person);
    await page.addInitScript(
      ([key, value]) => localStorage.setItem(key!, value!),
      [session.key, session.value],
    );
    await page.goto(`/join?next=%2Fl%2Fjosies-vancouver&do=follow.${owner.id}`);
    await expect(page).toHaveURL(/\/l\/josies-vancouver\?joined=followed|\/l\/josies-vancouver$/);
    const state = await person.client.from('follows').select('status').eq('followee_id', owner.id);
    expect(state.data?.length).toBe(1);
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
