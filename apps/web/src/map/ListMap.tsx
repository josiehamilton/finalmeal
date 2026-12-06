'use client';

import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { OPENFREEMAP_STYLE_URL } from '@finalmeal/ui-tokens';
import { markerElement } from './markers';
import { failureWatch } from './failures';
import { fitPadding } from './fit';
import { recolour } from './recolour';
import styles from './ListMap.module.css';

export interface MapPin {
  id: string;
  tier: 'final' | 'honorable';
  /** The place name. */
  label: string;
  lat: number;
  lng: number;
}

interface ListMapProps {
  pins: readonly MapPin[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Space under the page's overlays (the phone's top block and bottom bar), kept clear when fitting the pins. */
  insets?: { top: number; bottom: number };
}

/** How long the map may take to load before it counts as failed. */
const LOAD_TIMEOUT_MS = 20_000;
const FIT_MAX_ZOOM = 14;

/**
 * The list's pins on the app's recoloured OpenFreeMap style. It never reads where the viewer is.
 * When WebGL or the style fails it says so and offers `Try again`, which builds the map afresh.
 */
export function ListMap(props: ListMapProps) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  if (props.pins.length === 0) {
    return <p className={styles.message}>None of these spots are on the map yet.</p>;
  }
  if (failed) {
    return (
      <div className={styles.message}>
        <p>The map didn’t load.</p>
        <button
          type="button"
          className={styles.retry}
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  return <MapCanvas key={attempt} {...props} onFail={() => setFailed(true)} />;
}

function MapCanvas({
  pins,
  selectedId,
  onSelect,
  insets,
  onFail,
}: ListMapProps & { onFail: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const [ready, setReady] = useState(false);
  // Latest callbacks, read from the map's own event handlers.
  const select = useRef(onSelect);
  const fail = useRef(onFail);
  useEffect(() => {
    select.current = onSelect;
    fail.current = onFail;
  });

  // The map: made once per mount.
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    let map: maplibregl.Map;
    let styleLoaded = false;
    let done = false;
    const giveUp = () => {
      if (done) return;
      done = true;
      fail.current();
    };
    try {
      map = new maplibregl.Map({
        container: el,
        style: OPENFREEMAP_STYLE_URL,
        center: [0, 20],
        zoom: 1,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 0,
      });
    } catch {
      giveUp();
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate?.disableRotation();
    const timer = window.setTimeout(() => {
      if (!styleLoaded) giveUp();
    }, LOAD_TIMEOUT_MS);
    const watch = failureWatch(giveUp);
    map.on('style.load', () => {
      styleLoaded = true;
      watch.styleLoaded();
      window.clearTimeout(timer);
      recolour(map);
      setReady(true);
    });
    // An error before the style is in means the style failed; a few tile errors after it mean the tile server is down.
    map.on('error', () => watch.error());
    map.on('data', (event) => {
      if (event.dataType === 'source' && 'tile' in event && event.tile) watch.tileLoaded();
    });
    map.on('webglcontextlost', giveUp);
    map.on('click', () => select.current(null));
    return () => {
      done = true;
      window.clearTimeout(timer);
      markers.current.forEach((marker) => marker.remove());
      markers.current = [];
      mapRef.current = null;
      setReady(false);
      map.remove();
    };
  }, []);

  // The markers: rebuilt when the pins or the selection change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markers.current.forEach((marker) => marker.remove());
    markers.current = pins.map((pin) => {
      const element = markerElement(pin, pin.id === selectedId);
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        select.current(pin.id);
      });
      return new maplibregl.Marker({ element, anchor: 'center' })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
    });
  }, [pins, selectedId, ready]);

  // The camera: fits the pins whenever the set of pins (or the room around them) changes.
  const fitKey = `${pins.map((p) => p.id).join(',')}|${insets?.top ?? 0}|${insets?.bottom ?? 0}`;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = new maplibregl.LngLatBounds();
    pins.forEach((pin) => bounds.extend([pin.lng, pin.lat]));
    map.fitBounds(bounds, {
      padding: fitPadding(map.getContainer().clientHeight, insets),
      maxZoom: FIT_MAX_ZOOM,
      duration: 0,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, ready]);

  return <div ref={container} className={styles.map} />;
}
