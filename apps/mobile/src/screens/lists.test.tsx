import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import {
  ApiError,
  friendlyMessage,
  getMyLists,
  getMyPicks,
  updateSharedList,
} from '@finalmeal/api';
import type { OwnedList } from '@finalmeal/api';
import { encodeListFilter } from '@finalmeal/core';
import type { ListFilter } from '@finalmeal/core';
import MyLists from '../../app/(app)/lists/index';
import MyList from '../../app/(app)/lists/view';
import EditList from '../../app/(app)/lists/[id]/edit';
import { ViewToggle } from '../components/ViewToggle';
import { seedPicks } from '../test-support/seed-picks';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  usePathname: () => '/lists',
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getMyPicks: jest.fn(),
  getMyLists: jest.fn(),
  updateSharedList: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
  getSupabase: () => ({ fake: 'client' }),
  resolveLocalUrl: (url: string) => url,
}));
const mockGetPicks = jest.mocked(getMyPicks);
const mockGetLists = jest.mocked(getMyLists);
const mockUpdate = jest.mocked(updateSharedList);

const VANCOUVER: ListFilter = { scope: 'custom', cities: ['Vancouver|BC|CA'] };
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
const THREE = [
  ownedList(),
  ownedList({
    id: 'l2',
    slug: 'josies-old-list',
    title: 'Josie’s old list',
    filter: { scope: 'everything' },
    isActive: false,
    pickCount: 17,
  }),
  ownedList({
    id: 'l3',
    slug: 'sushi',
    title: 'Sushi',
    filter: { scope: 'final_five' },
    pickCount: 4,
  }),
];

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockGetPicks.mockResolvedValue(seedPicks());
  mockGetLists.mockResolvedValue(THREE);
});

describe('Your lists', () => {
  it('shows your shared links with their state and opens one', async () => {
    await render(<MyLists />);
    expect(await screen.findByText('Shared links')).toBeOnTheScreen();
    expect(screen.getByText('Josie’s Vancouver')).toBeOnTheScreen();
    expect(screen.getByText('8 picks · Live')).toBeOnTheScreen();
    expect(screen.getByText('Josie’s old list')).toBeOnTheScreen();
    expect(screen.getByText('17 picks · Link off')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Josie’s Vancouver'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/l/josies-vancouver');
  });

  it('has the intro and the city, food type and tag cards', async () => {
    await render(<MyLists />);
    expect(
      await screen.findByText(
        'Built automatically from your picks and tags. Open any list, or share it as a live link.',
      ),
    ).toBeOnTheScreen();
    for (const heading of ['Cities', 'Food types', 'Tags']) {
      expect(screen.getByText(heading)).toBeOnTheScreen();
    }
    expect(screen.getByText('8 picks · 6 spots')).toBeOnTheScreen();
    expect(screen.getByText('3 picks · 2 spots')).toBeOnTheScreen();
    expect(screen.getByText('4 picks · 3 cities')).toBeOnTheScreen();
    expect(screen.getByText('3 picks · Vancouver')).toBeOnTheScreen();
    expect(screen.getByText('6 picks · 4 cities')).toBeOnTheScreen();
    expect(screen.getAllByText(/ · Your tag$/).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Gluten-free' })).toBeOnTheScreen();
  });

  it('lays the cards out two to a row, with a spacer after an odd last card', async () => {
    await render(<MyLists />);
    await screen.findByText('Cities');
    const rows = screen.getAllByTestId('auto-list-row');
    for (const row of rows) expect(row.children).toHaveLength(2);
    expect(screen.getAllByTestId('auto-list-spacer').length).toBeGreaterThan(0);
  });

  it('opens a card’s list and its Share', async () => {
    await render(<MyLists />);
    await screen.findByText('Cities');
    await fireEvent.press(screen.getByRole('button', { name: 'Vancouver' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/lists/view',
      params: { f: f(VANCOUVER), title: 'Vancouver' },
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Share Vancouver' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/share/list',
      params: { f: f(VANCOUVER) },
    });
  });

  it('is friendly when there is nothing yet', async () => {
    mockGetPicks.mockResolvedValue([]);
    mockGetLists.mockResolvedValue([]);
    await render(<MyLists />);
    expect(await screen.findByText('Your lists fill in as you add dishes.')).toBeOnTheScreen();
    expect(screen.queryByText('Shared links')).toBeNull();
  });

  it('says so and offers Try again when loading fails', async () => {
    mockGetPicks.mockRejectedValueOnce(new ApiError('network', 'x'));
    await render(<MyLists />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Cities')).toBeOnTheScreen();
  });
});

describe('Your lists when links fail', () => {
  it('keeps the automatic lists and offers Try again for the links', async () => {
    const err = new ApiError('network', 'x');
    mockGetLists.mockRejectedValueOnce(err);
    await render(<MyLists />);
    expect(await screen.findByText('Cities')).toBeOnTheScreen();
    expect(screen.getByText('Shared links')).toBeOnTheScreen();
    expect(screen.getByText(friendlyMessage(err))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('8 picks · Live')).toBeOnTheScreen();
  });

  it('never says lists fill in when the links failed to load', async () => {
    mockGetPicks.mockResolvedValue([]);
    mockGetLists.mockRejectedValueOnce(new ApiError('network', 'x'));
    await render(<MyLists />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(screen.queryByText('Your lists fill in as you add dishes.')).toBeNull();
  });
});

describe('Your list', () => {
  beforeEach(() => {
    mockParams = { f: f(VANCOUVER), title: 'Vancouver' };
  });

  it('shows the title, counts and restaurant groups', async () => {
    await render(<MyList />);
    expect(await screen.findByText('Your list')).toBeOnTheScreen();
    expect(screen.getByText('Vancouver')).toBeOnTheScreen();
    expect(screen.getByText('8 picks at 6 spots · 1 Final Meal · 7 Honorable')).toBeOnTheScreen();
    expect(screen.getAllByTestId('restaurant-group')).toHaveLength(6);
  });

  it('narrows with the tier toggles', async () => {
    await render(<MyList />);
    await screen.findByText('Your list');
    await fireEvent.press(screen.getByRole('button', { name: 'Honorable' }));
    expect(screen.getAllByTestId('restaurant-group')).toHaveLength(1);
    expect(screen.getByText('Skewers')).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Share this list' })[1]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/share/list',
      params: { f: f({ ...VANCOUVER, tiers: ['final'] }) },
    });
  });

  it('opens a dish and shows the map tab', async () => {
    await render(<MyList />);
    await screen.findByText('Your list');
    await fireEvent.press(screen.getByRole('button', { name: 'Pork Gyro' }));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/pick/f1');
    await fireEvent.press(screen.getByRole('tab', { name: 'Map' }));
    expect(screen.queryByTestId('restaurant-group')).toBeNull();
    expect(screen.getByTestId('profile-map')).toBeOnTheScreen();
  });

  it('opens Share a list from the header', async () => {
    await render(<MyList />);
    await screen.findByText('Your list');
    await fireEvent.press(screen.getAllByRole('button', { name: 'Share this list' })[0]!);
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/share/list',
      params: { f: f(VANCOUVER) },
    });
  });
});

