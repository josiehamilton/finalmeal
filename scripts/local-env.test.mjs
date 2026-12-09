// Tests for scripts/local-env.mjs. Run with: node --test scripts/*.test.mjs
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { envFiles } from './local-env.mjs';

const files = (serviceKey) =>
  Object.fromEntries(
    envFiles({ url: 'http://127.0.0.1:54321', key: 'k', serviceKey }).map((f) => [
      f.file,
      f.content,
    ]),
  );

describe('envFiles', () => {
  test('the mobile and web files point share links at the local web app', () => {
    const out = files('s');
    assert.match(
      out['apps/mobile/.env.local'],
      /^EXPO_PUBLIC_LINK_ORIGIN=http:\/\/localhost:3000$/m,
    );
    assert.match(out['apps/web/.env.local'], /^NEXT_PUBLIC_LINK_ORIGIN=http:\/\/localhost:3000$/m);
  });

  test('keeps the Supabase lines and leaves the API test file without a link origin', () => {
    const out = files('s');
    assert.match(
      out['apps/mobile/.env.local'],
      /^EXPO_PUBLIC_SUPABASE_URL=http:\/\/127.0.0.1:54321$/m,
    );
    assert.match(out['apps/web/.env.local'], /^NEXT_PUBLIC_SUPABASE_KEY=k$/m);
    assert.doesNotMatch(out['packages/api/.env.test.local'], /LINK_ORIGIN/);
  });

  test('the service key goes only to the API test file', () => {
    const out = files('secret');
    assert.match(out['packages/api/.env.test.local'], /^SUPABASE_SERVICE_ROLE_KEY=secret$/m);
    assert.doesNotMatch(out['apps/mobile/.env.local'], /secret/);
    assert.doesNotMatch(out['apps/web/.env.local'], /secret/);
  });
});
