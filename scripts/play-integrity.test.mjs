// Tests for supabase/functions/_shared/play-integrity.ts, with a fake fetch for Google.
// Run with: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { playIntegrityVerifier } = await import(
  pathToFileURL(join(root, 'supabase/functions/_shared/play-integrity.ts')).href
);

const PACKAGE = 'app.finalmeal.test';
const CHALLENGE = 'server-challenge';
const NOW = new Date('2026-12-08T12:00:00Z');
const b64u = (buf) => Buffer.from(buf).toString('base64url');

let privatePem;
let publicKey;
before(async () => {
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
  privatePem = `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
  publicKey = keys.publicKey;
});

const goodPayload = (over = {}) => ({
  tokenPayloadExternal: {
    requestDetails: {
      requestPackageName: PACKAGE,
      requestHash: CHALLENGE,
      timestampMillis: String(NOW.getTime() - 30_000),
      ...over.requestDetails,
    },
    appIntegrity: { appRecognitionVerdict: 'PLAY_RECOGNIZED', ...over.appIntegrity },
    deviceIntegrity: {
      deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'],
      ...over.deviceIntegrity,
    },
  },
});

// A fake Google: records every call.
function fakeGoogle({ payload = goodPayload(), decodeStatus = 200, tokenStatus = 200 } = {}) {
  const calls = [];
  const state = { decodeStatus };
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url) === 'https://oauth2.googleapis.com/token') {
      if (tokenStatus !== 200) return new Response('no', { status: tokenStatus });
      return Response.json({ access_token: 'access-1', expires_in: 3600 });
    }
    if (String(url).startsWith('https://playintegrity.googleapis.com/')) {
      if (state.decodeStatus !== 200) return new Response('{}', { status: state.decodeStatus });
      return Response.json(payload);
    }
    throw new Error(`unexpected ${url}`);
  };
  return { calls, fetchImpl, state };
}

const make = (google, now = () => NOW) =>
  playIntegrityVerifier({
    packageName: PACKAGE,
    serviceAccount: {
      client_email: 'svc@example.iam.gserviceaccount.com',
      private_key: privatePem,
    },
    fetch: google.fetchImpl,
    now,
  });
const run = (v, challenge = CHALLENGE) =>
  v.verify({ platform: 'android', token: 'integrity-token', challenge, keyId: null });

describe('playIntegrityVerifier', () => {
  test('a good payload passes, with no key id', async () => {
    const google = fakeGoogle();
    assert.deepEqual(await run(make(google)), { result: 'passed', keyId: null });
  });

  test('the access-token JWT is signed RS256 with the right claims', async () => {
    const google = fakeGoogle();
    await run(make(google));
    const tokenCall = google.calls.find((c) => c.url === 'https://oauth2.googleapis.com/token');
    const form = new URLSearchParams(String(tokenCall.init.body));
    assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
    const [h, p, s] = form.get('assertion').split('.');
    assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'RS256', typ: 'JWT' });
    const claims = JSON.parse(Buffer.from(p, 'base64url'));
    assert.equal(claims.iss, 'svc@example.iam.gserviceaccount.com');
    assert.equal(claims.scope, 'https://www.googleapis.com/auth/playintegrity');
    assert.equal(claims.aud, 'https://oauth2.googleapis.com/token');
    assert.equal(claims.exp - claims.iat, 3600);
    const ok = await webcrypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      publicKey,
      Buffer.from(s, 'base64url'),
      Buffer.from(`${h}.${p}`),
    );
    assert.equal(ok, true);
  });

  test('decodeIntegrityToken is called with the package, the token and the access token', async () => {
    const google = fakeGoogle();
    await run(make(google));
    const call = google.calls.find((c) => c.url.includes('playintegrity'));
    assert.equal(
      call.url,
      `https://playintegrity.googleapis.com/v1/${PACKAGE}:decodeIntegrityToken`,
    );
    assert.deepEqual(JSON.parse(call.init.body), { integrity_token: 'integrity-token' });
    assert.equal(call.init.headers.Authorization, 'Bearer access-1');
  });

  test('each failing case is failed', async () => {
    const cases = {
      'wrong package': goodPayload({ requestDetails: { requestPackageName: 'app.other' } }),
      'wrong hash': goodPayload({ requestDetails: { requestHash: 'another' } }),
      'stale timestamp': goodPayload({
        requestDetails: { timestampMillis: String(NOW.getTime() - 11 * 60_000) },
      }),
      'future timestamp': goodPayload({
        requestDetails: { timestampMillis: String(NOW.getTime() + 11 * 60_000) },
      }),
      'unrecognised app': goodPayload({
        appIntegrity: { appRecognitionVerdict: 'UNRECOGNIZED_VERSION' },
      }),
      'no device integrity': goodPayload({
        deviceIntegrity: { deviceRecognitionVerdict: ['MEETS_BASIC_INTEGRITY'] },
      }),
      'no verdict at all': goodPayload({
        deviceIntegrity: { deviceRecognitionVerdict: undefined },
      }),
      'empty payload': {},
    };
    for (const [name, payload] of Object.entries(cases)) {
      const out = await run(make(fakeGoogle({ payload })));
      assert.equal(out.result, 'failed', name);
    }
  });

  test('a null token or challenge is failed without calling Google', async () => {
    const google = fakeGoogle();
    const v = make(google);
    assert.equal(
      (await v.verify({ platform: 'android', token: null, challenge: CHALLENGE, keyId: null }))
        .result,
      'failed',
    );
    assert.equal(
      (await v.verify({ platform: 'android', token: 'x', challenge: null, keyId: null })).result,
      'failed',
    );
    assert.equal(google.calls.length, 0);
  });

  test('a 400 from Google (a bad token) is failed', async () => {
    assert.equal((await run(make(fakeGoogle({ decodeStatus: 400 })))).result, 'failed');
  });

  test('a 401, 403 or 404 from Google (our setup is wrong) throws instead of failing the person', async () => {
    for (const decodeStatus of [401, 403, 404]) {
      await assert.rejects(
        run(make(fakeGoogle({ decodeStatus }))),
        new RegExp(`Play Integrity answered ${decodeStatus}`),
      );
    }
  });

  test('a 401 or 403 drops the cached access token', async () => {
    for (const bad of [401, 403]) {
      const google = fakeGoogle();
      const v = make(google);
      await run(v);
      google.state.decodeStatus = bad;
      await assert.rejects(run(v), new RegExp(`Play Integrity answered ${bad}`));
      google.state.decodeStatus = 200;
      assert.equal((await run(v)).result, 'passed');
      const tokenCalls = google.calls.filter(
        (c) => c.url === 'https://oauth2.googleapis.com/token',
      );
      assert.equal(tokenCalls.length, 2, `after ${bad}`);
    }
  });

  test('a Google 503, 429 or network error throws', async () => {
    await assert.rejects(
      run(make(fakeGoogle({ decodeStatus: 503 }))),
      /Play Integrity answered 503/,
    );
    await assert.rejects(
      run(make(fakeGoogle({ decodeStatus: 429 }))),
      /Play Integrity answered 429/,
    );
    await assert.rejects(
      run(make(fakeGoogle({ tokenStatus: 503 }))),
      /Google token endpoint answered 503/,
    );
    const broken = make({
      fetchImpl: async () => {
        throw new TypeError('fetch failed');
      },
    });
    await assert.rejects(run(broken), /fetch failed/);
  });

  test('a second call within the hour reuses the access token', async () => {
    const google = fakeGoogle();
    let now = NOW.getTime();
    const v = make(google, () => new Date(now));
    await run(v);
    now += 30 * 60_000;
    await run(v);
    const tokenCalls = () =>
      google.calls.filter((c) => c.url === 'https://oauth2.googleapis.com/token').length;
    assert.equal(tokenCalls(), 1);
    now += 40 * 60_000; // past 5 minutes before expiry
    await run(v);
    assert.equal(tokenCalls(), 2);
  });
});
