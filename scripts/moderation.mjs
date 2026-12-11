// The moderation tool: `pnpm mod -- <command>`. There is no admin dashboard in the MVP; this
// calls the service-only mod_* SQL functions (migration 20261207120000_reports.sql).
//
//   reports [open|actioned|dismissed]    list reports, newest first
//   resolve <report-id> actioned|dismissed
//   flag @user [note]                    set the person's trust level to flagged
//   unflag @user [note]                  lift a flag: back to new (re-checked at once); refuses anyone not flagged
//   list-off <slug>                      turn a shared list off
//   trust-refresh                        run the hourly trust sweep now
//   whois @user                          trust level and the last 5 trust events
//   delete-account <email> [--confirm]   delete the account behind an email deletion request
//                                        (dry run unless --confirm)
//
// flag, unflag, resolve, list-off and delete-account change data: against a database that is not on this machine
// they need --remote (for example: DATABASE_URL=... pnpm mod -- --remote flag @user).
//
// Connects with DATABASE_URL, or the local stack's database URL from `supabase status -o json`.
// Prints the database host it talks to, never a password.
//
// delete-account also needs the API URL and service key: locally from the same status output,
// remotely from SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. It does not revoke Apple sign-in
// (there is no authorization code to use).
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const USAGE = `Usage: pnpm mod -- <command>
  reports [open|actioned|dismissed]
  resolve <report-id> actioned|dismissed
  flag @user [note]
  unflag @user [note]
  list-off <slug>
  trust-refresh
  whois @user
  delete-account <email> [--confirm]`;

const STATUSES = ['open', 'actioned', 'dismissed'];
const bare = (name) => name.replace(/^@/, '');

/** { command, args } for a valid command line, otherwise { error }. */
export function parseModCommand(argv) {
  const remote = argv.includes('--remote');
  const parsed = parseCommandWords(argv.filter((a) => a !== '--remote'));
  return remote && !('error' in parsed) ? { ...parsed, remote: true } : parsed;
}

const WRITE_COMMANDS = ['flag', 'unflag', 'resolve', 'list-off', 'delete-account'];

/** True for a connection string that points at this machine. */
export function isLocalHost(url) {
  return ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);
}

function parseCommandWords(argv) {
  const [command, ...rest] = argv;
  if (!command) return { error: USAGE };
  switch (command) {
    case 'reports': {
      const status = rest[0] ?? 'open';
      if (!STATUSES.includes(status) || rest.length > 1) return { error: USAGE };
      return { command, args: [status] };
    }
    case 'resolve':
      if (rest.length !== 2 || !['actioned', 'dismissed'].includes(rest[1]))
        return { error: USAGE };
      return { command, args: [rest[0], rest[1]] };
    case 'flag':
    case 'unflag': {
      if (rest.length < 1 || bare(rest[0]) === '') return { error: USAGE };
      const note = rest.slice(1).join(' ');
      return { command, args: note ? [bare(rest[0]), note] : [bare(rest[0])] };
    }
    case 'list-off':
      if (rest.length !== 1) return { error: USAGE };
      return { command, args: [rest[0]] };
    case 'trust-refresh':
      if (rest.length) return { error: USAGE };
      return { command, args: [] };
    case 'whois':
      if (rest.length !== 1 || bare(rest[0]) === '') return { error: USAGE };
      return { command, args: [bare(rest[0])] };
    case 'delete-account': {
      const confirm = rest.includes('--confirm');
      const words = rest.filter((a) => a !== '--confirm');
      if (words.length !== 1 || words[0].trim() === '') return { error: USAGE };
      return { command, args: [words[0].trim()], confirm };
    }
    default:
      return { error: USAGE };
  }
}

function localStatus() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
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
  return start === -1 ? {} : JSON.parse(stdout.slice(start, end + 1));
}

function localDatabaseUrl() {
  const url = localStatus().DB_URL;
  if (!url) throw new Error('Supabase status has no DB_URL. Try: pnpm db:start');
  return url;
}

