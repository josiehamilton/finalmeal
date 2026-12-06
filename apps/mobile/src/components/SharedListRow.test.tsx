import { fireEvent, render, screen } from '@testing-library/react-native';
import { SharedListRow } from './SharedListRow';

const hit = {
  slug: 'josies-ramen',
  title: 'Ramen in Vancouver',
  ownerId: 'u1',
  ownerUsername: 'josiehamilton',
  pickCount: 2,
};

it('shows the title and owner line and opens the list', async () => {
  const onPress = jest.fn();
  await render(<SharedListRow list={hit} onPress={onPress} />);
  expect(screen.getByText('Ramen in Vancouver')).toBeOnTheScreen();
  expect(screen.getByText('@josiehamilton · 2 picks')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button'));
  expect(onPress).toHaveBeenCalledWith(hit);
});
