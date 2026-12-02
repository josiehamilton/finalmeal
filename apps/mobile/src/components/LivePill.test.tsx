import { render, screen } from '@testing-library/react-native';
import { LivePill } from './LivePill';

describe('LivePill', () => {
  it('reads Live', async () => {
    await render(<LivePill />);
    expect(screen.getByText('Live')).toBeOnTheScreen();
    expect(screen.getByTestId('live-pill')).toHaveStyle({ height: 24 });
  });
});
