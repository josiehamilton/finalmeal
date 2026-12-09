import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { RestaurantGroup } from './RestaurantGroup';
import { SEED_PLACES, seedPicks } from '../test-support/seed-picks';

const picks = seedPicks();
const gyro = picks.find((p) => p.id === 'f1')!;
const marutama = picks.filter((p) => p.place.id === 'pl-marutama');
const khaoSoi = picks.find((p) => p.dish.name === 'Khao Soi')!;

describe('RestaurantGroup', () => {
  it('shows the spot, where it is and a Final Meal mark', async () => {
    await render(<RestaurantGroup place={SEED_PLACES.skewers} picks={[gyro]} mode="view" />);
    expect(screen.getByText('Skewers')).toBeOnTheScreen();
    expect(screen.getByText('4th Ave · Vancouver')).toBeOnTheScreen();
    expect(screen.getByText('Pork Gyro')).toBeOnTheScreen();
    expect(screen.getByText('Final Meal #1')).toBeOnTheScreen();
    expect(screen.queryByText(/dishes/)).toBeNull();
  });

  it('counts the dishes from two up and marks honorable mentions', async () => {
    await render(<RestaurantGroup place={SEED_PLACES.marutama} picks={marutama} mode="view" />);
    expect(screen.getByText('2 dishes')).toBeOnTheScreen();
    expect(screen.getAllByText('Honorable')).toHaveLength(2);
    expect(screen.getByText('Tonkotsu Ramen')).toBeOnTheScreen();
    expect(screen.getByText('Pork Gyoza')).toBeOnTheScreen();
  });

  it('view mode: a chevron, the global tags, never a personal tag, and dishes open when asked', async () => {
    const onOpen = jest.fn();
    await render(
      <RestaurantGroup
        place={SEED_PLACES.skewers}
        picks={[gyro]}
        mode="view"
        onOpenPick={onOpen}
      />,
    );
    expect(screen.getByText('Greek')).toBeOnTheScreen();
    expect(screen.queryByText('Late night')).toBeNull();
    expect(screen.queryByTestId('group-check')).toBeNull();
    expect(screen.queryByRole('button', { name: /Directions/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Pork Gyro' }));
    expect(onOpen).toHaveBeenCalledWith(gyro);
  });

  it('check mode: a check tile and no tags', async () => {
    await render(<RestaurantGroup place={SEED_PLACES.kinKao} picks={[khaoSoi]} mode="check" />);
    expect(screen.getByTestId('group-check')).toBeOnTheScreen();
    expect(screen.queryByTestId('tag-chips')).toBeNull();
    expect(screen.queryByText('Thai')).toBeNull();
  });

  it('save mode: a directions button and the save control from renderSave', async () => {
    const onDirections = jest.fn();
    await render(
      <RestaurantGroup
        place={SEED_PLACES.kinKao}
        picks={[khaoSoi]}
        mode="save"
        onDirections={onDirections}
        renderSave={(pick) => <Text>{`save ${pick.dish.name}`}</Text>}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Directions to Kin Kao' }));
    expect(onDirections).toHaveBeenCalled();
    expect(screen.getByText('save Khao Soi')).toBeOnTheScreen();
    expect(screen.getByText('Thai')).toBeOnTheScreen();
  });

  it('only save mode shows the save control', async () => {
    await render(
      <RestaurantGroup
        place={SEED_PLACES.kinKao}
        picks={[khaoSoi]}
        mode="view"
        renderSave={() => <Text>save</Text>}
      />,
    );
    expect(screen.queryByText('save')).toBeNull();
  });

  it('uses the extra-bold weight for the spot name', async () => {
    await render(<RestaurantGroup place={SEED_PLACES.skewers} picks={[gyro]} mode="view" />);
    expect(screen.getByText('Skewers')).toHaveStyle({ fontFamily: 'Manrope_800ExtraBold' });
  });

  it('makes only the openable dishes buttons', async () => {
    const onOpen = jest.fn();
    await render(
      <RestaurantGroup
        place={SEED_PLACES.marutama}
        picks={marutama}
        mode="view"
        onOpenPick={onOpen}
        canOpen={(pick) => pick.dish.name === 'Tonkotsu Ramen'}
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByText('Pork Gyoza')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tonkotsu Ramen' }));
    expect(onOpen).toHaveBeenCalledWith(marutama.find((p) => p.dish.name === 'Tonkotsu Ramen'));
  });

  it('opens every dish when canOpen is not given, and none without onOpenPick', async () => {
    const view = await render(
      <RestaurantGroup
        place={SEED_PLACES.marutama}
        picks={marutama}
        mode="view"
        onOpenPick={jest.fn()}
      />,
    );
    expect(screen.getAllByRole('button')).toHaveLength(2);
    await view.rerender(
      <RestaurantGroup
        place={SEED_PLACES.marutama}
        picks={marutama}
        mode="view"
        canOpen={() => true}
      />,
    );
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
