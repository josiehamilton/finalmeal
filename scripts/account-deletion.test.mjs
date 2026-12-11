// Tests for supabase/functions/_shared/account-deletion.ts (no Deno APIs, so Node can run it).
// Run with: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const href = pathToFileURL(join(root, 'supabase/functions/_shared/account-deletion.ts')).href;
const load = () => import(href);

const NOW = 1_800_000_000;
const payloadAt = (ageSeconds) => ({
  amr: [
    { method: 'otp', timestamp: NOW - ageSeconds },
    { method: 'password', timestamp: NOW - 1 },
  ],
});

describe('lastOtpAt', () => {
  test('picks the newest otp entry and ignores password', async () => {
    const { lastOtpAt } = await load();
    assert.equal(
      lastOtpAt({
        amr: [
          { method: 'otp', timestamp: 100 },
          { method: 'otp', timestamp: 300 },
          { method: 'password', timestamp: 900 },
        ],
      }),
      300,
    );
  });
  test('null with no otp entry, no amr or junk', async () => {
    const { lastOtpAt } = await load();
    assert.equal(lastOtpAt({ amr: [{ method: 'password', timestamp: 5 }] }), null);
    assert.equal(lastOtpAt({}), null);
    assert.equal(lastOtpAt(null), null);
    assert.equal(lastOtpAt('x'), null);
  });
});

describe('isFreshSignIn', () => {
  test('599 seconds is fresh, 601 is not', async () => {
    const { isFreshSignIn } = await load();
    assert.equal(isFreshSignIn(payloadAt(599), NOW), true);
    assert.equal(isFreshSignIn(payloadAt(601), NOW), false);
  });
  test('false with no amr', async () => {
    const { isFreshSignIn } = await load();
    assert.equal(isFreshSignIn({}, NOW), false);
  });
});

const respond = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

describe('removeUserFiles', () => {
  test('removes 150 files in two batches per bucket and counts them', async () => {
    const { removeUserFiles } = await load();
    const calls = [];
    const files = { avatars: 150, 'pick-photos': 0 };
    const fakeFetch = async (url, init) => {
      const path = new URL(url).pathname;
      const body = JSON.parse(init.body);
      calls.push({ method: init.method, path, body });
      const list = path.match(/^\/storage\/v1\/object\/list\/([^/]+)$/);
      if (list) {
        const n = Math.min(100, files[list[1]]);
        return respond(
          200,
          Array.from({ length: n }, (_, i) => ({ name: `f${i}`, id: `id${i}` })),
        );
      }
      const del = path.match(/^\/storage\/v1\/object\/([^/]+)$/);
      assert.equal(init.method, 'DELETE');
      files[del[1]] -= body.prefixes.length;
      return respond(
        200,
        body.prefixes.map((name) => ({ name })),
      );
    };
    const removed = await removeUserFiles(
      { fetch: fakeFetch, url: 'http://x', serviceKey: 'k' },
      'u1',
    );
    assert.equal(removed, 150);
    const deletes = calls.filter((c) => c.method === 'DELETE');
    assert.equal(deletes.length, 2);
    assert.equal(deletes[0].body.prefixes.length, 100);
    assert.equal(deletes[1].body.prefixes.length, 50);
    assert.equal(deletes[0].body.prefixes[0], 'u1/f0');
    const list = calls.find((c) => c.method === 'POST');
    assert.deepEqual(list.body, { prefix: 'u1/', limit: 100, offset: 0 });
  });
  test('rejects when a delete removes nothing, instead of looping', async () => {
    const { removeUserFiles } = await load();
    let calls = 0;
    const fakeFetch = async (url) => {
      if (++calls > 10) throw new Error('looped: more than 10 fetch calls');
      return new URL(url).pathname.includes('/list/')
        ? respond(200, [{ name: 'a.jpg', id: 'x' }])
        : respond(200, []);
    };
    await assert.rejects(
      removeUserFiles({ fetch: fakeFetch, url: 'http://x', serviceKey: 'k' }, 'u1'),
      /no progress/,
    );
  });
  test('skips folder entries (id null) and rejects a listing of only those', async () => {
    const { removeUserFiles } = await load();
    const deleted = [];
    const mixed = async (url, init) => {
      if (new URL(url).pathname.includes('/list/avatars')) {
        return respond(
          200,
          deleted.length
            ? []
            : [
                { name: 'sub', id: null },
                { name: 'a.jpg', id: 'x' },
              ],
        );
      }
      if (new URL(url).pathname.includes('/list/')) return respond(200, []);
      const { prefixes } = JSON.parse(init.body);
      deleted.push(...prefixes);
      return respond(
        200,
        prefixes.map((name) => ({ name })),
      );
    };
    assert.equal(
      await removeUserFiles({ fetch: mixed, url: 'http://x', serviceKey: 'k' }, 'u1'),
      1,
    );
    assert.deepEqual(deleted, ['u1/a.jpg']);
    let folderCalls = 0;
    const onlyFolders = async (url) => {
      if (++folderCalls > 10) throw new Error('looped: more than 10 fetch calls');
      return new URL(url).pathname.includes('/list/')
        ? respond(200, [{ name: 'sub', id: null }])
        : respond(200, []);
    };
    await assert.rejects(
      removeUserFiles({ fetch: onlyFolders, url: 'http://x', serviceKey: 'k' }, 'u1'),
      /no progress/,
    );
  });
  test('throws on a 500', async () => {
    const { removeUserFiles } = await load();
    const fakeFetch = async () => respond(500, { message: 'boom' });
    await assert.rejects(
      removeUserFiles({ fetch: fakeFetch, url: 'http://x', serviceKey: 'k' }, 'u1'),
    );
  });
});

