import type { MyProfile } from '@finalmeal/api';
import { setPendingLink, takePendingLink } from './pending-link';
import { routeAfterSignIn } from './route-after-sign-in';

const onboarded = {
  onboarded: true,
  homeCity: 'Vancouver',
  avatarUrl: null,
} as unknown as MyProfile;
const midway = { onboarded: false, homeCity: null, avatarUrl: null } as unknown as MyProfile;

describe('routeAfterSignIn', () => {
  beforeEach(() => takePendingLink());

  it('sends a returning person to the list link they opened signed out, once', () => {
    setPendingLink('/l/josies-vancouver');
    expect(routeAfterSignIn(onboarded)).toBe('/l/josies-vancouver');
    expect(routeAfterSignIn(onboarded)).toBe('/(app)/feed');
  });

  it('uses the normal route without a pending link', () => {
    expect(routeAfterSignIn(onboarded)).toBe('/(app)/feed');
    expect(routeAfterSignIn(null)).toBe('/name');
  });

  it('keeps the link for later while onboarding is unfinished', () => {
    setPendingLink('/l/josies-vancouver');
    expect(routeAfterSignIn(midway)).toBe('/city');
    expect(routeAfterSignIn(null)).toBe('/name');
    expect(takePendingLink()).toBe('/l/josies-vancouver');
  });

  it('opens the link when onboarding finishes, otherwise the Feed tab', () => {
    setPendingLink('/l/josies-vancouver');
    expect(routeAfterSignIn(null, { onboardingFinished: true })).toBe('/l/josies-vancouver');
    expect(routeAfterSignIn(null, { onboardingFinished: true })).toBe('/(app)/feed');
  });
});
