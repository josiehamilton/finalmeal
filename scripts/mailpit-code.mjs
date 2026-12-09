// Prints the newest sign-in code sent to an address, read from the local email inbox (Mailpit,
// the `supabase_inbucket_finalmeal` container; its web port is [local_smtp] in supabase/config.toml).
// Used by the Maestro flows (apps/mobile/.maestro): `node scripts/mailpit-code.mjs <email>`.
// Local only: nothing is ever sent, and no key is needed.
import { fileURLToPath } from 'node:url';

export const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

/** The first standalone six-digit number in the text, or null. */
export function parseCode(text) {
  const match = /(?<!\d)(\d{6})(?!\d)/.exec(text ?? '');
  return match ? match[1] : null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Asks Mailpit for the newest mail to `email` and returns its code, waiting up to `attempts`
 * tries (`delayMs` apart) for the mail to arrive. `fetch` and `base` can be swapped for tests.
 */
export async function fetchLatestCode(
  email,
  { fetch: doFetch = fetch, base = MAILPIT_URL, attempts = 15, delayMs = 1000 } = {},
) {
  const address = String(email ?? '')
    .trim()
    .toLowerCase();
  if (!address) throw new Error('Give an email address: node scripts/mailpit-code.mjs <email>');
  const url = new URL('/api/v1/search', base);
  url.searchParams.set('query', `to:${address}`);
  url.searchParams.set('limit', '1');
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let response;
    try {
      response = await doFetch(url);
    } catch {
      throw new Error(
        `Can’t reach the local inbox at ${base}. Is the local stack running (pnpm db:start)?`,
      );
    }
    if (!response.ok) throw new Error(`The local inbox answered ${response.status}.`);
    const body = await response.json();
    const code = parseCode(body.messages?.[0]?.Snippet);
    if (code) return code;
    if (attempt < attempts) await sleep(delayMs);
  }
  throw new Error(`No sign-in code arrived for ${address}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fetchLatestCode(process.argv[2]).then(
    (code) => console.log(code),
    (error) => {
      console.error(error.message);
      process.exit(1);
    },
  );
}
