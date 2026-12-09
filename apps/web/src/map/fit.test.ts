import { describe, expect, it } from 'vitest';
import { fitPadding } from './fit';

describe('fitPadding', () => {
  it('adds the overlay space to the base padding when the canvas has room', () => {
    expect(fitPadding(800, { top: 190, bottom: 210 })).toEqual({
      top: 238,
      bottom: 258,
      left: 48,
      right: 48,
    });
    expect(fitPadding(800)).toEqual({ top: 48, bottom: 48, left: 48, right: 48 });
  });

  it('shrinks top and bottom together on a short canvas so fitBounds keeps some room', () => {
    const p = fitPadding(300, { top: 190, bottom: 210 });
    expect(p.top + p.bottom).toBeLessThanOrEqual(300 * 0.7);
    expect(p.top).toBeGreaterThan(0);
    expect(p.bottom).toBeGreaterThan(p.top);
    expect(p.left).toBe(48);
  });

  it('never goes negative on a tiny or unmeasured canvas', () => {
    const p = fitPadding(0, { top: 190, bottom: 210 });
    expect(p.top).toBe(0);
    expect(p.bottom).toBe(0);
  });
});
