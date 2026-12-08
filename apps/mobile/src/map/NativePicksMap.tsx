import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { Camera, Map, Marker } from '@maplibre/maplibre-react-native';
import type { CameraRef, MapRef, ViewState } from '@maplibre/maplibre-react-native';
import { colors, map as mapTokens } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { PrimaryButton } from '../components/PrimaryButton';
import type { MapCamera, MapPin, MapRegion } from './bridge';
import { fitCamera } from './fit';
import { calloutOffset, MapPinCallout, MapPinMarker } from './MapPinMarker';
import { getCachedMapStyleJson, loadMapStyle } from './style-cache';

/** How far `fitOnFirstPins` zooms in: close enough to read the street, never tighter than that. */
const FIT_MAX_ZOOM = 14;
/** Room around the pins when they are framed, in points. */
const FIT_PADDING = 56;
const FIT_MS = 500;
const FLY_MS = 1200;

/** If no touch event arrives for this long, the embedded map lets go of the page's scroll lock. */
export const TOUCH_LOCK_TIMEOUT_MS = 2500;

export interface PicksMapHandle {
  flyTo(camera: MapCamera): void;
}

export interface PicksMapProps {
  /** Where the map opens. Changing it later does nothing: use the handle's `flyTo`. */
  initialCamera: MapCamera;
  pins: MapPin[];
  selectedId: string | null;
  /** How much of the map a sheet or header covers, so pins and fits stay in the open part. */
  insets?: { top: number; bottom: number };
  /** Off for a map that only shows (no pan, no zoom). Fixed when the map starts. */
  interactive?: boolean;
  onRegionChange?: (region: MapRegion) => void;
  onPinPress?: (id: string) => void;
  onMapPress?: () => void;
  /** Frame the pins once, when the first non-empty set arrives. */
  fitOnFirstPins?: boolean;
  /** Frame the pins again whenever this changes (a new filter), without remounting the map. */
  fitKey?: string;
  /** The map sits inside a scrolling parent: it takes the touches that start on it. */
  embedded?: boolean;
  /** With `embedded`: true while a finger is on the map, false when it lifts, so the parent can stop scrolling. */
  onTouchLock?: (locked: boolean) => void;
  testID?: string;
}

type Status = 'loading' | 'ready' | 'error';

function finite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function wrap(lng: number): number {
  return lng >= -180 && lng <= 180 ? lng : ((((lng + 180) % 360) + 360) % 360) - 180;
}

function clampLat(lat: number): number {
  return Math.max(-90, Math.min(90, lat));
}

/**
 * The native map's view as a `MapRegion`: longitudes wrapped into -180..180 (a box across the
 * antimeridian has `west > east`), latitudes clamped. A view that is not made of numbers is null.
 */
export function regionFromView(
  view: Pick<ViewState, 'center' | 'zoom' | 'bounds'>,
): MapRegion | null {
  const { center, zoom, bounds } = view;
  if (!Array.isArray(center) || !Array.isArray(bounds) || !finite(zoom)) return null;
  if (![...center, ...bounds].every(finite) || center.length < 2 || bounds.length < 4) return null;
  let west = bounds[0]!;
  let east = bounds[2]!;
  if (east - west >= 360) {
    west = -180;
    east = 180;
  } else {
    west = wrap(west);
    east = wrap(east);
  }
  return {
    bounds: { west, south: clampLat(bounds[1]!), east, north: clampLat(bounds[3]!) },
    center: { lat: clampLat(center[1]!), lng: wrap(center[0]!) },
    zoom,
  };
}

/**
 * The map: `@maplibre/maplibre-react-native` drawing the recoloured OpenFreeMap style, with one
 * `Marker` per pin. Pins and the selection are plain props; camera moves wait until the map has
 * loaded, then run in order. It never asks for the phone's position.
 */
