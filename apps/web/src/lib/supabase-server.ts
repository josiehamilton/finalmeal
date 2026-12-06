import { createFinalMealClient } from '@finalmeal/api';
import type { FinalMealClient } from '@finalmeal/api';

/**
 * The anonymous client the server reads public pages with: the `NEXT_PUBLIC_*` URL and key, no
 * session. Null when either is missing, so a page can say the kitchen is unreachable instead of crashing.
 * Next inlines NEXT_PUBLIC_* values at build time in production builds.
 */
export function serverClient(): FinalMealClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_KEY;
  if (!url || !key) return null;
  return createFinalMealClient({
    url,
    key,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
