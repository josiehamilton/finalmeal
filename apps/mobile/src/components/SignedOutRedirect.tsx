import { Redirect, usePathname } from 'expo-router';
import { setPendingLink } from '../lib/pending-link';

/**
 * Sends someone who is not signed in to Welcome, first keeping the list link they were opening
 * (`/l/<slug>`; anything else is ignored) so sign-in can finish at it.
 */
export function SignedOutRedirect() {
  const pathname = usePathname();
  // Idempotent and validated, so it is safe in render, and it must happen before the redirect leaves.
  setPendingLink(pathname);
  return <Redirect href="/welcome" />;
}
