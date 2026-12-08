import { map as mapTokens } from '@finalmeal/ui-tokens';
import { describe, expect, it, vi } from 'vitest';
import { recolour } from './recolour';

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

  it('clears a fill pattern with a null paint value, as the core rules say', () => {
    const setPaintProperty = vi.fn();
    recolour({
      getStyle: () => ({
        layers: [{ id: 'p', type: 'fill', 'source-layer': 'park', paint: { 'fill-pattern': 'x' } }],
      }),
      setPaintProperty,
    });
    expect(setPaintProperty).toHaveBeenCalledWith('p', 'fill-color', mapTokens.park);
    expect(setPaintProperty).toHaveBeenCalledWith('p', 'fill-pattern', null);
  });

  it('does nothing without a style', () => {
    const setPaintProperty = vi.fn();
    recolour({ getStyle: () => undefined, setPaintProperty });
    expect(setPaintProperty).not.toHaveBeenCalled();
  });
});
