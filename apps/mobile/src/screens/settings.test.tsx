import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';
import type { AlertButton } from 'react-native';
import { signOut } from '@finalmeal/api';
import { forgetAttestation } from '../lib/attestation';
import { unregisterPushOnSignOut } from '../lib/push';
import Settings from '../../app/(app)/settings/index';
import { makeProfile } from '../test-support/profile';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0' } },
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  signOut: jest.fn(),
}));
jest.mock('../lib/link-origin', () => ({ appLinkOrigin: () => 'http://localhost:3000' }));
jest.mock('../lib/push', () => ({ unregisterPushOnSignOut: jest.fn() }));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
let mockProfile = makeProfile();
let mockProvider: string | undefined = 'email';
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({
    session: { user: { id: 'user-1', app_metadata: { provider: mockProvider } } },
    profile: mockProfile,
    loading: false,
    error: null,
  }),
}));
jest.mock('../lib/attestation', () => ({ forgetAttestation: jest.fn() }));
const mockForget = jest.mocked(forgetAttestation);
const mockSignOut = jest.mocked(signOut);
const mockUnregisterPush = jest.mocked(unregisterPushOnSignOut);

function confirmButtons(): AlertButton[] {
  const spy = jest.spyOn(Alert, 'alert');
  return spy.mock.calls[0]?.[2] ?? [];
}

describe('Settings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockProfile = makeProfile();
    mockProvider = 'email';
    mockSignOut.mockResolvedValue(undefined);
    mockUnregisterPush.mockResolvedValue(undefined);
  });

  it('lists the Account, Preferences and Support rows', async () => {
    await render(<Settings />);
    expect(screen.getByText('Settings')).toBeOnTheScreen();
    expect(screen.getByText('Account')).toBeOnTheScreen();
    expect(screen.getByText('Preferences')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /Edit profile/ })).toBeOnTheScreen();
    expect(screen.getByText('Sign-in method')).toBeOnTheScreen();
    expect(screen.getByText('Email')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /Privacy & safety/ })).toBeOnTheScreen();
    expect(screen.getByText('Support')).toBeOnTheScreen();
    expect(screen.queryByText('Remove ads')).toBeNull();
  });

  it.each([
    ['Help & feedback', 'http://localhost:3000/help'],
    ['Terms of Service', 'http://localhost:3000/terms'],
    ['Privacy Policy', 'http://localhost:3000/privacy'],
  ])('opens %s in the browser', async (label, url) => {
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(label) }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(url);
  });

  it('opens About from the version line', async () => {
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('link', { name: 'Final Meal · version 0.1.0' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/settings/about');
  });

  it.each([
    ['email', 'Email'],
    ['apple', 'Apple'],
    ['google', 'Google'],
    ['github', 'Email'],
    [undefined, 'Email'],
  ])('shows the sign-in method for provider %s as %s', async (provider, shown) => {
    mockProvider = provider;
    await render(<Settings />);
    expect(screen.getByText(shown)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Sign-in method/ })).toBeNull();
  });

  it('shows the version in the footer', async () => {
    await render(<Settings />);
    expect(screen.getByText('Final Meal · version 0.1.0')).toBeOnTheScreen();
  });

  it('shows the home city, or Not set', async () => {
    const view = await render(<Settings />);
    expect(screen.getByText('Vancouver, BC, Canada')).toBeOnTheScreen();
    await view.unmount();
    mockProfile = makeProfile({ homeCity: null });
    await render(<Settings />);
    expect(screen.getByText('Not set')).toBeOnTheScreen();
  });

  it('lists Notifications first under Preferences, before Privacy & safety', async () => {
    await render(<Settings />);
    const names = ['Notifications', 'Privacy & safety'].map((n) =>
      screen.getByRole('button', { name: new RegExp(n) }),
    );
    const all = screen.getAllByRole('button');
    expect(all.indexOf(names[0]!)).toBeLessThan(all.indexOf(names[1]!));
    await fireEvent.press(names[0]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/settings/notifications');
  });

  it('opens the other settings screens', async () => {
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: /Edit profile/ }));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/settings/edit-profile');
    await fireEvent.press(screen.getByRole('button', { name: /Privacy & safety/ }));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/settings/privacy');
    await fireEvent.press(screen.getByRole('button', { name: /Home city/ }));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/settings/home-city');
  });

  it('goes back', async () => {
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('asks before logging out, and Cancel does nothing', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0]?.[0]).toBe('Log out of Final Meal?');
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Log out']);
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('signs out when Log out is confirmed', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    const logOut = confirmButtons().find((b) => b.text === 'Log out');
    await logOut?.onPress?.();
    expect(mockSignOut).toHaveBeenCalledWith({ fake: 'client' });
  });

  it('forgets the device-check state of the person signing out', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    await confirmButtons()
      .find((b) => b.text === 'Log out')
      ?.onPress?.();
    expect(mockForget).toHaveBeenCalledWith('user-1');
  });

  it('forgets which cities were offered for sharing when signing out', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await AsyncStorage.setItem('share-prompted:user-1', '["Vancouver|BC|CA"]');
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    await confirmButtons()
      .find((b) => b.text === 'Log out')
      ?.onPress?.();
    expect(await AsyncStorage.getItem('share-prompted:user-1')).toBeNull();
  });

  it('clears what was saved for offline viewing when signing out', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await AsyncStorage.setItem('cache:v1:u1:feed', '{}');
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    await confirmButtons()
      .find((b) => b.text === 'Log out')
      ?.onPress?.();
    expect(await AsyncStorage.getItem('cache:v1:u1:feed')).toBeNull();
  });

  it('forgets the push token before signing out', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    await confirmButtons()
      .find((b) => b.text === 'Log out')
      ?.onPress?.();
    expect(mockUnregisterPush).toHaveBeenCalledWith({ fake: 'client' });
    expect(mockUnregisterPush.mock.invocationCallOrder[0]).toBeLessThan(
      mockSignOut.mock.invocationCallOrder[0]!,
    );
  });

  it('shows friendly copy when signing out fails', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockSignOut.mockRejectedValue(new TypeError('Network request failed'));
    await render(<Settings />);
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    const logOut = confirmButtons().find((b) => b.text === 'Log out');
    await logOut?.onPress?.();
    expect(await screen.findByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
  });
});
