import { beforeAll, describe, expect, it } from 'vitest';
import { attestDevice, createMyProfile } from './index';
import {
  apiUrl,
  newTestClient,
  randomSuffix,
  serviceRoleKey,
  signUpFreshUser,
} from './test-support/env';

const SKIP_HINT =
  'The attest-device function is not being served. Run: pnpm exec supabase functions serve';

async function attestationRows(userId: string): Promise<number> {
  const key = serviceRoleKey();
  const response = await fetch(
    `${apiUrl()}/rest/v1/device_attestations?user_id=eq.${userId}&select=id`,
    { headers: { apikey: key, Authorization: `Bearer ${key}` } },
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as unknown[]).length;
}

describe('attest-device (local Supabase)', () => {
  const user = newTestClient();
  let userId = '';

  beforeAll(async () => {
    await signUpFreshUser(user);
    await createMyProfile(user, {
      displayName: 'Attest Er',
      username: `attest_${randomSuffix()}`,
    });
    userId = (await user.auth.getUser()).data.user?.id ?? '';
    expect(userId).not.toBe('');
  });

  it('passes a device on a local stack, and a repeat adds no row', async () => {
    expect(await attestDevice(user, 'ios'), SKIP_HINT).toBe('passed');
    expect(await attestationRows(userId)).toBe(1);
    expect(await attestDevice(user, 'ios')).toBe('passed');
    expect(await attestationRows(userId)).toBe(1);
  });

  it('refuses a signed-out client', async () => {
    const anon = newTestClient();
    await expect(attestDevice(anon, 'ios')).rejects.toThrow();
  });
});
