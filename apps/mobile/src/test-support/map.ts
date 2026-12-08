import { Children, isValidElement } from 'react';
import type { ReactElement } from 'react';
import { act } from '@testing-library/react-native';
import * as maplibre from '@maplibre/maplibre-react-native';
import type { MapPin, MapRegion } from '../map/bridge';
import { primeMapStyle, resetMapStyleCache } from '../map/style-cache';

/** What the native map tells the app, in the words the screen tests use. */
export type MapEvent =
  | { type: 'ready' }
  | { type: 'region'; region: MapRegion }
  | { type: 'pinPress'; id: string }
  | { type: 'mapPress' }
  | { type: 'error'; reason: 'load' | 'style' };

/** The props of the mock Map that tests read or call. */
interface MockMapProps {
  [key: string]: unknown;
  children?: unknown;
  dragPan?: boolean;
  touchZoom?: boolean;
  doubleTapZoom?: boolean;
  doubleTapHoldZoom?: boolean;
  touchRotate?: boolean;
  touchPitch?: boolean;
  mapStyle?: unknown;
  attribution?: boolean;
  logo?: boolean;
  onPress?: (e: unknown) => void;
  onRegionDidChange?: (e: { nativeEvent: unknown }) => void;
  onDidFinishLoadingMap?: () => void;
  onDidFailLoadingMap?: () => void;
}

/** The recorded state of the `@maplibre/maplibre-react-native` mock (`apps/mobile/__mocks__`). */
interface MapMockState {
  maps: Array<{ props: MockMapProps }>;
  cameras: Array<{ props: { initialViewState?: { center?: [number, number]; zoom?: number } } }>;
  cameraCalls: Array<{ method: string; args: unknown[] }>;
  paddings: Array<{ top: number; bottom: number }>;
  mounts: number;
  viewState: Record<string, unknown> | null;
  reset(): void;
}

/** Read through a plain import, so it is the very module instance the component under test uses. */
function state(): MapMockState {
  return (maplibre as unknown as { mapMockState: MapMockState }).mapMockState;
}

const STUB_STYLE = { version: 8, sources: {}, layers: [{ id: 'background', type: 'background' }] };

/** Forgets every map of earlier tests and gives the app a style, so no test needs the network. Call it in `beforeEach`. */
export function resetMapMock() {
  state().reset();
  resetMapStyleCache();
  primeMapStyle(STUB_STYLE);
}

/** The props of the Map that is mounted now (the newest one). */
export function currentMapProps() {
  const instance = state().maps[state().maps.length - 1];
  if (!instance) throw new Error('No map is mounted');
  return instance.props;
}

/** Where the mounted map opened: its Camera's initial view. */
export function currentMapCamera() {
  const view = state().cameras[state().cameras.length - 1]?.props.initialViewState;
  if (!view?.center || view.zoom === undefined) throw new Error('No map camera is mounted');
  return { lat: view.center[1], lng: view.center[0], zoom: view.zoom };
}

/** How many maps have been mounted since `resetMapMock` (a remount adds one). */
export function mapMounts(): number {
  return state().mounts;
}

/** The camera calls made on the mounted maps, in order. */
export function cameraCalls() {
  return state().cameraCalls;
}

/** Sets what the map answers when asked for its current view. */
export function setMapViewState(view: Record<string, unknown> | null) {
  state().viewState = view;
}

interface MarkerElementProps {
  id?: string;
  onPress?: (e: unknown) => void;
  children: { props: { pin: MapPin; selected?: boolean } };
}

/** The markers the app rendered into the mounted map, in render order (the callout is not a pin). */
function markerElements(): Array<ReactElement<MarkerElementProps>> {
  const map = state().maps[state().maps.length - 1];
  if (!map) return [];
  return Children.toArray(map.props.children as never).filter(
    (child): child is ReactElement<MarkerElementProps> =>
      isValidElement(child) &&
      typeof (child.props as MarkerElementProps).id === 'string' &&
      !(child.props as MarkerElementProps).id!.startsWith('callout:'),
  );
}

/** The pins the app has put on the map, in the order the map draws them. */
export function markerPins(): MapPin[] {
  return markerElements().map((m) => m.props.children.props.pin);
}

/** Pins in id order: the map draws them in layers (honorable, final, selected), so tests compare by id. */
export function byId<T extends { id: string }>(pins: T[]): T[] {
  return [...pins].sort((a, b) => a.id.localeCompare(b.id));
}

/** The id of the selected pin, or null. */
export function selectedMarkerId(): string | null {
  const selected = markerElements().find((m) => m.props.children.props.selected);
  return selected ? selected.props.children.props.pin.id : null;
}

/** The map reports an event, as the native map would. */
export async function emitMapEvent(event: MapEvent) {
  const props = currentMapProps();
  await act(async () => {
    switch (event.type) {
      case 'ready':
        props.onDidFinishLoadingMap?.();
        break;
      case 'error':
        props.onDidFailLoadingMap?.();
        break;
      case 'mapPress':
        props.onPress?.({ nativeEvent: { lngLat: [0, 0], point: [0, 0] } });
        break;
      case 'region': {
        const { bounds, center, zoom } = event.region;
        props.onRegionDidChange?.({
          nativeEvent: {
            center: [center.lng, center.lat],
            zoom,
            bearing: 0,
            pitch: 0,
            bounds: [bounds.west, bounds.south, bounds.east, bounds.north],
            animated: false,
            userInteraction: true,
          },
        });
        break;
      }
      case 'pinPress': {
        const marker = markerElements().find((m) => m.props.id === event.id);
        if (!marker) throw new Error(`No pin ${event.id} on the map`);
        marker.props.onPress?.({ nativeEvent: { id: event.id } });
        break;
      }
    }
  });
}

/**
 * What the app has told the map, as a list in the old command vocabulary, so screen tests can
 * ask "which pins", "which one is selected", "was there a fit". Pins and selection are the
 * current state; camera moves and padding changes are the history.
 */
export function sentCommands() {
  const s = state();
  const commands: Array<Record<string, unknown>> = [];
  for (const padding of s.paddings) commands.push({ type: 'setInsets', ...padding });
  commands.push({ type: 'setPins', pins: byId(markerPins()) });
  commands.push({ type: 'select', id: selectedMarkerId() });
  for (const call of s.cameraCalls) {
    const options = call.args[0] as { center: [number, number]; zoom?: number };
    if (call.method === 'flyTo') {
      commands.push({
        type: 'flyTo',
        camera: { lat: options.center[1], lng: options.center[0], zoom: options.zoom },
      });
    } else if (call.method === 'easeTo') {
      commands.push({ type: 'fitPins', center: options.center, zoom: options.zoom });
    }
  }
  return commands;
}