/** { fetch, url, serviceKey } for the storage and auth calls. Errors name the variable, never a value. */
export function deletionDeps(databaseUrl, env = process.env, status = localStatus) {
  let url;
  let serviceKey;
  if (isLocalHost(databaseUrl)) {
    const s = status();
    url = s.API_URL;
    serviceKey = s.SERVICE_ROLE_KEY;
    if (!url || !serviceKey)
      throw new Error('Supabase status has no API_URL or SERVICE_ROLE_KEY. Try: pnpm db:start');
  } else {
    url = (env.SUPABASE_URL ?? '').trim();
    serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
    if (!url)
      throw new Error('SUPABASE_URL is not set (needed to delete an account on a remote database)');
    if (!serviceKey)
      throw new Error(
        'SUPABASE_SERVICE_ROLE_KEY is not set (needed to delete an account on a remote database)',
      );
  }
  return { fetch, url: url.replace(/\/+$/, ''), serviceKey };
}

/** `deletion` is { fetch, url, serviceKey }, only used by delete-account. */
export async function run(sql, parsed, deletion) {
  const { command, args } = parsed;
  switch (command) {
    case 'reports': {
      const rows =
        await sql`select * from public.mod_list_reports(${args[0]}::public.report_status, 100)`;
      if (rows.length === 0) return console.log(`No ${args[0]} reports.`);
      console.table(
        rows.map((r) => ({
          id: r.id,
          when: r.created_at.toISOString().slice(0, 16).replace('T', ' '),
          reason: r.reason,
          target: `${r.target_type}: ${r.target_label ?? '(gone)'}`,
          owner: r.owner_username ? `@${r.owner_username}` : '',
          by: r.reporter_username ? `@${r.reporter_username}` : '(deleted)',
          details: r.details ?? '',
        })),
      );
      return;
    }
    case 'resolve':
      await sql`select public.mod_resolve_report(${args[0]}::uuid, ${args[1]}::public.report_status)`;
      return console.log(`Report ${args[0]} marked ${args[1]}.`);
    case 'flag':
      await sql`select public.mod_set_trust(${args[0]}, 'flagged', ${args[1] ?? null})`;
      return console.log(`@${args[0]} is flagged.`);
    case 'unflag': {
      try {
        const [row] = await sql`select public.mod_unflag(${args[0]}, ${args[1] ?? null}) as level`;
        return console.log(`@${args[0]} is unflagged (now ${row.level}).`);
      } catch (e) {
        if (e.message !== 'not_flagged') throw e;
        const [row] = await sql`select trust_level from public.mod_whois(${args[0]}) limit 1`;
        return console.log(`@${args[0]} isn't flagged (${row.trust_level}). Nothing changed.`);
      }
    }
    case 'list-off':
      await sql`select public.mod_turn_off_list(${args[0]})`;
      return console.log(`List ${args[0]} is turned off.`);
    case 'trust-refresh': {
      const [row] = await sql`select public.refresh_trust_levels() as promoted`;
      return console.log(`Trust sweep done: ${row.promoted} promoted to trusted.`);
    }
    case 'delete-account': {
      const found = await sql`
        select u.id, p.username, u.created_at,
               (select count(*) from public.picks k where k.user_id = u.id)::int as picks
        from auth.users u
        left join public.profiles p on p.id = u.id
        where lower(u.email) = lower(${args[0]})
        limit 2`;
      if (found.length > 1) {
        console.log('More than one account matches that email.');
        console.log(
          `Matches: ${found.map((r) => (r.username ? `@${r.username}` : '(no profile)')).join(', ')}`,
        );
        process.exitCode = 1;
        return;
      }
      const account = found[0];
      if (!account) {
        console.log('No account with that email.');
        process.exitCode = 1;
        return;
      }
      const { countUserFiles, removeUserFiles, deleteAuthUser } = await import(
        pathToFileURL(
          resolve(
            dirname(fileURLToPath(import.meta.url)),
            '../supabase/functions/_shared/account-deletion.ts',
          ),
        ).href
      );
      // The API must be the same project as the database: refuse unless it knows this account.
      const known = await deletion.fetch(`${deletion.url}/auth/v1/admin/users/${account.id}`, {
        headers: { apikey: deletion.serviceKey, Authorization: `Bearer ${deletion.serviceKey}` },
      });
      if (known.status === 401 || known.status === 403) {
        console.log(
          'The API refused SUPABASE_SERVICE_ROLE_KEY; check it is the service key for this project.',
        );
        process.exitCode = 1;
        return;
      }
      if (known.status !== 200) {
        console.log(
          'The API at SUPABASE_URL does not have this account; check SUPABASE_URL matches DATABASE_URL.',
        );
        process.exitCode = 1;
        return;
      }
      const who = account.username ? `@${account.username}` : '(no profile)';
      if (!parsed.confirm) {
        const files = await countUserFiles(deletion, account.id);
        console.log(
          `Would delete ${who}: created ${account.created_at.toISOString().slice(0, 10)}, ${account.picks} picks, ${files} storage files.`,
        );
        console.log('Run again with --confirm to delete.');
        return;
      }
      await removeUserFiles(deletion, account.id);
      await deleteAuthUser(deletion, account.id);
      const [still] = await sql`select 1 as present from auth.users where id = ${account.id}`;
      if (still) {
        console.log(
          'The account is still in the database after deleting it. Nothing more was done.',
        );
        process.exitCode = 1;
        return;
      }
      // An upload in flight may have landed after the first sweep. Best effort, as in the app.
      try {
        await removeUserFiles(deletion, account.id);
      } catch (e) {
        console.error(
          `mod: the final storage sweep failed (${e.message}); the account is already deleted.`,
        );
      }
      return console.log(`Deleted ${who}.`);
    }
    case 'whois': {
      const rows = await sql`select * from public.mod_whois(${args[0]})`;
      console.log(
        `@${args[0]}: ${rows[0].trust_level} (joined ${rows[0].created_at.toISOString().slice(0, 10)})`,
      );
      const events = rows.filter((r) => r.event_at);
      if (events.length === 0) return console.log('No trust events.');
      console.table(
        events.map((r) => ({
          when: r.event_at.toISOString().slice(0, 16).replace('T', ' '),
          change: `${r.from_level} -> ${r.to_level}`,
          reason: r.reason,
          note: r.note ?? '',
        })),
      );
      return;
    }
  }
}