describe('Your list with a bad link', () => {
  it.each([[{}], [{ f: 'not json' }]])('shows the not-available state for %j', async (p) => {
    mockParams = p as Record<string, string>;
    await render(<MyList />);
    expect(await screen.findByText('This list isn’t available.')).toBeOnTheScreen();
    expect(screen.queryByTestId('restaurant-group')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Share this list' })).toBeNull();
  });
});

describe('Edit a link', () => {
  beforeEach(() => {
    mockParams = { id: 'l1' };
    mockUpdate.mockResolvedValue(ownedList());
  });

  it('renames and adds a note', async () => {
    await render(<EditList />);
    const name = await screen.findByLabelText('List name');
    await fireEvent.changeText(name, 'Vancouver faves');
    await fireEvent.changeText(screen.getByLabelText('Note'), 'Go hungry');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith({ fake: 'client' }, 'l1', {
        title: 'Vancouver faves',
        note: 'Go hungry',
      }),
    );
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it('turns the link off', async () => {
    await render(<EditList />);
    expect(await screen.findByText('Anyone with the link can see this list.')).toBeOnTheScreen();
    expect(screen.getByTestId('live-pill')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('switch', { name: 'Link on' }));
    expect(screen.getByText('The link shows “This list isn’t available.”')).toBeOnTheScreen();
    expect(screen.queryByTestId('live-pill')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith({ fake: 'client' }, 'l1', { isActive: false }),
    );
  });

  it('clears the note with null', async () => {
    mockGetLists.mockResolvedValue([ownedList({ note: 'Old note' })]);
    await render(<EditList />);
    const note = await screen.findByLabelText('Note');
    await fireEvent.changeText(note, '');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith({ fake: 'client' }, 'l1', { note: null }),
    );
  });

  it('stays open with friendly copy when saving fails', async () => {
    const err = new ApiError('network', 'x');
    mockUpdate.mockRejectedValue(err);
    await render(<EditList />);
    await fireEvent.changeText(await screen.findByLabelText('List name'), 'New');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(friendlyMessage(err))).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('switch', { name: 'Link on' }));
    expect(screen.queryByText(friendlyMessage(err))).toBeNull();
  });

  it('disables Save for a blank name', async () => {
    await render(<EditList />);
    await fireEvent.changeText(await screen.findByLabelText('List name'), '   ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('says the list is not available for an unknown id, with Back', async () => {
    mockParams = { id: 'nope' };
    await render(<EditList />);
    expect(await screen.findByText('This list isn’t available.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Back' })[1]!);
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe('ViewToggle', () => {
  it('switches and reports its state', async () => {
    const onChange = jest.fn();
    await render(<ViewToggle value="list" onChange={onChange} />);
    expect(screen.getByRole('tab', { name: 'List' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Map' })).not.toBeSelected();
    await fireEvent.press(screen.getByRole('tab', { name: 'Map' }));
    expect(onChange).toHaveBeenCalledWith('map');
  });
});
