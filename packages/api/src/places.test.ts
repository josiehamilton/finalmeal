import { describe, expect, it, vi } from 'vitest';
import type { FinalMealClient } from './client';
import { ApiError } from './errors';
import {
  formatPlaceLabel,
  getPopularPlaces,
  placeWhere,
  readPoint,
  searchPlaces,
  toPlace,
} from './places';

const ROW = {
  id: 'p1',
  source: 'custom' as const,
  name: 'Marutama',
  area: 'Bidwell St',
  address: '780 Bidwell St, Vancouver, BC',
  city: 'Vancouver',
  region: 'BC',
  country: 'CA',
  location: { type: 'Point', coordinates: [-123.1366, 49.2905] },
};

describe('placeWhere', () => {
  it('is the area, else the street before the first comma, else null', () => {
    expect(placeWhere({ area: 'Bidwell St', address: '780 Bidwell St, Vancouver' })).toBe(
      'Bidwell St',
    );
    expect(placeWhere({ area: '  ', address: ' 780 Bidwell St , Vancouver, BC' })).toBe(
      '780 Bidwell St',
    );
    expect(placeWhere({ area: null, address: null })).toBeNull();
  });
});

describe('formatPlaceLabel', () => {
  it('uses the area and the city', () => {
    expect(
      formatPlaceLabel({ area: 'Bidwell St', address: '780 Bidwell St', city: 'Vancouver' }),
    ).toBe('Bidwell St · Vancouver');
  });

  it('falls back to the first part of the address before a comma', () => {
    expect(
      formatPlaceLabel({
        area: null,
        address: ' 780 Bidwell St , Vancouver, BC',
        city: 'Vancouver',
      }),
    ).toBe('780 Bidwell St · Vancouver');
  });

  it('is just the city with neither an area nor an address', () => {
    expect(formatPlaceLabel({ area: null, address: null, city: 'Vancouver' })).toBe('Vancouver');
    expect(formatPlaceLabel({ area: '  ', address: ' , x', city: 'Vancouver' })).toBe('Vancouver');
  });
});

describe('toPlace', () => {
  it('is off the map only when the point is just the city centre', () => {
    expect(toPlace({ ...ROW, location_precision: 'city' }).onMap).toBe(false);
    expect(toPlace({ ...ROW, location_precision: 'exact' }).onMap).toBe(true);
    expect(toPlace(ROW).onMap).toBe(true);
  });

  it('maps a row, reading the point from GeoJSON (longitude first)', () => {
    expect(toPlace(ROW)).toEqual({
      id: 'p1',
      name: 'Marutama',
      area: 'Bidwell St',
      address: '780 Bidwell St, Vancouver, BC',
      city: 'Vancouver',
      region: 'BC',
      country: 'CA',
      source: 'custom',
      lat: 49.2905,
      lng: -123.1366,
      label: 'Bidwell St · Vancouver',
      onMap: true,
    });
  });

  it('reads the point from the EWKB hex PostgREST sends for a geography column', () => {
    // A real value from the local database: POINT(-123.1557 49.2682), SRID 4326.
    const place = toPlace({
      ...ROW,
      location: '0101000020E61000002EFF21FDF6C95EC0C364AA6054A24840',
    });
    expect(place.lng).toBeCloseTo(-123.1557, 4);
    expect(place.lat).toBeCloseTo(49.2682, 4);
  });

  it.each([
    ['a GeoJSON point with null coordinates', { type: 'Point', coordinates: null }],
    ['a GeoJSON point with a non-array coordinates value', { type: 'Point', coordinates: '1,2' }],
    ['a GeoJSON point with too few coordinates', { type: 'Point', coordinates: [1] }],
    ['a GeoJSON point with text coordinates', { type: 'Point', coordinates: ['1', '2'] }],
  ])('refuses %s with an ApiError, not a TypeError', (_n, location) => {
    expect(() => readPoint(location)).toThrow(ApiError);
  });

  it('reads a plain WKB point without an SRID, and a big-endian one', () => {
    // POINT(1 2), little endian, then big endian.
    expect(
      toPlace({ ...ROW, location: '0101000000000000000000F03F0000000000000040' }),
    ).toMatchObject({
      lng: 1,
      lat: 2,
    });
    expect(
      toPlace({ ...ROW, location: '00000000013FF00000000000004000000000000000' }),
    ).toMatchObject({
      lng: 1,
      lat: 2,
    });
  });

  it('maps an overture place and keeps nulls', () => {
    const place = toPlace({ ...ROW, source: 'overture', area: null, address: null, region: null });
    expect(place).toMatchObject({ source: 'overture', area: null, address: null, region: null });
    expect(place.label).toBe('Vancouver');
  });

  it('refuses a row with no readable point', () => {
    expect(() => toPlace({ ...ROW, location: 'garbage' })).toThrow(
      expect.objectContaining({ name: 'ApiError', code: 'unknown' }),
    );
  });
});

