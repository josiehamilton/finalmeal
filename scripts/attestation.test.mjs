// Tests for supabase/functions/_shared/attestation.ts (no Deno APIs, so Node can run it).
// Run with: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { describe, mock, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const href = pathToFileURL(join(root, 'supabase/functions/_shared/attestation.ts')).href;
let copy = 0;
const load = () => import(`${href}?copy=${copy++}`);

describe('verifierFromEnv', () => {
  test('unset on a local stack is the dev verifier', async () => {
    const { verifierFromEnv } = await load();
    assert.equal(verifierFromEnv({ SUPABASE_URL: 'http://kong:8000' }).name, 'dev');
  });
  test('unset on a hosted stack is none', async () => {
    const { verifierFromEnv } = await load();
    assert.equal(verifierFromEnv({ SUPABASE_URL: 'https://abc.supabase.co' }).name, 'none');
  });
  test('dev asked for on a hosted stack gives none', async () => {
    const { verifierFromEnv } = await load();
    const v = verifierFromEnv({
      ATTESTATION_VERIFIER: 'dev',
      SUPABASE_URL: 'https://abc.supabase.co',
    });
    assert.equal(v.name, 'none');
  });
  test('none is none, even locally', async () => {
    const { verifierFromEnv } = await load();
    const v = verifierFromEnv({ ATTESTATION_VERIFIER: 'none', SUPABASE_URL: 'http://kong:8000' });
    assert.equal(v.name, 'none');
  });
});

describe('unknown values', () => {
  test('an unknown verifier is none, with one warning', async () => {
    const { verifierFromEnv } = await load();
    const warn = mock.method(console, 'warn', () => {});
    const env = { ATTESTATION_VERIFIER: 'banana', SUPABASE_URL: 'http://kong:8000' };
    assert.equal(verifierFromEnv(env).name, 'none');
    assert.equal(verifierFromEnv(env).name, 'none');
    assert.equal(warn.mock.callCount(), 1);
    warn.mock.restore();
  });
});

describe('verifiers', () => {
  test('the dev verifier always passes', async () => {
    const { devVerifier } = await load();
    const input = { platform: 'ios', token: null, challenge: null, keyId: null };
    assert.deepEqual(await devVerifier.verify(input), { result: 'passed', keyId: null });
  });
  test('the none verifier is always unsupported', async () => {
    const { noneVerifier } = await load();
    const input = { platform: 'ios', token: 'x', challenge: null, keyId: null };
    assert.deepEqual(await noneVerifier.verify(input), { result: 'unsupported', keyId: null });
  });
});

const hosted = 'https://abc.supabase.co';
const ios = { platform: 'ios', token: 'tok', challenge: 'c', keyId: 'k' };
const android = { platform: 'android', token: 'tok', challenge: 'c', keyId: null };
const iosSecrets = { APPLE_TEAM_ID: 'TEAM123456', IOS_BUNDLE_ID: 'app.finalmeal' };
const androidSecrets = {
  ANDROID_PACKAGE: 'app.finalmeal',
  GOOGLE_SERVICE_ACCOUNT_JSON: '{"client_email":"a@b","private_key":"k"}',
};

