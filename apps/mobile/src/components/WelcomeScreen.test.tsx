import * as AppleAuthentication from 'expo-apple-authentication';
import { Platform } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '@finalmeal/api';
import {
  isAppleSignInAvailable,
  isGoogleSignInAvailable,
  signInWithApple,
  signInWithGoogle,
} from '../lib/social-sign-in';
import { routeAfterSignIn } from '../lib/route-after-sign-in';
import { WelcomeScreen } from './WelcomeScreen';

let mockExtra: Record<string, unknown> | undefined;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: mockExtra };
    },
  },
}));
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));
const mockRefreshProfile = jest.fn();
let mockSession: { user: { id: string } } | null = null;
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({ refreshProfile: mockRefreshProfile, session: mockSession }),
}));
const mockGetSession = jest.fn();
jest.mock('../lib/supabase', () => ({
  getSupabase: () => ({ fake: 'client', auth: { getSession: mockGetSession } }),
}));
jest.mock('../lib/social-sign-in', () => ({
  isAppleSignInAvailable: jest.fn(),
  isGoogleSignInAvailable: jest.fn(),
  signInWithApple: jest.fn(),
  signInWithGoogle: jest.fn(),
}));
jest.mock('../lib/route-after-sign-in', () => ({ routeAfterSignIn: jest.fn() }));
const mockAppleAvailable = jest.mocked(isAppleSignInAvailable);
const mockGoogleAvailable = jest.mocked(isGoogleSignInAvailable);
const mockApple = jest.mocked(signInWithApple);
const mockGoogle = jest.mocked(signInWithGoogle);
const mockRoute = jest.mocked(routeAfterSignIn);
const COPY = 'That didn’t work. Try again, or use your email.';

