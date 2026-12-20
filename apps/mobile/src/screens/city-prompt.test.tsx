import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getMyPicks } from '@finalmeal/api';
import type { Pick, Place } from '@finalmeal/api';
import CityPrompt from '../../app/(app)/share/city-prompt';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismiss: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getMyPicks: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
const mockGetPicks = jest.mocked(getMyPicks);
const NYC = {
  id: 'ny1',
  name: 'ny1',
  area: 'x',
  address: null,
  city: 'New York',
  region: 'NY',
  country: 'US',
  source: 'custom',
  lat: 0,
  lng: 0,
  label: 'New York',
  onMap: true,
} as Place;
const myPicks = [{ id: 'p1', place: NYC, tags: [] }] as unknown as Pick[];
const mockShare = jest.fn();
let mockBusy = false;
let mockError: string | null = null;
jest.mock('../state/quick-share', () => ({
  useQuickShare: () => ({ share: mockShare, busy: mockBusy, error: mockError }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { city: 'New York|NY|US', name: 'New York' };
  mockBusy = false;
  mockError = null;
  mockShare.mockResolvedValue(true);
  mockGetPicks.mockResolvedValue(myPicks);
});

async function open() {
  await render(<CityPrompt />);
  await act(async () => {});
}

describe('City share prompt', () => {
  it('invites the person to share the city', async () => {
    await open();
    expect(screen.getByText('Your New York picks')).toBeOnTheScreen();
    expect(
      screen.getByText('Know someone heading to New York? Send them where to eat.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Share your New York picks' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeOnTheScreen();
  });

  it('shares the city filter through the hook, then closes', async () => {
    await open();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Share your New York picks' }));
    });
    expect(mockShare).toHaveBeenCalledWith(
      { scope: 'custom', cities: ['New York|NY|US'] },
      { city: 'New York' },
    );
    expect(mockRouter.dismiss).toHaveBeenCalled();
  });

  it('stays open and shows the problem when sharing fails', async () => {
    mockError = 'Could not share. Try again.';
    mockShare.mockResolvedValue(false);
    await open();
    expect(screen.getByText('Could not share. Try again.')).toBeOnTheScreen();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Share your New York picks' }));
    });
    expect(mockRouter.dismiss).not.toHaveBeenCalled();
  });

  it('closes on Not now without sharing', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(mockShare).not.toHaveBeenCalled();
    expect(mockRouter.dismiss).toHaveBeenCalled();
  });

  it('shows nothing while it checks the city is one of the person’s own', async () => {
    mockGetPicks.mockReturnValue(new Promise(() => undefined));
    await render(<CityPrompt />);
    expect(screen.queryByText('Your New York picks')).not.toBeOnTheScreen();
    expect(mockRouter.dismiss).not.toHaveBeenCalled();
  });

  it('closes when the city is not one of the person’s own (a made-up link)', async () => {
    mockParams = { city: 'Paris|IDF|FR', name: 'Anything at all' };
    await open();
    expect(screen.queryByText(/Your .* picks/)).not.toBeOnTheScreen();
    expect(mockRouter.dismiss).toHaveBeenCalled();
  });

  it('closes when the picks cannot be loaded', async () => {
    mockGetPicks.mockRejectedValue(new Error('offline'));
    await open();
    expect(screen.queryByText(/Your .* picks/)).not.toBeOnTheScreen();
    expect(mockRouter.dismiss).toHaveBeenCalled();
  });

  it('uses the chip’s name, not the one in the link', async () => {
    mockParams = { city: 'New York|NY|US', name: 'Anything at all' };
    await open();
    expect(screen.getByText('Your New York picks')).toBeOnTheScreen();
  });

  it('ignores Not now while a share is in flight', async () => {
    mockBusy = true;
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(mockRouter.dismiss).not.toHaveBeenCalled();
  });

  it('closes when it was opened without a city', async () => {
    mockParams = {};
    await open();
    expect(screen.queryByText(/Your .* picks/)).not.toBeOnTheScreen();
    expect(mockRouter.dismiss).toHaveBeenCalled();
  });
});