describe('the real verifier', () => {
  test('is chosen by name, on any stack', async () => {
    const { verifierFromEnv } = await load();
    assert.equal(
      verifierFromEnv({ ATTESTATION_VERIFIER: 'real', SUPABASE_URL: hosted }).name,
      'real',
    );
    assert.equal(
      verifierFromEnv({ ATTESTATION_VERIFIER: 'real', SUPABASE_URL: 'http://kong:8000' }).name,
      'real',
    );
  });
  test('a platform missing its secrets is unsupported, with one warning naming only the names', async () => {
    const { verifierFromEnv } = await load();
    const warn = mock.method(console, 'warn', () => {});
    const v = verifierFromEnv({
      ATTESTATION_VERIFIER: 'real',
      SUPABASE_URL: hosted,
      APPLE_TEAM_ID: 'SECRETTEAMVALUE',
    });
    assert.deepEqual(await v.verify(ios), { result: 'unsupported', keyId: null });
    assert.deepEqual(await v.verify(ios), { result: 'unsupported', keyId: null });
    assert.deepEqual(await v.verify(android), { result: 'unsupported', keyId: null });
    const messages = warn.mock.calls.map((c) => c.arguments.join(' '));
    warn.mock.restore();
    assert.equal(messages.filter((m) => m.includes('IOS_BUNDLE_ID')).length, 1);
    assert.equal(messages.filter((m) => m.includes('ANDROID_PACKAGE')).length, 1);
    assert.ok(messages.every((m) => !m.includes('SECRETTEAMVALUE')));
  });
  test('a null token is unsupported even with secrets', async () => {
    const { verifierFromEnv } = await load();
    const v = verifierFromEnv({
      ATTESTATION_VERIFIER: 'real',
      SUPABASE_URL: hosted,
      ...iosSecrets,
      ...androidSecrets,
    });
    assert.deepEqual(await v.verify({ ...ios, token: null }), {
      result: 'unsupported',
      keyId: null,
    });
    assert.deepEqual(await v.verify({ ...android, token: null }), {
      result: 'unsupported',
      keyId: null,
    });
  });
  test('with secrets set, iOS goes to App Attest (garbage fails) and Android to Google', async () => {
    const { verifierFromEnv } = await load();
    const calls = [];
    const fetchImpl = async (url) => {
      calls.push(String(url));
      return new Response('no', { status: 503 });
    };
    const keys = await webcrypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify'],
    );
    const pkcs8 = Buffer.from(await webcrypto.subtle.exportKey('pkcs8', keys.privateKey)).toString(
      'base64',
    );
    const account = JSON.stringify({
      client_email: 'a@b',
      private_key: `-----BEGIN PRIVATE KEY-----\n${pkcs8}\n-----END PRIVATE KEY-----\n`,
    });
    const v = verifierFromEnv(
      {
        ATTESTATION_VERIFIER: 'real',
        SUPABASE_URL: hosted,
        ...iosSecrets,
        ANDROID_PACKAGE: 'app.finalmeal',
        GOOGLE_SERVICE_ACCOUNT_JSON: account,
      },
      fetchImpl,
    );
    assert.equal((await v.verify({ ...ios, token: 'garbage' })).result, 'failed');
    assert.equal(calls.length, 0);
    await assert.rejects(v.verify(android));
    assert.ok(calls[0].startsWith('https://oauth2.googleapis.com/'));
  });
  test('an unreadable service-account JSON is treated as missing, with a warning', async () => {
    const { verifierFromEnv } = await load();
    const warn = mock.method(console, 'warn', () => {});
    const v = verifierFromEnv({
      ATTESTATION_VERIFIER: 'real',
      SUPABASE_URL: hosted,
      ANDROID_PACKAGE: 'p',
      GOOGLE_SERVICE_ACCOUNT_JSON: 'not json',
    });
    assert.equal((await v.verify(android)).result, 'unsupported');
    warn.mock.restore();
    assert.equal(warn.mock.callCount(), 1);
  });
});

describe('development attestations (APP_ATTEST_ENV)', () => {
  test('are allowed only when development is asked for on a local stack', async () => {
    const { allowAppAttestDevelopment } = await load();
    assert.equal(
      allowAppAttestDevelopment({
        APP_ATTEST_ENV: 'development',
        SUPABASE_URL: 'http://kong:8000',
      }),
      true,
    );
    assert.equal(
      allowAppAttestDevelopment({ APP_ATTEST_ENV: 'production', SUPABASE_URL: 'http://kong:8000' }),
      false,
    );
    assert.equal(allowAppAttestDevelopment({ SUPABASE_URL: 'http://kong:8000' }), false);
  });
  test('on a hosted stack, development warns once and counts as production', async () => {
    const { allowAppAttestDevelopment } = await load();
    const warn = mock.method(console, 'warn', () => {});
    const env = { APP_ATTEST_ENV: 'development', SUPABASE_URL: hosted };
    assert.equal(allowAppAttestDevelopment(env), false);
    assert.equal(allowAppAttestDevelopment(env), false);
    assert.equal(warn.mock.callCount(), 1);
    warn.mock.restore();
  });
});

// ---------------------------------------------------------------- the handler
const handlerHref = pathToFileURL(
  join(root, 'supabase/functions/_shared/attest-device-handler.ts'),
).href;

function harness({
  verifier,
  consumeAnswer = true,
  recordStatus = 200,
  recordBody = '"passed"',
  whoStatus = 200,
} = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const u = String(url);
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ url: u, body });
    if (u.endsWith('/auth/v1/user')) {
      return whoStatus === 200
        ? Response.json({ id: 'user-1' })
        : new Response('{}', { status: whoStatus });
    }
    if (u.endsWith('/rpc/consume_attestation_challenge')) return Response.json(consumeAnswer);
    if (u.endsWith('/rpc/record_attestation'))
      return new Response(recordBody, { status: recordStatus });
    throw new Error(`unexpected ${u}`);
  };
  const deps = { fetch: fetchImpl, url: 'http://kong:8000', serviceKey: 'service', verifier };
  const call = async (body, init = {}) => {
    const { handleAttestDevice } = await import(`${handlerHref}?copy=${copy++}`);
    return handleAttestDevice(
      new Request('http://x/attest-device', {
        method: 'POST',
        headers: { Authorization: 'Bearer user-token' },
        body: JSON.stringify(body),
        ...init,
      }),
      deps,
    );
  };
  return { calls, call, deps };
}
const realVerifier = (result = 'passed', keyId = 'KEY') => ({
  name: 'real',
  verify: async () => ({ result, keyId }),
});
const recordCall = (h) => h.calls.find((c) => c.url.endsWith('/rpc/record_attestation'));

