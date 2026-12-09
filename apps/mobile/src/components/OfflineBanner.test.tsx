import { render, screen } from '@testing-library/react-native';
import { OfflineBanner } from './OfflineBanner';

describe('OfflineBanner', () => {
  it('says the app is showing the saved copy', async () => {
    await render(<OfflineBanner />);
    expect(screen.getByText('You’re offline. Showing what you saw last.')).toBeOnTheScreen();
  });
});
