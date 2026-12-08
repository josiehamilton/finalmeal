import type { MyProfile } from '@finalmeal/api';
import { takePendingLink } from './pending-link';
import { routeFor } from './route-for';

/**
 * Where a person goes once signing in (or onboarding) is done: the list link they opened while
 * signed out, once, otherwise where `routeFor` says. The link is only used when they land in the
 * app; someone still in onboarding keeps it for when onboarding finishes
 * (`onboardingFinished: true`, which does not depend on the profile load).
 */
export function routeAfterSignIn(
  profile: MyProfile | null,
  options: { onboardingFinished?: boolean } = {},
): string {
  const base = options.onboardingFinished
    ? '/(app)/feed'
    : (routeFor({ session: true, profile, loading: false }) ?? '/welcome');
  return base === '/(app)/feed' ? (takePendingLink() ?? base) : base;
}
