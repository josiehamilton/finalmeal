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

/** The first and last name an Apple or Google sign-in shared (in the user's metadata), or null when it shared none. */
export function providerName(meta: unknown): { first: string; last: string } | null {
  const m = (meta ?? {}) as { full_name?: unknown; name?: unknown };
  const full = [m.full_name, m.name].find((v) => typeof v === 'string' && v.trim() !== '');
  if (typeof full !== 'string') return null;
  const [first = '', ...rest] = full.trim().split(/\s+/);
  return { first: first.slice(0, 60), last: rest.join(' ').slice(0, 60) };
}
