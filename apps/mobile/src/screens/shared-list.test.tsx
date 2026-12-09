import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Share } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import {
  ApiError,
  followUser,
  friendlyMessage,
  getSharedList,
  saveDish,
  saveList,
  unsaveDish,
  updateSharedList,
} from '@finalmeal/api';
import SharedList from '../../app/(app)/l/[slug]';
import { openDirections } from '../lib/directions';
import { clearFollowStates } from '../state/follow-store';
import { clearSaveStates } from '../state/save';
import { currentMapProps, emitMapEvent, resetMapMock, sentCommands } from '../test-support/map';
import { NOW, makeSharedListPicks, makeSharedListView } from '../test-support/shared-list';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  navigate: jest.fn(),
  canGoBack: jest.fn(() => true),
};
let mockParams: Record<string, string> = {};
let mockFocus: (() => void) | undefined;
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => {
    mockFocus = cb;
    jest.requireActual<typeof import('react')>('react').useEffect(cb, [cb]);
  },
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getSharedList: jest.fn(),
  saveList: jest.fn(),
  saveDish: jest.fn(),
  unsaveDish: jest.fn(),
  followUser: jest.fn(),
  unfollowUser: jest.fn(),
  updateSharedList: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
  getSupabase: () => ({ fake: 'client' }),
  resolveLocalUrl: (url: string) => url,
}));
let mockUserId: string | null = null;
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({ session: mockUserId ? { user: { id: mockUserId } } : null }),
}));
jest.mock('../lib/directions', () => ({ openDirections: jest.fn() }));

const mockGet = jest.mocked(getSharedList);
const mockSaveList = jest.mocked(saveList);
const mockSaveDish = jest.mocked(saveDish);
const mockUnsaveDish = jest.mocked(unsaveDish);
const mockFollow = jest.mocked(followUser);
const mockUpdate = jest.mocked(updateSharedList);
const mockDirections = jest.mocked(openDirections);
const client = { fake: 'client' };

async function show() {
  await render(<SharedList />);
  await act(async () => {});
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockUserId = null;
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  resetMapMock();
  clearFollowStates();
  clearSaveStates();
  mockParams = { slug: 'josies-vancouver' };
  mockRouter.canGoBack.mockReturnValue(true);
  mockFocus = undefined;
  mockGet.mockResolvedValue({ list: makeSharedListView(), picks: makeSharedListPicks() });
  mockSaveList.mockResolvedValue(7);
  mockSaveDish.mockResolvedValue(undefined);
  mockUnsaveDish.mockResolvedValue(undefined);
  mockFollow.mockResolvedValue('active');
  mockDirections.mockResolvedValue(undefined);
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
});
afterEach(() => jest.useRealTimers());

