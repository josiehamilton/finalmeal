// Turns the database schedules (push-dispatch every minute, geocode-places every 5 minutes) on or
// off: `pnpm schedules -- on | off | status [--remote]`. The cron jobs always exist (migration
// 20261208110000_schedules.sql); they only call the Edge Functions while two Vault secrets are
// set, so a quiet stack stays quiet. `on` writes them, `off` deletes them, `status` lists them
// (names only, never a value) and the last 5 runs of each job.
//
// on and off change data: against a database that is not on this machine they need --remote.
// Locally the secrets point at the API gateway as the database container sees it, with the
// service key from packages/api/.env.test.local. Remotely both come from the environment:
// SCHEDULES_PROJECT_URL and SCHEDULES_SERVICE_KEY. Connects with DATABASE_URL, or the local
// stack's database URL. Prints the database host, never a password.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isLocalHost } from './moderation.mjs';

export const USAGE = `Usage: pnpm schedules -- on | off | status [--remote]`;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL_SECRET = 'schedules_project_url';
const KEY_SECRET = 'schedules_service_key';
const JOBS = ['push-dispatch', 'geocode-places', 'cleanup'];

/** { command, args } for a valid command line, otherwise { error }. */
export function parseScheduleCommand(argv) {
  const remote = argv.includes('--remote');
  const words = argv.filter((a) => a !== '--remote');
  if (words.length !== 1 || !['on', 'off', 'status'].includes(words[0])) return { error: USAGE };
  const parsed = { command: words[0], args: [] };
  return remote ? { ...parsed, remote: true } : parsed;
}

function localDatabaseUrl() {
  let stdout;
  try {
    stdout = execFileSync(resolve(root, 'node_modules/.bin/supabase'), ['status', '-o', 'json'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    throw new Error('could not read local Supabase status. Is it running? Try: pnpm db:start');
  }
  const start = stdout.indexOf('{');
  const end = stdout.lastIndexOf('}');
  const url = start === -1 ? undefined : JSON.parse(stdout.slice(start, end + 1)).DB_URL;
  if (!url) throw new Error('Supabase status has no DB_URL. Try: pnpm db:start');
  return url;
}

/** The local gateway as the database container sees it (Docker network name, not localhost). */
function localSecrets() {
  const config = readFileSync(resolve(root, 'supabase/config.toml'), 'utf8');
  const project = config.match(/^project_id\s*=\s*"([^"]+)"/m)?.[1] ?? 'finalmeal';
  const envFile = resolve(root, 'packages/api/.env.test.local');
  const key = existsSync(envFile)
    ? readFileSync(envFile, 'utf8')
        .match(/^SUPABASE_SERVICE_ROLE_KEY=(.+)$/m)?.[1]
        ?.trim()
    : undefined;
  if (!key)
    throw new Error(
      'packages/api/.env.test.local has no SUPABASE_SERVICE_ROLE_KEY. Run: pnpm env:local',
    );
  return { url: `http://supabase_kong_${project}:8000`, key };
}

function remoteSecrets(env) {
  const url = (env.SCHEDULES_PROJECT_URL ?? '').trim();
  const key = (env.SCHEDULES_SERVICE_KEY ?? '').trim();
  if (!url || !key)
    throw new Error(
      '--remote on needs SCHEDULES_PROJECT_URL and SCHEDULES_SERVICE_KEY in the environment',
    );
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    parsed = null;
  }
  if (
    !parsed ||
    parsed.protocol !== 'https:' ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash
  )
    throw new Error(
      'SCHEDULES_PROJECT_URL must be a bare https address like https://<project-ref>.supabase.co',
    );
  return { url: parsed.origin, key };
}

async function putSecret(sql, existing, name, value, description) {
  const found = existing.find((s) => s.name === name);
  if (found)
    await sql`select vault.update_secret(${found.id}::uuid, ${value}, ${name}, ${description})`;
  else await sql`select vault.create_secret(${value}, ${name}, ${description})`;
}

