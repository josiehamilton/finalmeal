import { encodeAction, parseAction, safeNext } from './pending-action';
import type { PendingAction } from './pending-action';

export type AuthProvider = 'apple' | 'google';

/** The providers named in `NEXT_PUBLIC_AUTH_PROVIDERS` (comma-separated, any order): unset or empty is none. */
export function authProviders(raw: string | undefined): AuthProvider[] {
  const named = new Set((raw ?? '').split(',').map((part) => part.trim().toLowerCase()));
  return (['apple', 'google'] as const).filter((p) => named.has(p));
}

/** Where Apple or Google sign-in returns to: the callback, carrying the list path and the pending action. */
export function oauthRedirectTo(origin: string, slug: string, action: PendingAction): string {
  return `${origin}/auth/callback?next=${encodeURIComponent(`/l/${slug}`)}&do=${encodeAction(action)}`;
}

/**
 * Where the callback sends the browser. After a good exchange the same `/join` finishing the email
 * flow uses (so a new person names themselves and a returning one finishes the save or follow); after
 * a failure back to the list with `auth_error=1`. `next` is untrusted: only a `/l/<slug>` path is followed.
 */
export function afterCallback(ok: boolean, next: string | null, action: string | null): string {
  const target = safeNext(next);
  if (ok) {
    return `/join?next=${encodeURIComponent(target)}&do=${encodeAction(parseAction(action))}`;
  }
  return `${target}?auth_error=1`;
}
