import * as Clipboard from 'expo-clipboard';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Share } from 'react-native';
import { ApiError, friendlyMessage, getMyLists, getMyPicks, shareList } from '@finalmeal/api';
import type { OwnedList } from '@finalmeal/api';
import { encodeListFilter, filterForChip } from '@finalmeal/core';
import type { ListFilter } from '@finalmeal/core';
import ShareHub from '../../app/(app)/share/index';
import ShareListScreen from '../../app/(app)/share/list';
import { makeProfile } from '../test-support/profile';
import { seedPicks } from '../test-support/seed-picks';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/share',
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getMyPicks: jest.fn(),
  getMyLists: jest.fn(),
  shareList: jest.fn(),
}));
jest.mock('@finalmeal/core', () => {
  const actual = jest.requireActual('@finalmeal/core');
  return { ...actual, filterForChip: jest.fn(actual.filterForChip) };
});
jest.mock('../lib/supabase', () => ({
  getSupabase: () => ({ fake: 'client' }),
  resolveLocalUrl: (url: string) => url,
}));
let mockProfile = makeProfile();
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({ session: {}, profile: mockProfile, loading: false, error: null }),
}));
const mockGetPicks = jest.mocked(getMyPicks);
const mockGetLists = jest.mocked(getMyLists);
const mockShare = jest.mocked(shareList);
const mockCopy = jest.mocked(Clipboard.setStringAsync);

const VANCOUVER: ListFilter = { scope: 'custom', cities: ['Vancouver|BC|CA'] };
const LINK = 'https://finalmeal.app/l/josies-vancouver';
const f = (filter: ListFilter) => encodeListFilter(filter);

function ownedList(overrides: Partial<OwnedList> = {}): OwnedList {
  return {
    id: 'l1',
    slug: 'josies-vancouver',
    title: 'Josie’s Vancouver',
    note: null,
    filter: VANCOUVER,
    isActive: true,
    pickCount: 8,
    placeCount: 6,
    finalCount: 1,
    updatedAt: '2026-11-20T00:00:00Z',
    createdAt: '2026-11-20T00:00:00Z',
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.EXPO_PUBLIC_LINK_ORIGIN;
  mockParams = {};
  mockProfile = makeProfile();
  mockGetPicks.mockResolvedValue(seedPicks());
  mockGetLists.mockResolvedValue([]);
  mockShare.mockResolvedValue(ownedList());
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
});

