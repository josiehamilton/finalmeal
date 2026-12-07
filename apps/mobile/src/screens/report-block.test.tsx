import { Alert } from 'react-native';
import type { AlertButton } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  ApiError,
  blockUser,
  friendlyMessage,
  getMyPicks,
  getPickDetail,
  getProfile,
  getProfilePicks,
  getSharedList,
  reportContent,
} from '@finalmeal/api';
import OtherProfile from '../../app/(app)/u/[id]';
import PickDetail from '../../app/(app)/pick/[id]';
import SharedList from '../../app/(app)/l/[slug]';
import { PLACE } from '../test-support/add-dish';
import { makeAlli } from '../test-support/people';
import { makeProfile } from '../test-support/profile';
import { makePickDetail } from '../test-support/saves';
import { resetMapMock } from '../test-support/map';
import { makeSharedListPicks, makeSharedListView } from '../test-support/shared-list';
import { clearFollowStates } from '../state/follow-store';
import { clearSaveStates } from '../state/save';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  navigate: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => '/pick/pk-mike',
  Redirect: () => null,
  useFocusEffect: (cb: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]);
  },
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getProfile: jest.fn(),
  getProfilePicks: jest.fn(),
  getMyPicks: jest.fn(),
  getPickDetail: jest.fn(),
  getSharedList: jest.fn(),
  reportContent: jest.fn(),
  blockUser: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
  getSupabase: () => ({ fake: 'client' }),
  resolveLocalUrl: (url: string) => url,
}));
let mockMe = makeProfile({ id: 'u1' });
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({ session: {}, profile: mockMe, loading: false, error: null }),
}));

const CLIENT = { fake: 'client' };
const mockReport = jest.mocked(reportContent);
const mockBlock = jest.mocked(blockUser);

const ARI = makeAlli({ id: 'u-ari', username: 'arimitchell', displayName: 'Ari Mitchell' });

async function settle() {
  await act(async () => {});
}
async function openMenu() {
  await fireEvent.press(screen.getByRole('button', { name: 'More options' }));
}
async function openProfileReport() {
  await render(<OtherProfile />);
  await settle();
  await openMenu();
  await fireEvent.press(screen.getByRole('button', { name: 'Report @arimitchell' }));
}

/** The Alert that was just shown, and its button by label. */
function lastAlert() {
  const call = jest.mocked(Alert.alert).mock.calls.at(-1)!;
  const buttons = (call[2] ?? []) as AlertButton[];
  return { title: call[0], message: call[1], buttons };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  resetMapMock();
  clearFollowStates();
  clearSaveStates();
  mockMe = makeProfile({ id: 'u1' });
  mockRouter.canGoBack.mockReturnValue(true);
  mockParams = { id: 'u-ari' };
  jest.mocked(getProfile).mockResolvedValue(ARI);
  jest.mocked(getProfilePicks).mockResolvedValue([]);
  jest.mocked(getMyPicks).mockResolvedValue([]);
  mockReport.mockResolvedValue(undefined);
  mockBlock.mockResolvedValue(undefined);
});

