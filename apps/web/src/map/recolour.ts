import { map as mapTokens } from '@finalmeal/ui-tokens';

/** The part of a style layer the recolouring reads. */
export interface StyleLayer {
  id: string;
  type: string;
  'source-layer'?: string;
  filter?: unknown;
  paint?: Record<string, unknown>;
}

/** The part of a maplibre map the recolouring uses. */
export interface RecolourableMap {
  getStyle(): { layers?: StyleLayer[] } | undefined;
  setPaintProperty(layerId: string, property: string, value: unknown): unknown;
}

/**
 * The paint properties that turn an OpenFreeMap dark layer into the canvas palette: the same rules
 * the app's map page uses (apps/mobile/src/map/map-page.ts), by layer type and source layer.
 */
export function paintFor(layer: StyleLayer): Array<[property: string, value: unknown]> {
  const source = layer['source-layer'];
  const filter = JSON.stringify(layer.filter ?? '');
  const existing = layer.paint ?? {};
  if (layer.type === 'background') return [['background-color', mapTokens.land]];
  if (layer.type === 'fill') {
    if (source === 'water') return [['fill-color', mapTokens.water]];
    if (
      source === 'park' ||
      (source === 'landcover' && /wood|grass/.test(filter)) ||
      (source === 'landuse' && /park/.test(filter))
    ) {
      const paints: Array<[string, unknown]> = [
        ['fill-color', mapTokens.park],
        ['fill-opacity', 1],
      ];
      if (existing['fill-pattern']) paints.push(['fill-pattern', null]);
      return paints;
    }
    return [];
  }
  if (layer.type === 'line' && source === 'transportation') {
    return [['line-color', /motorway|trunk|primary/.test(filter) ? mapTokens.roadMajor : mapTokens.road]];
  }
  if (layer.type === 'symbol') {
    return [
      ['text-color', mapTokens.label],
      ['text-halo-color', mapTokens.labelHalo],
    ];
  }
  return [];
}

/** Recolours every layer of the map's style; a layer the style no longer has is left as it is. */
export function recolour(map: RecolourableMap): void {
  const layers = map.getStyle()?.layers;
  if (!layers) return;
  for (const layer of layers) {
    try {
      for (const [property, value] of paintFor(layer)) map.setPaintProperty(layer.id, property, value);
    } catch {
      /* leave the layer as it is */
    }
  }
}
