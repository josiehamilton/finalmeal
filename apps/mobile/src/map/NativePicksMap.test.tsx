import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  byId,
  currentMapProps,
  emitMapEvent,
  mapMounts,
  markerPins,
  resetMapMock,
  setMapViewState,
} from '../test-support/map';
import { colors } from '@finalmeal/ui-tokens';
import { loadMapStyle, MAP_STYLE_TIMEOUT_MS, resetMapStyleCache } from './style-cache';
import type { MapPin } from './bridge';
import { NativePicksMap, regionFromView } from './NativePicksMap';

const CAMERA = { lat: 49.28, lng: -123.12, zoom: 12 };
const PINS: MapPin[] = [
  { id: 'a', lat: 49.28, lng: -123.12, tier: 'final', label: 'Marutama · 14 lists' },
  { id: 'b', lat: 49.26, lng: -123.1, tier: 'honorable', label: 'Skewers' },
];

beforeEach(() => resetMapMock());

describe('NativePicksMap', () => {
  it('draws one marker per pin, named for the place and the kind of pick', async () => {
    await render(<NativePicksMap initialCamera={CAMERA} pins={PINS} selectedId={null} />);
    expect(byId(markerPins())).toEqual(byId(PINS));
    expect(
      screen.getByRole('button', { name: 'Marutama · 14 lists, Final Meal pick' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Skewers, Honorable Mention pick' }),
    ).toBeOnTheScreen();
  });

  it('marks the selected pin and shows its callout under it', async () => {
    await render(<NativePicksMap initialCamera={CAMERA} pins={PINS} selectedId="b" />);
    expect(
      screen.getByRole('button', { name: 'Skewers, Honorable Mention pick, selected' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Skewers')).toBeOnTheScreen();
    expect(screen.queryByText('Marutama · 14 lists')).toBeNull();
  });

  it('calls the selection callback with the pressed pin’s id', async () => {
    const onPinPress = jest.fn();
    await render(
      <NativePicksMap
        initialCamera={CAMERA}
        pins={PINS}
        selectedId={null}
        onPinPress={onPinPress}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Skewers, Honorable Mention pick' }));
    expect(onPinPress).toHaveBeenCalledWith('b');
  });

  it('turns a region change into a MapRegion', async () => {
    const onRegionChange = jest.fn();
    await render(
      <NativePicksMap
        initialCamera={CAMERA}
        pins={[]}
        selectedId={null}
        onRegionChange={onRegionChange}
      />,
    );
    await emitMapEvent({
      type: 'region',
      region: {
        bounds: { west: -123.2, south: 49.2, east: -123, north: 49.3 },
        center: { lat: 49.25, lng: -123.1 },
        zoom: 13,
      },
    });
    expect(onRegionChange).toHaveBeenCalledWith({
      bounds: { west: -123.2, south: 49.2, east: -123, north: 49.3 },
      center: { lat: 49.25, lng: -123.1 },
      zoom: 13,
    });
  });

  it('wraps a region across the antimeridian and clamps its latitude', async () => {
    const onRegionChange = jest.fn();
    await render(
      <NativePicksMap
        initialCamera={CAMERA}
        pins={[]}
        selectedId={null}
        onRegionChange={onRegionChange}
      />,
    );
    const props = currentMapProps();
    await act(async () =>
      props.onRegionDidChange?.({
        nativeEvent: {
          center: [185, 0],
          zoom: 3,
          bounds: [175, -95, 195, 95],
          bearing: 0,
          pitch: 0,
        },
      }),
    );
    expect(onRegionChange).toHaveBeenCalledWith({
      bounds: { west: 175, south: -90, east: -165, north: 90 },
      center: { lat: 0, lng: -175 },
      zoom: 3,
    });
  });

  it('reports the map’s own view once it has loaded', async () => {
    const onRegionChange = jest.fn();
    setMapViewState({
      center: [-123.12, 49.28],
      zoom: 12,
      bearing: 0,
      pitch: 0,
      bounds: [-123.3, 49.2, -122.9, 49.35],
    });
    await render(
      <NativePicksMap
        initialCamera={CAMERA}
        pins={[]}
        selectedId={null}
        onRegionChange={onRegionChange}
      />,
    );
    await emitMapEvent({ type: 'ready' });
    expect(onRegionChange).toHaveBeenCalledWith({
      bounds: { west: -123.3, south: 49.2, east: -122.9, north: 49.35 },
      center: { lat: 49.28, lng: -123.12 },
      zoom: 12,
    });
  });

  it('shows the error when the map fails to load, and Try again mounts the map afresh', async () => {
    await render(<NativePicksMap initialCamera={CAMERA} pins={PINS} selectedId={null} />);
    expect(mapMounts()).toBe(1);
    await emitMapEvent({ type: 'error', reason: 'load' });
    expect(screen.getByText('The map didn’t load.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Try again'));
    expect(mapMounts()).toBe(2);
    expect(screen.queryByText('The map didn’t load.')).toBeNull();
    expect(screen.getByTestId('map-loading')).toBeOnTheScreen();
  });

  describe('when the style cannot be fetched', () => {
    afterEach(() => jest.restoreAllMocks());

    it('shows the same error, and Try again fetches it again', async () => {
      resetMapStyleCache();
      const fetcher = jest
        .spyOn(globalThis, 'fetch')
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue({
          ok: true,
          json: async () => ({
            version: 8,
            sources: {},
            layers: [{ id: 'bg', type: 'background' }],
          }),
        } as Response);
      await render(<NativePicksMap initialCamera={CAMERA} pins={PINS} selectedId={null} />);
      expect(await screen.findByText('The map didn’t load.')).toBeOnTheScreen();
      expect(mapMounts()).toBe(0);
      await fireEvent.press(screen.getByText('Try again'));
      expect(await screen.findByTestId('native-map')).toBeOnTheScreen();
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(mapMounts()).toBe(1);
    });

    it('gives up on a style request that never answers, and Try again asks again', async () => {
      jest.useFakeTimers();
      try {
        resetMapStyleCache();
        const fetcher = jest
          .spyOn(globalThis, 'fetch')
          .mockImplementationOnce(() => new Promise<Response>(() => {}))
          .mockResolvedValue({
            ok: true,
            json: async () => ({
              version: 8,
              sources: {},
              layers: [{ id: 'bg', type: 'background' }],
            }),
          } as Response);
        await render(<NativePicksMap initialCamera={CAMERA} pins={PINS} selectedId={null} />);
        expect(screen.getByTestId('map-loading')).toBeOnTheScreen();
        await act(async () => {
          await jest.advanceTimersByTimeAsync(MAP_STYLE_TIMEOUT_MS + 1);
        });
        expect(screen.getByText('The map didn’t load.')).toBeOnTheScreen();
        await fireEvent.press(screen.getByText('Try again'));
        await act(async () => {
          await jest.advanceTimersByTimeAsync(10);
        });
        expect(fetcher).toHaveBeenCalledTimes(2);
        expect(mapMounts()).toBe(1);
      } finally {
        jest.useRealTimers();
      }
    });

    it('loads the style through the app’s one fetch', async () => {
      resetMapStyleCache();
      const fetcher = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: true,
        json: async () => ({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background' }] }),
      } as Response);
      await loadMapStyle();
      await loadMapStyle();
      expect(fetcher).toHaveBeenCalledTimes(1);
    });
  });

  it('gives the map the recoloured style, an attribution button and no logo', async () => {
    await render(<NativePicksMap initialCamera={CAMERA} pins={[]} selectedId={null} />);
    const props = currentMapProps();
    expect(typeof props.mapStyle).toBe('string');
    expect(JSON.parse(props.mapStyle as string)).toEqual(expect.objectContaining({ version: 8 }));
    expect(props.attribution).toBe(true);
    expect(props.logo).toBe(false);
    // Not the platform's default (blue on iPhone): the canvas's smoke tone.
    expect(props.tintColor).toBe(colors.smoke);
  });

  it('never asks for the phone’s position: no prop and no child enables it', async () => {
    await render(<NativePicksMap initialCamera={CAMERA} pins={PINS} selectedId="a" />);
    const props = currentMapProps();
    expect(Object.keys(props).filter((key) => /location/i.test(key))).toEqual([]);
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/location/i);
    // The source scan in screens/add-flow-no-location.test.ts is the guard for the library's location pieces.
  });
});

describe('NativePicksMap: drawing order', () => {
  it('draws honorable pins first, then final ones, and the selected pin last, so it is on top', async () => {
    const pins: MapPin[] = [
      { id: 'f1', lat: 1, lng: 1, tier: 'final', label: 'F1' },
      { id: 'h1', lat: 1, lng: 1, tier: 'honorable', label: 'H1' },
      { id: 'f2', lat: 1, lng: 1, tier: 'final', label: 'F2' },
      { id: 'h2', lat: 1, lng: 1, tier: 'honorable', label: 'H2' },
    ];
    await render(<NativePicksMap initialCamera={CAMERA} pins={pins} selectedId="h1" />);
    expect(markerPins().map((p) => p.id)).toEqual(['h2', 'f1', 'f2', 'h1']);
  });
});

describe('regionFromView', () => {
  it('turns a world-wide view into -180..180', () => {
    expect(
      regionFromView({ center: [0, 0], zoom: 0, bounds: [-400, -90, 400, 90] })?.bounds,
    ).toEqual({
      west: -180,
      south: -90,
      east: 180,
      north: 90,
    });
  });

  it('is null for a view that is not made of numbers', () => {
    expect(regionFromView({ center: [NaN, 0], zoom: 1, bounds: [0, 0, 1, 1] })).toBeNull();
    expect(regionFromView({ center: [0, 0], zoom: 1, bounds: [0, 0, 1] as never })).toBeNull();
    expect(
      regionFromView({ center: [0, 0], zoom: undefined as never, bounds: [0, 0, 1, 1] }),
    ).toBeNull();
  });
});
