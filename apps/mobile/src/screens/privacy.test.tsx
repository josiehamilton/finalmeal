import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { ApiError, exportMyData, getBlockedAccounts, updateMyProfile } from '@finalmeal/api';
import Privacy from '../../app/(app)/settings/privacy';
import { makeProfile } from '../test-support/profile';
import { makeExport } from '../test-support/export';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (cb: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]);
  },
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  updateMyProfile: jest.fn(),
  getBlockedAccounts: jest.fn(),
  exportMyData: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
jest.mock('../lib/link-origin', () => ({ appLinkOrigin: () => 'https://finalmeal.app' }));
const mockRefresh = jest.fn();
let mockProfile = makeProfile();
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({
    session: {},
    profile: mockProfile,
    loading: false,
    error: null,
    refreshProfile: mockRefresh,
  }),
}));
const mockUpdate = jest.mocked(updateMyProfile);
const mockBlocked = jest.mocked(getBlockedAccounts);
const mockExport = jest.mocked(exportMyData);
const blockedAri = {
  id: 'u3',
  username: 'arimitchell',
  displayName: 'Ari Mitchell',
  avatarUrl: null,
  blockedAt: '2026-12-01T00:00:00Z',
};

const publicCard = () => screen.getByRole('radio', { name: /^Public/ });
const privateCard = () => screen.getByRole('radio', { name: /^Private/ });
const homeCitySwitch = () => screen.getByRole('switch', { name: 'Show my home city' });

