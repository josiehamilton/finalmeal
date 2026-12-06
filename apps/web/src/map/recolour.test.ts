import { map as mapTokens } from '@finalmeal/ui-tokens';
import { describe, expect, it, vi } from 'vitest';
import { paintFor, recolour } from './recolour';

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
      paintFor({ id: 'u', type: 'fill', 'source-layer': 'landuse', filter: ['==', 'class', 'park'] })[0],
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

describe('recolour', () => {
  it('applies every layer of the style and ignores a layer that throws', () => {
    const setPaintProperty = vi.fn((id: string) => {
      if (id === 'bad') throw new Error('gone');
    });
    recolour({
      getStyle: () => ({
        layers: [
          { id: 'bad', type: 'background' },
          { id: 'bg', type: 'background' },
        ],
      }),
      setPaintProperty,
    });
    expect(setPaintProperty).toHaveBeenCalledWith('bg', 'background-color', mapTokens.land);
  });

  it('does nothing without a style', () => {
    const setPaintProperty = vi.fn();
    recolour({ getStyle: () => undefined, setPaintProperty });
    expect(setPaintProperty).not.toHaveBeenCalled();
  });
});
