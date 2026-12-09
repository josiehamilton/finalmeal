// Tests for supabase/functions/_shared/push-sender.ts (no Deno APIs, so Node can run it; Node
// 22.18+ strips the types itself). Run with: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { describe, mock, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = pathToFileURL(join(root, 'supabase/functions/_shared/push-sender.ts')).href;

// A fresh copy of the module per test, because the unknown-sender warning is shown once per module.
let copy = 0;
const load = () => import(`${file}?copy=${copy++}`);

const message = { to: 'ExponentPushToken[abc123]', title: 'Final Meal', body: 'Hello.', data: {} };
const many = (n) => Array.from({ length: n }, (_, i) => ({ ...message, to: `T${i}` }));
const okTicket = (id) => ({ status: 'ok', id });
const reply = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('senderFromEnv', () => {
  test('log is the default for unset, empty and "log"', async () => {
    const { senderFromEnv } = await load();
    const warn = mock.method(console, 'warn', () => {});
    try {
      for (const value of [undefined, '', '  ', 'log', 'LOG']) {
        assert.equal(senderFromEnv({ PUSH_SENDER: value }).name, 'log');
      }
      assert.equal(warn.mock.callCount(), 0);
    } finally {
      warn.mock.restore();
    }
  });

  test('noop is chosen by "noop"', async () => {
    const { senderFromEnv } = await load();
    assert.equal(senderFromEnv({ PUSH_SENDER: 'noop' }).name, 'noop');
  });

  test('expo is chosen by "expo"', async () => {
    const { senderFromEnv } = await load();
    assert.equal(senderFromEnv({ PUSH_SENDER: 'expo' }).name, 'expo');
    assert.equal(senderFromEnv({ PUSH_SENDER: ' EXPO ' }).name, 'expo');
  });

  test('unknown values fall back to log with one warning', async () => {
    const { senderFromEnv } = await load();
    const warn = mock.method(console, 'warn', () => {});
    try {
      assert.equal(senderFromEnv({ PUSH_SENDER: 'carrier-pigeon' }).name, 'log');
      assert.equal(senderFromEnv({ PUSH_SENDER: 'carrier-pigeon' }).name, 'log');
      assert.equal(warn.mock.callCount(), 1);
    } finally {
      warn.mock.restore();
    }
  });
});

describe('the log and noop senders', () => {
  test('log writes one line per message, never the whole token, and reports each sent', async () => {
    const { logSender } = await load();
    const log = mock.method(console, 'log', () => {});
    try {
      const result = await logSender.send([
        message,
        { ...message, to: 'ExponentPushToken[def456]' },
      ]);
      assert.deepEqual(result, [
        { ok: true, ticketId: null },
        { ok: true, ticketId: null },
      ]);
      assert.equal(log.mock.callCount(), 2);
      assert.equal(log.mock.calls[0].arguments[0], '[push:log] …bc123] Final Meal: Hello.');
      for (const call of log.mock.calls) {
        assert.ok(!String(call.arguments[0]).includes('ExponentPushToken'));
      }
    } finally {
      log.mock.restore();
    }
  });

  test('noop writes nothing and reports each sent', async () => {
    const { noopSender } = await load();
    const log = mock.method(console, 'log', () => {});
    try {
      assert.deepEqual(await noopSender.send([message]), [{ ok: true, ticketId: null }]);
      assert.equal(log.mock.callCount(), 0);
    } finally {
      log.mock.restore();
    }
  });
});

