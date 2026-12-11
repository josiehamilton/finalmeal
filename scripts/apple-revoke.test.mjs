// Tests for supabase/functions/_shared/apple-revoke.ts (no Deno APIs, so Node can run it).
// The P-256 key is generated here at run time; no key is committed.
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const href = pathToFileURL(join(root, 'supabase/functions/_shared/apple-revoke.ts')).href;
const load = () => import(href);

const NOW = 1_800_000_000;
const respond = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

let publicKey;
let privateKeyPem;
before(async () => {
  const pair = await globalThis.crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );
  publicKey = pair.publicKey;
  const der = Buffer.from(await globalThis.crypto.subtle.exportKey('pkcs8', pair.privateKey));
  privateKeyPem = `-----BEGIN PRIVATE KEY-----\n${der.toString('base64').replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----\n`;
});

const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

describe('appleClientSecret', () => {
  test('is an ES256 JWT with the right header and claims, signed by the key', async () => {
    const { appleClientSecret } = await load();
    const jwt = await appleClientSecret({
      teamId: 'TEAM123456',
      keyId: 'KEY1234567',
      privateKeyPem,
      clientId: 'app.finalmeal',
      nowSeconds: NOW,
    });
    const [h, c, s] = jwt.split('.');
    assert.deepEqual(decode(h), { alg: 'ES256', kid: 'KEY1234567' });
    assert.deepEqual(decode(c), {
      iss: 'TEAM123456',
      iat: NOW,
      exp: NOW + 300,
      aud: 'https://appleid.apple.com',
      sub: 'app.finalmeal',
    });
    const signature = Buffer.from(s, 'base64url');
    assert.equal(signature.length, 64);
    const ok = await globalThis.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      signature,
      new TextEncoder().encode(`${h}.${c}`),
    );
    assert.equal(ok, true);
  });

  test('accepts a key with literal backslash-n sequences', async () => {
    const { appleClientSecret } = await load();
    const jwt = await appleClientSecret({
      teamId: 'T',
      keyId: 'K',
      privateKeyPem: privateKeyPem.trim().replace(/\n/g, '\\n'),
      clientId: 'c',
      nowSeconds: NOW,
    });
    assert.equal(jwt.split('.').length, 3);
  });
});

describe('revokeAppleAuthorization', () => {
  const input = { authorizationCode: 'the-code', clientId: 'app.finalmeal', clientSecret: 'sec' };
  const recorder = (tokenResponse, revokeResponse = respond(200, {})) => {
    const calls = [];
    const fetch = async (url, init) => {
      const form = Object.fromEntries(new URLSearchParams(init.body));
      calls.push({ url, method: init.method, form, type: init.headers?.['Content-Type'] });
      return url.endsWith('/auth/token') ? tokenResponse : revokeResponse;
    };
    return { calls, fetch };
  };

  test('exchanges the code, then revokes the refresh token', async () => {
    const { revokeAppleAuthorization } = await load();
    const { calls, fetch } = recorder(
      respond(200, { refresh_token: 'rt', access_token: 'at', token_type: 'Bearer' }),
    );
    assert.equal(await revokeAppleAuthorization({ fetch }, input), 'revoked');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, 'https://appleid.apple.com/auth/token');
    assert.equal(calls[0].method, 'POST');
    assert.equal(calls[0].type, 'application/x-www-form-urlencoded');
    assert.deepEqual(calls[0].form, {
      client_id: 'app.finalmeal',
      client_secret: 'sec',
      code: 'the-code',
      grant_type: 'authorization_code',
    });
    assert.equal(calls[1].url, 'https://appleid.apple.com/auth/revoke');
    assert.deepEqual(calls[1].form, {
      client_id: 'app.finalmeal',
      client_secret: 'sec',
      token: 'rt',
      token_type_hint: 'refresh_token',
    });
  });

  test('falls back to the access token', async () => {
    const { revokeAppleAuthorization } = await load();
    const { calls, fetch } = recorder(respond(200, { access_token: 'at' }));
    assert.equal(await revokeAppleAuthorization({ fetch }, input), 'revoked');
    assert.equal(calls[1].form.token, 'at');
    assert.equal(calls[1].form.token_type_hint, 'access_token');
  });

  test('reports each failure stage without throwing', async () => {
    const { revokeAppleAuthorization } = await load();
    const exchange = recorder(respond(400, { error: 'invalid_grant' }));
    assert.deepEqual(await revokeAppleAuthorization({ fetch: exchange.fetch }, input), {
      failed: 'exchange:400',
    });
    assert.equal(exchange.calls.length, 1);
    const none = recorder(respond(200, {}));
    assert.deepEqual(await revokeAppleAuthorization({ fetch: none.fetch }, input), {
      failed: 'exchange:no_token',
    });
    const revoke = recorder(respond(200, { refresh_token: 'rt' }), respond(503, {}));
    assert.deepEqual(await revokeAppleAuthorization({ fetch: revoke.fetch }, input), {
      failed: 'revoke:503',
    });
    const unreadable = recorder({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('bad');
      },
    });
    assert.deepEqual(await revokeAppleAuthorization({ fetch: unreadable.fetch }, input), {
      failed: 'exchange:no_token',
    });
  });
});
