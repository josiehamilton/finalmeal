import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  enableProviders,
  parseArgs,
  missingVariables,
  run,
  REQUIRED_VARIABLES,
} from './config-push.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAMPLE = [
  '[auth.external.apple]',
  'enabled = false',
  'client_id = "env(A)"',
  '',
  '[auth.external.google]',
  'enabled = false # note',
  'secret = "env(B)"',
  '',
  '[auth.external.github]',
  'enabled = false',
  '',
].join('\n');

const fullEnv = () => Object.fromEntries(REQUIRED_VARIABLES.map((n) => [n, 'secret-value']));

test('enableProviders flips exactly the Apple and Google enabled lines', () => {
  const out = enableProviders(SAMPLE);
  const a = SAMPLE.split('\n');
  const b = out.split('\n');
  assert.equal(a.length, b.length);
  const changed = a.map((l, i) => (l === b[i] ? -1 : i)).filter((i) => i >= 0);
  assert.equal(changed.length, 2);
  assert.equal(b[1], 'enabled = true');
  assert.equal(b[5], 'enabled = true # note');
  assert.equal(b[9], 'enabled = false');
});

test('enableProviders works on the real config.toml', () => {
  const text = fs.readFileSync(path.join(root, 'supabase/config.toml'), 'utf8');
  const out = enableProviders(text);
  assert.equal(out.split('\n').length, text.split('\n').length);
  assert.notEqual(out, text);
});

test('enableProviders throws when a table or its enabled line is missing', () => {
  assert.throws(() => enableProviders('[auth.external.apple]\nenabled = false\n'), /google/);
  assert.throws(
    () =>
      enableProviders(
        '[auth.external.apple]\nclient_id = "x"\n[auth.external.google]\nenabled = false\n',
      ),
    /apple/,
  );
});

test('parseArgs requires --project-ref and ignores a bare --', () => {
  assert.deepEqual(parseArgs(['--', '--project-ref', 'abcdefghijklmnopqrst']), {
    ref: 'abcdefghijklmnopqrst',
  });
  assert.throws(() => parseArgs([]), /--project-ref/);
  assert.throws(() => parseArgs(['--project-ref']), /--project-ref/);
});

test('missingVariables names variables only, never values', () => {
  const env = fullEnv();
  delete env.SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET;
  assert.deepEqual(missingVariables(env), ['SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET']);
  assert.deepEqual(missingVariables({ ...env, SUPABASE_AUTH_EXTERNAL_APPLE_SECRET: '' }).length, 2);
});

test('run refuses without a ref or variables, and does not call the CLI', () => {
  const calls = [];
  const exec = (...a) => (calls.push(a), 0);
  const logs = [];
  const log = (m) => logs.push(m);
  assert.notEqual(run({ argv: [], env: fullEnv(), exec, log }), 0);
  const env = { ...fullEnv(), SUPABASE_AUTH_EXTERNAL_APPLE_SECRET: 'topsecret' };
  delete env.SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID;
  assert.notEqual(run({ argv: ['--project-ref', 'r'], env, exec, log }), 0);
  assert.equal(calls.length, 0);
  const text = logs.join('\n');
  assert.match(text, /SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID/);
  assert.doesNotMatch(text, /topsecret/);
});

test('run pushes from an enabled temporary copy and removes it', () => {
  let seen;
  const exec = (args, opts) => {
    const workdir = args[args.indexOf('--workdir') + 1];
    seen = { args, workdir, opts };
    const cfg = fs.readFileSync(path.join(workdir, 'supabase/config.toml'), 'utf8');
    assert.match(cfg, /\[auth\.external\.apple\]\nenabled = true/);
    assert.match(cfg, /\[auth\.external\.google\]\nenabled = true/);
    assert.ok(!fs.existsSync(path.join(workdir, 'supabase/.temp')));
    assert.ok(!fs.readdirSync(path.join(workdir, 'supabase')).some((n) => n.startsWith('.env')));
    return 0;
  };
  const code = run({
    argv: ['--project-ref', 'abcdefghijklmnopqrst'],
    env: fullEnv(),
    exec,
    log() {},
  });
  assert.equal(code, 0);
  assert.deepEqual(seen.args.slice(0, 4), ['exec', 'supabase', 'config', 'push']);
  assert.equal(seen.args[seen.args.indexOf('--project-ref') + 1], 'abcdefghijklmnopqrst');
  assert.ok(!seen.workdir.startsWith(root));
  assert.ok(!fs.existsSync(seen.workdir));
  // the real config.toml is untouched
  assert.match(
    fs.readFileSync(path.join(root, 'supabase/config.toml'), 'utf8'),
    /\[auth\.external\.apple\]\nenabled = false/,
  );
});

test('run removes the copy when the CLI call throws or fails', () => {
  let dir;
  const throwing = (args) => {
    dir = args[args.indexOf('--workdir') + 1];
    throw new Error('boom');
  };
  assert.throws(
    () => run({ argv: ['--project-ref', 'r'], env: fullEnv(), exec: throwing, log() {} }),
    /boom/,
  );
  assert.ok(!fs.existsSync(dir));
  const failing = (args) => {
    dir = args[args.indexOf('--workdir') + 1];
    return 3;
  };
  assert.equal(run({ argv: ['--project-ref', 'r'], env: fullEnv(), exec: failing, log() {} }), 3);
  assert.ok(!fs.existsSync(dir));
});
