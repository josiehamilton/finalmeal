import { map as mapTokens } from '@finalmeal/ui-tokens';

/** The part of a style layer the recolouring reads. Other keys of a real style layer pass through. */
export interface StyleLayer {
  id: string;
  type: string;
  'source-layer'?: string;
  filter?: unknown;
  paint?: Record<string, unknown>;
  [key: string]: unknown;
}

/**
 * The paint properties that turn an OpenFreeMap dark layer into the canvas palette, by layer type
 * and source layer. This is the one rule set: the web map applies it with `setPaintProperty`, the
 * app applies it to the style JSON before the native map loads it (`recolourStyle`).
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
    return [
      ['line-color', /motorway|trunk|primary/.test(filter) ? mapTokens.roadMajor : mapTokens.road],
    ];
  }
  if (layer.type === 'symbol') {
    return [
      ['text-color', mapTokens.label],
      ['text-halo-color', mapTokens.labelHalo],
    ];
  }
  return [];
}

/**
 * A copy of a style JSON with every layer recoloured by `paintFor`. A `null` value (the web
 * clears a fill pattern that way) deletes the key, because `null` is not a style value.
 */
export function recolourStyle<S extends { layers?: StyleLayer[] }>(style: S): S {
  if (!style.layers) return style;
  const layers = style.layers.map((layer) => {
    const changes = paintFor(layer);
    if (changes.length === 0) return layer;
    const paint: Record<string, unknown> = { ...layer.paint };
    for (const [property, value] of changes) {
      if (value === null) delete paint[property];
      else paint[property] = value;
    }
    return { ...layer, paint };
  });
  return { ...style, layers };
}
