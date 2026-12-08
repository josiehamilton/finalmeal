import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  byId,
  cameraCalls,
  currentMapCamera,
  currentMapProps,
  emitMapEvent,
  mapMounts,
  resetMapMock,
  sentCommands,
} from '../test-support/map';
import type { MapPin, MapRegion } from './bridge';
import { PicksMap, TOUCH_LOCK_TIMEOUT_MS } from './PicksMap';
import type { PicksMapHandle, PicksMapProps } from './PicksMap';

const CAMERA = { lat: 49.28, lng: -123.12, zoom: 12 };
const PINS: MapPin[] = [
  { id: 'a', lat: 49.28, lng: -123.12, tier: 'final', label: 'Marutama · 14 lists' },
  { id: 'b', lat: 49.26, lng: -123.1, tier: 'honorable', label: 'Skewers' },
];
const REGION: MapRegion = {
  bounds: { west: -123.2, south: 49.2, east: -123, north: 49.3 },
  center: { lat: 49.25, lng: -123.1 },
  zoom: 13,
};

async function setup(overrides: Partial<PicksMapProps> = {}) {
  const props: PicksMapProps = {
    initialCamera: CAMERA,
    pins: PINS,
    selectedId: null,
    ...overrides,
  };
  const view = await render(<PicksMap {...props} />);
  return { props, ...view };
}

const fits = () => sentCommands().filter((c) => c.type === 'fitPins');

