import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { getMySaves, removePick } from '../../../packages/api/src/index';
import { readLatestCode } from '../../../packages/api/src/test-support/mailpit';
import {
  addPickAt,
  block,
  freshEmail,
  freshPerson,
  plainClient,
  shareEverything,
  storedSession,
  suffix,
} from './support/accounts';
import { stubMap } from './support/stub-map';

const NARROW = { width: 390, height: 844 };

test.beforeEach(async ({ page }) => {
  await stubMap(page);
});

/** Steps 1 and 2 of /join: the email, then the code from Mailpit. */
async function emailAndCode(page: Page, email: string) {
  const sentAt = Date.now() - 2000;
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email.' })).toBeVisible();
  const code = await readLatestCode(email, sentAt);
  await page.getByLabel('Digit 1').click();
  // The sixth digit verifies by itself.
  await page.keyboard.type(code);
}

async function nameAndHandle(page: Page, username: string) {
  await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
  await page.getByLabel('First name').fill('Jo');
  await page.getByLabel('Last name').fill('Tester');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Claim your handle.' })).toBeVisible();
  await page.getByLabel('Username').fill(username);
}

test.describe('the sign-up sheet', () => {
  test.use({ viewport: NARROW });

  test('opens from Save and Follow, and closes with Escape', async ({ page }) => {
    await page.goto('/l/josies-vancouver');
    await page.getByRole('button', { name: 'Save Pork Gyro' }).click();
    const dialog = page.getByRole('dialog', { name: 'Save Josie’s picks to your own list.' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Continue with email' })).toBeVisible();
    await expect(dialog.getByText('Have an account? Log in')).toBeVisible();
    for (const missing of [
      'Continue with Apple',
      'Continue with Google',
      'App Store',
      'Google Play',
    ]) {
      await expect(page.getByText(missing)).toHaveCount(0);
    }
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Follow Josie on Final Meal.' })).toBeVisible();
    await page.mouse.click(190, 30);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('keeps Tab inside the sheet', async ({ page }) => {
    await page.goto('/l/josies-vancouver');
    await page.getByRole('button', { name: 'Create your Final Meal' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }
  });

  test('locks the page behind the sheet', async ({ page }) => {
    await page.goto('/l/josies-vancouver');
    await page.getByRole('button', { name: 'Create your Final Meal' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
    await expect(page.locator('[inert]')).toHaveCount(1);
    expect(
      await page.locator('[inert]').evaluate((el) => !!el.querySelector('[role="dialog"]')),
    ).toBe(false);
    await page.keyboard.press('Escape');
    await expect(page.locator('[inert]')).toHaveCount(0);
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).not.toBe('hidden');
  });

  test('sends the pending action to /join', async ({ page }) => {
    await page.goto('/l/josies-vancouver');
    await page.getByRole('button', { name: 'Save Pork Gyro' }).click();
    const href = await page.getByRole('link', { name: 'Continue with email' }).getAttribute('href');
    expect(href).toMatch(
      /^\/join\?next=\/l\/josies-vancouver&do=save\.[0-9a-f-]{36}\.[0-9a-f-]{36}$/,
    );
  });
});

test.describe('joining on the web', () => {
  test.use({ viewport: NARROW });

  test('joins in four steps, saves the dish, and logs out again', async ({ page }) => {
    const email = freshEmail();
    await page.goto('/l/josies-vancouver');
    await page.getByRole('button', { name: 'Save Pork Gyro' }).click();
    await page.getByRole('link', { name: 'Continue with email' }).click();
    await expect(page.getByRole('heading', { name: 'What’s your email?' })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Sign-up progress' })).toBeVisible();
    await expect(page.getByText('Step 1 of 4')).toBeVisible();
    await emailAndCode(page, email);
    await nameAndHandle(page, `web_${suffix()}`);
    await expect(page.getByText('Available')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page).toHaveURL(/\/l\/josies-vancouver$/);
    await expect(page.getByText('Saved to your list.')).toBeVisible();
    await expect(
      page.getByText('Open Final Meal on your phone to choose your five.'),
    ).toBeVisible();
    const bookmark = page.getByRole('button', { name: 'Save Pork Gyro' });
    await expect(bookmark).toHaveAttribute('aria-pressed', 'true');

    // The save is real: read it back with the session the browser holds.
    const stored = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!;
      return JSON.parse(localStorage.getItem(key)!) as {
        access_token: string;
        refresh_token: string;
      };
    });
    const client = plainClient();
    await client.auth.setSession(stored);
    const saves = await getMySaves(client);
    const gyro = saves.find((s) => s.dish.name === 'Pork Gyro');
    expect(gyro?.via?.username).toBe('josiehamilton');

    // Tapping again removes it.
    await bookmark.click();
    await expect(bookmark).toHaveAttribute('aria-pressed', 'false');

    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('button', { name: 'Open in app' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Log out' })).toHaveCount(0);
    // Signed out again: Save asks for an account (retrying a click that came before the page had loaded).
    await expect(async () => {
      await page.getByRole('button', { name: 'Save Pork Gyro' }).click();
      await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1000 });
    }).toPass();
  });

  test('logging in with an existing account skips the name and handle', async ({ page }) => {
    test.setTimeout(90_000);
    const person = await freshPerson();
    // The auth server allows one code per address every 30 seconds.
    await page.waitForTimeout(Math.max(0, person.createdAt + 31_000 - Date.now()));
    await page.goto('/join?next=/l/josies-vancouver&do=join');
    await emailAndCode(page, person.email);
    await expect(page).toHaveURL(/\/l\/josies-vancouver$/);
    await expect(page.getByText('You’re in.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  });

  test('a signed-in follower sees Follow turn into Following', async ({ page }) => {
    const person = await freshPerson();
    const session = await storedSession(person);
    await page.addInitScript(
      ([key, value]) => localStorage.setItem(key!, value!),
      [session.key, session.value],
    );
    await page.goto('/l/josies-vancouver');
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    await expect(
      page.getByText('Following', { exact: true }).locator('visible=true'),
    ).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('a taken handle is refused', async ({ page }) => {
    await page.goto('/join?next=/l/josies-vancouver&do=join');
    await emailAndCode(page, freshEmail());
    await nameAndHandle(page, 'josiehamilton');
    await expect(page.getByText('That handle’s taken. Try another.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  test('a next address that leaves the site is ignored', async ({ page }) => {
    test.setTimeout(90_000);
    const person = await freshPerson();
    await page.waitForTimeout(Math.max(0, person.createdAt + 31_000 - Date.now()));
    await page.goto('/join?next=https://evil.example&do=join');
    await emailAndCode(page, person.email);
    await expect(page.getByText('You’re in.')).toBeVisible();
    expect(new URL(page.url()).origin).toBe('http://localhost:3000');
    expect(new URL(page.url()).pathname).toBe('/join');
  });

  test('shows the friendly message for a wrong code and takes the right one straight after', async ({
    page,
  }) => {
    const email = freshEmail();
    const sentAt = Date.now() - 2000;
    await page.goto('/join');
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send code' }).click();
    await page.getByLabel('Digit 1').click();
    await page.keyboard.type('000000');
    await expect(page.getByText('That code didn’t work. Check it and try again.')).toBeVisible();
    await expect(page.getByText(/^Resend in 0:/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Change email' })).toBeVisible();
    // Focus is back on the first box: type the right code without clicking.
    await expect(page.getByLabel('Digit 1')).toBeFocused();
    await page.keyboard.type(await readLatestCode(email, sentAt));
    await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
  });

  test('a handle that is too short shows the app’s handle rule', async ({ page }) => {
    await page.goto('/join?next=/l/josies-vancouver&do=join');
    await emailAndCode(page, freshEmail());
    await nameAndHandle(page, 'ab');
    await expect(
      page.getByText('Letters, numbers and underscores, 3–30 characters.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });
});

test.describe('live across views', () => {
  test.use({ viewport: NARROW });

  test('a removed pick is gone on the next view', async ({ page, request }) => {
    const owner = await freshPerson('Live Owner');
    await addPickAt(owner, 'Live Noodles', 'final');
    const second = await addPickAt(owner, 'Live Dumplings', 'honorable');
    const { slug } = await shareEverything(owner, `Live ${suffix()}`);

    await page.goto(`/l/${slug}`);
    await expect(page.getByText('2 picks at 2 spots').locator('visible=true')).toBeVisible();
    await removePick(owner.client, second.id);
    await page.reload();
    await expect(page.getByText('1 pick at 1 spot').locator('visible=true')).toBeVisible();
    const png = await request.get(`/l/${slug}/preview`);
    expect(png.status()).toBe(200);
    expect(png.headers()['content-type']).toContain('image/png');
  });
});

test.describe('blocks reach the signed-in page', () => {
  test.use({ viewport: NARROW });

  for (const direction of ['the owner blocks the viewer', 'the viewer blocks the owner'] as const) {
    test(`shows the not-found page when ${direction}`, async ({ page }) => {
      const owner = await freshPerson('Block Owner');
      const viewer = await freshPerson('Block Viewer');
      await addPickAt(owner, 'Block Noodles', 'final');
      const { slug } = await shareEverything(owner, `Block ${suffix()}`);
      const session = await storedSession(viewer);
      await page.addInitScript(
        ([key, value]) => localStorage.setItem(key!, value!),
        [session.key, session.value],
      );

      // Before the block the signed-in viewer sees the list.
      await page.goto(`/l/${slug}`);
      await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
      await expect(page.getByText('Block Noodles')).toBeVisible();

      if (direction === 'the owner blocks the viewer') await block(owner, viewer);
      else await block(viewer, owner);

      // The server render is anonymous and still shows it; the signed-in re-read replaces it.
      await page.reload();
      await expect(page.getByText('This list isn’t available.')).toBeVisible();
      await expect(page.getByText('Block Noodles')).toHaveCount(0);
      // Still signed in: Log out, and no sign-up link.
      await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Get Final Meal' })).toHaveCount(0);
    });
  }
});

test.describe('signed in on a list', () => {
  test.use({ viewport: NARROW });

  test('an owner sees no Save and no Follow on their own list', async ({ page }) => {
    const owner = await freshPerson('Own Lister');
    await addPickAt(owner, 'Own Noodles', 'final');
    const { slug } = await shareEverything(owner, `Own ${suffix()}`);
    const session = await storedSession(owner);
    await page.addInitScript(
      ([key, value]) => localStorage.setItem(key!, value!),
      [session.key, session.value],
    );
    await page.goto(`/l/${slug}`);
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    await expect(page.getByText('Own Noodles')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Save / })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Follow', exact: true })).toHaveCount(0);
    // Give a late re-read time to change its mind.
    await page.waitForTimeout(1000);
    await expect(page.getByRole('button', { name: /^Save / })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Follow', exact: true })).toHaveCount(0);
  });

  test('a double click on Save sends one request', async ({ page }) => {
    const viewer = await freshPerson('Double Clicker');
    const session = await storedSession(viewer);
    await page.addInitScript(
      ([key, value]) => localStorage.setItem(key!, value!),
      [session.key, session.value],
    );
    const calls: string[] = [];
    page.on('request', (r) => {
      if (/\/rpc\/(save|unsave)_dish/.test(r.url())) calls.push(r.url());
    });
    await page.goto('/l/josies-vancouver');
    const save = page.getByRole('button', { name: 'Save Pork Gyro' });
    await expect(save).toBeVisible();
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    await expect(save).toHaveAttribute('aria-pressed', 'false');
    await save.dblclick();
    await expect(save).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(500);
    expect(calls).toHaveLength(1);
  });
});
