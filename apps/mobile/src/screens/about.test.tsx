import { fireEvent, render, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { CREDITS } from '@finalmeal/core';
import About from '../../app/(app)/settings/about';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0' } },
}));
jest.mock('../lib/link-origin', () => ({ appLinkOrigin: () => 'http://localhost:3000' }));

describe('About', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows the title, the version and every credit', async () => {
    await render(<About />);
    expect(screen.getByText('About')).toBeOnTheScreen();
    expect(screen.getByText('Final Meal · version 0.1.0')).toBeOnTheScreen();
    expect(screen.getByText('Credits')).toBeOnTheScreen();
    expect(CREDITS.length).toBeGreaterThanOrEqual(3);
    for (const credit of CREDITS) {
      expect(screen.getByText(credit.title)).toBeOnTheScreen();
      expect(screen.getByText(credit.body)).toBeOnTheScreen();
    }
  });

  it('opens Terms and Privacy in the browser', async () => {
    await render(<About />);
    await fireEvent.press(screen.getByRole('button', { name: /Terms of Service/ }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('http://localhost:3000/terms');
    await fireEvent.press(screen.getByRole('button', { name: /Privacy Policy/ }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('http://localhost:3000/privacy');
  });
});
