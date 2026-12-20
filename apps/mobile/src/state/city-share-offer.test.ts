import AsyncStorage from '@react-native-async-storage/async-storage';
import { getMyPicks } from '@finalmeal/api';
import type { Pick, Place } from '@finalmeal/api';
import { offerCityShare } from './city-share-offer';

jest.mock('@finalmeal/api', () => ({
  ...jest.requireActual('@finalmeal/api'),
  getMyPicks: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ getSupabase: () => ({ fake: 'client' }) }));
const mockGetPicks = jest.mocked(getMyPicks);

const place = (id: string, city: string, region: string, country: string): Place => ({
  id,
  name: id,
  area: 'x',
  address: null,
  city,
  region,
  country,
  source: 'custom',
  lat: 0,
  lng: 0,
  label: city,
  onMap: true,
});
const NYC = place('ny1', 'New York', 'NY', 'US');
const VAN = place('v1', 'Vancouver', 'BC', 'CA');
const pickAt = (id: string, p: Place) => ({ id, place: p, tags: [] }) as unknown as Pick;
const picks = (n: number, p: Place) =>
  Array.from({ length: n }, (_, i) => pickAt(`${p.id}-${i}`, p));

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe('offerCityShare', () => {
  it('offers on the third pick in a city, with the chip’s key and name', async () => {
    mockGetPicks.mockResolvedValue(picks(3, NYC));
    expect(await offerCityShare('u1', NYC)).toEqual({ key: 'New York|NY|US', name: 'New York' });
  });

  it('does not offer on the first or second pick', async () => {
    mockGetPicks.mockResolvedValue(picks(1, NYC));
    expect(await offerCityShare('u1', NYC)).toBeNull();
    mockGetPicks.mockResolvedValue(picks(2, NYC));
    expect(await offerCityShare('u1', NYC)).toBeNull();
  });

  it('counts only the new pick’s city', async () => {
    mockGetPicks.mockResolvedValue([...picks(2, NYC), ...picks(5, VAN)]);
    expect(await offerCityShare('u1', NYC)).toBeNull();
  });

  it('does not offer the same city twice, but does offer a second city', async () => {
    mockGetPicks.mockResolvedValue([...picks(3, NYC), ...picks(3, VAN)]);
    expect(await offerCityShare('u1', NYC)).not.toBeNull();
    expect(await offerCityShare('u1', NYC)).toBeNull();
    expect(await offerCityShare('u1', VAN)).toEqual({ key: 'Vancouver|BC|CA', name: 'Vancouver' });
  });

  it('remembers per person, under share-prompted:<userId>', async () => {
    mockGetPicks.mockResolvedValue(picks(3, NYC));
    await offerCityShare('u1', NYC);
    expect(await AsyncStorage.getAllKeys()).toEqual(['share-prompted:u1']);
    expect(await offerCityShare('u2', NYC)).not.toBeNull();
  });

  it('skips silently when the picks cannot be loaded', async () => {
    mockGetPicks.mockRejectedValue(new Error('offline'));
    expect(await offerCityShare('u1', NYC)).toBeNull();
  });

  it('skips silently when storage fails, and when there is no user', async () => {
    mockGetPicks.mockResolvedValue(picks(3, NYC));
    const get = jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
    expect(await offerCityShare('u1', NYC)).toBeNull();
    get.mockRestore();
    const set = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
    expect(await offerCityShare('u1', NYC)).toBeNull();
    set.mockRestore();
    expect(await offerCityShare(undefined, NYC)).toBeNull();
  });
});
