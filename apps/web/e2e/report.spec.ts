import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readLatestCode } from '../../../packages/api/src/test-support/mailpit';
import {
  addPickAt,
  freshEmail,
  freshPerson,
  localEnv,
  serviceRoleKey,
  shareEverything,
  storedSession,
  suffix,
} from './support/accounts';
import { stubMap } from './support/stub-map';

test.beforeEach(async ({ page }) => {
  await stubMap(page);
});

async function signUp(page: Page, email: string, username: string) {
  const sentAt = Date.now() - 2000;
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email.' })).toBeVisible();
  const code = await readLatestCode(email, sentAt);
  await page.getByLabel('Digit 1').click();
  await page.keyboard.type(code);
  await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
  await page.getByLabel('First name').fill('Rita');
  await page.getByLabel('Last name').fill('Reporter');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Claim your handle.' })).toBeVisible();
  await page.getByLabel('Username').fill(username);
  await expect(page.getByText('Available')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
}

async function listReports(): Promise<
  Array<{ target_label: string; target_type: string; reporter_username: string; reason: string }>
> {
  const { url } = localEnv();
  const key = serviceRoleKey();
  const res = await fetch(`${url}/rest/v1/rpc/mod_list_reports`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_limit: 200 }),
  });
  expect(res.ok).toBe(true);
  return res.json();
}

test('signed out, Report this list asks to log in, then the report goes through after joining', async ({
  page,
}) => {
  await page.goto('/l/josies-vancouver');
  await page.getByRole('button', { name: 'Report this list' }).click();
  const sheet = page.getByRole('dialog', { name: 'Log in to report this list.' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('link', { name: 'Continue with email' })).toHaveAttribute(
    'href',
    /do=report/,
  );
  await sheet.getByRole('link', { name: 'Continue with email' }).click();
  await expect(page).toHaveURL(/\/join\?/);

  const username = `rep_${suffix()}`;
  await signUp(page, freshEmail(), username);

  await expect(page).toHaveURL(/\/l\/josies-vancouver/);
  await expect(page).not.toHaveURL(/report=1/);
  const dialog = page.getByRole('dialog', { name: 'Report this list' });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText('Reports are private. Nobody is told who sent them.'),
  ).toBeVisible();
  const send = dialog.getByRole('button', { name: 'Send report' });
  await expect(send).toBeDisabled();
  await dialog.getByRole('radio', { name: 'Spam or fake' }).check();
  await expect(send).toBeEnabled();
  await send.click();
  // Its name follows its heading, which is now the thanks.
  const done = page.getByRole('dialog', { name: 'Thanks for telling us.' });
  await expect(done).toBeVisible();
  await expect(done.getByRole('heading', { name: 'Thanks for telling us.' })).toBeVisible();
  await expect(done.getByText('We’ll take a look.')).toBeVisible();
  await expect(done.getByText(/block/i)).toHaveCount(0);

  const mine = (await listReports()).filter((r) => r.reporter_username === username);
  expect(mine).toHaveLength(1);
  expect(mine[0]).toMatchObject({
    target_type: 'list',
    reason: 'spam',
    target_label: expect.stringContaining('Josie’s Vancouver'),
  });

  await done.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a signed-in viewer reports straight away, and Escape closes the dialog', async ({
  page,
  context,
}) => {
  const owner = await freshPerson('Olive Owner');
  await addPickAt(owner, 'Test Noodles', 'final');
  const { slug } = await shareEverything(owner, 'Olive’s list');
  const viewer = await freshPerson('Vic Viewer');
  const stored = await storedSession(viewer);
  await context.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [stored.key, stored.value]);

  await page.goto(`/l/${slug}`);
  await page.getByRole('button', { name: 'Report this list' }).click();
  const dialog = page.getByRole('dialog', { name: 'Report this list' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('works from the keyboard, keeps focus, and closes by Escape, Close or the backdrop', async ({
  page,
  context,
}) => {
  const owner = await freshPerson('Olive Owner');
  await addPickAt(owner, 'Test Noodles', 'final');
  const { slug } = await shareEverything(owner, 'Olive’s list');
  const viewer = await freshPerson('Vic Viewer');
  const stored = await storedSession(viewer);
  await context.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [stored.key, stored.value]);

  await page.goto(`/l/${slug}`);
  const opener = page.getByRole('button', { name: 'Report this list' });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Report this list' });
  await expect(dialog).toBeVisible();

  // Close button, then a reason, then the details, then Send: all by keyboard.
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('radio', { name: 'Spam or fake' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(dialog.getByRole('radio', { name: 'Spam or fake' })).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const send = dialog.getByRole('button', { name: 'Send report' });
  await expect(send).toBeFocused();
  await page.keyboard.press('Enter');

  // Focus lands on Done, so Escape still works and the result is announced from inside the dialog.
  const done = page.getByRole('dialog', { name: 'Thanks for telling us.' });
  await expect(done.getByRole('button', { name: 'Done' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener).toBeFocused();

  // Close returns focus to the opener too.
  await opener.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener).toBeFocused();

  // So does a click on the backdrop.
  await opener.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Close on the sign-up sheet returns focus to Report this list', async ({ page }) => {
  await page.goto('/l/josies-vancouver');
  const opener = page.getByRole('button', { name: 'Report this list' });
  await opener.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('the owner sees no Report this list', async ({ page, context }) => {
  const owner = await freshPerson('Olive Owner');
  await addPickAt(owner, 'Test Noodles', 'final');
  const { slug } = await shareEverything(owner, 'Olive’s list');
  const stored = await storedSession(owner);
  await context.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [stored.key, stored.value]);

  // The page is only settled once the signed-in re-read has come back; until then nothing is shown.
  const reread = page.waitForResponse((r) => r.url().includes('/rest/v1/rpc/get_shared_list?'));
  await page.goto(`/l/${slug}`);
  await reread;
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  await expect(page.getByText('© Final Meal')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Report this list' })).toHaveCount(0);
  await expect(page.locator('footer').getByText('Report this list')).toHaveCount(0);
});
