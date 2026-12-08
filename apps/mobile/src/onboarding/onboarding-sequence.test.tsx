import { Text } from 'react-native';
import { act } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { addPick, finishOnboarding, getMyPicks, getPopularPlaces, getCity } from '@finalmeal/api';
import AppLayout from '../../app/(app)/_layout';
import TabsLayout from '../../app/(app)/(tabs)/_layout';
import Feed from '../../app/(app)/(tabs)/feed';
import Discover from '../../app/(app)/(tabs)/discover';
import Saved from '../../app/(app)/(tabs)/saved';
import You from '../../app/(app)/(tabs)/you';
import OnboardingLayout from '../../app/(onboarding)/_layout';
import Photo from '../../app/(onboarding)/photo';
import FirstPick from '../../app/(onboarding)/first-pick';
import Loading from '../../app/(onboarding)/loading';
import AddFirstLayout from '../../app/(onboarding)/add-first/_layout';
import AddFirst from '../../app/(onboarding)/add-first/index';
import AddFirstPlace from '../../app/(onboarding)/add-first/place';
import { setPendingLink, takePendingLink } from '../lib/pending-link';
import { clearJustOnboarded } from '../state/landing';
import { resetPickChanges } from '../state/pick-changes';
import { makeFinals } from '../test-support/picks';
import { PLACE } from '../test-support/add-dish';

// The real onboarding screens wired through the real router, from the photo step to First landing.
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  addPick: jest.fn(),
  finishOnboarding: jest.fn(),
  getCity: jest.fn(),
  getMyPicks: jest.fn(),
  getPopularPlaces: jest.fn(),
  searchPlaces: jest.fn().mockResolvedValue([]),
  searchTags: jest.fn().mockResolvedValue([]),
  suggestDishes: jest.fn().mockResolvedValue([]),
  getPlacePickers: jest.fn().mockResolvedValue({ otherCount: 0, people: [] }),
  getNearbyFeed: jest.fn().mockResolvedValue({ items: [], nextOffset: null }),
  getUnreadCount: jest.fn().mockResolvedValue(0),
  subscribeToMyNotifications: jest.fn(() => () => {}),
}));
let mockSignedIn = true;
jest.mock('../providers/SessionProvider', () => ({
  useSession: () => ({
    session: mockSignedIn ? {} : null,
    profile: jest.requireActual('../test-support/profile').makeProfile({ onboarded: false }),
    loading: false,
    error: null,
    refreshProfile: jest.fn().mockResolvedValue(null),
  }),
}));

function Welcome() {
  return <Text>WELCOME</Text>;
}

function ListLink() {
  return <Text>LIST LINK</Text>;
}

const routes = () => ({
  index: () => null,
  welcome: Welcome,
  '(app)/l/[slug]': ListLink,
  '(onboarding)/_layout': OnboardingLayout,
  '(onboarding)/photo': Photo,
  '(onboarding)/first-pick': FirstPick,
  '(onboarding)/loading': Loading,
  '(onboarding)/add-first/_layout': AddFirstLayout,
  '(onboarding)/add-first/index': AddFirst,
  '(onboarding)/add-first/place': AddFirstPlace,
  '(app)/_layout': AppLayout,
  '(app)/(tabs)/_layout': TabsLayout,
  '(app)/(tabs)/feed': Feed,
  '(app)/(tabs)/discover': Discover,
  '(app)/(tabs)/saved': Saved,
  '(app)/(tabs)/you': You,
});

async function waitForLoading() {
  expect(await screen.findByText('Setting your table…')).toBeOnTheScreen();
  await act(async () => {
    jest.advanceTimersByTime(1300);
  });
}