beforeEach(() => {
  resetMapMock();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

describe('PicksMap', () => {
  it('opens one native map at the camera, with a placeholder until it has loaded', async () => {
    await setup();
    expect(mapMounts()).toBe(1);
    expect(currentMapCamera()).toEqual(CAMERA);
    expect(screen.getByTestId('map-loading')).toBeTruthy();
    await emitMapEvent({ type: 'ready' });
    expect(screen.queryByTestId('map-loading')).toBeNull();
  });

  it('passes its pins and selection on as markers', async () => {
    const { rerender, props } = await setup({ selectedId: 'a' });
    expect(sentCommands()).toContainEqual({ type: 'setPins', pins: byId(PINS) });
    expect(sentCommands()).toContainEqual({ type: 'select', id: 'a' });
    await rerender(<PicksMap {...props} pins={[PINS[1]!]} selectedId="b" />);
    expect(sentCommands()).toContainEqual({ type: 'setPins', pins: [PINS[1]] });
    expect(sentCommands()).toContainEqual({ type: 'select', id: 'b' });
  });

  it('gives the Camera the insets, and again when they change', async () => {
    const { rerender, props } = await setup({ insets: { top: 90, bottom: 300 } });
    expect(sentCommands().filter((c) => c.type === 'setInsets')).toEqual([
      { type: 'setInsets', top: 90, bottom: 300 },
    ]);
    await rerender(<PicksMap {...props} insets={{ top: 90, bottom: 300 }} />);
    expect(sentCommands().filter((c) => c.type === 'setInsets')).toHaveLength(1);
    await rerender(<PicksMap {...props} insets={{ top: 10, bottom: 200 }} />);
    expect(sentCommands().filter((c) => c.type === 'setInsets')).toEqual([
      { type: 'setInsets', top: 90, bottom: 300 },
      { type: 'setInsets', top: 10, bottom: 200 },
    ]);
  });

  it('flies to a camera through its handle, once the map is ready', async () => {
    const ref = createRef<PicksMapHandle>();
    await render(<PicksMap ref={ref} initialCamera={CAMERA} pins={[]} selectedId={null} />);
    await act(async () => ref.current?.flyTo({ lat: 1, lng: 2, zoom: 15 }));
    expect(cameraCalls()).toEqual([]);
    await emitMapEvent({ type: 'ready' });
    expect(sentCommands()).toContainEqual({ type: 'flyTo', camera: { lat: 1, lng: 2, zoom: 15 } });
    await act(async () => ref.current?.flyTo({ lat: 3, lng: 4, zoom: 12 }));
    expect(
      sentCommands()
        .filter((c) => c.type === 'flyTo')
        .at(-1),
    ).toEqual({
      type: 'flyTo',
      camera: { lat: 3, lng: 4, zoom: 12 },
    });
  });

  it('passes a region on to onRegionChange', async () => {
    const onRegionChange = jest.fn();
    await setup({ onRegionChange });
    await emitMapEvent({ type: 'region', region: REGION });
    expect(onRegionChange).toHaveBeenCalledWith(REGION);
  });

  it('calls onPinPress with the pin’s id', async () => {
    const onPinPress = jest.fn();
    await setup({ onPinPress });
    await emitMapEvent({ type: 'pinPress', id: 'b' });
    expect(onPinPress).toHaveBeenCalledWith('b');
  });

  it('calls onMapPress for a bare-map tap', async () => {
    const onMapPress = jest.fn();
    await setup({ onMapPress });
    await emitMapEvent({ type: 'mapPress' });
    expect(onMapPress).toHaveBeenCalledTimes(1);
  });

  it('says the map did not load, and Try again remounts it where it was looking', async () => {
    const { props, rerender } = await setup({ selectedId: 'a', insets: { top: 5, bottom: 250 } });
    await emitMapEvent({ type: 'ready' });
    await emitMapEvent({ type: 'region', region: REGION });
    await emitMapEvent({ type: 'error', reason: 'load' });
    expect(screen.getByText('The map didn’t load.')).toBeTruthy();
    await rerender(<PicksMap {...props} selectedId="b" insets={{ top: 5, bottom: 250 }} />);
    await fireEvent.press(screen.getByText('Try again'));
    expect(mapMounts()).toBe(2);
    expect(screen.queryByText('The map didn’t load.')).toBeNull();
    expect(screen.getByTestId('map-loading')).toBeTruthy();
    expect(currentMapCamera()).toEqual({ lat: 49.25, lng: -123.1, zoom: 13 });
    expect(sentCommands()).toContainEqual({ type: 'setPins', pins: byId(PINS) });
    expect(
      sentCommands()
        .filter((c) => c.type === 'select')
        .at(-1),
    ).toEqual({ type: 'select', id: 'b' });
  });

  it('drops flyTo calls while the error shows, so Try again does not fly somewhere stale', async () => {
    const ref = createRef<PicksMapHandle>();
    await render(<PicksMap ref={ref} initialCamera={CAMERA} pins={[]} selectedId={null} />);
    await act(async () => ref.current?.flyTo({ lat: 1, lng: 2, zoom: 15 }));
    await emitMapEvent({ type: 'error', reason: 'load' });
    await act(async () => ref.current?.flyTo({ lat: 3, lng: 4, zoom: 15 }));
    await fireEvent.press(screen.getByText('Try again'));
    await emitMapEvent({ type: 'ready' });
    expect(sentCommands().some((c) => c.type === 'flyTo')).toBe(false);
  });

  it('keeps showing the error when a ready arrives after it', async () => {
    await setup();
    await emitMapEvent({ type: 'error', reason: 'load' });
    await emitMapEvent({ type: 'ready' });
    expect(screen.getByText('The map didn’t load.')).toBeTruthy();
  });

  it('turns every gesture off for a map that only shows', async () => {
    await setup({ interactive: false });
    const props = currentMapProps();
    for (const gesture of [
      'dragPan',
      'touchZoom',
      'doubleTapZoom',
      'doubleTapHoldZoom',
      'touchRotate',
      'touchPitch',
    ]) {
      expect(props[gesture]).toBe(false);
    }
  });

  it('pans and zooms, but never rotates or tilts, an interactive map', async () => {
    await setup();
    const props = currentMapProps();
    expect(props.dragPan).toBe(true);
    expect(props.touchZoom).toBe(true);
    expect(props.touchRotate).toBe(false);
    expect(props.touchPitch).toBe(false);
  });

  describe('fitOnFirstPins', () => {
    it('frames the pins once, after the first non-empty set, once ready', async () => {
      const { rerender, props } = await setup({ fitOnFirstPins: true, pins: [] });
      await emitMapEvent({ type: 'ready' });
      expect(fits()).toEqual([]);
      await rerender(<PicksMap {...props} fitOnFirstPins pins={PINS} />);
      await rerender(<PicksMap {...props} fitOnFirstPins pins={[PINS[0]!]} />);
      expect(fits()).toHaveLength(1);
    });

    it('never zooms in past 14, even for one pin', async () => {
      await setup({ fitOnFirstPins: true, pins: [PINS[0]!] });
      await emitMapEvent({ type: 'ready' });
      expect(fits()).toEqual([
        { type: 'fitPins', center: [-123.12, expect.closeTo(49.28, 5)], zoom: 14 },
      ]);
    });

    it('fits when the pins were there before ready, once it is', async () => {
      await setup({ fitOnFirstPins: true });
      expect(fits()).toEqual([]);
      await emitMapEvent({ type: 'ready' });
      expect(fits()).toHaveLength(1);
      expect((fits()[0] as { zoom: number }).zoom).toBeLessThanOrEqual(14);
    });

    it('does nothing without the prop', async () => {
      await setup();
      await emitMapEvent({ type: 'ready' });
      expect(fits()).toEqual([]);
    });
  });

  describe('fitKey', () => {
    it('frames the pins again when the key changes, without remounting', async () => {
      const { rerender, props } = await setup({ fitOnFirstPins: true, fitKey: 'all' });
      await emitMapEvent({ type: 'ready' });
      const before = fits().length;
      await rerender(<PicksMap {...props} fitOnFirstPins fitKey="all" />);
      expect(fits()).toHaveLength(before);
      await rerender(<PicksMap {...props} fitOnFirstPins fitKey="honorable" />);
      expect(fits()).toHaveLength(before + 1);
      expect(mapMounts()).toBe(1);
    });

    it('does not frame an empty set', async () => {
      const { rerender, props } = await setup({ fitKey: 'a', pins: [] });
      await emitMapEvent({ type: 'ready' });
      await rerender(<PicksMap {...props} pins={[]} fitKey="b" />);
      expect(fits()).toEqual([]);
    });
  });
});

describe('PicksMap: embedded scroll lock', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('locks on touch, unlocks on end, and unlocks by itself if the end never arrives', async () => {
    const onTouchLock = jest.fn();
    await setup({ embedded: true, onTouchLock, testID: 'map' });
    const box = screen.getByTestId('map');
    await fireEvent(box, 'touchStart');
    expect(onTouchLock).toHaveBeenLastCalledWith(true);
    await fireEvent(box, 'touchEnd');
    expect(onTouchLock).toHaveBeenLastCalledWith(false);
    onTouchLock.mockClear();
    await fireEvent(box, 'touchStart');
    await act(async () => jest.advanceTimersByTime(TOUCH_LOCK_TIMEOUT_MS - 100));
    await fireEvent(box, 'touchMove');
    await act(async () => jest.advanceTimersByTime(TOUCH_LOCK_TIMEOUT_MS - 100));
    expect(onTouchLock).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(200));
    expect(onTouchLock).toHaveBeenLastCalledWith(false);
  });

  it('locks again when a move arrives after the lease expired, and unlocks on end', async () => {
    const onTouchLock = jest.fn();
    const view = await setup({ embedded: true, onTouchLock, testID: 'map' });
    const box = view.getByTestId('map');
    await fireEvent(box, 'touchStart');
    await act(async () => jest.advanceTimersByTime(TOUCH_LOCK_TIMEOUT_MS + 100));
    expect(onTouchLock).toHaveBeenLastCalledWith(false);
    onTouchLock.mockClear();
    await fireEvent(box, 'touchMove');
    expect(onTouchLock).toHaveBeenLastCalledWith(true);
    await fireEvent(box, 'touchEnd');
    expect(onTouchLock).toHaveBeenLastCalledWith(false);
  });

  it('releases a held lock when the map unmounts', async () => {
    const onTouchLock = jest.fn();
    const view = await setup({ embedded: true, onTouchLock, testID: 'map' });
    await fireEvent(view.getByTestId('map'), 'touchStart');
    onTouchLock.mockClear();
    await view.unmount();
    expect(onTouchLock).toHaveBeenLastCalledWith(false);
  });

  it('does not call the lock on unmount when none is held', async () => {
    const onTouchLock = jest.fn();
    const view = await setup({ embedded: true, onTouchLock, testID: 'map' });
    await view.unmount();
    expect(onTouchLock).not.toHaveBeenCalled();
  });
});
