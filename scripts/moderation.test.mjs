import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isLocalHost, parseModCommand, run as runCommand, USAGE } from './moderation.mjs';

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

// A fake `sql` tagged template: records the query text and answers from a queue.
function fakeSql(answers) {
  const queries = [];
  const sql = async (strings) => {
    queries.push(strings.join('?'));
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return { sql, queries };
}
async function captureLog(fn) {
  const lines = [];
  const orig = console.log;
  console.log = (m) => lines.push(m);
  try {
    await fn();
  } finally {
    console.log = orig;
  }
  return lines;
}

test('unflag calls mod_unflag and reports the new level', async () => {
  const { sql, queries } = fakeSql([[{ level: 'trusted' }]]);
  const lines = await captureLog(() =>
    runCommand(sql, { command: 'unflag', args: ['sam', 'cleared'] }),
  );
  assert.deepEqual(lines, ['@sam is unflagged (now trusted).']);
  assert.equal(queries.length, 1);
  assert.match(queries[0], /mod_unflag/);
});

test('unflag on an account that is not flagged says so and changes nothing', async () => {
  const { sql, queries } = fakeSql([new Error('not_flagged'), [{ trust_level: 'trusted' }]]);
  const lines = await captureLog(() => runCommand(sql, { command: 'unflag', args: ['alli'] }));
  assert.deepEqual(lines, ["@alli isn't flagged (trusted). Nothing changed."]);
  assert.match(queries[1], /mod_whois/);
});

test('unflag passes any other error on', async () => {
  const { sql } = fakeSql([new Error('profile_not_found')]);
  await assert.rejects(
    runCommand(sql, { command: 'unflag', args: ['nobody'] }),
    /profile_not_found/,
  );
});
