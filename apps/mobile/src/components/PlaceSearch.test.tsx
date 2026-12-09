import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getCity, getPopularPlaces, searchPlaces } from '@finalmeal/api';
import type { Place } from '@finalmeal/api';
import { PLACE } from '../test-support/add-dish';
import { PlaceSearch } from './PlaceSearch';
import type { SearchCity } from '../state/add-dish';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  searchPlaces: jest.fn(),
  getPopularPlaces: jest.fn(),
  getCity: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
jest.mock('./CityPicker', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CityPicker: ({
      onChange,
      allowCurrentLocation,
    }: {
      onChange: (city: unknown) => void;
      allowCurrentLocation?: boolean;
    }) => (
      <>
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange({ id: 'c9', label: 'Tokyo, Japan', name: 'Tokyo' })}
        >
          <Text>pick Tokyo</Text>
        </Pressable>
        <Text>{allowCurrentLocation ? 'location button' : 'no location button'}</Text>
      </>
    ),
  };
});
const mockSearch = jest.mocked(searchPlaces);
const mockPopular = jest.mocked(getPopularPlaces);
const mockGetCity = jest.mocked(getCity);

const VANCOUVER = { lat: 49.2827, lng: -123.1207 };
const TOKYO = { lat: 35.68, lng: 139.69 };
const HOME = { id: 'c1', label: 'Vancouver, BC, Canada' };
const RESULT: Place = { ...PLACE };

function Harness({
  initial = null,
  home = HOME,
  onChoose = jest.fn(),
  onAddNew = jest.fn(),
}: {
  initial?: SearchCity | null;
  home?: { id: string; label: string } | null;
  onChoose?: (p: Place) => void;
  onAddNew?: (text: string) => void;
}) {
  const [city, setCity] = useState<SearchCity | null>(initial);
  return (
    <PlaceSearch
      homeCity={home}
      city={city}
      onCityChange={setCity}
      onChoose={onChoose}
      onAddNew={onAddNew}
    />
  );
}

