import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchLatestCode, parseCode } from './mailpit-code.mjs';

/** A fake fetch that answers one Mailpit search and records the URL it was asked for. */
function fakeFetch(body, { ok = true, status = 200 } = {}) {
  const calls = [];
  const fn = async (url) => {
    calls.push(String(url));
    return { ok, status, json: async () => body };
  };
  return Object.assign(fn, { calls });
}

const message = (snippet) => ({ messages: [{ ID: 'a', Snippet: snippet }] });

test('parseCode finds the six-digit code in a snippet', () => {
  assert.equal(
    parseCode('Final Meal Here’s your Final Meal code 032654 It works for 10 minutes.'),
    '032654',
  );
  assert.equal(parseCode('no digits here'), null);
  assert.equal(parseCode('order 1234567 is not a code'), null);
});

test('fetchLatestCode asks Mailpit for the newest mail to the address and returns the code', async () => {
  const f = fakeFetch(message('Your code 481926 works for 10 minutes'));
  const code = await fetchLatestCode('Josie.Test+ios@example.com', {
    fetch: f,
    base: 'http://127.0.0.1:54324',
  });
  assert.equal(code, '481926');
  const url = new URL(f.calls[0]);
  assert.equal(url.origin, 'http://127.0.0.1:54324');
  assert.equal(url.pathname, '/api/v1/search');
  assert.equal(url.searchParams.get('query'), 'to:josie.test+ios@example.com');
  assert.equal(url.searchParams.get('limit'), '1');
});

test('fetchLatestCode retries until the mail arrives', async () => {
  let n = 0;
  const f = async () => {
    n += 1;
    return {
      ok: true,
      status: 200,
      json: async () => (n < 3 ? { messages: [] } : message('code 111222')),
    };
  };
  const code = await fetchLatestCode('a@example.com', { fetch: f, attempts: 5, delayMs: 0 });
  assert.equal(code, '111222');
  assert.equal(n, 3);
});

test('fetchLatestCode gives up with a plain message when no mail arrives', async () => {
  const f = fakeFetch({ messages: [] });
  await assert.rejects(
    fetchLatestCode('a@example.com', { fetch: f, attempts: 2, delayMs: 0 }),
    /No sign-in code arrived for a@example.com/,
  );
  assert.equal(f.calls.length, 2);
});

test('fetchLatestCode explains a Mailpit that is not running or answers an error', async () => {
  const down = async () => {
    throw new Error('connect ECONNREFUSED');
  };
  await assert.rejects(
    fetchLatestCode('a@example.com', { fetch: down, attempts: 1, delayMs: 0 }),
    /Can’t reach the local inbox/,
  );
  await assert.rejects(
    fetchLatestCode('a@example.com', {
      fetch: fakeFetch({}, { ok: false, status: 500 }),
      attempts: 1,
      delayMs: 0,
    }),
    /answered 500/,
  );
});

test('fetchLatestCode refuses a missing address', async () => {
  await assert.rejects(fetchLatestCode('', { fetch: fakeFetch({}) }), /email address/);
});
