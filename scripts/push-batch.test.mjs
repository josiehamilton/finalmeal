// Tests for supabase/functions/_shared/push-batch.ts with a fake database and sender.
// Run with: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { runPushBatch } = await import(
  pathToFileURL(join(root, 'supabase/functions/_shared/push-batch.ts')).href
);

const row = (n) => ({
  id: `row-${n}`,
  user_id: `user-${n}`,
  title: 'Final Meal',
  body: `b${n}`,
  data: {},
});

function setup({
  rows,
  tokens = {},
  results = {},
  receipts = [],
  receiptAnswers = {},
  failRecord = false,
  failForget = false,
  onSend,
}) {
  const calls = [];
  let ticketCount = 0;
  const rpc = async (name, args) => {
    calls.push({ name, args });
    if (name === 'record_push_tickets' && failRecord)
      throw new Error('record_push_tickets failed: 409');
    if (name === 'forget_push_tokens' && failForget) throw new Error('forget failed');
    if (name === 'claim_push_batch') return rows;
    if (name === 'claim_push_receipts') return receipts;
    if (name === 'forget_push_tokens') return args.p_tokens.length;
    return null;
  };
  const sender = {
    name: 'fake',
    send: async (messages) =>
      (onSend?.(messages), messages).map(
        (m) => results[m.to] ?? { ok: true, ticketId: `tk-${++ticketCount}` },
      ),
  };
  const deps = {
    rpc,
    sender,
    receipts: { check: async () => receiptAnswers },
    tokensFor: async (userIds) =>
      userIds.flatMap((u) => (tokens[u] ?? []).map((t) => ({ user_id: u, expo_token: t }))),
  };
  return { deps, calls };
}
const finishes = (calls) =>
  Object.fromEntries(
    calls.filter((c) => c.name === 'finish_push_batch').map((c) => [c.args.p_status, c.args.p_ids]),
  );

