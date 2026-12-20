import { act, fireEvent, render, screen } from '@testing-library/react-native';
import CityPrompt from '../../app/(app)/share/city-prompt';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismiss: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));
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
});

describe('City share prompt', () => {
  it('invites the person to share the city', async () => {
    await render(<CityPrompt />);
    expect(screen.getByText('Your New York picks')).toBeOnTheScreen();
    expect(
      screen.getByText('Know someone heading to New York? Send them where to eat.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Share your New York picks' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeOnTheScreen();
  });

  it('shares the city filter through the hook, then closes', async () => {
    await render(<CityPrompt />);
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
    await render(<CityPrompt />);
    expect(screen.getByText('Could not share. Try again.')).toBeOnTheScreen();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: 'Share your New York picks' }));
    });
    expect(mockRouter.dismiss).not.toHaveBeenCalled();
  });

  it('closes on Not now without sharing', async () => {
    await render(<CityPrompt />);
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(mockShare).not.toHaveBeenCalled();
    expect(mockRouter.dismiss).toHaveBeenCalled();
  });

  it('closes when it was opened without a city', async () => {
    mockParams = {};
    await render(<CityPrompt />);
    expect(screen.queryByText(/Your .* picks/)).not.toBeOnTheScreen();
    expect(mockRouter.dismiss).toHaveBeenCalled();
  });
});
