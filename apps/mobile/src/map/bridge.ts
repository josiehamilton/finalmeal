/** The shapes the map and the screens share: where it looks, what it shows, and its pins. */
import type { LatLng, MapBounds } from '@finalmeal/api';

export interface MapCamera {
  lat: number;
  lng: number;
  zoom: number;
}

/** What the map is showing: its box, centre and zoom. A box across the antimeridian has `west > east`. */
export interface MapRegion {
  bounds: MapBounds;
  center: LatLng;
  zoom: number;
}

export interface MapPin {
  id: string;
  lat: number;
  lng: number;
  tier: 'final' | 'honorable';
  /** The callout shown under the pin when it is selected. */
  label: string;
}
