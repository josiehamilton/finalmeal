import { Alert, BackHandler } from 'react-native';
import type { AlertButton } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import {
  ApiError,
  checkAccountGone,
  deleteMyAccount,
  exportMyData,
  sendEmailCode,
  signOut,
  verifyEmailCode,
} from '@finalmeal/api';
import { forgetAttestation } from '../lib/attestation';
import { appleAuthorizationCodeForDeletion } from '../lib/social-sign-in';
import DeleteAccount from '../../app/(app)/settings/delete-account';
import { makeExport } from '../test-support/export';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockSetOptions = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useNavigation: () => ({ setOptions: mockSetOptions, getParent: () => undefined }),
  useFocusEffect: (cb: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]);
  },
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  sendEmailCode: jest.fn(),
  verifyEmailCode: jest.fn(),
  deleteMyAccount: jest.fn(),
  signOut: jest.fn(),
  checkAccountGone: jest.fn(),
  exportMyData: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
jest.mock('../lib/link-origin', () => ({ appLinkOrigin: () => 'https://finalmeal.app' }));
let mockEmail: string | undefined = 'josie@example.com';
let mockAppMetadata: Record<string, unknown> = { provider: 'email', providers: ['email'] };
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({
    session: { user: { id: 'user-1', email: mockEmail, app_metadata: mockAppMetadata } },
    profile: jest.requireActual('../test-support/profile').makeProfile(),
    loading: false,
    error: null,
  }),
}));
jest.mock('../lib/attestation', () => ({ forgetAttestation: jest.fn() }));
jest.mock('../lib/social-sign-in', () => ({ appleAuthorizationCodeForDeletion: jest.fn() }));
const mockApple = jest.mocked(appleAuthorizationCodeForDeletion);
const mockForget = jest.mocked(forgetAttestation);
const mockSend = jest.mocked(sendEmailCode);
const mockVerify = jest.mocked(verifyEmailCode);
const mockDelete = jest.mocked(deleteMyAccount);
const mockSignOut = jest.mocked(signOut);
const mockCheck = jest.mocked(checkAccountGone);
const mockExport = jest.mocked(exportMyData);
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

function alertButton(title: string, label: string): AlertButton {
  const call = alert.mock.calls.find((c) => c[0] === title);
  const found = call?.[2]?.find((b) => b.text === label);
  if (!found) throw new Error(`No ${label} button on “${title}”`);
  return found;
}
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

/** Email me a code, type it, and tap Delete my account (which shows the confirmation alert). */
async function reachConfirmation(code = '123456') {
  await render(<DeleteAccount />);
  await press('Email me a code');
  await fireEvent.changeText(screen.getByTestId('code-input'), code);
  await press('Delete my account');
}

