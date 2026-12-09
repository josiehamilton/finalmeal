import { map as mapTokens } from '@finalmeal/ui-tokens';
import { describe, expect, it } from 'vitest';
import { paintFor, recolourStyle } from './map-style';

describe('paintFor', () => {
  it('paints the background with the land tone', () => {
    expect(paintFor({ id: 'bg', type: 'background' })).toEqual([['background-color', '#141210']]);
    expect(mapTokens.land).toBe('#141210');
  });

  it('paints water fills', () => {
    expect(paintFor({ id: 'w', type: 'fill', 'source-layer': 'water' })).toEqual([
      ['fill-color', '#0F1A1F'],
    ]);
  });

  it('paints parks and wooded or grassy landcover, and drops a fill pattern', () => {
    expect(
      paintFor({
        id: 'wood',
        type: 'fill',
        'source-layer': 'landcover',
        filter: ['==', 'class', 'wood'],
        paint: { 'fill-pattern': 'x' },
      }),
    ).toEqual([
      ['fill-color', mapTokens.park],
      ['fill-opacity', 1],
      ['fill-pattern', null],
    ]);
    expect(paintFor({ id: 'p', type: 'fill', 'source-layer': 'park' })[0]).toEqual([
      'fill-color',
      mapTokens.park,
    ]);
    expect(
      paintFor({
        id: 'u',
        type: 'fill',
        'source-layer': 'landuse',
        filter: ['==', 'class', 'park'],
      })[0],
    ).toEqual(['fill-color', mapTokens.park]);
  });

  it('paints motorways, trunk and primary roads major and the rest minor', () => {
    expect(
      paintFor({
        id: 'mw',
        type: 'line',
        'source-layer': 'transportation',
        filter: ['==', 'class', 'motorway'],
      }),
    ).toEqual([['line-color', mapTokens.roadMajor]]);
    expect(
      paintFor({
        id: 'st',
        type: 'line',
        'source-layer': 'transportation',
        filter: ['==', 'class', 'minor'],
      }),
    ).toEqual([['line-color', mapTokens.road]]);
  });

  it('paints labels and their halo', () => {
    expect(paintFor({ id: 'l', type: 'symbol' })).toEqual([
      ['text-color', mapTokens.label],
      ['text-halo-color', mapTokens.labelHalo],
    ]);
  });

  it('leaves buildings and other fills alone', () => {
    expect(paintFor({ id: 'b', type: 'fill', 'source-layer': 'building' })).toEqual([]);
    expect(paintFor({ id: 'c', type: 'circle' })).toEqual([]);
  });
});

describe('recolourStyle', () => {
  it('sets the paint of each layer from paintFor and keeps everything else', () => {
    const style = {
      version: 8,
      name: 'dark',
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#000' } },
        {
          id: 'w',
          type: 'fill',
          'source-layer': 'water',
          source: 'o',
          paint: { 'fill-opacity': 0.5 },
        },
        { id: 'b', type: 'fill', 'source-layer': 'building', paint: { 'fill-color': '#111' } },
        { id: 'l', type: 'symbol' },
      ],
    };
    const out = recolourStyle(style);
    expect(out.version).toBe(8);
    expect(out.name).toBe('dark');
    expect(out.layers[0]).toEqual({
      id: 'bg',
      type: 'background',
      paint: { 'background-color': mapTokens.land },
    });
    expect(out.layers[1]).toEqual({
      id: 'w',
      type: 'fill',
      'source-layer': 'water',
      source: 'o',
      paint: { 'fill-opacity': 0.5, 'fill-color': mapTokens.water },
    });
    expect(out.layers[2]).toEqual(style.layers[2]);
    expect(out.layers[3]).toEqual({
      id: 'l',
      type: 'symbol',
      paint: { 'text-color': mapTokens.label, 'text-halo-color': mapTokens.labelHalo },
    });
  });

  it('deletes a fill pattern, because a null is not a style value', () => {
    const out = recolourStyle({
      layers: [
        {
          id: 'p',
          type: 'fill',
          'source-layer': 'park',
          paint: { 'fill-pattern': 'grass', 'fill-opacity': 0.3 },
        },
      ],
    });
    expect(out.layers[0]?.paint).toEqual({ 'fill-color': mapTokens.park, 'fill-opacity': 1 });
  });

  it('does not change the style it was given', () => {
    const style = {
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#000' } }],
    };
    const copy = JSON.parse(JSON.stringify(style));
    recolourStyle(style);
    expect(style).toEqual(copy);
  });

  it('copes with a style that has no layers', () => {
    expect(recolourStyle({} as { layers: [] })).toEqual({});
  });
});