describe('WelcomeScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSession = null;
    mockExtra = undefined;
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'a' } } } });
    mockAppleAvailable.mockResolvedValue(false);
    mockGoogleAvailable.mockReturnValue(false);
    mockRefreshProfile.mockResolvedValue(null);
    mockRoute.mockReturnValue('/name');
  });

  it('shows the wordmark, title, subtitle and map label', async () => {
    await render(<WelcomeScreen />);
    expect(screen.getByText('Final Meal')).toBeOnTheScreen();
    expect(screen.getByText('Eat where people would eat their last meal.')).toBeOnTheScreen();
    expect(
      screen.getByText('Every pin is someone’s favourite dish, not a star rating.'),
    ).toBeOnTheScreen();
    // The map and its label are decoration, hidden from screen readers.
    expect(
      screen.getByText('Marutama · on 14 Final Meals', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it('does not offer Apple or Google sign-in', async () => {
    await render(<WelcomeScreen />);
    expect(screen.queryByText(/apple/i)).toBeNull();
    expect(screen.queryByText(/google/i)).toBeNull();
  });

  it('sends both buttons to the email step', async () => {
    await render(<WelcomeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with email' }));
    await fireEvent.press(screen.getByRole('link', { name: /Log in/ }));
    expect(mockPush).toHaveBeenNthCalledWith(1, '/email');
    expect(mockPush).toHaveBeenNthCalledWith(2, '/email');
  });

  it('shows a notice with a Try again button when given one', async () => {
    const onRetry = jest.fn();
    await render(<WelcomeScreen notice="Can’t reach the kitchen right now." onRetry={onRetry} />);
    expect(screen.getByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows no Try again button without a notice', async () => {
    await render(<WelcomeScreen />);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  describe('Apple and Google', () => {
    it('puts Apple, then Google, above Continue with email when both are available', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      mockGoogleAvailable.mockReturnValue(true);
      await render(<WelcomeScreen />);
      const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
      expect(names).toEqual(['Continue with Apple', 'Continue with Google', 'Continue with email']);
    });

    it('hides Apple when it is not available (Android, or no entitlement)', async () => {
      mockGoogleAvailable.mockReturnValue(true);
      await render(<WelcomeScreen />);
      expect(screen.queryByRole('button', { name: 'Continue with Apple' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeOnTheScreen();
    });

    it('hides Apple on a build without the Apple flag, even on an iPhone whose system offers it', async () => {
      const real = jest.requireActual<typeof import('../lib/social-sign-in')>(
        '../lib/social-sign-in',
      );
      mockAppleAvailable.mockImplementation(real.isAppleSignInAvailable);
      jest.mocked(AppleAuthentication).isAvailableAsync.mockResolvedValue(true);
      Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'ios' });
      mockExtra = undefined;
      await render(<WelcomeScreen />);
      expect(AppleAuthentication.isAvailableAsync).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'Continue with Apple' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Continue with email' })).toBeOnTheScreen();
    });

    it('shows Apple alone when only Apple is available', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      await render(<WelcomeScreen />);
      expect(screen.getByRole('button', { name: 'Continue with Apple' })).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
    });

    it('does nothing when the person cancels', async () => {
      mockGoogleAvailable.mockReturnValue(true);
      mockGoogle.mockResolvedValue('cancelled');
      await render(<WelcomeScreen />);
      await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
      expect(screen.queryByText(COPY)).toBeNull();
      expect(mockReplace).not.toHaveBeenCalled();
      expect(mockRefreshProfile).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
    });

    it('shows the friendly copy on an error, and lets them try again', async () => {
      mockGoogleAvailable.mockReturnValue(true);
      mockGoogle.mockRejectedValue(new ApiError('x', 'sign_in_failed'));
      await render(<WelcomeScreen />);
      await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
      expect(await screen.findByText(COPY)).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
    });

    it('shows the same copy for an unexpected error', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      mockApple.mockRejectedValue(new Error('boom'));
      await render(<WelcomeScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Continue with Apple' }));
      expect(await screen.findByText(COPY)).toBeOnTheScreen();
    });

    it('runs once on a double tap, and disables both buttons while waiting', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      mockGoogleAvailable.mockReturnValue(true);
      mockGoogle.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve('cancelled'), 50)),
      );
      await render(<WelcomeScreen />);
      const google = await screen.findByRole('button', { name: 'Continue with Google' });
      await fireEvent.press(google);
      await fireEvent.press(google);
      expect(mockGoogle).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: 'Continue with Apple' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeDisabled();
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Continue with Apple' })).toBeEnabled(),
      );
    });

    it('after Google succeeds, refreshes the profile and routes as for an email sign-in', async () => {
      mockGoogleAvailable.mockReturnValue(true);
      mockGoogle.mockResolvedValue('signed-in');
      const profile = { id: 'p' };
      mockRefreshProfile.mockResolvedValue(profile);
      mockRoute.mockReturnValue('/(app)/feed');
      await render(<WelcomeScreen />);
      await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
      await screen.findByRole('button', { name: 'Continue with Google' });
      expect(mockRoute).toHaveBeenCalledWith(profile);
      expect(mockReplace).toHaveBeenCalledWith('/(app)/feed');
    });

    it('sends a new person with a name from Apple to the name step with it filled in', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      mockApple.mockResolvedValue({ givenName: 'Josie', familyName: 'Hamilton' });
      await render(<WelcomeScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Continue with Apple' }));
      await screen.findByRole('button', { name: 'Continue with Apple' });
      expect(mockReplace).toHaveBeenCalledWith('/name?first=Josie&last=Hamilton');
    });

    it('encodes the names it carries', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      mockApple.mockResolvedValue({ givenName: 'Zoë & Co', familyName: null });
      await render(<WelcomeScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Continue with Apple' }));
      await screen.findByRole('button', { name: 'Continue with Apple' });
      expect(mockReplace).toHaveBeenCalledWith(`/name?first=${encodeURIComponent('Zoë & Co')}`);
    });

    it('goes to the plain name step when Apple gave no name', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      mockApple.mockResolvedValue({ givenName: null, familyName: null });
      await render(<WelcomeScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Continue with Apple' }));
      await screen.findByRole('button', { name: 'Continue with Apple' });
      expect(mockReplace).toHaveBeenCalledWith('/name');
    });

    it('ignores Apple’s name for someone who already has a profile', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      mockApple.mockResolvedValue({ givenName: 'Josie', familyName: 'Hamilton' });
      mockRoute.mockReturnValue('/(app)/feed');
      await render(<WelcomeScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Continue with Apple' }));
      await screen.findByRole('button', { name: 'Continue with Apple' });
      expect(mockReplace).toHaveBeenCalledWith('/(app)/feed');
    });

    it('retries only the profile read after it failed, keeping Apple’s name', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      mockApple.mockResolvedValue({ givenName: 'Josie', familyName: 'Hamilton' });
      mockRefreshProfile.mockRejectedValueOnce(new TypeError('Network request failed'));
      await render(<WelcomeScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Continue with Apple' }));
      expect(await screen.findByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Continue with Apple' }));
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith('/name?first=Josie&last=Hamilton'),
      );
      expect(mockApple).toHaveBeenCalledTimes(1);
      expect(mockRefreshProfile).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['the session is gone', { data: { session: null } }],
      ['the session belongs to someone else', { data: { session: { user: { id: 'b' } } } }],
    ])('runs the sheet again, reusing no names, when %s before the retry', async (_n, after) => {
      mockAppleAvailable.mockResolvedValue(true);
      mockApple
        .mockResolvedValueOnce({ givenName: 'Ann', familyName: 'A' })
        .mockResolvedValueOnce({ givenName: null, familyName: null });
      mockRefreshProfile.mockRejectedValueOnce(new TypeError('Network request failed'));
      await render(<WelcomeScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Continue with Apple' }));
      await screen.findByText('Can’t reach the kitchen right now.');
      mockGetSession.mockResolvedValue(after);
      await fireEvent.press(screen.getByRole('button', { name: 'Continue with Apple' }));
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/name'));
      expect(mockApple).toHaveBeenCalledTimes(2);
      expect(mockReplace).not.toHaveBeenCalledWith(expect.stringContaining('Ann'));
    });

    it('forgets the kept result when the session ends', async () => {
      mockAppleAvailable.mockResolvedValue(true);
      mockApple
        .mockResolvedValueOnce({ givenName: 'Ann', familyName: 'A' })
        .mockResolvedValueOnce({ givenName: null, familyName: null });
      mockRefreshProfile.mockRejectedValueOnce(new TypeError('Network request failed'));
      mockSession = { user: { id: 'a' } };
      const view = await render(<WelcomeScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Continue with Apple' }));
      await screen.findByText('Can’t reach the kitchen right now.');
      mockSession = null;
      await view.rerender(<WelcomeScreen />);
      // getSession still says "a" (a stale answer); the session change alone must clear it.
      await fireEvent.press(screen.getByRole('button', { name: 'Continue with Apple' }));
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/name'));
      expect(mockApple).toHaveBeenCalledTimes(2);
    });

    it('shows the friendly message when the profile cannot be read after signing in', async () => {
      mockGoogleAvailable.mockReturnValue(true);
      mockGoogle.mockResolvedValue('signed-in');
      mockRefreshProfile.mockRejectedValue(new TypeError('Network request failed'));
      await render(<WelcomeScreen />);
      await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
      expect(await screen.findByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
      expect(mockReplace).not.toHaveBeenCalled();
    });
  });
});
