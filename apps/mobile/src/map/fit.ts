import type { MapCamera } from './bridge';

/** The width of the world in points at zoom 0 (MapLibre's 512-point tiles). */
const WORLD = 512;

export interface FitBox {
  /** The map's size in points. */
  width: number;
  height: number;
  /** How much of the top and bottom a header or sheet covers. */
  insets: { top: number; bottom: number };
  /** Breathing room around the pins, on every side. */
  padding: number;
  maxZoom: number;
}

/** Web Mercator y, 0 at the top of the world and 1 at the bottom. */
function mercatorY(lat: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const s = Math.sin((clamped * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
}

function latFromMercatorY(y: number): number {
  const n = Math.PI - 2 * Math.PI * y;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function wrapLng(lng: number): number {
  return lng >= -180 && lng <= 180 ? lng : ((((lng + 180) % 360) + 360) % 360) - 180;
}

/**
 * The camera that frames the pins: centred on them, as close as fits in the open part of the map,
 * never closer than `maxZoom`. The native camera has no max-zoom option on a fit, so the zoom is
 * worked out here. The box leaves out the widest empty stretch of longitude, so pins on either
 * side of 180 fit the short way round.
 */
export function fitCamera(
  pins: Array<{ lat: number; lng: number }>,
  box: FitBox,
): MapCamera | null {
  if (pins.length === 0) return null;
  const lngs = pins.map((p) => p.lng).sort((a, b) => a - b);
  let west = lngs[0]!;
  let east = lngs[lngs.length - 1]!;
  let widestGap = 360 - (east - west);
  for (let i = 0; i < lngs.length - 1; i += 1) {
    const gap = lngs[i + 1]! - lngs[i]!;
    if (gap > widestGap) {
      widestGap = gap;
      west = lngs[i + 1]!;
      east = lngs[i]! + 360;
    }
  }
  const ys = pins.map((p) => mercatorY(p.lat));
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);

  const dx = (east - west) / 360;
  const dy = bottom - top;
  const availableWidth = Math.max(1, box.width - 2 * box.padding);
  const availableHeight = Math.max(
    1,
    box.height - box.insets.top - box.insets.bottom - 2 * box.padding,
  );
  const zoomX = dx > 0 ? Math.log2(availableWidth / (WORLD * dx)) : Infinity;
  const zoomY = dy > 0 ? Math.log2(availableHeight / (WORLD * dy)) : Infinity;
  const zoom = Math.max(0, Math.min(zoomX, zoomY, box.maxZoom));

  return {
    lat: latFromMercatorY((top + bottom) / 2),
    lng: wrapLng((west + east) / 2),
    zoom,
  };
}
