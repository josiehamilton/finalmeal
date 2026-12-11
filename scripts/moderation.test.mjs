import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  deletionDeps,
  isLocalHost,
  parseModCommand,
  run as runCommand,
  USAGE,
} from './moderation.mjs';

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
    ['delete-account', 'someone@example.com'],
    ['delete-account', 'someone@example.com', '--confirm'],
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

// ---- delete-account ----
const EMAIL = 'Someone@Example.com';
const ACCOUNT = {
  id: 'u1',
  username: 'sam',
  created_at: new Date('2026-03-04T10:00:00Z'),
  picks: 7,
};

// A fake fetch that records "METHOD path" per call and answers storage and auth requests.
function fakeFetch({ files = 3, failSecondSweep = false, authStatus = 200 } = {}) {
  const calls = [];
  let remaining = files;
  let userDeleted = false;
  const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
  const doFetch = async (url, init = {}) => {
    const path = new URL(url).pathname;
    calls.push(`${init.method ?? 'GET'} ${path}`);
    if (init.method === undefined && path.includes('/auth/v1/admin/users/')) {
      return reply({}, authStatus);
    }
    if (path.includes('/object/list/')) {
      if (failSecondSweep && userDeleted) return reply({}, 500);
      const { offset } = JSON.parse(init.body);
      if (path.endsWith('/avatars') && offset === 0 && remaining > 0) {
        return reply(
          Array.from({ length: remaining }, (_, i) => ({ id: `f${i}`, name: `${i}.jpg` })),
        );
      }
      return reply([]);
    }
    if (init.method === 'DELETE' && path.includes('/storage/v1/object/')) {
      const n = JSON.parse(init.body).prefixes.length;
      remaining = 0;
      return reply(Array.from({ length: n }, () => ({})));
    }
    if (init.method === 'DELETE' && path.includes('/auth/v1/admin/users/')) userDeleted = true;
    return reply({});
  };
  return { doFetch, calls };
}
const deps = (doFetch) => ({ fetch: doFetch, url: 'http://api.test', serviceKey: 'KEYSECRET' });

test('delete-account parses an email and --confirm', () => {
  assert.deepEqual(parseModCommand(['delete-account', 'a@example.com']), {
    command: 'delete-account',
    args: ['a@example.com'],
    confirm: false,
  });
  assert.deepEqual(parseModCommand(['delete-account', 'a@example.com', '--confirm', '--remote']), {
    command: 'delete-account',
    args: ['a@example.com'],
    confirm: true,
    remote: true,
  });
  assert.ok('error' in parseModCommand(['delete-account']));
  assert.ok('error' in parseModCommand(['delete-account', '--confirm']));
  assert.ok('error' in parseModCommand(['delete-account', 'a@example.com', 'b@example.com']));
  assert.match(USAGE, /delete-account <email> \[--confirm\]/);
});

test('delete-account dry run prints the account, never the email, and deletes nothing', async () => {
  const { sql, queries } = fakeSql([[ACCOUNT]]);
  const { doFetch, calls } = fakeFetch({ files: 3 });
  const lines = await captureLog(() =>
    runCommand(sql, { command: 'delete-account', args: [EMAIL], confirm: false }, deps(doFetch)),
  );
  assert.deepEqual(lines, [
    'Would delete @sam: created 2026-03-04, 7 picks, 3 storage files.',
    'Run again with --confirm to delete.',
  ]);
  assert.ok(!lines.join('\n').toLowerCase().includes('example.com'));
  assert.match(queries[0], /lower\(u\.email\) = lower\(/);
  assert.ok(
    calls.every((c) => c.startsWith('POST ') || c.startsWith('GET ')),
    calls.join(','),
  );
  assert.ok(!calls.some((c) => c.startsWith('DELETE ')));
});

test('delete-account --confirm sweeps storage, deletes the user, then sweeps again', async () => {
  const { sql } = fakeSql([[ACCOUNT], []]);
  const { doFetch, calls } = fakeFetch({ files: 2 });
  const lines = await captureLog(() =>
    runCommand(sql, { command: 'delete-account', args: [EMAIL], confirm: true }, deps(doFetch)),
  );
  assert.deepEqual(lines, ['Deleted @sam.']);
  const deleteAt = calls.findIndex((c) => c.startsWith('DELETE /auth/v1/admin/users/u1'));
  const storageDeletes = calls.flatMap((c, i) => (c.startsWith('DELETE /storage') ? [i] : []));
  assert.ok(deleteAt > 0);
  assert.equal(storageDeletes.length, 1);
  assert.ok(storageDeletes[0] < deleteAt);
  assert.ok(
    calls.slice(deleteAt + 1).some((c) => c.includes('/object/list/')),
    'second sweep after auth delete',
  );
});

test('delete-account still succeeds when the second sweep fails', async () => {
  const { sql } = fakeSql([[ACCOUNT], []]);
  const { doFetch } = fakeFetch({ files: 1, failSecondSweep: true });
  const errors = [];
  const origErr = console.error;
  console.error = (m) => errors.push(m);
  let lines;
  try {
    lines = await captureLog(() =>
      runCommand(sql, { command: 'delete-account', args: [EMAIL], confirm: true }, deps(doFetch)),
    );
  } finally {
    console.error = origErr;
  }
  assert.deepEqual(lines, ['Deleted @sam.']);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /failed \(list avatars failed: 500\); the account is already deleted\./);
  assert.ok(!errors[0].includes('KEYSECRET'));
});

