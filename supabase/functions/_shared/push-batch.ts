// One push-dispatch run: claim queued pushes, send them, record the outcome, then read Expo's
// receipts. Separate from the Edge Function so Node's test runner can exercise it with a fake
// database. No Deno APIs in this file.
import type { PushMessage, PushReceipts, PushSender } from './push-sender.ts';

export interface OutboxRow {
  id: string;
  user_id: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

export type Rpc = (name: string, args: Record<string, unknown>) => Promise<unknown>;

export interface PushBatchDeps {
  rpc: Rpc;
  sender: PushSender;
  /** Absent for senders that have no receipts (log, noop). */
  receipts?: PushReceipts;
  /** The Expo tokens of these people (one entry per token). */
  tokensFor(userIds: string[]): Promise<{ user_id: string; expo_token: string }[]>;
}

export interface PushBatchReply {
  claimed: number;
  sent: number;
  failed: number;
  retried: number;
  receiptsChecked: number;
  tokensForgotten: number;
  sender: string;
}

/**
 * Per queued row, over its tokens' results: any ok is `sent`; otherwise any transient failure is
 * `retry` (the database gives up after 3 attempts); otherwise `failed`, which includes a person
 * with no token left. Tickets of ok results are recorded, tokens Expo says are gone are deleted.
 * Then up to 1000 receipts are read and the tokens they report gone are deleted too.
 */
export async function runPushBatch(deps: PushBatchDeps): Promise<PushBatchReply> {
  const { rpc, sender } = deps;
  const reply: PushBatchReply = {
    claimed: 0,
    sent: 0,
    failed: 0,
    retried: 0,
    receiptsChecked: 0,
    tokensForgotten: 0,
    sender: sender.name,
  };
  const gone = new Set<string>();

  const rows = (await rpc('claim_push_batch', { p_limit: 100 })) as OutboxRow[];
  reply.claimed = rows.length;

  if (rows.length > 0) {
    const userIds = [...new Set(rows.map((row) => row.user_id))];
    const tokens = await deps.tokensFor(userIds);

    // Build every message first and send them in one go (the sender chunks by 100).
    const owners: number[] = [];
    const messages: PushMessage[] = [];
    rows.forEach((row, index) => {
      for (const token of tokens) {
        if (token.user_id !== row.user_id) continue;
        owners.push(index);
        messages.push({ to: token.expo_token, title: row.title, body: row.body, data: row.data });
      }
    });
    const results = messages.length > 0 ? await sender.send(messages) : [];

    const sentIds: string[] = [];
    const retryIds: string[] = [];
    const failedIds: string[] = [];
    const tickets: { outbox_id: string; expo_token: string; ticket_id: string }[] = [];
    rows.forEach((row, index) => {
      let count = 0;
      let anyOk = false;
      let anyTransient = false;
      messages.forEach((message, i) => {
        if (owners[i] !== index) return;
        count++;
        const result = results[i]!;
        if (result.ok) {
          anyOk = true;
          if (result.ticketId) {
            tickets.push({ outbox_id: row.id, expo_token: message.to, ticket_id: result.ticketId });
          }
        } else {
          if (result.transient) anyTransient = true;
          if (result.tokenGone) gone.add(message.to);
        }
      });
      // A row with no tokens has nothing to deliver and counts as failed.
      (count > 0 && anyOk ? sentIds : count > 0 && anyTransient ? retryIds : failedIds).push(
        row.id,
      );
    });

    // Finish the rows first: once Expo has accepted a push, nothing after this may leave the row
    // `sending`, or it would be claimed again and the push sent twice.
    for (const [ids, status] of [
      [sentIds, 'sent'],
      [retryIds, 'retry'],
      [failedIds, 'failed'],
    ] as const) {
      if (ids.length > 0) {
        await rpc('finish_push_batch', { p_ids: ids, p_status: status, p_sender: sender.name });
      }
    }
    reply.sent = sentIds.length;
    reply.retried = retryIds.length;
    reply.failed = failedIds.length;

    // Best effort: a lost ticket only means a missed receipt. Log a count, never tokens.
    if (tickets.length > 0) {
      try {
        await rpc('record_push_tickets', { p_rows: tickets });
      } catch {
        console.error(`[push] could not record ${tickets.length} tickets`);
      }
    }
  }

  if (deps.receipts) {
    // Best effort: a failure here must not hide what the run already did (rows are finished and
    // tokens found gone at send time are still forgotten below).
    let claimedCount = 0;
    try {
      const claimed = (await rpc('claim_push_receipts', { p_limit: 1000 })) as {
        ticket_id: string;
        expo_token: string;
      }[];
      claimedCount = claimed.length;
      reply.receiptsChecked = claimed.length;
      if (claimed.length > 0) {
        const answers = await deps.receipts.check(claimed.map((c) => c.ticket_id));
        for (const c of claimed) if (answers[c.ticket_id] === 'gone') gone.add(c.expo_token);
      }
    } catch {
      console.error(`[push] could not check ${claimedCount} receipts`);
    }
  }

  if (gone.size > 0) {
    try {
      const forgotten = (await rpc('forget_push_tokens', { p_tokens: [...gone] })) as number;
      reply.tokensForgotten = typeof forgotten === 'number' ? forgotten : gone.size;
    } catch {
      console.error(`[push] could not forget ${gone.size} tokens`);
    }
  }
  return reply;
}