describe('onboarding from the photo step to First landing', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    jest.clearAllMocks();
    resetPickChanges();
    mockSignedIn = true;
    takePendingLink();
    clearJustOnboarded();
    jest.mocked(finishOnboarding).mockResolvedValue({} as never);
    jest.mocked(getMyPicks).mockResolvedValue([]);
    jest.mocked(getCity).mockResolvedValue(null);
    jest.mocked(getPopularPlaces).mockResolvedValue([PLACE]);
    jest.mocked(addPick).mockResolvedValue({ pick: {} as never, photoFailed: false });
  });
  afterEach(() => jest.useRealTimers());

  it('photo → first pick → Skip for now → loading → First landing with the table set', async () => {
    await renderRouter(routes(), { initialUrl: '/photo' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Skip' }));
    expect(await screen.findByText('Now for the hard part.')).toBeOnTheScreen();
    expect(finishOnboarding).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Skip for now' }));
    await waitForLoading();
    expect(finishOnboarding).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Your table is set.')).toBeOnTheScreen();
    expect(screen.getByText('Welcome, Josie')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add your first dish' })).toBeOnTheScreen();
  });

  it('photo → first pick → Add → add-first → Lock it in → loading → First landing with the pick', async () => {
    await renderRouter(routes(), { initialUrl: '/photo' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Continue' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Add my first pick' }));
    expect(await screen.findByText('Your first pick')).toBeOnTheScreen();
    expect(screen.getByText('#1 of 5')).toBeOnTheScreen();

    // Choose a restaurant through the onboarding stack's own search screen, and come back.
    await fireEvent.press(screen.getByRole('button', { name: /Restaurant/ }));
    await fireEvent.press(await screen.findByText('Marutama Ramen'));
    expect(await screen.findByText('Your first pick')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Dish'), 'Pork Gyro');
    await fireEvent.press(screen.getByRole('button', { name: 'Lock it in' }));
    await act(async () => {});

    expect(addPick).toHaveBeenCalledWith(
      { fake: 'client' },
      expect.objectContaining({ placeId: 'p1', dishName: 'Pork Gyro', tier: 'final' }),
    );
    expect(finishOnboarding).toHaveBeenCalledTimes(1);
    jest.mocked(getMyPicks).mockResolvedValue(makeFinals(1));
    await waitForLoading();
    expect(await screen.findByText('Your Final Meal has begun.')).toBeOnTheScreen();
    expect(screen.getByText('Final Meal · #1')).toBeOnTheScreen();
    expect(screen.getByText('4 seats left')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add your next dish' })).toBeOnTheScreen();
  });

  it('a first pick saved without its photo shows the notice on First landing', async () => {
    jest.mocked(addPick).mockResolvedValue({ pick: {} as never, photoFailed: true });
    await renderRouter(routes(), { initialUrl: '/first-pick' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Add my first pick' }));
    await fireEvent.press(await screen.findByRole('button', { name: /Restaurant/ }));
    await fireEvent.press(await screen.findByText('Marutama Ramen'));
    await fireEvent.changeText(await screen.findByLabelText('Dish'), 'Pork Gyro');
    await fireEvent.press(screen.getByRole('button', { name: 'Lock it in' }));
    await act(async () => {});
    jest.mocked(getMyPicks).mockResolvedValue(makeFinals(1));
    await waitForLoading();
    expect(await screen.findByText('Your Final Meal has begun.')).toBeOnTheScreen();
    const notice = 'Saved without the photo. Add it from the dish any time.';
    expect(screen.getByText(notice)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(notice)).toBeNull();
  });

  it('a list link opened while signed out goes to Welcome and is kept', async () => {
    mockSignedIn = false;
    await renderRouter(routes(), { initialUrl: '/l/josies-vancouver' });
    expect(await screen.findByText('WELCOME')).toBeOnTheScreen();
    expect(takePendingLink()).toBe('/l/josies-vancouver');
  });

  it('a finished onboarding lands on the list link that was kept', async () => {
    setPendingLink('/l/josies-vancouver');
    await renderRouter(routes(), { initialUrl: '/first-pick' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Skip for now' }));
    await waitForLoading();
    expect(await screen.findByText('LIST LINK')).toBeOnTheScreen();
    expect(screen.queryByText('Your table is set.')).toBeNull();
  });

  it('Back from the form returns to the intro without finishing onboarding', async () => {
    await renderRouter(routes(), { initialUrl: '/first-pick' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Add my first pick' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Back' }));
    expect(await screen.findByText('Now for the hard part.')).toBeOnTheScreen();
    expect(finishOnboarding).not.toHaveBeenCalled();
  });
});
