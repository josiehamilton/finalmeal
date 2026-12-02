import { fireEvent, render, screen } from '@testing-library/react-native';
import { TierToggles } from './TierToggles';

describe('TierToggles', () => {
  it('shows both tiers on', async () => {
    await render(<TierToggles tiers={['final', 'honorable']} onChange={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Final Meal' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Honorable' })).toBeSelected();
  });

  it('turns a tier off and back on', async () => {
    const onChange = jest.fn();
    const view = await render(<TierToggles tiers={['final', 'honorable']} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Final Meal' }));
    expect(onChange).toHaveBeenLastCalledWith(['honorable']);
    await view.rerender(<TierToggles tiers={['honorable']} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Final Meal' }));
    expect(onChange).toHaveBeenLastCalledWith(['honorable', 'final']);
  });

  it('keeps the last tier on', async () => {
    const onChange = jest.fn();
    await render(<TierToggles tiers={['honorable']} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Honorable' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Honorable' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