async function main() {
  const parsed = parseModCommand(process.argv.slice(2).filter((a) => a !== '--'));
  if ('error' in parsed) {
    console.error(parsed.error);
    process.exit(1);
  }
  let url;
  try {
    url = (process.env.DATABASE_URL ?? '').trim() || localDatabaseUrl();
  } catch (e) {
    console.error(`mod: ${e.message}`);
    process.exit(1);
  }
  let host;
  try {
    host = new URL(url).host;
  } catch {
    // Never echo the value: it can hold a password.
    console.error('mod: DATABASE_URL is not a valid connection string');
    process.exit(1);
  }
  if (WRITE_COMMANDS.includes(parsed.command) && !parsed.remote && !isLocalHost(url)) {
    console.error(
      `mod: ${parsed.command} changes data and ${host} is not this machine. Add --remote to run it there on purpose.`,
    );
    process.exit(1);
  }
  let sql;
  try {
    const { default: postgres } = await import('postgres');
    sql = postgres(url, { max: 1, onnotice: () => {} });
    console.log(`Database: ${host}`);
    await run(sql, parsed, parsed.command === 'delete-account' ? deletionDeps(url) : undefined);
  } catch (e) {
    console.error(`mod: ${e.message}`);
    process.exitCode = 1;
  } finally {
    await sql?.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
