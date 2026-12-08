import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { View } from 'react-native';
import type { ViewProps } from 'react-native';

/**
 * A stand-in for @maplibre/maplibre-react-native under Jest. `Map`, `Camera` and `Marker` are
 * plain Views that record their props, and the camera's calls. `src/test-support/map.ts` reads
 * this state; nothing else should. The location pieces of the real package (`UserLocation`,
 * `NativeUserLocation`, `useCurrentPosition`) are deliberately not here: the app never uses them.
 */
export interface MockMapProps extends ViewProps {
  mapStyle?: unknown;
  attribution?: boolean;
  logo?: boolean;
  dragPan?: boolean;
  touchZoom?: boolean;
  doubleTapZoom?: boolean;
  doubleTapHoldZoom?: boolean;
  touchRotate?: boolean;
  touchPitch?: boolean;
  onPress?: (event: unknown) => void;
  onRegionDidChange?: (event: { nativeEvent: unknown }) => void;
  onDidFinishLoadingMap?: (event?: unknown) => void;
  onDidFailLoadingMap?: (event?: unknown) => void;
  children?: ReactNode;
}

export interface MockCameraProps {
  initialViewState?: { center?: [number, number]; zoom?: number; padding?: Record<string, number> };
  padding?: { top?: number; bottom?: number; left?: number; right?: number };
}

export interface MockMarkerProps extends ViewProps {
  id?: string;
  lngLat: [number, number];
  anchor?: string;
  offset?: [number, number];
  onPress?: (event: unknown) => void;
  children: ReactElement;
}

export interface CameraCall {
  method: 'easeTo' | 'flyTo' | 'fitBounds' | 'jumpTo' | 'zoomTo' | 'setStop';
  args: unknown[];
}

export const mapMockState = {
  /** The Maps that are mounted now, oldest first. */
  maps: [] as Array<{ props: MockMapProps }>,
  cameras: [] as Array<{ props: MockCameraProps }>,
  /** Every camera call, in order. */
  cameraCalls: [] as CameraCall[],
  /** Every padding the Camera was given, in order (one entry per change). */
  paddings: [] as Array<{ top: number; bottom: number }>,
  /** How many Maps have ever been mounted (a remount adds one). */
  mounts: 0,
  /** What `getViewState` answers. Left null, it never answers (the map has not reported a view). */
  viewState: null as null | Record<string, unknown>,
  reset() {
    this.maps = [];
    this.cameras = [];
    this.cameraCalls = [];
    this.paddings = [];
    this.mounts = 0;
    this.viewState = null;
  },
};

export const Map = forwardRef<unknown, MockMapProps>(function MockMap(props, ref) {
  const instance = useRef({ props });
  instance.current.props = props;
  useImperativeHandle(ref, () => ({
    getViewState: () =>
      mapMockState.viewState ? Promise.resolve(mapMockState.viewState) : new Promise(() => {}),
  }));
  useEffect(() => {
    const mounted = instance.current;
    mapMockState.maps.push(mounted);
    mapMockState.mounts += 1;
    return () => {
      mapMockState.maps = mapMockState.maps.filter((m) => m !== mounted);
    };
  }, []);
  return <View testID={props.testID ?? 'native-map'}>{props.children}</View>;
});

export function Camera(props: MockCameraProps & { ref?: React.Ref<unknown> }) {
  const { ref, ...rest } = props;
  const instance = useRef({ props: rest as MockCameraProps });
  instance.current.props = rest as MockCameraProps;
  useImperativeHandle(ref, () => {
    const record = (method: CameraCall['method']) => (...args: unknown[]) => {
      mapMockState.cameraCalls.push({ method, args });
      return Promise.resolve();
    };
    return {
      easeTo: record('easeTo'),
      flyTo: record('flyTo'),
      fitBounds: record('fitBounds'),
      jumpTo: record('jumpTo'),
      zoomTo: record('zoomTo'),
      setStop: record('setStop'),
    };
  });
  const padding = props.padding;
  // One entry per change of the padding object itself: a component that passes a new object on
  // every render shows up as extra entries.
  useEffect(() => {
    if (padding) mapMockState.paddings.push({ top: padding.top ?? 0, bottom: padding.bottom ?? 0 });
  }, [padding]);
  useEffect(() => {
    const mounted = instance.current;
    mapMockState.cameras.push(mounted);
    return () => {
      mapMockState.cameras = mapMockState.cameras.filter((c) => c !== mounted);
    };
  }, []);
  return null;
}

export function Marker(props: MockMarkerProps) {
  const { onPress, children, id } = props;
  // A real Marker handles its own press; a View with `onPress` lets `fireEvent.press` reach it.
  const pressable = { onPress } as unknown as ViewProps;
  return (
    <View testID={`marker-${id ?? ''}`} {...pressable}>
      {children}
    </View>
  );
}
