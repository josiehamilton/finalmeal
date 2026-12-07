import { Alert } from 'react-native';
import type { AlertButton } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ApiError, getBlockedAccounts, unblockUser } from '@finalmeal/api';
import type { BlockedAccount } from '@finalmeal/api';
import Blocked from '../../app/(app)/settings/blocked';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (cb: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]);
  },
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getBlockedAccounts: jest.fn(),
  unblockUser: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
const mockGet = jest.mocked(getBlockedAccounts);
const mockUnblock = jest.mocked(unblockUser);
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

const ari = (): BlockedAccount => ({
  id: 'u3',
  username: 'arimitchell',
  displayName: 'Ari Mitchell',
  avatarUrl: null,
  blockedAt: '2026-12-01T00:00:00Z',
});

function alertButton(label: string): AlertButton {
  const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
  const found = buttons.find((b) => b.text === label);
  if (!found) throw new Error(`No ${label} button`);
  return found;
}

describe('Blocked accounts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGet.mockResolvedValue([ari()]);
    mockUnblock.mockResolvedValue(undefined);
  });

  it('lists the people you blocked, with an Unblock button on each', async () => {
    await render(<Blocked />);
    expect(screen.getByText('Blocked accounts')).toBeOnTheScreen();
    expect(await screen.findByText('Ari Mitchell')).toBeOnTheScreen();
    expect(screen.getByText('@arimitchell')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Unblock @arimitchell' })).toBeOnTheScreen();
    expect(mockGet).toHaveBeenCalledWith({ fake: 'client' });
  });

  it('asks first, then unblocks, and the row leaves the list', async () => {
    await render(<Blocked />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Unblock @arimitchell' }));
    expect(alert).toHaveBeenCalledWith(
      'Unblock @arimitchell?',
      'They’ll be able to find you and follow you again. Old follows don’t come back.',
      expect.any(Array),
    );
    expect(mockUnblock).not.toHaveBeenCalled();
    await act(async () => alertButton('Unblock').onPress?.());
    expect(mockUnblock).toHaveBeenCalledWith({ fake: 'client' }, 'u3');
    expect(screen.queryByText('Ari Mitchell')).toBeNull();
    expect(screen.getByText('You haven’t blocked anyone.')).toBeOnTheScreen();
  });

  it('keeps the row and unblocks nothing when Cancel is chosen', async () => {
    await render(<Blocked />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Unblock @arimitchell' }));
    await act(async () => alertButton('Cancel').onPress?.());
    expect(mockUnblock).not.toHaveBeenCalled();
    expect(screen.getByText('Ari Mitchell')).toBeOnTheScreen();
  });

  it('keeps the row and shows the failure when the unblock fails', async () => {
    mockUnblock.mockRejectedValue(new TypeError('Network request failed'));
    await render(<Blocked />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Unblock @arimitchell' }));
    await act(async () => alertButton('Unblock').onPress?.());
    expect(mockUnblock).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenLastCalledWith('Can’t reach the kitchen right now.');
    expect(screen.getByText('Ari Mitchell')).toBeOnTheScreen();
  });

  it('says so when you have blocked no one', async () => {
    mockGet.mockResolvedValue([]);
    await render(<Blocked />);
    expect(await screen.findByText('You haven’t blocked anyone.')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Blocked people can’t see your profile, picks or lists, and you won’t see theirs.',
      ),
    ).toBeOnTheScreen();
  });

  it('shows friendly copy and Try again when the list will not load', async () => {
    mockGet.mockRejectedValueOnce(new ApiError('x', 'network'));
    await render(<Blocked />);
    expect(await screen.findByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    expect(screen.queryByText('You haven’t blocked anyone.')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Ari Mitchell')).toBeOnTheScreen();
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it('goes back', async () => {
    await render(<Blocked />);
    await screen.findByText('Ari Mitchell');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});