test('delete-account with no matching account says so and exits 1', async () => {
  const { sql } = fakeSql([[]]);
  const { doFetch, calls } = fakeFetch();
  const before = process.exitCode;
  const lines = await captureLog(() =>
    runCommand(sql, { command: 'delete-account', args: [EMAIL], confirm: true }, deps(doFetch)),
  );
  assert.deepEqual(lines, ['No account with that email.']);
  assert.equal(process.exitCode, 1);
  process.exitCode = before;
  assert.equal(calls.length, 0);
});

test('deletionDeps: remote needs both variables and names the missing one', () => {
  const remote = 'postgresql://u:p@db.example.invalid:5432/postgres';
  assert.throws(() => deletionDeps(remote, {}), /SUPABASE_URL/);
  assert.throws(
    () => deletionDeps(remote, { SUPABASE_URL: 'https://x.example.invalid' }),
    /SUPABASE_SERVICE_ROLE_KEY/,
  );
  const d = deletionDeps(remote, {
    SUPABASE_URL: 'https://x.example.invalid/',
    SUPABASE_SERVICE_ROLE_KEY: 'k',
  });
  assert.equal(d.url, 'https://x.example.invalid');
  const local = deletionDeps('postgresql://u:p@127.0.0.1:54322/postgres', {}, () => ({
    API_URL: 'http://127.0.0.1:54321',
    SERVICE_ROLE_KEY: 'k',
  }));
  assert.equal(local.url, 'http://127.0.0.1:54321');
});

test('deletionDeps: a local DATABASE_URL ignores a remote SUPABASE_URL in the environment', () => {
  const d = deletionDeps(
    'postgresql://u:p@127.0.0.1:54322/postgres',
    { SUPABASE_URL: 'https://remote.example.invalid', SUPABASE_SERVICE_ROLE_KEY: 'remote-key' },
    () => ({ API_URL: 'http://127.0.0.1:54321', SERVICE_ROLE_KEY: 'local-key' }),
  );
  assert.equal(d.url, 'http://127.0.0.1:54321');
  assert.equal(d.serviceKey, 'local-key');
});

test('delete-account with several matching accounts refuses and deletes nothing', async () => {
  const { sql } = fakeSql([[ACCOUNT, { ...ACCOUNT, id: 'u2', username: 'sam2' }]]);
  const { doFetch, calls } = fakeFetch();
  const before = process.exitCode;
  const lines = await captureLog(() =>
    runCommand(sql, { command: 'delete-account', args: [EMAIL], confirm: true }, deps(doFetch)),
  );
  assert.equal(lines[0], 'More than one account matches that email.');
  assert.ok(!lines.join('\n').toLowerCase().includes('example.com'));
  assert.equal(process.exitCode, 1);
  process.exitCode = before;
  assert.equal(calls.length, 0);
});

for (const authStatus of [401, 403]) {
  test(`delete-account says the service key was refused on ${authStatus}`, async () => {
    const { sql } = fakeSql([[ACCOUNT], []]);
    const { doFetch, calls } = fakeFetch({ authStatus });
    const before = process.exitCode;
    const lines = await captureLog(() =>
      runCommand(sql, { command: 'delete-account', args: [EMAIL], confirm: true }, deps(doFetch)),
    );
    assert.match(lines[0], /SUPABASE_SERVICE_ROLE_KEY/);
    assert.match(lines[0], /refused/);
    assert.ok(!lines[0].includes('SUPABASE_URL'));
    assert.ok(!lines.join('\n').includes('KEYSECRET'));
    assert.equal(process.exitCode, 1);
    process.exitCode = before;
    assert.deepEqual(calls, ['GET /auth/v1/admin/users/u1']);
  });
}

for (const confirm of [false, true]) {
  test(`delete-account refuses when the API does not know the account (confirm=${confirm})`, async () => {
    const { sql } = fakeSql([[ACCOUNT], []]);
    const { doFetch, calls } = fakeFetch({ authStatus: 404 });
    const before = process.exitCode;
    const lines = await captureLog(() =>
      runCommand(sql, { command: 'delete-account', args: [EMAIL], confirm }, deps(doFetch)),
    );
    assert.match(lines[0], /does not have this account/);
    assert.ok(!lines.join('\n').includes('KEYSECRET'));
    assert.equal(process.exitCode, 1);
    process.exitCode = before;
    assert.deepEqual(calls, ['GET /auth/v1/admin/users/u1']);
  });
}

test('delete-account does not say Deleted when the row is still in the database', async () => {
  const { sql } = fakeSql([[ACCOUNT], [{ present: 1 }]]);
  const { doFetch } = fakeFetch({ files: 1 });
  const before = process.exitCode;
  const lines = await captureLog(() =>
    runCommand(sql, { command: 'delete-account', args: [EMAIL], confirm: true }, deps(doFetch)),
  );
  assert.ok(!lines.some((l) => l.startsWith('Deleted')));
  assert.match(lines[0], /still in the database/);
  assert.equal(process.exitCode, 1);
  process.exitCode = before;
});
