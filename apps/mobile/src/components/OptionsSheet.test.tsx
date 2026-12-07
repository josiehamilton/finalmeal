import { fireEvent, render, screen } from '@testing-library/react-native';
import { OptionsSheet } from './OptionsSheet';

describe('OptionsSheet', () => {
  it('shows its rows and Cancel, runs a row, and closes on Cancel', async () => {
    const onPress = jest.fn();
    const onClose = jest.fn();
    await render(
      <OptionsSheet
        visible
        options={[
          { label: 'Report this pick', icon: 'flag', onPress },
          { label: 'Block @alli', icon: 'block', danger: true, onPress: jest.fn() },
        ]}
        onClose={onClose}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Report this pick' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('renders nothing when not visible', async () => {
    await render(<OptionsSheet visible={false} options={[]} onClose={jest.fn()} />);
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });
});