describe('the attest-device handler', () => {
  test('a valid, unused challenge: record_attestation gets passed and the key id', async () => {
    const h = harness({ verifier: realVerifier() });
    const res = await h.call({ platform: 'ios', token: 'tok', challenge: 'chal', keyId: 'KEY' });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { result: 'passed' });
    const consume = h.calls.find((c) => c.url.endsWith('/rpc/consume_attestation_challenge'));
    assert.deepEqual(consume.body, { p_user_id: 'user-1', p_challenge: 'chal' });
    assert.deepEqual(recordCall(h).body, {
      p_user_id: 'user-1',
      p_platform: 'ios',
      p_result: 'passed',
      p_key_id: 'KEY',
    });
  });
  test('a consumed or foreign challenge records failed and never asks the verifier', async () => {
    let asked = false;
    const verifier = {
      name: 'real',
      verify: async () => {
        asked = true;
        return { result: 'passed', keyId: 'KEY' };
      },
    };
    const h = harness({ verifier, consumeAnswer: false, recordBody: '"failed"' });
    const res = await h.call({ platform: 'ios', token: 'tok', challenge: 'used', keyId: 'KEY' });
    assert.deepEqual(await res.json(), { result: 'failed' });
    assert.equal(asked, false);
    assert.equal(recordCall(h).body.p_result, 'failed');
    assert.equal(recordCall(h).body.p_key_id, null);
  });
  test('a real token without a challenge records failed', async () => {
    const h = harness({ verifier: realVerifier(), recordBody: '"failed"' });
    await h.call({ platform: 'android', token: 'tok' });
    assert.equal(recordCall(h).body.p_result, 'failed');
    assert.equal(
      h.calls.some((c) => c.url.endsWith('/rpc/consume_attestation_challenge')),
      false,
    );
  });
  test('a null token skips the challenge and goes to the verifier (unsupported)', async () => {
    const h = harness({ verifier: realVerifier('unsupported', null), recordBody: '"unsupported"' });
    const res = await h.call({ platform: 'ios', token: null });
    assert.deepEqual(await res.json(), { result: 'unsupported' });
    assert.equal(
      h.calls.some((c) => c.url.endsWith('/rpc/consume_attestation_challenge')),
      false,
    );
    assert.equal(recordCall(h).body.p_key_id, null);
  });
  test('the dev verifier needs no challenge', async () => {
    const h = harness({
      verifier: { name: 'dev', verify: async () => ({ result: 'passed', keyId: null }) },
    });
    const res = await h.call({ platform: 'ios', token: null });
    assert.equal(res.status, 200);
    assert.equal(
      h.calls.some((c) => c.url.endsWith('/rpc/consume_attestation_challenge')),
      false,
    );
  });
  test('a verifier that throws (Google is down) answers 500 and records nothing', async () => {
    const verifier = {
      name: 'real',
      verify: async () => {
        throw new Error('Play Integrity answered 503');
      },
    };
    const h = harness({ verifier });
    const error = mock.method(console, 'error', () => {});
    const res = await h.call({ platform: 'android', token: 'tok', challenge: 'chal' });
    error.mock.restore();
    assert.equal(res.status, 500);
    assert.equal(recordCall(h), undefined);
  });
  test('the earlier contract: 405, not_configured, 401, 400 and 429', async () => {
    const h = harness({ verifier: realVerifier() });
    const { handleAttestDevice } = await import(`${handlerHref}?copy=${copy++}`);
    assert.equal(
      (await handleAttestDevice(new Request('http://x', { method: 'GET' }), h.deps)).status,
      405,
    );
    const post = (headers, body) =>
      new Request('http://x', { method: 'POST', headers, body: JSON.stringify(body) });
    const notConfigured = await handleAttestDevice(post({}, {}), { ...h.deps, url: undefined });
    assert.equal(notConfigured.status, 500);
    assert.deepEqual(await notConfigured.json(), { error: 'not_configured' });
    assert.equal((await handleAttestDevice(post({}, {}), h.deps)).status, 401);
    assert.equal(
      (await harness({ verifier: realVerifier(), whoStatus: 401 }).call({ platform: 'ios' }))
        .status,
      401,
    );
    assert.equal((await h.call({ platform: 'windows' })).status, 400);
    const limited = harness({
      verifier: realVerifier(),
      recordStatus: 400,
      recordBody: '{"message":"attest_limit"}',
    });
    const res = await limited.call({ platform: 'ios', token: 'tok', challenge: 'c' });
    assert.equal(res.status, 429);
    assert.deepEqual(await res.json(), { error: 'attest_limit' });
  });
});