describe('deleteAuthUser', () => {
  test('hard-deletes through the admin API', async () => {
    const { deleteAuthUser } = await load();
    let seen;
    await deleteAuthUser(
      {
        fetch: async (url, init) => {
          seen = { url, method: init.method, body: init.body };
          return respond(200, {});
        },
        url: 'http://x',
        serviceKey: 'k',
      },
      'u1',
    );
    assert.equal(seen.url, 'http://x/auth/v1/admin/users/u1');
    assert.equal(seen.method, 'DELETE');
  });
  test('a 404 counts as done', async () => {
    const { deleteAuthUser } = await load();
    await deleteAuthUser(
      { fetch: async () => respond(404, {}), url: 'http://x', serviceKey: 'k' },
      'u1',
    );
  });
  test('another failure throws', async () => {
    const { deleteAuthUser } = await load();
    await assert.rejects(
      deleteAuthUser(
        { fetch: async () => respond(500, {}), url: 'http://x', serviceKey: 'k' },
        'u1',
      ),
    );
  });
});

describe('handleDeleteAccount', () => {
  const token = (payload) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;
  const req = (payload = payloadAt(5)) =>
    new Request('http://fn/delete-account', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token(payload)}` },
    });
  const deps = (fetch) => ({ fetch, url: 'http://x', serviceKey: 'k', nowSeconds: NOW });

  test('a network error on the identity lookup answers JSON 500 delete_failed', async () => {
    const { handleDeleteAccount } = await load();
    const res = await handleDeleteAccount(
      req(),
      deps(async () => {
        throw new TypeError('fetch failed');
      }),
    );
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: 'delete_failed' });
  });

  test('405 for a non-POST, 401 for a missing Bearer, not_configured without url or key', async () => {
    const { handleDeleteAccount } = await load();
    const never = async () => {
      throw new Error('should not fetch');
    };
    const get = await handleDeleteAccount(
      new Request('http://fn/delete-account', { method: 'GET' }),
      deps(never),
    );
    assert.equal(get.status, 405);
    assert.deepEqual(await get.json(), { error: 'method_not_allowed' });
    const noBearer = await handleDeleteAccount(
      new Request('http://fn/delete-account', { method: 'POST' }),
      deps(never),
    );
    assert.equal(noBearer.status, 401);
    assert.deepEqual(await noBearer.json(), { error: 'unauthorized' });
    for (const missing of [{ url: undefined }, { serviceKey: undefined }]) {
      const res = await handleDeleteAccount(req(), { ...deps(never), ...missing });
      assert.equal(res.status, 500);
      assert.deepEqual(await res.json(), { error: 'not_configured' });
    }
    // Order: 405 comes before not_configured.
    const order = await handleDeleteAccount(
      new Request('http://fn/delete-account', { method: 'GET' }),
      { ...deps(never), url: undefined },
    );
    assert.equal(order.status, 405);
  });

  test('a rejected token is 401, a stale sign-in is 403, a fresh one deletes', async () => {
    const { handleDeleteAccount } = await load();
    const rejected = await handleDeleteAccount(
      req(),
      deps(async () => respond(401, {})),
    );
    assert.equal(rejected.status, 401);
    const who = (url) => new URL(url).pathname === '/auth/v1/user';
    const stale = await handleDeleteAccount(
      req(payloadAt(5000)),
      deps(async (url) => (who(url) ? respond(200, { id: 'u1' }) : respond(200, []))),
    );
    assert.equal(stale.status, 403);
    assert.deepEqual(await stale.json(), { error: 'reauth_required' });
    const ok = await handleDeleteAccount(
      req(),
      deps(async (url) => (who(url) ? respond(200, { id: 'u1' }) : respond(200, []))),
    );
    assert.equal(ok.status, 200);
    assert.deepEqual(await ok.json(), { deleted: true });
  });
});

describe('handleDeleteAccount with Apple revoke', () => {
  const CODE = 'c1234.secret-authorization-code.xyz';
  const token = (payload) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;
  const req = (body, rawBody) =>
    new Request('http://fn/delete-account', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token(payloadAt(5))}` },
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  let privateKeyPem;
  before(async () => {
    const pair = await globalThis.crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify'],
    );
    const der = Buffer.from(await globalThis.crypto.subtle.exportKey('pkcs8', pair.privateKey));
    privateKeyPem = `-----BEGIN PRIVATE KEY-----\n${der.toString('base64')}\n-----END PRIVATE KEY-----\n`;
  });
  const setup = (apple, appleStatus = { token: 200, revoke: 200 }) => {
    const calls = [];
    const fetch = async (url, init) => {
      const u = new URL(url);
      calls.push(`${init?.method ?? 'GET'} ${u.host}${u.pathname}`);
      if (u.host === 'appleid.apple.com') {
        return u.pathname === '/auth/token'
          ? respond(appleStatus.token, { refresh_token: 'rt-secret' })
          : respond(appleStatus.revoke, {});
      }
      if (u.pathname === '/auth/v1/user') return respond(200, { id: 'u1' });
      return respond(200, []);
    };
    return {
      calls,
      deps: { fetch, url: 'http://x', serviceKey: 'k', nowSeconds: NOW, apple },
    };
  };
  const apple = () => ({
    teamId: 'TEAM123456',
    keyId: 'KEY1234567',
    privateKeyPem,
    clientId: 'app.finalmeal',
  });
  const captureLogs = async (run) => {
    const lines = [];
    const saved = { log: console.log, error: console.error, warn: console.warn };
    for (const k of Object.keys(saved)) console[k] = (...a) => lines.push(a.map(String).join(' '));
    try {
      return { result: await run(), lines };
    } finally {
      Object.assign(console, saved);
    }
  };

  test('revokes after the fresh-sign-in check and before the storage sweep', async () => {
    const { handleDeleteAccount } = await load();
    const { calls, deps } = setup(apple());
    const { result, lines } = await captureLogs(() =>
      handleDeleteAccount(req({ appleAuthorizationCode: CODE }), deps),
    );
    assert.equal(result.status, 200);
    const iToken = calls.indexOf('POST appleid.apple.com/auth/token');
    const iRevoke = calls.indexOf('POST appleid.apple.com/auth/revoke');
    const iSweep = calls.findIndex((c) => c.includes('/storage/v1/object/list/'));
    assert.ok(iToken > 0 && iRevoke > iToken && iSweep > iRevoke, calls.join('\n'));
    assert.ok(calls.includes('DELETE x/auth/v1/admin/users/u1'));
    assert.ok(lines.every((l) => !l.includes(CODE) && !l.includes('rt-secret')));
  });

  test('a stale sign-in revokes nothing', async () => {
    const { handleDeleteAccount } = await load();
    const { calls, deps } = setup(apple());
    const stale = new Request('http://fn/delete-account', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token(payloadAt(5000))}` },
      body: JSON.stringify({ appleAuthorizationCode: CODE }),
    });
    const res = await handleDeleteAccount(stale, deps);
    assert.equal(res.status, 403);
    assert.ok(!calls.some((c) => c.includes('appleid.apple.com')));
  });

  test('a failed revoke logs the stage and status, and the deletion continues', async () => {
    const { handleDeleteAccount } = await load();
    for (const [status, expected] of [
      [{ token: 400, revoke: 200 }, 'apple revoke failed: exchange 400'],
      [{ token: 200, revoke: 503 }, 'apple revoke failed: revoke 503'],
    ]) {
      const { calls, deps } = setup(apple(), status);
      const { result, lines } = await captureLogs(() =>
        handleDeleteAccount(req({ appleAuthorizationCode: CODE }), deps),
      );
      assert.equal(result.status, 200);
      assert.deepEqual(await result.json(), { deleted: true });
      assert.ok(calls.includes('DELETE x/auth/v1/admin/users/u1'));
      assert.ok(lines.includes(expected), lines.join('|'));
      assert.ok(lines.every((l) => !l.includes(CODE)));
    }
  });

  test('a network error from Apple also continues the deletion', async () => {
    const { handleDeleteAccount } = await load();
    const { calls, deps } = setup(apple());
    const inner = deps.fetch;
    deps.fetch = async (url, init) => {
      if (new URL(url).host === 'appleid.apple.com') throw new TypeError('fetch failed');
      return inner(url, init);
    };
    const { result, lines } = await captureLogs(() =>
      handleDeleteAccount(req({ appleAuthorizationCode: CODE }), deps),
    );
    assert.equal(result.status, 200);
    assert.ok(calls.includes('DELETE x/auth/v1/admin/users/u1'));
    assert.ok(lines.includes('apple revoke failed: error'), lines.join('|'));
    assert.ok(lines.every((l) => !l.includes(CODE)));
  });

  test('a bad private key logs the failure, never the key, and the deletion continues', async () => {
    const { handleDeleteAccount } = await load();
    const { calls, deps } = setup({ ...apple(), privateKeyPem: 'garbage' });
    const { result, lines } = await captureLogs(() =>
      handleDeleteAccount(req({ appleAuthorizationCode: CODE }), deps),
    );
    assert.equal(result.status, 200);
    assert.ok(calls.includes('DELETE x/auth/v1/admin/users/u1'));
    assert.ok(!calls.some((c) => c.includes('appleid.apple.com')));
    assert.ok(lines.includes('apple revoke failed: error'), lines.join('|'));
    assert.ok(lines.every((l) => !l.includes('garbage') && !l.includes(CODE)));
  });

  test('an Apple request that hangs times out, is logged, and the deletion continues', async () => {
    const { handleDeleteAccount } = await load();
    const { calls, deps } = setup(apple());
    const inner = deps.fetch;
    deps.appleTimeoutMs = 50;
    // Node does not keep the process alive for AbortSignal.timeout, so hold it open for the test.
    const keepAlive = setTimeout(() => {}, 5000);
    deps.fetch = (url, init) =>
      new URL(url).host === 'appleid.apple.com'
        ? new Promise((_, reject) =>
            init.signal.addEventListener('abort', () => reject(init.signal.reason)),
          )
        : inner(url, init);
    const { result, lines } = await captureLogs(() =>
      handleDeleteAccount(req({ appleAuthorizationCode: CODE }), deps),
    );
    assert.equal(result.status, 200);
    assert.ok(calls.includes('DELETE x/auth/v1/admin/users/u1'));
    clearTimeout(keepAlive);
    assert.ok(lines.includes('apple revoke failed: error'), lines.join('|'));
  });

  test('a code without Apple configured logs a skip and deletes', async () => {
    const { handleDeleteAccount } = await load();
    const { calls, deps } = setup(undefined);
    const { result, lines } = await captureLogs(() =>
      handleDeleteAccount(req({ appleAuthorizationCode: CODE }), deps),
    );
    assert.equal(result.status, 200);
    assert.ok(lines.includes('apple revoke skipped: not configured'));
    assert.ok(!calls.some((c) => c.includes('appleid.apple.com')));
    assert.ok(lines.every((l) => !l.includes(CODE)));
  });

  test('no code, a bad body, an empty body or a non-string code all mean no code', async () => {
    const { handleDeleteAccount } = await load();
    const bodies = [
      req(undefined),
      req(undefined, 'not json'),
      req(undefined, ''),
      req({}),
      req({ appleAuthorizationCode: 42 }),
      req({ appleAuthorizationCode: '' }),
      req(undefined, 'null'),
    ];
    for (const request of bodies) {
      const { calls, deps } = setup(apple());
      const { result, lines } = await captureLogs(() => handleDeleteAccount(request, deps));
      assert.equal(result.status, 200);
      assert.ok(!calls.some((c) => c.includes('appleid.apple.com')));
      assert.deepEqual(lines, []);
    }
  });
});

describe('countUserFiles', () => {
  test('stops when a listing ignores the offset instead of looping', async () => {
    const { countUserFiles } = await load();
    let calls = 0;
    const fetchFake = async () => {
      if (++calls > 10) throw new Error('looped: more than 10 fetch calls');
      return { ok: true, status: 200, json: async () => [{ id: 'f', name: 'a.jpg' }] };
    };
    const n = await countUserFiles(
      { fetch: fetchFake, url: 'http://x.test', serviceKey: 'k' },
      'u1',
    );
    assert.equal(n, 2);
  });
  test('counts files in both buckets across pages, skips folders, and removes nothing', async () => {
    const { countUserFiles } = await load();
    const calls = [];
    const page = (n, folder = false) =>
      Array.from({ length: n }, (_, i) => ({ id: folder ? null : `f${i}`, name: `${i}` }));
    const fetchFake = async (url, init) => {
      calls.push(`${init.method} ${new URL(url).pathname}`);
      const { offset } = JSON.parse(init.body);
      const body = url.endsWith('/avatars')
        ? offset === 0
          ? page(100)
          : offset === 100
            ? [...page(5), ...page(2, true)]
            : []
        : [];
      return { ok: true, status: 200, json: async () => body };
    };
    const n = await countUserFiles(
      { fetch: fetchFake, url: 'http://x.test', serviceKey: 'k' },
      'u1',
    );
    assert.equal(n, 105);
    assert.ok(calls.every((c) => c.startsWith('POST /storage/v1/object/list/')));
  });
});