describe('the expo sender', () => {
  test('230 messages go out as chunks of 100, 100 and 30', async () => {
    const { expoSender } = await load();
    const sizes = [];
    const fetchImpl = async (url, init) => {
      assert.equal(url, 'https://exp.host/--/api/v2/push/send');
      const body = JSON.parse(init.body);
      sizes.push(body.length);
      return reply({ data: body.map((_, i) => okTicket(`t${sizes.length}-${i}`)) });
    };
    const results = await expoSender({ fetch: fetchImpl }).send(many(230));
    assert.deepEqual(sizes, [100, 100, 30]);
    assert.equal(results.length, 230);
    assert.deepEqual(results[100], { ok: true, ticketId: 't2-0' });
  });

  test('each message has the pinned shape and the headers are right', async () => {
    const { expoSender } = await load();
    const seen = [];
    const fetchImpl = async (url, init) => {
      seen.push(init);
      return reply({ data: [okTicket('x')] });
    };
    const data = { type: 'followed' };
    await expoSender({ fetch: fetchImpl }).send([{ ...message, data }]);
    await expoSender({ fetch: fetchImpl, accessToken: 'secret-token' }).send([message]);
    assert.deepEqual(JSON.parse(seen[0].body), [
      {
        to: message.to,
        title: 'Final Meal',
        body: 'Hello.',
        data,
        sound: 'default',
        channelId: 'default',
      },
    ]);
    assert.equal(seen[0].method, 'POST');
    assert.equal(seen[0].headers.Accept, 'application/json');
    assert.equal(seen[0].headers['Content-Type'], 'application/json');
    assert.equal(seen[0].headers.Authorization, undefined);
    assert.equal(seen[1].headers.Authorization, 'Bearer secret-token');
  });

  test('results map back by index: ok, gone, other error, and a 503 chunk', async () => {
    const { expoSender } = await load();
    const fetchImpl = async () =>
      reply({
        data: [
          okTicket('abc'),
          { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
          { status: 'error', message: 'big', details: { error: 'MessageTooBig' } },
        ],
      });
    assert.deepEqual(await expoSender({ fetch: fetchImpl }).send(many(3)), [
      { ok: true, ticketId: 'abc' },
      { ok: false, transient: false, tokenGone: true },
      { ok: false, transient: false, tokenGone: false },
    ]);

    let call = 0;
    const flaky = async (url, init) => {
      call++;
      const body = JSON.parse(init.body);
      if (call === 2) return reply({ errors: [] }, 503);
      return reply({ data: body.map(() => okTicket('ok')) });
    };
    const results = await expoSender({ fetch: flaky }).send(many(150));
    assert.equal(results.length, 150);
    assert.equal(results[0].ok, true);
    for (const r of results.slice(100)) {
      assert.deepEqual(r, { ok: false, transient: true, tokenGone: false });
    }
  });

  test('429 and a thrown network error make the chunk transient', async () => {
    const { expoSender } = await load();
    const limited = await expoSender({ fetch: async () => reply({}, 429) }).send(many(2));
    assert.deepEqual(limited, Array(2).fill({ ok: false, transient: true, tokenGone: false }));
    const down = await expoSender({
      fetch: async () => {
        throw new Error('network down');
      },
    }).send(many(2));
    assert.deepEqual(down, Array(2).fill({ ok: false, transient: true, tokenGone: false }));
  });

  test('a 4xx on a chunk is retried one message at a time, so one bad token does not sink the rest', async () => {
    const { expoSender } = await load();
    const error = mock.method(console, 'error', () => {});
    try {
      const sent = [];
      const fetchImpl = async (_url, init) => {
        const batch = JSON.parse(init.body);
        sent.push(batch.map((m) => m.to));
        // Expo refuses a request whose batch holds the bad token, and accepts a request without it.
        if (batch.some((m) => m.to === 'T1')) return reply({ errors: [{ code: 'BAD' }] }, 400);
        return reply({ data: batch.map((_, i) => okTicket(`id-${sent.length}-${i}`)) });
      };
      const results = await expoSender({ fetch: fetchImpl }).send(many(3));
      assert.deepEqual(
        results.map((r) => r.ok),
        [true, false, true],
      );
      assert.deepEqual(results[1], { ok: false, transient: false, tokenGone: false });
      // The whole chunk once, then each message alone.
      assert.deepEqual(sent, [['T0', 'T1', 'T2'], ['T0'], ['T1'], ['T2']]);
    } finally {
      error.mock.restore();
    }
  });

  for (const status of [401, 403]) {
    test(`a ${status} (a bad access token) makes one request and marks the whole chunk permanent`, async () => {
      const { expoSender } = await load();
      const error = mock.method(console, 'error', () => {});
      try {
        let calls = 0;
        const results = await expoSender({
          fetch: async () => {
            calls += 1;
            return reply({ errors: [{ code: 'UNAUTHORIZED' }] }, status);
          },
        }).send(many(3));
        assert.equal(calls, 1);
        assert.deepEqual(
          results,
          many(3).map(() => ({ ok: false, transient: false, tokenGone: false })),
        );
        assert.equal(
          String(error.mock.calls[0].arguments[0]),
          `[push:expo] send refused: ${status} (check EXPO_ACCESS_TOKEN)`,
        );
      } finally {
        error.mock.restore();
      }
    });
  }

  test('a single message refused with a 4xx is permanent and is not retried', async () => {
    const { expoSender } = await load();
    const error = mock.method(console, 'error', () => {});
    try {
      let calls = 0;
      const results = await expoSender({
        fetch: async () => {
          calls += 1;
          return reply({}, 400);
        },
      }).send(many(1));
      assert.equal(calls, 1);
      assert.deepEqual(results, [{ ok: false, transient: false, tokenGone: false }]);
    } finally {
      error.mock.restore();
    }
  });

  test('a 2xx with an unusable body is permanent, never transient, and logs no token', async () => {
    const { expoSender } = await load();
    const log = mock.method(console, 'log', () => {});
    const error = mock.method(console, 'error', () => {});
    try {
      const permanent = { ok: false, transient: false, tokenGone: false };
      const bodies = [
        async () => reply({ data: [] }),
        async () => reply({}),
        async () => new Response('<html>oops</html>', { status: 200 }),
      ];
      for (const fetchImpl of bodies) {
        const results = await expoSender({ fetch: fetchImpl }).send(many(2));
        assert.deepEqual(results, Array(2).fill(permanent));
      }
      assert.ok(
        error.mock.calls.some((c) => c.arguments[0] === '[push:expo] unexpected send reply'),
      );
      for (const call of [...log.mock.calls, ...error.mock.calls]) {
        assert.ok(!JSON.stringify(call.arguments).includes('T0'));
      }
    } finally {
      log.mock.restore();
      error.mock.restore();
    }
  });

  test('both Expo calls carry a 10 second timeout signal; a timeout is transient', async () => {
    const { expoSender, expoReceipts } = await load();
    const signals = [];
    const ok = async (url, init) => {
      signals.push(init.signal);
      return reply({ data: [okTicket('a')] });
    };
    await expoSender({ fetch: ok }).send(many(1));
    await expoReceipts({
      fetch: async (u, i) => (signals.push(i.signal), reply({ data: {} })),
    }).check(['a']);
    assert.equal(signals.length, 2);
    for (const signal of signals) assert.ok(signal instanceof AbortSignal);

    const timeout = async () => {
      throw new DOMException('timed out', 'TimeoutError');
    };
    assert.deepEqual(
      await expoSender({ fetch: timeout }).send(many(2)),
      Array(2).fill({ ok: false, transient: true, tokenGone: false }),
    );
    assert.deepEqual(await expoReceipts({ fetch: timeout }).check(['a']), {});
  });
});

describe('expoReceipts', () => {
  test('1500 ids are split 1000 and 500; DeviceNotRegistered is gone; missing ids are left out', async () => {
    const { expoReceipts } = await load();
    const sizes = [];
    const fetchImpl = async (url, init) => {
      assert.equal(url, 'https://exp.host/--/api/v2/push/getReceipts');
      const { ids } = JSON.parse(init.body);
      sizes.push(ids.length);
      const data = {};
      if (sizes.length === 1) {
        data[ids[0]] = { status: 'ok' };
        data[ids[1]] = { status: 'error', details: { error: 'DeviceNotRegistered' } };
        data[ids[2]] = { status: 'error', details: { error: 'MessageRateExceeded' } };
        // ids[3] is not ready yet
      }
      return reply({ data });
    };
    const ids = Array.from({ length: 1500 }, (_, i) => `id${i}`);
    const out = await expoReceipts({ fetch: fetchImpl, accessToken: 'tok' }).check(ids);
    assert.deepEqual(sizes, [1000, 500]);
    assert.deepEqual(out, { id0: 'ok', id1: 'gone', id2: 'error' });
  });

  test('a failing chunk is skipped (those tickets simply have no answer)', async () => {
    const { expoReceipts } = await load();
    const out = await expoReceipts({ fetch: async () => reply({}, 500) }).check(['a', 'b']);
    assert.deepEqual(out, {});
  });
});