async function wait(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

describe('PlaceSearch', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockSearch.mockResolvedValue([{ ...RESULT, distanceM: null }]);
    mockPopular.mockResolvedValue([RESULT]);
    mockGetCity.mockImplementation(async (_client, id) =>
      id === 'c9'
        ? ({ id: 'c9', label: 'Tokyo, Japan', name: 'Tokyo', ...TOKYO } as never)
        : ({ id: 'c1', label: HOME.label, name: 'Vancouver', ...VANCOUVER } as never),
    );
  });
  afterEach(() => jest.useRealTimers());

  it('defaults the city chip to the home city and ranks with its point', async () => {
    await render(<Harness />);
    await wait(0);
    expect(mockGetCity).toHaveBeenCalledWith({ fake: 'client' }, 'c1');
    expect(
      screen.getByRole('button', { name: 'In Vancouver, BC, Canada · Change' }),
    ).toBeOnTheScreen();
    await wait(300);
    expect(mockPopular).toHaveBeenCalledWith({ fake: 'client' }, 'c1', 12);
    expect(mockSearch).not.toHaveBeenCalled();
  });

  it('uses the last city chosen in the flow instead of the home city', async () => {
    await render(<Harness initial={{ id: 'c9', label: 'Tokyo, Japan', point: TOKYO }} />);
    await wait(300);
    expect(mockGetCity).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'In Tokyo, Japan · Change' })).toBeOnTheScreen();
    expect(mockPopular).toHaveBeenCalledWith({ fake: 'client' }, 'c9', 12);
    expect(mockSearch).not.toHaveBeenCalled();
  });

  it('shows the city’s most-picked spots for an empty field (by city id), with name and area · city', async () => {
    mockPopular.mockResolvedValue([
      RESULT,
      { ...RESULT, id: 'p2', name: 'Kin Kao', label: 'Main St · Vancouver' },
    ]);
    await render(<Harness />);
    await wait(300);
    expect(screen.getByText('Kin Kao')).toBeOnTheScreen();
    expect(mockSearch).not.toHaveBeenCalled();
    expect(screen.getByText('Marutama Ramen')).toBeOnTheScreen();
    expect(screen.getByText('Bidwell St · Vancouver')).toBeOnTheScreen();
    expect(screen.queryByText(/ km| m$/)).toBeNull();
  });

  it('debounces typing by 300 ms', async () => {
    await render(<Harness />);
    await wait(300);
    mockSearch.mockClear();
    mockPopular.mockClear();
    const field = screen.getByPlaceholderText('Search restaurants');
    await fireEvent.changeText(field, 'mar');
    await wait(200);
    await fireEvent.changeText(field, 'maru');
    await wait(299);
    expect(mockSearch).not.toHaveBeenCalled();
    await wait(1);
    expect(mockSearch).toHaveBeenCalledTimes(1);
    expect(mockSearch).toHaveBeenCalledWith({ fake: 'client' }, 'maru', VANCOUVER, 12);
    expect(mockPopular).not.toHaveBeenCalled();
  });

  it('changing the city re-runs the search with the new point', async () => {
    await render(<Harness />);
    await wait(300);
    await fireEvent.changeText(screen.getByPlaceholderText('Search restaurants'), 'ramen');
    await wait(300);
    mockSearch.mockClear();
    await fireEvent.press(
      screen.getByRole('button', { name: 'In Vancouver, BC, Canada · Change' }),
    );
    await fireEvent.press(screen.getByText('pick Tokyo'));
    await wait(0);
    expect(mockGetCity).toHaveBeenCalledWith({ fake: 'client' }, 'c9');
    expect(screen.getByRole('button', { name: 'In Tokyo, Japan · Change' })).toBeOnTheScreen();
    await wait(300);
    expect(mockSearch).toHaveBeenCalledWith({ fake: 'client' }, 'ramen', TOKYO, 12);
  });

  it('keeps the previous city and says so when the new city cannot be read', async () => {
    await render(<Harness />);
    await wait(300);
    mockGetCity.mockRejectedValue(new TypeError('Network request failed'));
    mockPopular.mockClear();
    await fireEvent.press(
      screen.getByRole('button', { name: 'In Vancouver, BC, Canada · Change' }),
    );
    await fireEvent.press(screen.getByText('pick Tokyo'));
    await wait(0);
    expect(
      screen.getByRole('button', { name: 'In Vancouver, BC, Canada · Change' }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'In Tokyo, Japan · Change' })).toBeNull();
    expect(screen.getByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
    await wait(300);
    expect(mockPopular).not.toHaveBeenCalledWith({ fake: 'client' }, 'c9', 12);
  });

  it('keeps the previous city when the new city is not found', async () => {
    await render(<Harness />);
    await wait(300);
    mockGetCity.mockResolvedValue(null);
    await fireEvent.press(
      screen.getByRole('button', { name: 'In Vancouver, BC, Canada · Change' }),
    );
    await fireEvent.press(screen.getByText('pick Tokyo'));
    await wait(0);
    expect(
      screen.getByRole('button', { name: 'In Vancouver, BC, Canada · Change' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Something went wrong. Try again.')).toBeOnTheScreen();
  });

  it('changing the city with an empty field lists the new city’s popular spots', async () => {
    await render(<Harness />);
    await wait(300);
    mockPopular.mockClear();
    await fireEvent.press(
      screen.getByRole('button', { name: 'In Vancouver, BC, Canada · Change' }),
    );
    await fireEvent.press(screen.getByText('pick Tokyo'));
    await wait(300);
    expect(mockPopular).toHaveBeenCalledWith({ fake: 'client' }, 'c9', 12);
  });

  it('says Choose a city, with no Change, and lists nothing while there is no city', async () => {
    await render(<Harness home={null} />);
    await wait(300);
    expect(screen.getByRole('button', { name: 'Choose a city' })).toBeOnTheScreen();
    expect(screen.queryByText(/Change/)).toBeNull();
    expect(mockPopular).not.toHaveBeenCalled();
    expect(mockSearch).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose a city' }));
    await fireEvent.press(screen.getByText('pick Tokyo'));
    await wait(300);
    expect(mockPopular).toHaveBeenCalledWith({ fake: 'client' }, 'c9', 12);
  });

  it('opens the city picker without the current-location button', async () => {
    await render(<Harness />);
    await wait(300);
    await fireEvent.press(
      screen.getByRole('button', { name: 'In Vancouver, BC, Canada · Change' }),
    );
    expect(screen.getByText('no location button')).toBeOnTheScreen();
  });

  it('chooses a place', async () => {
    const onChoose = jest.fn();
    await render(<Harness onChoose={onChoose} />);
    await wait(300);
    await fireEvent.press(screen.getByText('Marutama Ramen'));
    expect(onChoose).toHaveBeenCalledWith(RESULT);
  });

  it('offers "Can’t find it? Add it" with the typed text', async () => {
    const onAddNew = jest.fn();
    await render(<Harness onAddNew={onAddNew} />);
    await wait(300);
    await fireEvent.changeText(screen.getByPlaceholderText('Search restaurants'), 'Taco Truck');
    await fireEvent.press(screen.getByRole('button', { name: 'Can’t find it? Add it' }));
    expect(onAddNew).toHaveBeenCalledWith('Taco Truck');
  });

  it('shows friendly copy when the search fails', async () => {
    mockPopular.mockRejectedValue(new TypeError('Network request failed'));
    await render(<Harness />);
    await wait(300);
    expect(screen.getByText('Can’t reach the kitchen right now.')).toBeOnTheScreen();
  });

  it('still searches when the home city cannot be read (no ranking point)', async () => {
    mockGetCity.mockRejectedValue(new TypeError('Network request failed'));
    await render(<Harness />);
    await wait(0);
    expect(
      screen.getByRole('button', { name: 'In Vancouver, BC, Canada · Change' }),
    ).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByPlaceholderText('Search restaurants'), 'maru');
    await wait(300);
    expect(mockSearch).toHaveBeenLastCalledWith({ fake: 'client' }, 'maru', undefined, 12);
  });
});
