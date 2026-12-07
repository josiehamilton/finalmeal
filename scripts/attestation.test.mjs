// Tests for supabase/functions/_shared/attestation.ts (no Deno APIs, so Node can run it).
// Run with: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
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
    const env = { ATTESTATION_VERIFIER: 'appattest', SUPABASE_URL: 'http://kong:8000' };
    assert.equal(verifierFromEnv(env).name, 'none');
    assert.equal(verifierFromEnv(env).name, 'none');
    assert.equal(warn.mock.callCount(), 1);
    warn.mock.restore();
  });
});

describe('verifiers', () => {
  test('the dev verifier always passes', async () => {
    const { devVerifier } = await load();
    assert.equal(await devVerifier.verify({ platform: 'ios', token: null }), 'passed');
  });
  test('the none verifier is always unsupported', async () => {
    const { noneVerifier } = await load();
    assert.equal(await noneVerifier.verify({ platform: 'ios', token: 'x' }), 'unsupported');
  });
});