describe('Privacy & safety', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProfile = makeProfile();
    mockUpdate.mockResolvedValue(makeProfile());
    mockRefresh.mockResolvedValue(null);
    mockBlocked.mockResolvedValue([]);
    mockExport.mockResolvedValue(makeExport());
  });

  it('shows the decided copy', async () => {
    await render(<Privacy />);
    expect(screen.getByText('Privacy & safety')).toBeOnTheScreen();
    expect(screen.getByText('Profile visibility')).toBeOnTheScreen();
    for (const line of [
      'Anyone can see your profile, picks and lists',
      'People can follow you straight away',
      'People can still find you by name',
      'Your picks, lists and home city are only for followers you approve',
      'Your picks still help the map, without your name',
      'Lists you share by link still show you',
      'Everyone starts public.',
      'Shown on your profile.',
    ]) {
      expect(screen.getByText(line)).toBeOnTheScreen();
    }
  });

  it('has Safety and Your data sections, and never Muted words', async () => {
    await render(<Privacy />);
    expect(screen.getByText('Safety')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /Blocked accounts/ })).toBeOnTheScreen();
    expect(screen.getByText('Your data')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /Download my data/ })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /Delete account/ })).toBeOnTheScreen();
    expect(screen.queryByText('Muted words')).toBeNull();
  });

  it('shows how many people are blocked, once it is known', async () => {
    mockBlocked.mockResolvedValue([blockedAri]);
    await render(<Privacy />);
    expect(await screen.findByText('1')).toBeOnTheScreen();
    expect(mockBlocked).toHaveBeenCalledWith({ fake: 'client' });
  });

  it('shows no count while it loads', async () => {
    mockBlocked.mockReturnValue(new Promise(() => {}));
    await render(<Privacy />);
    expect(screen.getByText('Safety')).toBeOnTheScreen();
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.queryByText('1')).toBeNull();
  });

  it('shows no count and no error when the blocked list will not load', async () => {
    mockBlocked.mockRejectedValue(new TypeError('Network request failed'));
    await render(<Privacy />);
    await act(async () => {});
    expect(screen.getByText('Safety')).toBeOnTheScreen();
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.queryByText('Can’t reach the kitchen right now.')).toBeNull();
  });

  it('opens Blocked accounts and Delete account', async () => {
    await render(<Privacy />);
    await fireEvent.press(screen.getByRole('button', { name: /Blocked accounts/ }));
    expect(mockRouter.push).toHaveBeenCalledWith('/settings/blocked');
    await fireEvent.press(screen.getByRole('button', { name: /Delete account/ }));
    expect(mockRouter.push).toHaveBeenCalledWith('/settings/delete-account');
  });

  it('downloads the data: Preparing… meanwhile, then the share sheet gets the file', async () => {
    jest.useFakeTimers({
      now: new Date(2026, 11, 7, 12, 0, 0),
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'nextTick',
      ],
    });
    try {
      let finish: (() => void) | undefined;
      mockExport.mockReturnValue(new Promise((resolve) => (finish = () => resolve(makeExport()))));
      await render(<Privacy />);
      await fireEvent.press(screen.getByRole('button', { name: /Download my data/ }));
      expect(mockExport).toHaveBeenCalledWith({ fake: 'client' }, 'https://finalmeal.app');
      expect(screen.getByText('Preparing…')).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: /Download my data/ })).toBeDisabled();
      await act(async () => finish?.());
      expect(screen.queryByText('Preparing…')).toBeNull();
      expect(Sharing.shareAsync).toHaveBeenCalledWith(
        'file:///cache/final-meal-josiehamilton-2026-12-07.json',
        expect.objectContaining({ mimeType: 'application/json' }),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows the daily-limit copy when the download is refused', async () => {
    mockExport.mockRejectedValue(new ApiError('limit', 'export_limit'));
    await render(<Privacy />);
    await fireEvent.press(screen.getByRole('button', { name: /Download my data/ }));
    expect(
      await screen.findByText('You’ve downloaded your data a few times today. Try again tomorrow.'),
    ).toBeOnTheScreen();
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });

  it('reflects the saved visibility and home-city setting', async () => {
    mockProfile = makeProfile({ visibility: 'private', showHomeCity: false });
    await render(<Privacy />);
    expect(privateCard()).toBeChecked();
    expect(publicCard()).not.toBeChecked();
    expect(homeCitySwitch().props.value).toBe(false);
  });

  it('saves Private at once, then reloads the profile', async () => {
    await render(<Privacy />);
    expect(publicCard()).toBeChecked();
    await fireEvent.press(privateCard());
    expect(mockUpdate).toHaveBeenCalledWith({ fake: 'client' }, { visibility: 'private' });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(privateCard()).toBeChecked();
  });

  it('shows Private straight away, before the save finishes', async () => {
    let finish: (() => void) | undefined;
    mockUpdate.mockReturnValue(new Promise((resolve) => (finish = () => resolve(makeProfile()))));
    await render(<Privacy />);
    await fireEvent.press(privateCard());
    expect(privateCard()).toBeChecked();
    finish?.();
  });

  it('rolls back and shows friendly copy when the save fails', async () => {
    mockUpdate.mockRejectedValue(new TypeError('Network request failed'));
    await render(<Privacy />);
    await fireEvent.press(privateCard());
    expect(await screen.findByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    expect(publicCard()).toBeChecked();
    expect(privateCard()).not.toBeChecked();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('does not save when the chosen card is already selected', async () => {
    await render(<Privacy />);
    await fireEvent.press(publicCard());
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('saves the home-city toggle, and rolls it back on failure', async () => {
    await render(<Privacy />);
    await fireEvent(homeCitySwitch(), 'valueChange', false);
    expect(mockUpdate).toHaveBeenCalledWith({ fake: 'client' }, { showHomeCity: false });
    expect(homeCitySwitch().props.value).toBe(false);

    mockUpdate.mockRejectedValue(new TypeError('Network request failed'));
    await fireEvent(homeCitySwitch(), 'valueChange', true);
    expect(await screen.findByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    expect(homeCitySwitch().props.value).toBe(false);
  });

  it('keeps the saved choice when only the reload fails', async () => {
    mockRefresh.mockRejectedValue(new TypeError('Network request failed'));
    await render(<Privacy />);
    await fireEvent.press(privateCard());
    expect(privateCard()).toBeChecked();
    expect(screen.queryByText('Can’t reach the kitchen right now.')).toBeNull();
  });

  it('goes back', async () => {
    await render(<Privacy />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});