describe('More options on a profile', () => {
  it('opens Report @arimitchell and Block @arimitchell', async () => {
    await render(<OtherProfile />);
    await settle();
    await openMenu();
    expect(screen.getByRole('button', { name: 'Report @arimitchell' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Block @arimitchell' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeOnTheScreen();
  });

  it('is not there on your own profile', async () => {
    mockParams = { id: 'u1' };
    await render(<OtherProfile />);
    await settle();
    expect(screen.queryByRole('button', { name: 'More options' })).toBeNull();
  });
});

describe('the report sheet', () => {
  it('keeps Send report off until a reason is chosen, then sends once even on a double tap', async () => {
    await openProfileReport();
    expect(screen.getByText('Report @arimitchell')).toBeOnTheScreen();
    expect(screen.getByText('Reports are private. Nobody is told who sent them.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send report' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Spam or fake' }));
    expect(screen.getByRole('radio', { name: 'Spam or fake' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Send report' })).toBeEnabled();

    let release: () => void = () => {};
    mockReport.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    const send = screen.getByRole('button', { name: 'Send report' });
    await fireEvent.press(send);
    await fireEvent.press(send);
    expect(mockReport).toHaveBeenCalledTimes(1);
    expect(mockReport).toHaveBeenCalledWith(CLIENT, {
      targetType: 'profile',
      targetId: 'u-ari',
      reason: 'spam',
      details: null,
    });
    await act(async () => release());
    expect(screen.getByText('Thanks for telling us.')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'We’ll take a look. You can also block @arimitchell so you never see each other.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Done' })).toBeOnTheScreen();
  });

  it('sends the details when given', async () => {
    await openProfileReport();
    await fireEvent.press(screen.getByRole('radio', { name: 'Harassment or bullying' }));
    await fireEvent.changeText(screen.getByPlaceholderText('Add details (optional)'), 'Keeps messaging me');
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await settle();
    expect(mockReport).toHaveBeenCalledWith(CLIENT, {
      targetType: 'profile',
      targetId: 'u-ari',
      reason: 'harassment',
      details: 'Keeps messaging me',
    });
  });

  it('counts the details after 400 characters', async () => {
    await openProfileReport();
    const field = screen.getByPlaceholderText('Add details (optional)');
    await fireEvent.changeText(field, 'a'.repeat(399));
    expect(screen.queryByText('399/500')).toBeNull();
    await fireEvent.changeText(field, 'a'.repeat(401));
    expect(screen.getByText('401/500')).toBeOnTheScreen();
  });

  it('shows the friendly copy for report_limit and stays on the form', async () => {
    mockReport.mockRejectedValue(new ApiError('limit', 'report_limit'));
    await openProfileReport();
    await fireEvent.press(screen.getByRole('radio', { name: 'Spam or fake' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await settle();
    expect(screen.getByText('You’ve sent a lot of reports today. Try again tomorrow.')).toBeOnTheScreen();
    expect(screen.queryByText('Thanks for telling us.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Send report' })).toBeEnabled();
  });

  it('shows the friendly copy for a thing that is gone', async () => {
    mockReport.mockRejectedValue(new ApiError('gone', 'report_target_unavailable'));
    await openProfileReport();
    await fireEvent.press(screen.getByRole('radio', { name: 'Something else' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await settle();
    expect(screen.getByText('That isn’t available any more.')).toBeOnTheScreen();
  });

  it('closes with Done', async () => {
    await openProfileReport();
    await fireEvent.press(screen.getByRole('radio', { name: 'Spam or fake' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByText('Thanks for telling us.')).toBeNull();
  });

  it('offers Block from the done step, with the same confirm', async () => {
    await openProfileReport();
    await fireEvent.press(screen.getByRole('radio', { name: 'Spam or fake' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await settle();
    await fireEvent.press(screen.getByRole('button', { name: 'Block @arimitchell' }));
    const { title, message, buttons } = lastAlert();
    expect(title).toBe('Block @arimitchell?');
    expect(message).toBe(
      'You won’t see each other’s profiles, picks or lists, and any follows between you end. They won’t be told.',
    );
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Block']);
    expect(buttons[1]!.style).toBe('destructive');
  });
});

describe('blocking from a profile', () => {
  async function pressBlock() {
    await render(<OtherProfile />);
    await settle();
    await openMenu();
    await fireEvent.press(screen.getByRole('button', { name: 'Block @arimitchell' }));
    return lastAlert();
  }

  it('asks first, with the exact copy', async () => {
    const { title, message, buttons } = await pressBlock();
    expect(title).toBe('Block @arimitchell?');
    expect(message).toBe(
      'You won’t see each other’s profiles, picks or lists, and any follows between you end. They won’t be told.',
    );
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Block']);
    expect(mockBlock).not.toHaveBeenCalled();
  });

  it('Block calls blockUser and goes back', async () => {
    const { buttons } = await pressBlock();
    await act(async () => {
      buttons[1]!.onPress?.();
    });
    expect(mockBlock).toHaveBeenCalledWith(CLIENT, 'u-ari');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('goes to the Feed when there is no history', async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    const { buttons } = await pressBlock();
    await act(async () => {
      buttons[1]!.onPress?.();
    });
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith('/(app)/feed');
  });

  it('blocks once on a double tap', async () => {
    const { buttons } = await pressBlock();
    let release: () => void = () => {};
    mockBlock.mockReturnValue(new Promise<void>((resolve) => (release = resolve)));
    await act(async () => {
      buttons[1]!.onPress?.();
      buttons[1]!.onPress?.();
    });
    await act(async () => release());
    expect(mockBlock).toHaveBeenCalledTimes(1);
  });

  it('shows the friendly copy and stays when blocking fails', async () => {
    mockBlock.mockRejectedValue(new ApiError('boom', 'network'));
    const { buttons } = await pressBlock();
    await act(async () => {
      buttons[1]!.onPress?.();
    });
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(lastAlert().title).toBe(friendlyMessage(new ApiError('boom', 'network')));
  });
});

describe('More options on a pick', () => {
  beforeEach(() => {
    mockParams = { id: 'pk-mike' };
    jest.mocked(getPickDetail).mockResolvedValue(makePickDetail());
  });

  it('offers Report this pick and Block, but not Report this spot for an Overture place', async () => {
    await render(<PickDetail />);
    await settle();
    await openMenu();
    expect(screen.getByRole('button', { name: 'Report this pick' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Block @mikebrennan' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Report this spot' })).toBeNull();
  });

  it('reports the pick', async () => {
    await render(<PickDetail />);
    await settle();
    await openMenu();
    await fireEvent.press(screen.getByRole('button', { name: 'Report this pick' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Offensive or hateful' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await settle();
    expect(mockReport).toHaveBeenCalledWith(CLIENT, {
      targetType: 'pick',
      targetId: 'pk-mike',
      reason: 'offensive',
      details: null,
    });
    expect(
      screen.getByText(
        'We’ll take a look. You can also block @mikebrennan so you never see each other.',
      ),
    ).toBeOnTheScreen();
  });

  it('offers Report this spot for a custom spot and reports the place', async () => {
    const base = makePickDetail();
    jest.mocked(getPickDetail).mockResolvedValue(
      makePickDetail({
        pick: { ...base.pick, place: { ...base.pick.place, id: 'p-custom', source: 'custom' } },
      }),
    );
    await render(<PickDetail />);
    await settle();
    await openMenu();
    await fireEvent.press(screen.getByRole('button', { name: 'Report this spot' }));
    expect(screen.getByText('Report this spot')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Spam or fake' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await settle();
    expect(mockReport).toHaveBeenCalledWith(CLIENT, {
      targetType: 'place',
      targetId: 'p-custom',
      reason: 'spam',
      details: null,
    });
  });

  it('has no More options on your own pick', async () => {
    jest.mocked(getPickDetail).mockResolvedValue(
      makePickDetail({ isMine: true, pick: { ...makePickDetail().pick, place: PLACE } }),
    );
    await render(<PickDetail />);
    await settle();
    expect(screen.queryByRole('button', { name: 'More options' })).toBeNull();
  });
});

describe('More options on a shared list', () => {
  beforeEach(() => {
    mockParams = { slug: 'josies-vancouver' };
    jest.mocked(getSharedList).mockResolvedValue({
      list: makeSharedListView(),
      picks: makeSharedListPicks(),
    });
  });

  it('offers Report this list and Block to Mike, and reports the list', async () => {
    await render(<SharedList />);
    await settle();
    await openMenu();
    expect(screen.getByRole('button', { name: 'Block @josiehamilton' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Report this list' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Spam or fake' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await settle();
    expect(mockReport).toHaveBeenCalledWith(CLIENT, {
      targetType: 'list',
      targetId: 'l1',
      reason: 'spam',
      details: null,
    });
  });

  it('has no More options on your own list', async () => {
    jest.mocked(getSharedList).mockResolvedValue({
      list: makeSharedListView({ viewerIsOwner: true, followState: null }),
      picks: makeSharedListPicks(),
    });
    await render(<SharedList />);
    await settle();
    expect(screen.queryByRole('button', { name: 'More options' })).toBeNull();
  });
});
