import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseScheduleCommand, run as runCommand, USAGE } from './schedules.mjs';

const script = resolve(dirname(fileURLToPath(import.meta.url)), 'schedules.mjs');
function cli(args, env = {}) {
  const r = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: '', ...env },
  });
  return { ...r, all: `${r.stdout}\n${r.stderr}` };
}

/** A fake `sql` tagged template that records queries and answers from `answer(text)`. */
function fakeSql(answer) {
  const calls = [];
  const sql = async (strings, ...values) => {
    const text = strings.join('?');
    calls.push({ text, values });
    return answer(text, values);
  };
  return Object.assign(sql, { calls });
}
async function capture(fn) {
  const lines = [];
  const original = console.log;
  console.log = (...a) => lines.push(a.join(' '));
  const table = console.table;
  console.table = (rows) => lines.push(JSON.stringify(rows));
  try {
    await fn();
  } finally {
    console.log = original;
    console.table = table;
  }
  return lines.join('\n');
}

test('parses on, off and status, with or without --remote', () => {
  assert.deepEqual(parseScheduleCommand(['on']), { command: 'on', args: [] });
  assert.deepEqual(parseScheduleCommand(['off']), { command: 'off', args: [] });
  assert.deepEqual(parseScheduleCommand(['status']), { command: 'status', args: [] });
  assert.deepEqual(parseScheduleCommand(['--remote', 'on']), {
    command: 'on',
    args: [],
    remote: true,
  });
});

test('anything else prints the usage', () => {
  for (const argv of [[], ['maybe'], ['on', 'extra'], ['status', '--now']]) {
    assert.deepEqual(parseScheduleCommand(argv), { error: USAGE });
  }
});

test('on and off refuse a database that is not this machine without --remote', () => {
  for (const command of ['on', 'off']) {
    const r = cli([command], {
      DATABASE_URL: 'postgres://u:pw-secret@db.example.com:5432/postgres',
    });
    assert.equal(r.status, 1);
    assert.match(r.all, /--remote/);
    assert.match(r.all, /db\.example\.com/);
    assert.doesNotMatch(r.all, /pw-secret/);
  }
});

test('--remote on needs SCHEDULES_PROJECT_URL and SCHEDULES_SERVICE_KEY', () => {
  const r = cli(['--remote', 'on'], {
    DATABASE_URL: 'postgres://u:pw@db.example.com:5432/postgres',
    SCHEDULES_PROJECT_URL: '',
    SCHEDULES_SERVICE_KEY: '',
  });
  assert.equal(r.status, 1);
  assert.match(r.all, /SCHEDULES_PROJECT_URL/);
});

test('on creates the secrets the first time and updates them the second', async () => {
  const existing = new Set();
  const sql = fakeSql((text, values) => {
    if (text.includes('from vault.secrets'))
      return [...existing].map((name) => ({ name, id: `id-${name}` }));
    if (text.includes('vault.create_secret')) existing.add(values[1]);
    return [];
  });
  const config = { url: 'http://kong:8000', key: 'KEY-123' };
  await capture(() => runCommand(sql, { command: 'on', args: [] }, config));
  assert.equal(sql.calls.filter((c) => c.text.includes('vault.create_secret')).length, 2);
  assert.equal(sql.calls.filter((c) => c.text.includes('vault.update_secret')).length, 0);
  sql.calls.length = 0;
  await capture(() => runCommand(sql, { command: 'on', args: [] }, config));
  assert.equal(sql.calls.filter((c) => c.text.includes('vault.create_secret')).length, 0);
  assert.equal(sql.calls.filter((c) => c.text.includes('vault.update_secret')).length, 2);
});

test('off deletes both secrets', async () => {
  const sql = fakeSql(() => []);
  await capture(() => runCommand(sql, { command: 'off', args: [] }, {}));
  const del = sql.calls.find((c) => c.text.includes('delete from vault.secrets'));
  assert.ok(del);
});

test('status never prints a secret value', async () => {
  const sql = fakeSql((text) => {
    if (text.includes('from vault.secrets'))
      return [{ name: 'schedules_project_url' }, { name: 'schedules_service_key' }];
    if (text.includes('cron.job_run_details'))
      return [
        {
          jobname: 'push-dispatch',
          status: 'succeeded',
          start_time: new Date('2026-12-08T10:00:00Z'),
          return_message: '1 row',
        },
      ];
    return [];
  });
  const out = await capture(() => runCommand(sql, { command: 'status', args: [] }, {}));
  assert.match(out, /schedules_project_url/);
  assert.match(out, /push-dispatch/);
  for (const c of sql.calls) assert.doesNotMatch(c.text, /decrypted_secret|\bsecret\b\s*,/);
});

test('status prints the last call results, never their content', async () => {
  const sql = fakeSql((text) => {
    if (text.includes('from vault.secrets'))
      return [{ name: 'schedules_project_url' }, { name: 'schedules_service_key' }];
    if (text.includes('net._http_response'))
      return [
        {
          created: new Date('2026-12-08T10:00:00Z'),
          status_code: 401,
          timed_out: false,
          error_msg: null,
        },
        {
          created: new Date('2026-12-08T09:59:00Z'),
          status_code: null,
          timed_out: true,
          error_msg: 'x'.repeat(300),
        },
      ];
    return [];
  });
  const out = await capture(() => runCommand(sql, { command: 'status', args: [] }, {}));
  assert.match(out, /401/);
  assert.match(out, /timed_out|true/);
  assert.doesNotMatch(out, /x{121}/);
  const q = sql.calls.find((c) => c.text.includes('net._http_response'));
  assert.ok(q);
  assert.doesNotMatch(q.text.replace(/error_msg/g, ''), /content|headers/);
});

test('on never prints the key, even when a query fails', async () => {
  const sql = fakeSql(() => []);
  const out = await capture(() =>
    runCommand(sql, { command: 'on', args: [] }, { url: 'http://kong:8000', key: 'KEY-123' }),
  );
  assert.doesNotMatch(out, /KEY-123/);
  const failing = fakeSql((text) => {
    if (text.includes('vault.create_secret')) throw new Error('permission denied');
    return [];
  });
  await assert.rejects(
    () =>
      runCommand(failing, { command: 'on', args: [] }, { url: 'http://kong:8000', key: 'KEY-123' }),
    (e) => !String(e.message).includes('KEY-123'),
  );
});

test('--remote on refuses a project URL that is not a bare https origin', () => {
  for (const url of ['http://abc.supabase.co', 'https://abc.supabase.co/rest/v1', 'nonsense']) {
    const r = cli(['--remote', 'on'], {
      DATABASE_URL: 'postgres://u:pw@db.example.com:5432/postgres',
      SCHEDULES_PROJECT_URL: url,
      SCHEDULES_SERVICE_KEY: 'KEY-SECRET-1',
    });
    assert.equal(r.status, 1, url);
    assert.match(r.all, /SCHEDULES_PROJECT_URL/);
    assert.doesNotMatch(r.all, /KEY-SECRET-1/);
  }
});
