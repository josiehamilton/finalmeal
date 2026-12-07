import type { FinalMealClient } from './client';
import { throwIfError } from './errors';
import { toPersonSummary } from './people';
import type { PersonSummary } from './people';

/** Someone the signed-in person has blocked, and when. */
export interface BlockedAccount extends PersonSummary {
  blockedAt: string;
}

/**
 * Blocks a person: you can't see each other, and any follow between you (either way, including a
 * pending request) ends. Safe to repeat.
 */
export async function blockUser(client: FinalMealClient, id: string): Promise<void> {
  const { error } = await client.rpc('block_user', { p_user_id: id });
  throwIfError(error);
}

/** Lifts a block. It doesn't bring back any follows. Safe to repeat. */
export async function unblockUser(client: FinalMealClient, id: string): Promise<void> {
  const { error } = await client.rpc('unblock_user', { p_user_id: id });
  throwIfError(error);
}

/** The people the signed-in person has blocked, newest first. */
export async function getBlockedAccounts(client: FinalMealClient): Promise<BlockedAccount[]> {
  const { data, error } = await client
    .rpc('get_blocked_accounts', undefined, { get: true })
    .retry(false);
  throwIfError(error);
  return (data ?? []).map((row) => ({
    ...toPersonSummary(client, row),
    blockedAt: row.blocked_at,
  }));
}