describe('a shared list (someone else’s)', () => {
  it('shows who shared it, the title, Live, the counts and the note', async () => {
    await show();
    expect(mockGet).toHaveBeenCalledWith(client, 'josies-vancouver');
    expect(screen.getByText('@josiehamilton')).toBeOnTheScreen();
    expect(screen.getByText(/Shared by/)).toBeOnTheScreen();
    expect(screen.getByText('Josie’s Vancouver')).toBeOnTheScreen();
    expect(screen.getByText('Live')).toBeOnTheScreen();
    expect(screen.getByText('8 picks at 6 spots · updated 2 days ago')).toBeOnTheScreen();
    expect(screen.getByText('“Kin Kao first. Trust me.”')).toBeOnTheScreen();
  });

  it('opens the owner’s profile from the handle', async () => {
    await show();
    await fireEvent.press(screen.getByText('@josiehamilton'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/u/u-josie');
  });

  it('shows no note card when there is no note', async () => {
    mockGet.mockResolvedValue({
      list: makeSharedListView({ note: null }),
      picks: makeSharedListPicks(),
    });
    await show();
    expect(screen.queryByTestId('list-note')).toBeNull();
  });

  it('groups the dishes by restaurant, each with directions', async () => {
    await show();
    const groups = screen.getAllByTestId('restaurant-group');
    expect(groups).toHaveLength(6);
    for (const name of ['Skewers', 'Marutama', 'Kin Kao']) {
      expect(screen.getByText(name)).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: `Directions to ${name}` })).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Directions to Marutama' }));
    expect(mockDirections).toHaveBeenCalledWith(expect.objectContaining({ name: 'Marutama' }));
  });

  it('never asks for the phone’s position or shows a distance', async () => {
    await show();
    expect(screen.queryByText(/\d\s?(km|m)\b/)).toBeNull();
  });

  it('opens a dish that can be opened', async () => {
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Tonkotsu Ramen' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/pick/h1');
  });

  it('toggles a dish’s bookmark through the save API', async () => {
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Save Tonkotsu Ramen' }));
    expect(mockSaveDish).toHaveBeenCalledWith(client, makeSharedListPicks()[1]!.dish.id, 'h1');
    expect(await screen.findByRole('button', { name: 'Unsave Tonkotsu Ramen' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save all 6' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Unsave Pork Gyro' }));
    expect(mockUnsaveDish).toHaveBeenCalled();
  });

  it('follows the owner from the footer', async () => {
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Follow Josie' }));
    expect(mockFollow).toHaveBeenCalledWith(client, 'u-josie');
    expect(await screen.findByRole('button', { name: 'Following' })).toBeOnTheScreen();
  });

  it('hides Follow when the viewer already follows the owner', async () => {
    mockGet.mockResolvedValue({
      list: makeSharedListView({ followState: 'active' }),
      picks: makeSharedListPicks(),
    });
    await show();
    expect(screen.queryByRole('button', { name: /^Follow/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Save all 7' })).toBeOnTheScreen();
  });

  it('saves everything not yet saved, then says All saved', async () => {
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Save all 7' }));
    expect(mockSaveList).toHaveBeenCalledWith(client, 'josies-vancouver');
    const done = await screen.findByRole('button', { name: 'All saved' });
    expect(done).toBeDisabled();
    expect(screen.getAllByRole('button', { name: /^Unsave / })).toHaveLength(8);
  });

  it('shows friendly copy when Save all fails, and lets you try again', async () => {
    mockSaveList.mockRejectedValueOnce(new ApiError('network', 'x'));
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Save all 7' }));
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Save all 7' }));
    expect(await screen.findByRole('button', { name: 'All saved' })).toBeOnTheScreen();
  });

  it('says All saved from the start when every dish is saved', async () => {
    mockGet.mockResolvedValue({
      list: makeSharedListView(),
      picks: makeSharedListPicks({ saved: true }),
    });
    await show();
    expect(screen.getByRole('button', { name: 'All saved' })).toBeDisabled();
  });

  it('opens the share sheet from the header', async () => {
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Share this list' }));
    expect(Share.share).toHaveBeenCalledWith({
      message: 'Josie’s Vancouver on Final Meal: https://finalmeal.app/l/josies-vancouver',
    });
  });
});

describe('a private owner’s list', () => {
  it('has rows that are not buttons, and Follow becomes Requested', async () => {
    mockGet.mockResolvedValue({
      list: makeSharedListView({
        title: 'Priya’s picks',
        owner: {
          id: 'u-priya',
          username: 'priya',
          displayName: 'Priya Shah',
          avatarUrl: null,
          isPrivate: true,
        },
      }),
      picks: makeSharedListPicks({ canOpen: false }),
    });
    mockFollow.mockResolvedValue('requested');
    await show();
    expect(screen.queryByRole('button', { name: 'Tonkotsu Ramen' })).toBeNull();
    expect(screen.getByText('Tonkotsu Ramen')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Follow Priya' }));
    expect(await screen.findByRole('button', { name: 'Requested' })).toBeOnTheScreen();
  });
});

describe('the map view', () => {
  it('shows a non-interactive map in the list view that opens the map when tapped', async () => {
    await show();
    expect(screen.getByTestId('shared-list-mini-map')).toBeOnTheScreen();
    expect(currentMapProps().dragPan).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Show the map' }));
    expect(screen.getByRole('tab', { name: 'Map' })).toBeSelected();
    expect(screen.queryByTestId('shared-list-mini-map')).toBeNull();
  });

  it('shows the full map with six pins, a pin’s place and a map tap clears it', async () => {
    await show();
    await fireEvent.press(screen.getByRole('tab', { name: 'Map' }));
    expect(screen.getByTestId('shared-list-map')).toBeOnTheScreen();
    expect(currentMapProps().dragPan).toBe(true);
    await emitMapEvent({ type: 'ready' });
    const set = sentCommands().filter((c) => c.type === 'setPins');
    const pins = (set[set.length - 1] as { pins: unknown[] }).pins;
    expect(pins).toHaveLength(6);
    await emitMapEvent({ type: 'pinPress', id: 'pl-marutama' });
    const card = screen.getByTestId('shared-list-pin-card');
    expect(within(card).getByText('Marutama')).toBeOnTheScreen();
    expect(within(card).getByText('Tonkotsu Ramen')).toBeOnTheScreen();
    await emitMapEvent({ type: 'mapPress' });
    expect(screen.queryByTestId('shared-list-pin-card')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'List' }));
    expect(screen.getAllByTestId('restaurant-group')).toHaveLength(6);
  });
});

describe('your own list', () => {
  const own = (overrides = {}) =>
    mockGet.mockResolvedValue({
      list: makeSharedListView({ viewerIsOwner: true, followState: null, ...overrides }),
      picks: makeSharedListPicks(),
    });

  it('has Edit list and Share, and no Follow or Save all', async () => {
    own();
    await show();
    expect(screen.queryByRole('button', { name: /^Save all|^All saved|^Follow/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit list' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/lists/l1/edit');
    await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
    expect(Share.share).toHaveBeenCalledTimes(1);
  });

  it('says the link is off and turns it back on', async () => {
    own({ isActive: false });
    mockUpdate.mockResolvedValue({} as never);
    await show();
    expect(screen.getByText('This link is off. Only you can see this list.')).toBeOnTheScreen();
    expect(screen.queryByText('Live')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Share this list' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit list' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Turn link on' }));
    expect(mockUpdate).toHaveBeenCalledWith(client, 'l1', { isActive: true });
    await act(async () => {});
    expect(screen.queryByText('This link is off. Only you can see this list.')).toBeNull();
    expect(screen.getByText('Live')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Share this list' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Share' })).toBeOnTheScreen();
  });

  it('shows friendly copy when turning the link on fails', async () => {
    own({ isActive: false });
    mockUpdate.mockRejectedValueOnce(new ApiError('network', 'x'));
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Turn link on' }));
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    expect(screen.getByText('This link is off. Only you can see this list.')).toBeOnTheScreen();
  });
});

describe('other states', () => {
  it('says so when the list is not available, and goes back', async () => {
    mockGet.mockResolvedValue(null);
    await show();
    expect(screen.getByText('This list isn’t available.')).toBeOnTheScreen();
    expect(screen.getByText('The link may have been turned off.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Share this list' })).toBeNull();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Back' }).at(-1)!);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('shows friendly copy with Try again after an error, and recovers', async () => {
    mockGet.mockRejectedValueOnce(new ApiError('network', 'x'));
    await show();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await act(async () => {});
    expect(screen.getByText('Josie’s Vancouver')).toBeOnTheScreen();
  });

  it('says there are no picks yet for an empty list', async () => {
    mockGet.mockResolvedValue({
      list: makeSharedListView({ pickCount: 0, placeCount: 0 }),
      picks: [],
    });
    await show();
    expect(screen.getByText('No picks here yet.')).toBeOnTheScreen();
    expect(screen.getByText('New picks join automatically.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Save all/ })).toBeNull();
  });
});

describe('fix round 1', () => {
  it.each([['a'.repeat(61)], ['../x'], ['%00'], ['ab']])(
    'never asks the server about the slug %p',
    async (slug) => {
      mockParams = { slug };
      await show();
      expect(mockGet).not.toHaveBeenCalled();
      expect(screen.getByText('This list isn’t available.')).toBeOnTheScreen();
    },
  );

  it('goes back when it can, and to the root on a cold open', async () => {
    mockGet.mockResolvedValue(null);
    await show();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Back' })[1]!);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    mockRouter.canGoBack.mockReturnValue(false);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Back' })[1]!);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Back' })[0]!);
    expect(mockRouter.replace).toHaveBeenCalledTimes(2);
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('shows the list as it is now when you come back from Edit list', async () => {
    mockGet.mockResolvedValue({
      list: makeSharedListView({ viewerIsOwner: true, followState: null }),
      picks: makeSharedListPicks(),
    });
    await show();
    expect(screen.getByText('Josie’s Vancouver')).toBeOnTheScreen();
    expect(mockGet).toHaveBeenCalledTimes(1);
    mockGet.mockResolvedValue({
      list: makeSharedListView({
        viewerIsOwner: true,
        followState: null,
        title: 'Renamed',
        isActive: false,
      }),
      picks: makeSharedListPicks(),
    });
    await act(async () => {
      mockFocus!();
    });
    expect(mockGet).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Renamed')).toBeOnTheScreen();
    expect(screen.getByText('This link is off. Only you can see this list.')).toBeOnTheScreen();
  });

  it('shows no save bookmark on your own dishes', async () => {
    mockGet.mockResolvedValue({
      list: makeSharedListView({ viewerIsOwner: true, followState: null }),
      picks: makeSharedListPicks(),
    });
    await show();
    expect(screen.queryByRole('button', { name: /^(Save|Unsave) / })).toBeNull();
  });

  it('shows friendly copy when directions cannot open', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockDirections.mockRejectedValue(new Error('no app'));
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Directions to Marutama' }));
    await act(async () => {});
    expect(alert).toHaveBeenCalledWith(friendlyMessage(null));
  });
});

describe('a shared list offline', () => {
  const OFFLINE = 'You’re offline. Showing what you saw last.';
  beforeEach(() => {
    mockUserId = 'A';
  });

  async function openOnceOnline() {
    const view = await render(<SharedList />);
    await act(async () => {});
    await view.unmount();
  }

  it('shows the saved list and the banner when it cannot be reached', async () => {
    await openOnceOnline();
    mockGet.mockRejectedValue(new TypeError('Network request failed'));
    await show();
    expect(screen.getByText('Josie’s Vancouver')).toBeOnTheScreen();
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
  });

  it('hides the banner once the list loads again', async () => {
    await openOnceOnline();
    mockGet.mockRejectedValueOnce(new TypeError('Network request failed'));
    await show();
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
    // Coming back to the screen asks again.
    await act(async () => {
      mockFocus?.();
    });
    expect(screen.queryByText(OFFLINE)).toBeNull();
  });

  it('shows the existing error without a saved copy', async () => {
    mockGet.mockRejectedValue(new TypeError('Network request failed'));
    await show();
    expect(screen.getByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    expect(screen.queryByText(OFFLINE)).toBeNull();
  });

  it('shows the existing error for a failure that is not the network, even with a saved copy', async () => {
    await openOnceOnline();
    mockGet.mockRejectedValue(new Error('boom'));
    await show();
    expect(screen.queryByText(OFFLINE)).toBeNull();
    expect(screen.queryByText('Josie’s Vancouver')).toBeNull();
  });

  it('drops the saved copy of a list that is now turned off or blocked', async () => {
    await openOnceOnline();
    mockGet.mockResolvedValue(null as never);
    await show();
    expect(screen.getByText('This list isn’t available.')).toBeOnTheScreen();
    expect(await AsyncStorage.getItem('cache:v1:A:list:josies-vancouver')).toBeNull();
    mockGet.mockRejectedValue(new TypeError('Network request failed'));
    await show();
    expect(screen.queryByText(OFFLINE)).toBeNull();
    expect(screen.queryByText('Josie’s Vancouver')).toBeNull();
  });

  it('pulling to refresh while offline asks again and hides the banner on success', async () => {
    await openOnceOnline();
    mockGet.mockRejectedValueOnce(new TypeError('Network request failed'));
    await show();
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
    mockGet.mockClear();
    await act(async () => {
      screen.getByTestId('shared-list-scroll').props.refreshControl.props.onRefresh();
    });
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(OFFLINE)).toBeNull();
  });

  it('keeps only five saved lists', async () => {
    for (const slug of ['list-a', 'list-b', 'list-c', 'list-d', 'list-e', 'list-f']) {
      mockParams = { slug };
      jest.setSystemTime(Date.now() + 60_000);
      await openOnceOnline();
    }
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('cache:v1:A:list:'));
    expect(keys).toHaveLength(5);
    expect(keys).not.toContain('cache:v1:A:list:list-a');
  });
});
