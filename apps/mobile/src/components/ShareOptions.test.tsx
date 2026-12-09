import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { LinkRow } from './LinkRow';
import { ShareOptionCard } from './ShareOptionCard';
import { ShareOptionChip } from './ShareOptionChip';

describe('ShareOptionCard', () => {
  it('shows the title and sub line and presses', async () => {
    const onPress = jest.fn();
    await render(
      <ShareOptionCard
        mark={<Text>mark</Text>}
        title="Everything"
        sub="17 picks · 7 cities"
        onPress={onPress}
      />,
    );
    expect(screen.getByText('17 picks · 7 cities')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Everything'));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('ShareOptionChip', () => {
  it('names the count for a screen reader and presses', async () => {
    const onPress = jest.fn();
    await render(<ShareOptionChip name="Tokyo" count={3} onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Tokyo 3' }));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByText('3')).toBeOnTheScreen();
    expect(screen.getByText('3')).toHaveStyle({ fontFamily: 'Manrope_800ExtraBold' });
  });

  it('has no count on the +n more chip', async () => {
    await render(<ShareOptionChip name="+4 more" onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: '+4 more' })).toBeOnTheScreen();
  });
});

describe('LinkRow', () => {
  it('shows Live and the link without its scheme', async () => {
    await render(<LinkRow url="https://finalmeal.app/l/josies-vancouver" />);
    expect(screen.getByText('Live')).toBeOnTheScreen();
    expect(screen.getByText('finalmeal.app/l/josies-vancouver')).toBeOnTheScreen();
  });

  it('leaves Live out for a link that does not exist yet', async () => {
    await render(<LinkRow url="https://finalmeal.app/l/x" live={false} />);
    expect(screen.queryByText('Live')).toBeNull();
    expect(screen.getByText('finalmeal.app/l/x')).toBeOnTheScreen();
  });
});