export const NativePicksMap = forwardRef<PicksMapHandle, PicksMapProps>(
  function NativePicksMap(props, ref) {
    const { initialCamera, pins, selectedId, insets, interactive = true, testID } = props;

    const camera = useRef<CameraRef>(null);
    const mapRef = useRef<MapRef>(null);
    const ready = useRef(false);
    /** Set once this map has failed: nothing it says afterwards (a late `ready`) counts. */
    const failed = useRef(false);
    /** Camera moves asked for before the map had loaded. */
    const pending = useRef<Array<() => void>>([]);
    const fitted = useRef(false);
    const latest = useRef({ ...props, pins, selectedId });
    latest.current = { ...props, pins, selectedId };
    /** Where the map was last looking, so "Try again" opens it there instead of back at the start. */
    const lastCamera = useRef<MapCamera>(initialCamera);

    const [style, setStyle] = useState(getCachedMapStyleJson);
    const [status, setStatus] = useState<Status>('loading');
    const [attempt, setAttempt] = useState(0);

    const window = useWindowDimensions();
    const laidOut = useRef<{ width: number; height: number } | null>(null);
    const onLayout = useCallback((event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      if (width > 0 && height > 0) laidOut.current = { width, height };
    }, []);

    const insetTop = insets?.top;
    const insetBottom = insets?.bottom;
    const padding = useMemo(
      () =>
        insetTop === undefined || insetBottom === undefined
          ? undefined
          : { top: insetTop, bottom: insetBottom, left: 0, right: 0 },
      [insetTop, insetBottom],
    );

    const fail = useCallback(() => {
      failed.current = true;
      ready.current = false;
      pending.current = [];
      setStatus('error');
    }, []);

    // The style is fetched once per app run; until it is here the placeholder shows.
    useEffect(() => {
      if (style) return;
      let live = true;
      loadMapStyle()
        .then(() => {
          if (live) setStyle(getCachedMapStyleJson());
        })
        .catch(() => {
          if (live) fail();
        });
      return () => {
        live = false;
      };
    }, [style, attempt, fail]);

    /** Runs a camera move now, or once the map has loaded. While the error shows it is dropped. */
    const runCamera = useCallback((move: () => void) => {
      if (failed.current) return;
      if (!ready.current) {
        pending.current.push(move);
        return;
      }
      try {
        move();
      } catch {
        /* the native camera is not there (the map is going away): nothing to move */
      }
    }, []);

    const fitPins = useCallback(() => {
      runCamera(() => {
        const { pins: current, insets: currentInsets } = latest.current;
        const size = laidOut.current ?? { width: window.width, height: window.height };
        const target = fitCamera(current, {
          ...size,
          insets: currentInsets ?? { top: 0, bottom: 0 },
          padding: FIT_PADDING,
          maxZoom: FIT_MAX_ZOOM,
        });
        if (!target) return;
        Promise.resolve(
          camera.current?.easeTo({
            center: [target.lng, target.lat],
            zoom: target.zoom,
            duration: FIT_MS,
            padding: currentInsets
              ? { top: currentInsets.top, bottom: currentInsets.bottom }
              : undefined,
          }),
        ).catch(() => {});
      });
    }, [runCamera, window.width, window.height]);

    /** The first non-empty pins, once the map is ready, frame themselves once. */
    const fitIfFirst = useCallback(() => {
      const { fitOnFirstPins: wanted, pins: current } = latest.current;
      if (!wanted || !ready.current || fitted.current || current.length === 0) return;
      fitted.current = true;
      fitPins();
    }, [fitPins]);

    useEffect(() => {
      fitIfFirst();
    }, [pins, fitIfFirst]);

    // A new fitKey frames the pins again. Not on mount: `fitOnFirstPins` does that.
    const { fitKey } = props;
    const seenFitKey = useRef(fitKey);
    useEffect(() => {
      if (seenFitKey.current === fitKey) return;
      seenFitKey.current = fitKey;
      if (latest.current.pins.length > 0) fitPins();
    }, [fitKey, fitPins]);

    useImperativeHandle(
      ref,
      () => ({
        flyTo: (target) =>
          runCamera(() => {
            Promise.resolve(
              camera.current?.flyTo({
                center: [target.lng, target.lat],
                zoom: target.zoom,
                duration: FLY_MS,
                padding: latest.current.insets
                  ? { top: latest.current.insets.top, bottom: latest.current.insets.bottom }
                  : undefined,
              }),
            ).catch(() => {});
          }),
      }),
      [runCamera],
    );

    const reportRegion = useCallback((region: MapRegion | null) => {
      if (!region || failed.current) return;
      lastCamera.current = { lat: region.center.lat, lng: region.center.lng, zoom: region.zoom };
      latest.current.onRegionChange?.(region);
    }, []);

    const onDidFinishLoadingMap = useCallback(() => {
      if (failed.current) return;
      ready.current = true;
      setStatus('ready');
      const waiting = pending.current;
      pending.current = [];
      for (const move of waiting) runCamera(move);
      fitIfFirst();
      // The first region change may never fire for the opening camera: ask for the view once.
      mapRef.current
        ?.getViewState()
        .then((view) => reportRegion(regionFromView(view)))
        .catch(() => {});
    }, [fitIfFirst, reportRegion, runCamera]);

    // On Android the map can take over a gesture, so the end of a touch may never reach us.
    // The lock is a short lease, renewed by every touch event, so it can never freeze the page.
    const lockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const { onTouchLock } = props;
    const releaseLock = useCallback(() => {
      if (lockTimer.current) clearTimeout(lockTimer.current);
      lockTimer.current = null;
      onTouchLock?.(false);
    }, [onTouchLock]);
    const holdLock = useCallback(() => {
      // No timer means the lock is not held (first touch, or the lease expired mid-gesture): take it again.
      if (lockTimer.current) clearTimeout(lockTimer.current);
      else onTouchLock?.(true);
      lockTimer.current = setTimeout(releaseLock, TOUCH_LOCK_TIMEOUT_MS);
    }, [releaseLock, onTouchLock]);
    // Unmounting while the lock is held must not leave the parent locked.
    const releaseOnUnmount = useRef(releaseLock);
    releaseOnUnmount.current = releaseLock;
    useEffect(
      () => () => {
        if (lockTimer.current) releaseOnUnmount.current();
      },
      [],
    );

    function tryAgain() {
      ready.current = false;
      failed.current = false;
      pending.current = [];
      fitted.current = false;
      setStatus('loading');
      setAttempt((n) => n + 1);
    }

    // Honorable first, then final, the selected pin last: later markers draw on top.
    const drawOrder = useMemo(() => {
      const rank = (pin: MapPin) => (pin.id === selectedId ? 3 : pin.tier === 'final' ? 2 : 1);
      return pins
        .map((pin, index) => ({ pin, index }))
        .sort((a, b) => rank(a.pin) - rank(b.pin) || a.index - b.index)
        .map(({ pin }) => pin);
    }, [pins, selectedId]);
    // One press handler per pin, kept while the pins stay the same.
    const pressHandlers = useMemo(
      () =>
        new globalThis.Map(pins.map((pin) => [pin.id, () => latest.current.onPinPress?.(pin.id)])),
      [pins],
    );

    const selectedPin = selectedId ? pins.find((pin) => pin.id === selectedId) : undefined;
    const start = lastCamera.current;

    return (
      <View
        style={styles.fill}
        testID={testID}
        onLayout={onLayout}
        onTouchStart={props.embedded ? holdLock : undefined}
        onTouchMove={props.embedded ? holdLock : undefined}
        onTouchEnd={props.embedded ? releaseLock : undefined}
        onTouchCancel={props.embedded ? releaseLock : undefined}
      >
        {style ? (
          <Map
            key={attempt}
            ref={mapRef}
            style={styles.fill}
            mapStyle={style}
            tintColor={colors.smoke}
            attribution
            attributionPosition={{ bottom: (insetBottom ?? 0) + 8, right: 8 }}
            logo={false}
            compass={false}
            scaleBar={false}
            dragPan={interactive}
            touchZoom={interactive}
            doubleTapZoom={interactive}
            doubleTapHoldZoom={interactive}
            touchRotate={false}
            touchPitch={false}
            onPress={() => {
              if (!failed.current) latest.current.onMapPress?.();
            }}
            onRegionDidChange={(event) => reportRegion(regionFromView(event.nativeEvent))}
            onDidFinishLoadingMap={onDidFinishLoadingMap}
            onDidFailLoadingMap={fail}
          >
            <Camera
              ref={camera}
              initialViewState={{ center: [start.lng, start.lat], zoom: start.zoom, padding }}
              padding={padding}
            />
            {drawOrder.map((pin) => (
              <Marker
                key={pin.id}
                id={pin.id}
                lngLat={[pin.lng, pin.lat]}
                anchor="center"
                onPress={pressHandlers.get(pin.id)}
              >
                <MapPinMarker pin={pin} selected={pin.id === selectedId} />
              </Marker>
            ))}
            {selectedPin ? (
              <Marker
                key={`callout:${selectedPin.id}`}
                id={`callout:${selectedPin.id}`}
                lngLat={[selectedPin.lng, selectedPin.lat]}
                anchor="top"
                offset={[0, calloutOffset(selectedPin.tier)]}
              >
                <MapPinCallout pin={selectedPin} />
              </Marker>
            ) : null}
          </Map>
        ) : null}
        {status === 'loading' ? (
          <View style={styles.cover} pointerEvents="none" testID="map-loading" />
        ) : null}
        {status === 'error' ? (
          <View style={[styles.cover, styles.errorBox]} testID="map-error">
            <Text style={styles.errorText}>The map didn’t load.</Text>
            <View style={styles.retry}>
              <PrimaryButton
                label="Try again"
                variant="secondary"
                size="compact"
                onPress={tryAgain}
              />
            </View>
          </View>
        ) : null}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: mapTokens.land },
  cover: { ...StyleSheet.absoluteFill, backgroundColor: colors.ash },
  errorBox: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  errorText: { fontFamily: fontFamily.uiSemiBold, fontSize: 15, color: colors.bone },
  retry: { minWidth: 140 },
});