describe('Share hub', () => {
  it('asks what you are sharing and offers your five and everything', async () => {
    await render(<ShareHub />);
    expect(await screen.findByText('What are you sharing?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Send a link to the list that fits. Links stay live, so new picks show up for whoever has it.',
      ),
    ).toBeOnTheScreen();
    expect(await screen.findByText('Your five')).toBeOnTheScreen();
    expect(screen.getByText('17 picks · 7 cities')).toBeOnTheScreen();
  });

  it('lists the top cities, food types and tags with their counts', async () => {
    await render(<ShareHub />);
    expect(await screen.findByRole('button', { name: 'Vancouver 8' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tokyo 3' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'New York 2' })).toBeOnTheScreen();
    // Up to six cities, busiest first; the seventh is behind +1 more.
    expect(screen.getByRole('button', { name: 'Portland 1' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '+1 more' })).toBeOnTheScreen();
    // Cities, food types and tags each have more than they show.
    expect(screen.getAllByRole('button', { name: /^\+\d+ more$/ })).toHaveLength(3);
    expect(screen.getByRole('button', { name: '+4 more' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sushi 4' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Noodles 3' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Thai 2' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Bakery 1' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Gluten-free 6' })).toBeOnTheScreen();
    expect(screen.getByText('Your picks by city')).toBeOnTheScreen();
    expect(screen.getByText('By food type')).toBeOnTheScreen();
    expect(screen.getByText('By tag')).toBeOnTheScreen();
  });

  it('opens your lists from See all and from +n more', async () => {
    await render(<ShareHub />);
    await screen.findByText('Your five');
    expect(screen.getAllByText('See all')).toHaveLength(3);
    await fireEvent.press(screen.getAllByText('See all')[0]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/lists');
    await fireEvent.press(screen.getAllByRole('button', { name: '+4 more' })[0]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith('/lists');
  });

  it('opens Share a list for Final Meal, Everything and a chip', async () => {
    await render(<ShareHub />);
    await fireEvent.press(await screen.findByText('Final Meal'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/share/list',
      params: { f: f({ scope: 'final_five' }) },
    });
    await fireEvent.press(screen.getByText('Everything'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/share/list',
      params: { f: f({ scope: 'everything' }) },
    });
    const sushi = filterForChip(
      { kind: 'tag', value: 'sushi', label: 'Sushi', count: 4, tagKind: 'food_type' },
      seedPicks(),
    )!;
    await fireEvent.press(screen.getByRole('button', { name: 'Sushi 4' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/share/list',
      params: { f: f(sushi) },
    });
  });

  it('shows your picks by city first, above the Final Meal and Everything cards', async () => {
    await render(<ShareHub />);
    const heading = await screen.findByText('Your picks by city');
    expect(screen.queryByText('By city')).toBeNull();
    const text = JSON.stringify(screen.toJSON());
    expect(text.indexOf('Your picks by city')).toBeLessThan(text.indexOf('Your five'));
    expect(text.indexOf('Your picks by city')).toBeLessThan(text.indexOf('Everything'));
    expect(heading).toBeOnTheScreen();
  });

  it('shares a city chip in one tap: the system sheet opens and no screen does', async () => {
    await render(<ShareHub />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Vancouver 8' }));
    await waitFor(() => expect(Share.share).toHaveBeenCalled());
    expect(mockShare).toHaveBeenCalledWith(
      { fake: 'client' },
      expect.objectContaining({ filter: VANCOUVER, title: expect.stringContaining('Vancouver') }),
    );
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('spins only the chip whose share started when two are tapped in the same moment', async () => {
    let finish: () => void = () => undefined;
    jest
      .mocked(Share.share)
      .mockReturnValue(
        new Promise((r) => (finish = () => r({ action: 'sharedAction', activityType: undefined }))),
      );
    await render(<ShareHub />);
    const vancouver = await screen.findByRole('button', { name: 'Vancouver 8' });
    const tokyo = screen.getByRole('button', { name: 'Tokyo 3' });
    await act(async () => {
      fireEvent.press(vancouver);
      fireEvent.press(tokyo);
    });
    await waitFor(() => expect(Share.share).toHaveBeenCalled());
    expect(mockShare).toHaveBeenCalledTimes(1);
    expect(
      within(screen.getByRole('button', { name: /^Vancouver/ })).getByTestId('share-chip-busy'),
    ).toBeOnTheScreen();
    expect(screen.getAllByTestId('share-chip-busy')).toHaveLength(1);
    await act(async () => finish());
  });

  it('shows a friendly error under the city section when a city share fails', async () => {
    mockShare.mockRejectedValue(new ApiError('network', 'down'));
    await render(<ShareHub />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Vancouver 8' }));
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    expect(Share.share).not.toHaveBeenCalled();
  });

  it('opens a custom list from Build a custom list', async () => {
    await render(<ShareHub />);
    expect(
      await screen.findByText('Mix a city, food type and tags, e.g. vegan in Tokyo'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Build a custom list'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/share/list',
      params: { mode: 'custom' },
    });
  });

  it('hides a section with no options', async () => {
    mockGetPicks.mockResolvedValue(
      seedPicks().map((p) => ({ ...p, tags: p.tags.filter((t) => t.kind === 'food_type') })),
    );
    await render(<ShareHub />);
    await screen.findByText('Your picks by city');
    expect(screen.queryByText('By tag')).toBeNull();
  });

  it('with no picks asks for a dish first and opens the Add flow', async () => {
    mockGetPicks.mockResolvedValue([]);
    await render(<ShareHub />);
    expect(await screen.findByText('Add a dish first, then share it.')).toBeOnTheScreen();
    expect(screen.getByText('What are you sharing?')).toBeOnTheScreen();
    expect(screen.queryByText('Your five')).toBeNull();
    expect(screen.queryByText('Build a custom list')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Add a dish' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith({
      pathname: '/add',
      params: { from: '/share' },
    });
  });

  it('shows friendly copy and Try again when the picks do not load', async () => {
    mockGetPicks.mockRejectedValueOnce(new ApiError('boom', 'network'));
    await render(<ShareHub />);
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Your five')).toBeOnTheScreen();
  });
});

describe('Share hub chips', () => {
  it('does not render a chip whose list cannot be built', async () => {
    const real =
      jest.requireActual<typeof import('@finalmeal/core')>('@finalmeal/core').filterForChip;
    const mocked = jest.mocked(filterForChip);
    mocked.mockImplementation((chip, picks) => (chip.value === 'sushi' ? null : real(chip, picks)));
    try {
      await render(<ShareHub />);
      await screen.findByRole('button', { name: 'Noodles 3' });
      expect(screen.queryByRole('button', { name: 'Sushi 4' })).toBeNull();
    } finally {
      mocked.mockImplementation(real);
    }
  });
});

describe('Share a list', () => {
  beforeEach(() => {
    mockParams = { f: f(VANCOUVER) };
  });

  it('names the list, counts it and previews the first three spots', async () => {
    await render(<ShareListScreen />);
    expect(await screen.findByDisplayValue('Josie’s Vancouver')).toBeOnTheScreen();
    expect(screen.getByText('Vancouver, BC · 8 picks at 6 spots')).toBeOnTheScreen();
    const groups = screen.getAllByTestId('restaurant-group');
    expect(groups).toHaveLength(3);
    expect(screen.getByText('Skewers')).toBeOnTheScreen();
    expect(screen.getByText('Marutama')).toBeOnTheScreen();
    expect(screen.getAllByText('2 dishes')).toHaveLength(2);
    expect(screen.getByText('Kin Kao')).toBeOnTheScreen();
    expect(screen.queryByText('Miku')).toBeNull();
    expect(
      screen.getByText(
        '+ Miku, Lotus Noodle Bar, Hearth Bakery. New Vancouver picks join automatically.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('finalmeal.app/l/josies-vancouver')).toBeOnTheScreen();
    // The link does not exist yet, so there is no Live pill.
    expect(screen.queryByText('Live')).toBeNull();
    // No story images this phase.
    expect(screen.queryByText('Story image')).toBeNull();
  });

  it('keeps tags off the preview rows', async () => {
    await render(<ShareListScreen />);
    await screen.findByText('Skewers');
    expect(screen.queryByTestId('tag-chips')).toBeNull();
  });

  it('turns Final Meal off to leave the honorable picks, and keeps one tier on', async () => {
    await render(<ShareListScreen />);
    await screen.findByText('Skewers');
    await fireEvent.press(screen.getByRole('button', { name: 'Final Meal' }));
    expect(screen.getByText('Vancouver, BC · 7 picks at 5 spots')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Final Meal' })).not.toBeSelected();
    expect(screen.queryByText('Skewers')).toBeNull();
    // Honorable is the last tier on: it cannot be turned off too.
    expect(screen.getByRole('button', { name: 'Honorable' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Honorable' }));
    expect(screen.getByText('Vancouver, BC · 7 picks at 5 spots')).toBeOnTheScreen();
  });

  it('narrows the list with a tag chip', async () => {
    await render(<ShareListScreen />);
    await screen.findByText('Skewers');
    await fireEvent.press(screen.getByRole('button', { name: 'Vegan' }));
    expect(screen.getByText('Vancouver, BC · 1 pick at 1 spot')).toBeOnTheScreen();
    expect(screen.getByText('Lotus Noodle Bar')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Vegan in Vancouver')).toBeOnTheScreen();
    expect(screen.getByText('New picks that match join automatically.')).toBeOnTheScreen();
    // Dietary tags come first, then food types; at most six chips.
    expect(screen.getByRole('button', { name: 'Noodles' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Burgers' })).toBeNull();
  });

  it('says so when nothing matches', async () => {
    mockParams = { f: f({ scope: 'custom', cities: ['Tokyo|Tokyo|JP'], tiers: ['honorable'] }) };
    mockGetPicks.mockResolvedValue(
      seedPicks().filter((p) => p.place.city !== 'Tokyo' || p.tier === 'final'),
    );
    await render(<ShareListScreen />);
    expect(
      await screen.findByText('No picks match yet. New ones join automatically.'),
    ).toBeOnTheScreen();
  });

  it('names four remaining spots and counts the rest when more than five remain', async () => {
    mockParams = { f: f({ scope: 'everything' }) };
    await render(<ShareListScreen />);
    expect(await screen.findByDisplayValue('Josie’s picks')).toBeOnTheScreen();
    expect(screen.getByText('17 picks at 14 spots')).toBeOnTheScreen();
    expect(
      screen.getByText(/^\+ .+, .+, .+, .+ and 7 more\. New picks join automatically\.$/),
    ).toBeOnTheScreen();
  });

  it('hides the tier toggles for Final Meal but still offers tag chips from the finals', async () => {
    mockParams = { f: f({ scope: 'final_five' }) };
    await render(<ShareListScreen />);
    expect(await screen.findByDisplayValue('Josie’s Final Meal')).toBeOnTheScreen();
    expect(screen.queryByTestId('tier-toggles')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Honorable' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Gluten-free' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Low-FODMAP' })).toBeNull();
    expect(
      screen.getByText('+ Luke’s Lobster. Swap a dish and the list changes too.'),
    ).toBeOnTheScreen();
  });

  it('treats a hand-made f it cannot read as everything', async () => {
    mockParams = { f: '{"scope":"nope"}' };
    await render(<ShareListScreen />);
    expect(await screen.findByDisplayValue('Josie’s picks')).toBeOnTheScreen();
  });

  it('uses the title and link of an equal list you already shared', async () => {
    mockGetLists.mockResolvedValue([
      ownedList({ slug: 'vancouver-eats', title: 'Vancouver eats' }),
      ownedList({ id: 'l2', slug: 'old-one', title: 'Turned off', isActive: false }),
    ]);
    await render(<ShareListScreen />);
    expect(await screen.findByDisplayValue('Vancouver eats')).toBeOnTheScreen();
    expect(screen.getByText('finalmeal.app/l/vancouver-eats')).toBeOnTheScreen();
  });

  it('ignores a turned-off list with the same filter', async () => {
    mockGetLists.mockResolvedValue([ownedList({ title: 'Turned off', isActive: false })]);
    await render(<ShareListScreen />);
    expect(await screen.findByDisplayValue('Josie’s Vancouver')).toBeOnTheScreen();
  });

  it('does not guess the random end of a private person’s link', async () => {
    mockProfile = makeProfile({ visibility: 'private' });
    await render(<ShareListScreen />);
    expect(await screen.findByText('finalmeal.app/l/josies-vancouver-…')).toBeOnTheScreen();
  });

  it('copies the link: shares with the filter and typed title, copies, then reads Copied', async () => {
    await render(<ShareListScreen />);
    const input = await screen.findByDisplayValue('Josie’s Vancouver');
    await fireEvent.changeText(input, 'Eats in Van');
    jest.useFakeTimers();
    try {
      await fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
      await act(async () => {});
      expect(mockShare).toHaveBeenCalledWith(
        { fake: 'client' },
        { filter: VANCOUVER, title: 'Eats in Van' },
      );
      expect(mockCopy).toHaveBeenCalledWith(LINK);
      expect(screen.getByRole('button', { name: 'Copied' })).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(2000);
      });
      expect(screen.getByRole('button', { name: 'Copy link' })).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows the real link, with the private random ending, after sharing', async () => {
    mockProfile = makeProfile({ visibility: 'private' });
    mockShare.mockResolvedValue(ownedList({ slug: 'josies-vancouver-a1b2c3d4' }));
    await render(<ShareListScreen />);
    await screen.findByText('finalmeal.app/l/josies-vancouver-…');
    await fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByText('finalmeal.app/l/josies-vancouver-a1b2c3d4')).toBeOnTheScreen();
    expect(mockCopy).toHaveBeenCalledWith('https://finalmeal.app/l/josies-vancouver-a1b2c3d4');
  });

  it('sends the link through the share sheet', async () => {
    await render(<ShareListScreen />);
    await screen.findByDisplayValue('Josie’s Vancouver');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('button', { name: 'Send' })).toBeOnTheScreen();
    expect(Share.share).toHaveBeenCalledWith({
      message: `Josie’s Vancouver on Final Meal: ${LINK}`,
      url: LINK,
    });
    expect(mockCopy).not.toHaveBeenCalled();
  });

  it('uses the origin from the env', async () => {
    process.env.EXPO_PUBLIC_LINK_ORIGIN = 'http://localhost:3000';
    await render(<ShareListScreen />);
    expect(await screen.findByText('localhost:3000/l/josies-vancouver')).toBeOnTheScreen();
  });

  it('says so when the person has made too many lists, and the buttons stay usable', async () => {
    mockShare.mockRejectedValueOnce(new ApiError('limit', 'list_limit'));
    await render(<ShareListScreen />);
    await screen.findByDisplayValue('Josie’s Vancouver');
    await fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    expect(
      await screen.findByText('You’ve made a lot of lists today. Try again tomorrow.'),
    ).toBeOnTheScreen();
    expect(mockCopy).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('button', { name: 'Send' })).toBeOnTheScreen();
    expect(Share.share).toHaveBeenCalled();
    expect(screen.queryByText('You’ve made a lot of lists today. Try again tomorrow.')).toBeNull();
  });

  it('cannot share a list with no name', async () => {
    await render(<ShareListScreen />);
    const input = await screen.findByDisplayValue('Josie’s Vancouver');
    await fireEvent.changeText(input, '   ');
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('shows friendly copy and Try again when the picks do not load', async () => {
    mockGetPicks.mockRejectedValueOnce(new ApiError('boom', 'network'));
    await render(<ShareListScreen />);
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByDisplayValue('Josie’s Vancouver')).toBeOnTheScreen();
  });

  it('shows the preview link without Live until the list exists, then the real link with Live', async () => {
    await render(<ShareListScreen />);
    expect(await screen.findByText('finalmeal.app/l/josies-vancouver')).toBeOnTheScreen();
    expect(screen.queryByText('Live')).toBeNull();
    mockShare.mockResolvedValue(ownedList({ slug: 'josies-vancouver-2' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('finalmeal.app/l/josies-vancouver-2')).toBeOnTheScreen();
    expect(screen.getByText('Live')).toBeOnTheScreen();
  });

  it('shows Live for a list you already shared', async () => {
    mockGetLists.mockResolvedValue([ownedList()]);
    await render(<ShareListScreen />);
    await screen.findByDisplayValue('Josie’s Vancouver');
    expect(screen.getByText('Live')).toBeOnTheScreen();
  });

  it('waits for your lists before offering Copy link and Send, and never shows a default title first', async () => {
    let resolveLists: (l: OwnedList[]) => void = () => undefined;
    mockGetLists.mockReturnValue(new Promise<OwnedList[]>((r) => (resolveLists = r)));
    await render(<ShareListScreen />);
    await screen.findByTestId('share-list-loading');
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
    expect(screen.queryByDisplayValue('Josie’s Vancouver')).toBeNull();
    await act(async () => {
      resolveLists([ownedList({ slug: 'vancouver-eats', title: 'Vancouver eats' })]);
    });
    expect(await screen.findByDisplayValue('Vancouver eats')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
  });

  it('treats a failed lists load as settled with no lists', async () => {
    mockGetLists.mockRejectedValue(new ApiError('boom', 'network'));
    await render(<ShareListScreen />);
    expect(await screen.findByDisplayValue('Josie’s Vancouver')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
  });

  it('keeps a title the person typed', async () => {
    await render(<ShareListScreen />);
    await fireEvent.changeText(await screen.findByDisplayValue('Josie’s Vancouver'), 'Mine');
    expect(screen.getByDisplayValue('Mine')).toBeOnTheScreen();
  });

  it('shows the spinner on the button that started the call', async () => {
    let finish: (l: OwnedList) => void = () => undefined;
    mockShare.mockReturnValue(new Promise<OwnedList>((r) => (finish = r)));
    await render(<ShareListScreen />);
    await screen.findByDisplayValue('Josie’s Vancouver');
    void fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findAllByTestId('cta-busy')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Send' })).toHaveTextContent('');
    expect(screen.getByRole('button', { name: 'Copy link' })).toHaveTextContent('Copy link');
    await act(async () => {
      finish(ownedList());
    });
    await waitFor(() => expect(screen.queryByTestId('cta-busy')).toBeNull());
    mockShare.mockReturnValue(new Promise<OwnedList>((r) => (finish = r)));
    void fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findAllByTestId('cta-busy')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Copy link' })).toHaveTextContent('');
    expect(screen.getByRole('button', { name: 'Send' })).toHaveTextContent('Send');
    await act(async () => {
      finish(ownedList());
    });
  });

  it('says what is wrong with a name the server refuses', async () => {
    mockShare.mockRejectedValueOnce(new ApiError('bad', 'invalid_list_title'));
    await render(<ShareListScreen />);
    await screen.findByDisplayValue('Josie’s Vancouver');
    await fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      friendlyMessage(new ApiError('bad', 'invalid_list_title')),
    );
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled();
  });

  it('shows the network copy when sharing fails to connect', async () => {
    mockShare.mockRejectedValueOnce(new ApiError('down', 'network'));
    await render(<ShareListScreen />);
    await screen.findByDisplayValue('Josie’s Vancouver');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      friendlyMessage(new ApiError('down', 'network')),
    );
    expect(Share.share).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
  });

  describe('custom mode', () => {
    beforeEach(() => {
      mockParams = { mode: 'custom' };
    });

    it('offers every city, food type, dietary and personal tag as a choice', async () => {
      await render(<ShareListScreen />);
      expect(await screen.findByText('Cities')).toBeOnTheScreen();
      expect(screen.getByText('Food types')).toBeOnTheScreen();
      expect(screen.getByText('Dietary')).toBeOnTheScreen();
      expect(screen.getByText('Your tags')).toBeOnTheScreen();
      for (const name of ['Vancouver', 'Tokyo', 'Saigon', 'Sushi', 'Vegan', 'Splurge']) {
        expect(screen.getByRole('button', { name })).toBeOnTheScreen();
      }
      expect(screen.getByText('17 picks at 14 spots')).toBeOnTheScreen();
    });

    it('names the list after the choices until the person types', async () => {
      await render(<ShareListScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Tokyo' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Vegan' }));
      expect(screen.getByDisplayValue('Vegan in Tokyo')).toBeOnTheScreen();
      expect(screen.getByText('Tokyo · 0 picks at 0 spots')).toBeOnTheScreen();
      await fireEvent.changeText(screen.getByDisplayValue('Vegan in Tokyo'), 'My Tokyo plan');
      await fireEvent.press(screen.getByRole('button', { name: 'Sushi' }));
      expect(screen.getByDisplayValue('My Tokyo plan')).toBeOnTheScreen();
    });

    it('shares the custom filter it built', async () => {
      await render(<ShareListScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Vancouver' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Vegan' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
      await screen.findByRole('button', { name: 'Send' });
      const call = mockShare.mock.calls[0]![1];
      expect(call.title).toBe('Vegan in Vancouver');
      expect(call.filter.scope).toBe('custom');
      expect(call.filter.cities).toEqual(['Vancouver|BC|CA']);
      expect(call.filter.dietary_tag_ids).toHaveLength(1);
    });
  });
});
