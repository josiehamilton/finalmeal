import { paintFor } from '@finalmeal/core';
import type { StyleLayer } from '@finalmeal/core';

export { paintFor };
export type { StyleLayer };

/** The part of a maplibre map the recolouring uses. */
export interface RecolourableMap {
  getStyle(): { layers?: StyleLayer[] } | undefined;
  setPaintProperty(layerId: string, property: string, value: unknown): unknown;
}

/**
 * Recolours every layer of the map's style with the shared rules in `@finalmeal/core`
 * (`paintFor`); a layer the style no longer has is left as it is.
 */
export function recolour(map: RecolourableMap): void {
  const layers = map.getStyle()?.layers;
  if (!layers) return;
  for (const layer of layers) {
    try {
      for (const [property, value] of paintFor(layer))
        map.setPaintProperty(layer.id, property, value);
    } catch {
      /* leave the layer as it is */
    }
  }
}
