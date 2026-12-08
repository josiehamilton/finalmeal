import { fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { signOut } from '@finalmeal/api';
import Name from '../../app/(onboarding)/name';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]),
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  signOut: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
let mockProvider: string | undefined = 'email';
let mockProviders: string[] | undefined;
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({
    session: { user: { app_metadata: { provider: mockProvider, providers: mockProviders } } },
  }),
}));
const mockSignOut = jest.mocked(signOut);

const cta = () => screen.getByRole('button', { name: 'Continue' });

describe('Name step', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockProvider = 'email';
    mockProviders = undefined;
    mockRouter.canGoBack.mockReturnValue(false);
    mockSignOut.mockResolvedValue(undefined);
  });

  it('shows the title and subtitle', async () => {
    await render(<Name />);
    expect(screen.getByText('What should we call you?')).toBeOnTheScreen();
    expect(screen.getByText('This shows on your profile and on every pick.')).toBeOnTheScreen();
  });

  it('starts empty without a name from Apple', async () => {
    await render(<Name />);
    expect(screen.getByLabelText('First name').props.value).toBe('');
    expect(screen.getByLabelText('Last name').props.value).toBe('');
  });

  it('starts with the name Apple gave, and lets it be edited', async () => {
    mockParams = { first: 'Josie', last: 'Hamilton' };
    await render(<Name />);
    expect(screen.getByLabelText('First name').props.value).toBe('Josie');
    expect(screen.getByLabelText('Last name').props.value).toBe('Hamilton');
    expect(cta()).toBeEnabled();
    await fireEvent.changeText(screen.getByLabelText('Last name'), 'H');
    await fireEvent.press(cta());
    expect(mockRouter.push).toHaveBeenCalledWith('/username?name=Josie%20H');
  });

  it('keeps Continue disabled while the first name is empty', async () => {
    await render(<Name />);
    expect(cta()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Last name'), 'Hamilton');
    expect(cta()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('First name'), '   ');
    expect(cta()).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('First name'), 'Josie');
    expect(cta()).toBeEnabled();
  });

  it('passes "first last" on to the username step', async () => {
    await render(<Name />);
    await fireEvent.changeText(screen.getByLabelText('First name'), ' Josie ');
    await fireEvent.changeText(screen.getByLabelText('Last name'), ' Hamilton ');
    await fireEvent.press(cta());
    expect(mockRouter.push).toHaveBeenCalledWith('/username?name=Josie%20Hamilton');
  });

  it('works with a first name only', async () => {
    await render(<Name />);
    await fireEvent.changeText(screen.getByLabelText('First name'), 'Josie');
    await fireEvent.press(cta());
    expect(mockRouter.push).toHaveBeenCalledWith('/username?name=Josie');
  });

  it('caps the display name at 60 characters', async () => {
    await render(<Name />);
    await fireEvent.changeText(screen.getByLabelText('First name'), 'a'.repeat(50));
    await fireEvent.changeText(screen.getByLabelText('Last name'), 'b'.repeat(50));
    await fireEvent.press(cta());
    const href = mockRouter.push.mock.calls[0]?.[0] as string;
    const name = decodeURIComponent(href.split('name=')[1] ?? '');
    expect(name).toHaveLength(60);
  });

  it('does not split an emoji when it caps the name at 60 characters', async () => {
    await render(<Name />);
    // 61 characters in all; the 60th is an emoji (two UTF-16 units) that a plain slice(0, 60)
    // would cut in half.
    await fireEvent.changeText(screen.getByLabelText('First name'), 'a'.repeat(30));
    await fireEvent.changeText(screen.getByLabelText('Last name'), `${'b'.repeat(28)}🍜🍜`);
    await fireEvent.press(cta());
    const href = mockRouter.push.mock.calls[0]?.[0] as string;
    const name = decodeURIComponent(href.split('name=')[1] ?? '');
    expect(Array.from(name)).toHaveLength(60);
    expect(name.endsWith('b🍜')).toBe(true);
    expect(name).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });

  it('pushes only once when return is pressed twice', async () => {
    await render(<Name />);
    await fireEvent.changeText(screen.getByLabelText('First name'), 'Josie');
    await fireEvent(screen.getByLabelText('Last name'), 'submitEditing');
    await fireEvent(screen.getByLabelText('Last name'), 'submitEditing');
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('signs out on this device and starts over at the email step when Back is pressed', async () => {
    await render(<Name />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/email');
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalledWith({ fake: 'client' }, 'local');
  });

  it('returns to the Email screen already in the history instead of adding a second one', async () => {
    mockRouter.canGoBack.mockReturnValue(true); // Welcome and Email are behind this screen
    await render(<Name />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/email');
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalledWith({ fake: 'client' }, 'local');
  });

  it('still starts over at the email step when signing out fails', async () => {
    mockSignOut.mockRejectedValue(new Error('boom'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await render(<Name />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/email');
    warn.mockRestore();
  });

  it('treats the Android back button like Back', async () => {
    let handler: (...args: never[]) => boolean | null | undefined = () => false;
    const add = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, cb) => {
      handler = cb;
      return { remove: jest.fn() };
    });
    await render(<Name />);
    expect(handler()).toBe(true);
    expect(mockRouter.replace).toHaveBeenCalledWith('/email');
    expect(mockSignOut).toHaveBeenCalledWith({ fake: 'client' }, 'local');
    add.mockRestore();
  });

  it.each(['apple', 'google'])(
    'goes back to Welcome, not Email, after a %s sign-up',
    async (provider) => {
      mockProvider = provider;
      mockRouter.canGoBack.mockReturnValue(true);
      await render(<Name />);
      await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
      expect(mockRouter.replace).toHaveBeenCalledWith('/welcome');
      expect(mockRouter.dismissTo).not.toHaveBeenCalled();
      expect(mockSignOut).toHaveBeenCalledWith({ fake: 'client' }, 'local');
    },
  );

  it('reads the providers list too: an account linked with Apple goes back to Welcome', async () => {
    mockProvider = 'email';
    mockProviders = ['email', 'apple'];
    mockRouter.canGoBack.mockReturnValue(true);
    await render(<Name />);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/welcome');
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
});