describe('runPushBatch', () => {
  test('one ok and one gone token: row sent, one ticket recorded, one token forgotten', async () => {
    const { deps, calls } = setup({
      rows: [row(1)],
      tokens: { 'user-1': ['A', 'B'] },
      results: { B: { ok: false, transient: false, tokenGone: true } },
    });
    const reply = await runPushBatch(deps);
    assert.deepEqual(finishes(calls), { sent: ['row-1'] });
    const rec = calls.filter((c) => c.name === 'record_push_tickets');
    assert.equal(rec.length, 1);
    assert.deepEqual(rec[0].args.p_rows, [
      { outbox_id: 'row-1', expo_token: 'A', ticket_id: 'tk-1' },
    ]);
    assert.deepEqual(calls.find((c) => c.name === 'forget_push_tokens').args.p_tokens, ['B']);
    assert.deepEqual(reply, {
      claimed: 1,
      sent: 1,
      failed: 0,
      retried: 0,
      receiptsChecked: 0,
      tokensForgotten: 1,
      sender: 'fake',
    });
  });

  test('all transient: row goes to retry', async () => {
    const t = { ok: false, transient: true, tokenGone: false };
    const { deps, calls } = setup({
      rows: [row(1)],
      tokens: { 'user-1': ['A', 'B'] },
      results: { A: t, B: t },
    });
    const reply = await runPushBatch(deps);
    assert.deepEqual(finishes(calls), { retry: ['row-1'] });
    assert.equal(reply.retried, 1);
    assert.equal(reply.sent, 0);
  });

  test('transient plus permanent failure is retry; permanent only is failed', async () => {
    const { deps, calls } = setup({
      rows: [row(1), row(2)],
      tokens: { 'user-1': ['A', 'B'], 'user-2': ['C'] },
      results: {
        A: { ok: false, transient: true, tokenGone: false },
        B: { ok: false, transient: false, tokenGone: false },
        C: { ok: false, transient: false, tokenGone: false },
      },
    });
    await runPushBatch(deps);
    assert.deepEqual(finishes(calls), { retry: ['row-1'], failed: ['row-2'] });
  });

  test('a row with no tokens is failed', async () => {
    const { deps, calls } = setup({ rows: [row(1)] });
    const reply = await runPushBatch(deps);
    assert.deepEqual(finishes(calls), { failed: ['row-1'] });
    assert.equal(reply.failed, 1);
  });

  test('nothing claimed still checks receipts', async () => {
    const { deps, calls } = setup({
      rows: [],
      receipts: [
        { ticket_id: 't1', expo_token: 'X' },
        { ticket_id: 't2', expo_token: 'Y' },
      ],
      receiptAnswers: { t1: 'gone', t2: 'ok' },
    });
    const reply = await runPushBatch(deps);
    assert.deepEqual(calls.find((c) => c.name === 'forget_push_tokens').args.p_tokens, ['X']);
    assert.equal(reply.claimed, 0);
    assert.equal(reply.receiptsChecked, 2);
    assert.equal(reply.tokensForgotten, 1);
  });

  test('tokens are forgotten once even if both a ticket and a receipt say gone', async () => {
    const { deps, calls } = setup({
      rows: [row(1)],
      tokens: { 'user-1': ['A', 'B'] },
      results: { A: { ok: false, transient: false, tokenGone: true } },
      receipts: [{ ticket_id: 't9', expo_token: 'A' }],
      receiptAnswers: { t9: 'gone' },
    });
    const reply = await runPushBatch(deps);
    const forgotten = calls
      .filter((c) => c.name === 'forget_push_tokens')
      .flatMap((c) => c.args.p_tokens);
    assert.deepEqual(forgotten, ['A']);
    assert.equal(reply.tokensForgotten, 1);
  });

  test('when recording tickets fails, rows are still finished with the right statuses', async () => {
    const { deps, calls } = setup({
      rows: [row(1), row(2), row(3)],
      tokens: { 'user-1': ['A'], 'user-2': ['B'], 'user-3': ['C'] },
      results: {
        B: { ok: false, transient: true, tokenGone: false },
        C: { ok: false, transient: false, tokenGone: false },
      },
      failRecord: true,
    });
    const reply = await runPushBatch(deps);
    assert.deepEqual(finishes(calls), { sent: ['row-1'], retry: ['row-2'], failed: ['row-3'] });
    const order = calls.map((c) => c.name);
    assert.ok(order.indexOf('finish_push_batch') < order.indexOf('record_push_tickets'));
    assert.equal(reply.sent, 1);
  });

  test('when forgetting tokens fails, the run still replies', async () => {
    const { deps } = setup({
      rows: [row(1)],
      tokens: { 'user-1': ['A'] },
      results: { A: { ok: false, transient: false, tokenGone: true } },
      failForget: true,
    });
    const reply = await runPushBatch(deps);
    assert.equal(reply.tokensForgotten, 0);
  });

  test('two rows for one user and a two-token row: one send, tickets match their row and token', async () => {
    const sends = [];
    const r1 = row(1);
    const r2 = { ...row(2), user_id: 'user-1' };
    const r3 = row(3);
    const { deps, calls } = setup({
      rows: [r1, r2, r3],
      tokens: { 'user-1': ['A'], 'user-3': ['C', 'D'] },
      results: { D: { ok: false, transient: false, tokenGone: false } },
      onSend: (m) => sends.push(m.length),
    });
    await runPushBatch(deps);
    assert.deepEqual(sends, [4]);
    const rows = calls.find((c) => c.name === 'record_push_tickets').args.p_rows;
    assert.deepEqual(rows, [
      { outbox_id: 'row-1', expo_token: 'A', ticket_id: 'tk-1' },
      { outbox_id: 'row-2', expo_token: 'A', ticket_id: 'tk-2' },
      { outbox_id: 'row-3', expo_token: 'C', ticket_id: 'tk-3' },
    ]);
    assert.deepEqual(finishes(calls), { sent: ['row-1', 'row-2', 'row-3'] });
  });

  test('a receipts failure still replies and forgets tokens found gone at send time', async () => {
    const { deps, calls } = setup({
      rows: [row(1)],
      tokens: { 'user-1': ['A', 'B'] },
      results: { B: { ok: false, transient: false, tokenGone: true } },
      receipts: [{ ticket_id: 't1', expo_token: 'X' }],
    });
    deps.receipts = {
      check: async () => {
        throw new Error('expo down');
      },
    };
    const logged = [];
    const original = console.error;
    console.error = (...a) => logged.push(a.join(' '));
    let reply;
    try {
      reply = await runPushBatch(deps);
    } finally {
      console.error = original;
    }
    assert.equal(reply.sent, 1);
    assert.deepEqual(calls.find((c) => c.name === 'forget_push_tokens').args.p_tokens, ['B']);
    assert.ok(logged.some((l) => l.includes('could not check 1 receipts')));
  });
});
