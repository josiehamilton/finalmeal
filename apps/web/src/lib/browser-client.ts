import { createFinalMealClient } from '@finalmeal/api';
import type { FinalMealClient } from '@finalmeal/api';
import { trackCrashUser } from './crash-reports';

let client: FinalMealClient | null = null;

/** The signed-in client for this tab: one per tab, its session kept in `localStorage`. Browser only. */
export function browserClient(): FinalMealClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_KEY;
  if (!url || !key) throw new Error('The Supabase URL and key are not set.');
  client = createFinalMealClient({
    url,
    key,
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      storage: window.localStorage,
      detectSessionInUrl: false,
      // Apple and Google sign-in leave for the provider and return with a code; the code verifier waits in this browser.
      flowType: 'pkce',
    },
  });
  // Crash reports (when on) learn who is signed in: the profile id and nothing else.
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) trackCrashUser(client.auth);
  return client;
}
