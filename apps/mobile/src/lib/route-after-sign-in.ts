import type { MyProfile } from '@finalmeal/api';
import { takePendingLink } from './pending-link';
import { routeFor } from './route-for';

const FEED = '/(app)/feed';

/**
 * Where a person goes once signing in is done: the list link they opened while signed out, once,
 * otherwise where `routeFor` says. The link is only used when they land in the app; someone still
 * in onboarding keeps it for `routeAfterOnboarding`.
 */
export function routeAfterSignIn(profile: MyProfile | null): string {
  const base = routeFor({ session: true, profile, loading: false }) ?? '/welcome';
  return base === FEED ? (takePendingLink() ?? base) : base;
}

/** Where onboarding hands over to the app: the kept list link, once, otherwise the Feed tab. */
export function routeAfterOnboarding(): string {
  return takePendingLink() ?? FEED;
}
