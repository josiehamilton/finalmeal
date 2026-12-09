// The contents of the gitignored env files that `pnpm env:local` writes (see write-local-env.mjs).

// Share links point at the local web app while developing (production uses the link domain).
export const LOCAL_LINK_ORIGIN = 'http://localhost:3000';

const TARGETS = [
  [
    'apps/web/.env.local',
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_KEY',
    'NEXT_PUBLIC_LINK_ORIGIN',
  ],
  [
    'apps/mobile/.env.local',
    'EXPO_PUBLIC_SUPABASE_URL',
    'EXPO_PUBLIC_SUPABASE_KEY',
    'EXPO_PUBLIC_LINK_ORIGIN',
  ],
  ['packages/api/.env.test.local', 'SUPABASE_URL', 'SUPABASE_KEY'],
];
const TEST_FILE = 'packages/api/.env.test.local';

/**
 * [{ file, content }] for every env file. The service-role key is for the API integration tests
 * only: it is never written to an app env file, because apps ship to phones and browsers.
 */
export function envFiles({ url, key, serviceKey }) {
  return TARGETS.map(([file, urlName, keyName, linkName]) => {
    let content = `${urlName}=${url}\n${keyName}=${key}\n`;
    if (linkName) content += `${linkName}=${LOCAL_LINK_ORIGIN}\n`;
    if (file === TEST_FILE && serviceKey) content += `SUPABASE_SERVICE_ROLE_KEY=${serviceKey}\n`;
    return { file, content };
  });
}
