import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isLocalHost, parseModCommand, USAGE } from './moderation.mjs';

const script = resolve(dirname(fileURLToPath(import.meta.url)), 'moderation.mjs');
function run(args, env = {}) {
  const r = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: '', ...env },
  });
  return { ...r, all: `${r.stdout}\n${r.stderr}` };
}

test('flag and whois strip the @', () => {
  assert.deepEqual(parseModCommand(['flag', '@samokafor']), {
    command: 'flag',
    args: ['samokafor'],
  });
  assert.deepEqual(parseModCommand(['whois', '@samokafor']), {
    command: 'whois',
    args: ['samokafor'],
  });
});

test('flag keeps the note as one argument', () => {
  assert.deepEqual(parseModCommand(['flag', '@samokafor', 'fake', 'picks']), {
    command: 'flag',
    args: ['samokafor', 'fake picks'],
  });
});

test('resolve needs a valid status', () => {
  assert.ok('error' in parseModCommand(['resolve', 'x', 'maybe']));
  assert.deepEqual(parseModCommand(['resolve', 'x', 'actioned']), {
    command: 'resolve',
    args: ['x', 'actioned'],
  });
});

test('reports defaults to open and checks the status', () => {
  assert.deepEqual(parseModCommand(['reports']), { command: 'reports', args: ['open'] });
  assert.deepEqual(parseModCommand(['reports', 'dismissed']), {
    command: 'reports',
    args: ['dismissed'],
  });
  assert.ok('error' in parseModCommand(['reports', 'nope']));
});

test('list-off, unflag and trust-refresh', () => {
  assert.deepEqual(parseModCommand(['list-off', 'josies-sushi']), {
    command: 'list-off',
    args: ['josies-sushi'],
  });
  assert.deepEqual(parseModCommand(['unflag', '@a']), { command: 'unflag', args: ['a'] });
  assert.deepEqual(parseModCommand(['trust-refresh']), { command: 'trust-refresh', args: [] });
});

test('no command gives the usage text', () => {
  assert.deepEqual(parseModCommand([]), { error: USAGE });
  assert.ok('error' in parseModCommand(['bogus']));
  assert.ok('error' in parseModCommand(['flag']));
});

test('--remote is parsed from anywhere on the line', () => {
  assert.deepEqual(parseModCommand(['--remote', 'flag', '@a']), {
    command: 'flag',
    args: ['a'],
    remote: true,
  });
  assert.deepEqual(parseModCommand(['reports', '--remote']), {
    command: 'reports',
    args: ['open'],
    remote: true,
  });
});

test('isLocalHost', () => {
  assert.ok(isLocalHost('postgresql://postgres:postgres@127.0.0.1:54322/postgres'));
  assert.ok(isLocalHost('postgresql://u:p@localhost/db'));
  assert.ok(!isLocalHost('postgresql://u:p@db.example.com:5432/postgres'));
  assert.ok(!isLocalHost('postgresql://u:p@localhost.evil.com:5432/postgres'));
  assert.ok(isLocalHost('postgresql://u:p@[::1]:5432/postgres'));
});

test('a malformed DATABASE_URL is refused without echoing it', () => {
  for (const bad of ['not a url URLSECRET', 'postgres://u:URLSECRET@[bad/db']) {
    const r = run(['reports'], { DATABASE_URL: bad });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /DATABASE_URL is not a valid connection string/);
    assert.ok(!r.all.includes('URLSECRET'), r.all);
  }
});

test('a bad percent escape in the password never leaks it', () => {
  const r = run(['reports'], { DATABASE_URL: 'postgresql://u:URLSECRET%zz@h:5432/db' });
  assert.notEqual(r.status, 0);
  assert.ok(!r.all.includes('URLSECRET'), r.all);
});

test('write commands refuse a non-local database without --remote', () => {
  for (const argv of [
    ['flag', '@a'],
    ['unflag', '@a'],
    ['resolve', 'x', 'actioned'],
    ['list-off', 's'],
  ]) {
    const r = run(argv, {
      DATABASE_URL: 'postgresql://u:URLSECRET@db.example.invalid:5432/postgres',
    });
    assert.notEqual(r.status, 0, argv.join(' '));
    assert.match(r.stderr, /--remote/);
    assert.ok(!r.all.includes('URLSECRET'), r.all);
  }
});
