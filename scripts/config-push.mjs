// `pnpm config:push -- --project-ref <ref>`: pushes supabase/config.toml to the cloud project with
// Apple and Google sign-in switched on. The pinned CLI can't read `enabled` from the environment,
// and a plain `supabase config push` would turn both providers off. So this copies supabase/ to a
// temporary folder outside the repo, sets `enabled = true` for those two providers in the copy only,
// pushes from the copy (`--workdir`), and removes the copy afterwards, even on failure.
// It refuses to run while `[auth] site_url` is still the local address, and unless the variables
// config.toml reads for those providers are set. Messages name variables only, never their values.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const REQUIRED_VARIABLES = [
  'SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID',
  'SUPABASE_AUTH_EXTERNAL_APPLE_SECRET',
  'SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID',
  'SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET',
];

const PROVIDERS = ['apple', 'google'];

/** Sets `enabled = true` inside [auth.external.apple] and [auth.external.google] only. */
export function enableProviders(text) {
  const lines = text.split('\n');
  for (const provider of PROVIDERS) {
    const header = `[auth.external.${provider}]`;
    const start = lines.findIndex((l) => l.trim() === header);
    if (start < 0) throw new Error(`config.toml has no ${header} table`);
    let done = false;
    for (let i = start + 1; i < lines.length; i++) {
      if (/^\s*\[/.test(lines[i])) break;
      const m = /^(\s*enabled\s*=\s*)(?:true|false)(.*)$/.exec(lines[i]);
      if (m) {
        lines[i] = `${m[1]}true${m[2]}`;
        done = true;
        break;
      }
    }
    if (!done) throw new Error(`${header} in config.toml has no enabled line`);
  }
  return lines.join('\n');
}

/** True when `[auth] site_url` is a loopback address (the local-stack default). */
export function siteUrlIsLocal(text) {
  let inAuth = false;
  for (const line of text.split('\n')) {
    const table = /^\s*\[([^\]]+)\]\s*(?:#.*)?$/.exec(line);
    if (table) {
      inAuth = table[1].trim() === 'auth';
      continue;
    }
    const m = inAuth ? /^\s*site_url\s*=\s*"([^"]*)"/.exec(line) : null;
    if (m) {
      try {
        const host = new URL(m[1]).hostname;
        return ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(host);
      } catch {
        return false;
      }
    }
  }
  return false;
}

export function parseArgs(argv) {
  const args = argv.filter((a) => a !== '--');
  const i = args.indexOf('--project-ref');
  const ref = i >= 0 ? args[i + 1] : undefined;
  if (!ref || ref.startsWith('--')) {
    throw new Error('Missing --project-ref. Usage: pnpm config:push -- --project-ref <ref>');
  }
  return { ref };
}

export function missingVariables(env) {
  return REQUIRED_VARIABLES.filter((name) => !env[name]);
}

function defaultExec(args, opts) {
  const r = spawnSync('pnpm', args, { stdio: 'inherit', ...opts });
  return r.status ?? 1;
}

/** Returns the exit code. `exec(args, opts)` runs `pnpm <args>` and returns its exit code. */
export function run({
  argv,
  env = process.env,
  exec = defaultExec,
  log = console.error,
  // Tests pass sample text; by default the repo's own supabase/config.toml is used.
  configText = readFileSync(join(root, 'supabase', 'config.toml'), 'utf8'),
}) {
  let ref;
  try {
    ({ ref } = parseArgs(argv));
  } catch (e) {
    log(e.message);
    return 1;
  }
  const missing = missingVariables(env);
  if (missing.length > 0) {
    log(`Set these variables before pushing: ${missing.join(', ')}`);
    return 1;
  }
  if (siteUrlIsLocal(configText)) {
    log(
      'supabase/config.toml still has the local site_url; set the production values first (docs/ops/supabase.md, Before the first production push).',
    );
    return 1;
  }
  const copy = mkdtempSync(join(tmpdir(), 'finalmeal-config-'));
  try {
    cpSync(join(root, 'supabase'), join(copy, 'supabase'), {
      recursive: true,
      filter: (src) => {
        const name = basename(src);
        return !(name.startsWith('.env') || name === '.temp' || name === '.branches');
      },
    });
    const file = join(copy, 'supabase', 'config.toml');
    writeFileSync(file, enableProviders(configText));
    return exec(['exec', 'supabase', 'config', 'push', '--project-ref', ref, '--workdir', copy], {
      cwd: root,
      env,
    });
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(run({ argv: process.argv.slice(2) }));
}
