import { describe, expect, it } from 'vitest';
import { blockUser, getBlockedAccounts, unblockUser } from './blocks';
import { fakeClient } from './test-support/fake-client';

describe('blocks wrappers', () => {
  it('blockUser and unblockUser send p_user_id', async () => {
    const { client, calls } = fakeClient(() => ({ data: null }));
    await blockUser(client, 'u1');
    await unblockUser(client, 'u2');
    expect(calls[0]).toMatchObject({ name: 'block_user', args: { p_user_id: 'u1' } });
    expect(calls[1]).toMatchObject({ name: 'unblock_user', args: { p_user_id: 'u2' } });
  });

  it('throws the backend error as an ApiError', async () => {
    const { client } = fakeClient(() => ({
      error: { message: 'cannot_block_self', code: 'P0001' },
    }));
    await expect(blockUser(client, 'me')).rejects.toMatchObject({ code: 'cannot_block_self' });
  });

  it('maps blocked accounts with an avatar URL and the block time', async () => {
    const { client, calls } = fakeClient(() => ({
      data: [
        {
          id: 'u1',
          username: 'arimitchell',
          display_name: 'Ari Mitchell',
          avatar_path: 'u1/avatar.jpg',
          blocked_at: '2026-12-07T10:00:00Z',
        },
        {
          id: 'u2',
          username: 'x',
          display_name: 'X',
          avatar_path: null,
          blocked_at: '2026-12-06T10:00:00Z',
        },
      ],
    }));
    expect(await getBlockedAccounts(client)).toEqual([
      {
        id: 'u1',
        username: 'arimitchell',
        displayName: 'Ari Mitchell',
        avatarUrl: 'https://files.test/avatars/u1/avatar.jpg',
        blockedAt: '2026-12-07T10:00:00Z',
      },
      {
        id: 'u2',
        username: 'x',
        displayName: 'X',
        avatarUrl: null,
        blockedAt: '2026-12-06T10:00:00Z',
      },
    ]);
    expect(calls[0]).toMatchObject({ name: 'get_blocked_accounts' });
  });

  it('returns an empty list for no rows', async () => {
    const { client } = fakeClient(() => ({ data: null }));
    expect(await getBlockedAccounts(client)).toEqual([]);
  });
});