export async function run(sql, parsed, config = {}) {
  switch (parsed.command) {
    case 'on': {
      const existing =
        await sql`select id, name from vault.secrets where name in (${URL_SECRET}, ${KEY_SECRET})`;
      await putSecret(
        sql,
        existing,
        URL_SECRET,
        config.url,
        'Where the database calls Edge Functions',
      );
      await putSecret(
        sql,
        existing,
        KEY_SECRET,
        config.key,
        'Service key for scheduled Edge Function calls',
      );
      return console.log(
        'Schedules are on: push-dispatch runs every minute and geocode-places every 5 minutes.',
      );
    }
    case 'off':
      await sql`delete from vault.secrets where name in (${URL_SECRET}, ${KEY_SECRET})`;
      return console.log('Schedules are off. The jobs still run but call nothing.');
    case 'status': {
      const present =
        await sql`select name from vault.secrets where name in (${URL_SECRET}, ${KEY_SECRET})`;
      const names = new Set(present.map((s) => s.name));
      for (const name of [URL_SECRET, KEY_SECRET])
        console.log(`${name}: ${names.has(name) ? 'set' : 'not set'}`);
      console.log(`Schedules are ${names.size === 2 ? 'on' : 'off'}.`);
      const runs = await sql`
        select j.jobname, d.status, d.start_time, d.return_message
        from cron.job j
        join lateral (
          select * from cron.job_run_details x where x.jobid = j.jobid order by x.start_time desc limit 5
        ) d on true
        where j.jobname in (${JOBS[0]}, ${JOBS[1]}, ${JOBS[2]})
        order by j.jobname, d.start_time desc`;
      if (runs.length === 0) console.log('No job runs yet.');
      else
        console.table(
          runs.map((r) => ({
            job: r.jobname,
            when: r.start_time.toISOString().slice(0, 19).replace('T', ' '),
            status: r.status,
            message: String(r.return_message ?? '').slice(0, 60),
          })),
        );
      // A job only queues its request, so `succeeded` above says nothing about the Edge
      // Function's answer: these are the answers (status code and error only, never the body).
      const answers = await sql`
        select created, status_code, timed_out, error_msg
        from net._http_response order by created desc limit 5`;
      console.log('Last 5 Edge Function answers (every recent one should be 200):');
      if (answers.length === 0) return console.log('No answers yet.');
      console.table(
        answers.map((a) => ({
          when: a.created.toISOString().slice(0, 19).replace('T', ' '),
          code: a.status_code ?? '',
          timed_out: a.timed_out,
          error: String(a.error_msg ?? '').slice(0, 120),
        })),
      );
      return;
    }
  }
}

async function main() {
  const parsed = parseScheduleCommand(process.argv.slice(2).filter((a) => a !== '--'));
  if ('error' in parsed) {
    console.error(parsed.error);
    process.exit(1);
  }
  let url;
  try {
    url = (process.env.DATABASE_URL ?? '').trim() || localDatabaseUrl();
  } catch (e) {
    console.error(`schedules: ${e.message}`);
    process.exit(1);
  }
  let host;
  let local;
  try {
    host = new URL(url).host;
    local = isLocalHost(url);
  } catch {
    // Never echo the value: it can hold a password.
    console.error('schedules: DATABASE_URL is not a valid connection string');
    process.exit(1);
  }
  if (parsed.command !== 'status' && !parsed.remote && !local) {
    console.error(
      `schedules: ${parsed.command} changes data and ${host} is not this machine. Add --remote to run it there on purpose.`,
    );
    process.exit(1);
  }
  let config = {};
  try {
    if (parsed.command === 'on') config = local ? localSecrets() : remoteSecrets(process.env);
  } catch (e) {
    console.error(`schedules: ${e.message}`);
    process.exit(1);
  }
  let sql;
  try {
    const { default: postgres } = await import('postgres');
    sql = postgres(url, { max: 1, onnotice: () => {} });
    console.log(`Database: ${host}`);
    await run(sql, parsed, config);
  } catch (e) {
    console.error(`schedules: ${e.message}`);
    process.exitCode = 1;
  } finally {
    await sql?.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
