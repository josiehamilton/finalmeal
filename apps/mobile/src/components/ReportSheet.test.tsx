import { fireEvent, render, screen } from '@testing-library/react-native';
import { ReportSheet } from './ReportSheet';

jest.mock('../state/report', () => ({
  useReport: () => ({
    reason: null,
    setReason: jest.fn(),
    details: '',
    setDetails: jest.fn(),
    busy: false,
    sent: false,
    error: null,
    send: jest.fn(),
  }),
}));
jest.mock('../state/block', () => ({ useBlock: () => ({ confirmBlock: jest.fn() }) }));

describe('ReportSheet', () => {
  it('shows the report title and closes from the backdrop', async () => {
    const onClose = jest.fn();
    await render(<ReportSheet target={{ type: 'list', id: 'l1' }} onClose={onClose} />);
    expect(screen.getByText('Report this list')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