describe('Delete account', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEmail = 'josie@example.com';
    mockAppMetadata = { provider: 'email', providers: ['email'] };
    mockApple.mockResolvedValue(null);
    mockSend.mockResolvedValue(undefined);
    mockVerify.mockResolvedValue(undefined);
    mockDelete.mockResolvedValue(undefined);
    mockSignOut.mockResolvedValue(undefined);
    mockCheck.mockResolvedValue('present');
    mockExport.mockResolvedValue(makeExport());
  });

  it('says exactly what will be deleted', async () => {
    await render(<DeleteAccount />);
    expect(screen.getByText('Delete account')).toBeOnTheScreen();
    expect(screen.getByText('Delete your Final Meal?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'This deletes your profile, your five, your Honorable Mentions, photos, saves, follows and shared links for good. Links you’ve shared stop working. It can’t be undone.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Download my data first' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Email me a code' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Delete my account' })).toBeNull();
  });

  it('sends the code to the session email, then asks for it', async () => {
    await render(<DeleteAccount />);
    await press('Email me a code');
    expect(mockSend).toHaveBeenCalledWith({ fake: 'client' }, 'josie@example.com');
    expect(
      await screen.findByText('Enter the 6-digit code we sent to josie@example.com.'),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('code-input')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Email me a code' })).toBeNull();
  });

  it('shows friendly copy when the code cannot be sent, and stays on the first step', async () => {
    mockSend.mockRejectedValueOnce(new TypeError('Network request failed'));
    await render(<DeleteAccount />);
    await press('Email me a code');
    expect(await screen.findByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Email me a code' })).toBeOnTheScreen();
  });

  it('shows the friendly unknown copy when the session has no email, and sends nothing', async () => {
    mockEmail = undefined;
    await render(<DeleteAccount />);
    await press('Email me a code');
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('keeps Delete my account off until all six digits are in', async () => {
    await render(<DeleteAccount />);
    await press('Email me a code');
    await fireEvent.changeText(screen.getByTestId('code-input'), '123');
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('code-input'), '123456');
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeEnabled();
    expect(mockVerify).not.toHaveBeenCalled();
  });

  it('checks the code, then asks once more before deleting anything', async () => {
    await reachConfirmation();
    expect(mockVerify).toHaveBeenCalledWith({ fake: 'client' }, 'josie@example.com', '123456');
    expect(alert).toHaveBeenCalledWith(
      'Delete your account for good?',
      undefined,
      expect.arrayContaining([
        expect.objectContaining({ text: 'Cancel', style: 'cancel' }),
        expect.objectContaining({ text: 'Delete', style: 'destructive' }),
      ]),
    );
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('a wrong code shows the friendly copy and deletes nothing', async () => {
    mockVerify.mockRejectedValue(new ApiError('bad', 'invalid_code'));
    await reachConfirmation('000000');
    expect(
      await screen.findByText('That code didn’t work. Check it and try again.'),
    ).toBeOnTheScreen();
    expect(alert).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('Cancel deletes nothing, and the spent code is not sent to the server again', async () => {
    await reachConfirmation();
    expect(mockDelete).not.toHaveBeenCalled();
    await press('Delete my account');
    expect(mockVerify).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it('clears what was saved for offline viewing once the account is deleted', async () => {
    await AsyncStorage.setItem('cache:v1:u1:profile', '{}');
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(await AsyncStorage.getItem('cache:v1:u1:profile')).toBeNull();
  });

  it('Delete deletes, signs out on this device only, and says it is done', async () => {
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(mockDelete).toHaveBeenCalledWith({ fake: 'client' });
    expect(mockSignOut).toHaveBeenCalledWith({ fake: 'client' }, 'local');
    expect(alert).toHaveBeenLastCalledWith('Your account is deleted.');
    expect(mockForget).toHaveBeenCalledWith('user-1');
    // The sign-in gate sends a signed-out person to Welcome; the screen does not navigate itself.
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  describe('an Apple account', () => {
    const confirmDelete = () =>
      act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());

    beforeEach(() => {
      mockAppMetadata = { provider: 'apple', providers: ['apple'] };
    });

    it('passes Apple’s fresh code to the deletion', async () => {
      mockApple.mockResolvedValue('apple-code');
      await reachConfirmation();
      expect(mockApple).not.toHaveBeenCalled();
      await confirmDelete();
      expect(mockDelete).toHaveBeenCalledWith(
        { fake: 'client' },
        { appleAuthorizationCode: 'apple-code' },
      );
      expect(mockSignOut).toHaveBeenCalled();
    });

    it('also counts an Apple link on an account that began with email', async () => {
      mockAppMetadata = { provider: 'email', providers: ['email', 'apple'] };
      mockApple.mockResolvedValue('apple-code');
      await reachConfirmation();
      await confirmDelete();
      expect(mockDelete).toHaveBeenCalledWith(
        { fake: 'client' },
        { appleAuthorizationCode: 'apple-code' },
      );
    });

    it('cancelling Apple’s sheet deletes nothing, shows nothing and returns to idle', async () => {
      mockApple.mockResolvedValue('cancelled');
      await reachConfirmation();
      await confirmDelete();
      expect(mockDelete).not.toHaveBeenCalled();
      expect(mockSignOut).not.toHaveBeenCalled();
      expect(alert).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
      // Asking again works: the busy state was reset.
      await press('Delete my account');
      expect(alert).toHaveBeenCalledTimes(2);
    });

    it('a second tap while Apple’s sheet is open starts nothing new', async () => {
      let finish: (code: string) => void = () => {};
      mockApple.mockReturnValue(new Promise<string>((resolve) => (finish = resolve)));
      await reachConfirmation();
      const button = alertButton('Delete your account for good?', 'Delete');
      // Taps are not awaited: the first one stays pending on Apple's sheet.
      await act(async () => {
        void button.onPress?.();
        void button.onPress?.();
      });
      expect(mockApple).toHaveBeenCalledTimes(1);
      expect(mockDelete).not.toHaveBeenCalled();
      await act(async () => finish('apple-code'));
      expect(mockDelete).toHaveBeenCalledTimes(1);
      expect(mockApple).toHaveBeenCalledTimes(1);
    });

    it('deletes without a code when Apple fails or returns none', async () => {
      mockApple.mockResolvedValue(null);
      await reachConfirmation();
      await confirmDelete();
      expect(mockDelete).toHaveBeenCalledWith({ fake: 'client' });
      expect(mockSignOut).toHaveBeenCalled();
    });
  });

  it('an email account never opens the Apple sheet', async () => {
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(mockApple).not.toHaveBeenCalled();
    expect(mockDelete).toHaveBeenCalledWith({ fake: 'client' });
  });

  it('a double tap on Delete deletes once (the guard is in the handler, not the button)', async () => {
    let finish: (() => void) | undefined;
    mockDelete.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    await reachConfirmation();
    const del = alertButton('Delete your account for good?', 'Delete');
    await act(async () => {
      del.onPress?.();
      del.onPress?.();
    });
    expect(mockDelete).toHaveBeenCalledTimes(1);
    await act(async () => finish?.());
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('turns Back off while deleting, and on again if it fails', async () => {
    let fail: ((e: unknown) => void) | undefined;
    mockDelete.mockReturnValue(new Promise<void>((_, reject) => (fail = reject)));
    await reachConfirmation();
    await act(async () => {
      alertButton('Delete your account for good?', 'Delete').onPress?.();
    });
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(mockSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
    await act(async () => fail?.(new TypeError('Network request failed')));
    expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
    expect(mockSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
    expect(await screen.findByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('an old sign-in goes back to the first step with the fresh-code message', async () => {
    mockDelete.mockRejectedValue(new ApiError('old', 'reauth_required'));
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(await screen.findByText('For your safety, enter a new code first.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Email me a code' })).toBeOnTheScreen();
    expect(screen.queryByTestId('code-input')).toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('another failure shows its friendly copy and stays on the code step', async () => {
    mockDelete.mockRejectedValue(new TypeError('Network request failed'));
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(await screen.findByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeOnTheScreen();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('a lost response (the retry is refused as unknown but the account is gone) counts as deleted', async () => {
    mockDelete.mockRejectedValue(new ApiError('401', 'unknown'));
    mockCheck.mockResolvedValue('gone');
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(mockCheck).toHaveBeenCalledWith({ fake: 'client' });
    expect(mockSignOut).toHaveBeenCalledWith({ fake: 'client' }, 'local');
    expect(alert).toHaveBeenLastCalledWith('Your account is deleted.');
  });

  it('blocks the Android back button while deleting, and lets it through again after a failure', async () => {
    const remove = jest.fn();
    const add = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    let fail: ((e: unknown) => void) | undefined;
    mockDelete.mockReturnValue(new Promise<void>((_, reject) => (fail = reject)));
    await reachConfirmation();
    expect(add).not.toHaveBeenCalledWith('hardwareBackPress', expect.any(Function));
    await act(async () => {
      alertButton('Delete your account for good?', 'Delete').onPress?.();
    });
    const call = add.mock.calls.find((c) => c[0] === 'hardwareBackPress');
    expect(call?.[1](undefined as never)).toBe(true);
    await act(async () => fail?.(new TypeError('Network request failed')));
    expect(remove).toHaveBeenCalled();
    add.mockRestore();
  });

  it('two taps on Delete my account in one moment check the code once', async () => {
    let finish: (() => void) | undefined;
    mockVerify.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    await render(<DeleteAccount />);
    await press('Email me a code');
    await fireEvent.changeText(screen.getByTestId('code-input'), '123456');
    const button = screen.getByRole('button', { name: 'Delete my account' });
    await act(async () => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    expect(mockVerify).toHaveBeenCalledTimes(1);
    await act(async () => finish?.());
  });

  it('a lost response where only the session is gone signs out without saying it is deleted', async () => {
    mockDelete.mockRejectedValue(new ApiError('401', 'unknown'));
    mockCheck.mockResolvedValue('session_gone');
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(mockSignOut).toHaveBeenCalledWith({ fake: 'client' }, 'local');
    expect(alert).not.toHaveBeenCalledWith('Your account is deleted.');
  });

  it('forgets the device-check state even when signing out fails after the deletion', async () => {
    mockSignOut.mockRejectedValue(new TypeError('Network request failed'));
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(mockForget).toHaveBeenCalledWith('user-1');
  });

  it('forgets which cities were offered for sharing, even when signing out fails', async () => {
    mockSignOut.mockRejectedValue(new TypeError('Network request failed'));
    await AsyncStorage.setItem('share-prompted:user-1', '["Vancouver|BC|CA"]');
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(await AsyncStorage.getItem('share-prompted:user-1')).toBeNull();
  });

  it('clears the saved copies even when signing out fails after the deletion', async () => {
    await AsyncStorage.setItem('cache:v1:u1:profile', '{}');
    mockSignOut.mockRejectedValue(new TypeError('Network request failed'));
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(await AsyncStorage.getItem('cache:v1:u1:profile')).toBeNull();
  });

  it('if signing out fails after the deletion, Back is free again and it goes to Welcome', async () => {
    mockSignOut.mockRejectedValue(new TypeError('Network request failed'));
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(mockRouter.replace).toHaveBeenCalledWith('/welcome');
    expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
  });

  it('an unknown failure with the account still there shows the unknown copy', async () => {
    mockDelete.mockRejectedValue(new ApiError('boom', 'unknown'));
    mockCheck.mockResolvedValue('present');
    await reachConfirmation();
    await act(async () => alertButton('Delete your account for good?', 'Delete').onPress?.());
    expect(await screen.findByText('Something went wrong. Try again.')).toBeOnTheScreen();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('Resend code appears after 30 seconds and sends another code', async () => {
    jest.useFakeTimers();
    try {
      await render(<DeleteAccount />);
      await press('Email me a code');
      expect(screen.getByText('Resend in 0:30')).toBeOnTheScreen();
      expect(screen.queryByRole('link', { name: 'Resend code' })).toBeNull();
      await act(async () => jest.advanceTimersByTime(30_000));
      await fireEvent.press(screen.getByRole('link', { name: 'Resend code' }));
      expect(mockSend).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('Download my data first runs the same download', async () => {
    await render(<DeleteAccount />);
    await press('Download my data first');
    await act(async () => {});
    expect(mockExport).toHaveBeenCalledWith({ fake: 'client' }, 'https://finalmeal.app');
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('Download my data first shows the daily-limit copy', async () => {
    mockExport.mockRejectedValue(new ApiError('limit', 'export_limit'));
    await render(<DeleteAccount />);
    await press('Download my data first');
    expect(
      await screen.findByText('You’ve downloaded your data a few times today. Try again tomorrow.'),
    ).toBeOnTheScreen();
  });

  it('goes back', async () => {
    await render(<DeleteAccount />);
    await press('Back');
    expect(mockRouter.back).toHaveBeenCalled();
  });
});