describe('searchPlaces', () => {
  it('has no distance without one from the server, or for a place pinned only to its city', async () => {
    const retry = vi.fn().mockResolvedValue({
      data: [
        { place: ROW, distance_m: null },
        { place: { ...ROW, id: 'p2', location_precision: 'city' }, distance_m: 500 },
      ],
      error: null,
    });
    const client = { rpc: vi.fn().mockReturnValue({ retry }) } as unknown as FinalMealClient;
    const places = await searchPlaces(client, 'maru', { lat: 49.28, lng: -123.12 });
    expect(places.map((p) => p.distanceM)).toEqual([null, null]);
  });

  it('returns nothing for a blank query without a point, without asking the backend', async () => {
    const rpc = vi.fn();
    const client = { rpc } as unknown as FinalMealClient;
    expect(await searchPlaces(client, '   ')).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('sends the city point and maps the rows', async () => {
    const retry = vi.fn().mockResolvedValue({
      data: [{ place: ROW, distance_m: 12 }],
      error: null,
    });
    const rpc = vi.fn().mockReturnValue({ retry });
    const client = { rpc } as unknown as FinalMealClient;
    const places = await searchPlaces(client, ' maru ', { lat: 49.28, lng: -123.12 }, 5);
    expect(rpc).toHaveBeenCalledWith(
      'search_places',
      { p_q: 'maru', p_lat: 49.28, p_lng: -123.12, p_lim: 5 },
      { get: true },
    );
    expect(places.map((p) => p.name)).toEqual(['Marutama']);
    expect(places[0]!.distanceM).toBe(12);
  });
});

describe('getPopularPlaces', () => {
  it('asks for the city by id and maps the rows, in the order given', async () => {
    const retry = vi.fn().mockResolvedValue({
      data: [
        { place: ROW, pick_count: 3, distance_m: 10 },
        { place: { ...ROW, id: 'p2', name: 'Kin Kao' }, pick_count: 1, distance_m: 20 },
      ],
      error: null,
    });
    const rpc = vi.fn().mockReturnValue({ retry });
    const client = { rpc } as unknown as FinalMealClient;
    const places = await getPopularPlaces(client, 'c1', 6);
    expect(rpc).toHaveBeenCalledWith(
      'popular_places',
      { p_city_id: 'c1', p_lim: 6 },
      { get: true },
    );
    expect(retry).toHaveBeenCalledWith(false);
    expect(places.map((p) => p.name)).toEqual(['Marutama', 'Kin Kao']);
    expect(places[0]).toMatchObject({ lat: 49.2905, lng: -123.1366 });
  });

  it('defaults to 12 and returns an empty list for no rows', async () => {
    const retry = vi.fn().mockResolvedValue({ data: null, error: null });
    const rpc = vi.fn().mockReturnValue({ retry });
    const client = { rpc } as unknown as FinalMealClient;
    await expect(getPopularPlaces(client, 'c1')).resolves.toEqual([]);
    expect(rpc).toHaveBeenCalledWith(
      'popular_places',
      { p_city_id: 'c1', p_lim: 12 },
      { get: true },
    );
  });

  it('turns a backend failure into an ApiError', async () => {
    const retry = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: 'boom', code: '57014' } });
    const client = { rpc: vi.fn().mockReturnValue({ retry }) } as unknown as FinalMealClient;
    await expect(getPopularPlaces(client, 'c1')).rejects.toMatchObject({ name: 'ApiError' });
  });
});
