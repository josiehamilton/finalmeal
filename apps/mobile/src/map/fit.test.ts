import { fitCamera } from './fit';

const BOX = { width: 400, height: 800, insets: { top: 0, bottom: 0 }, padding: 0, maxZoom: 14 };

describe('fitCamera', () => {
  it('is null without pins', () => {
    expect(fitCamera([], BOX)).toBeNull();
  });

  it('puts one pin in the middle at the max zoom', () => {
    const camera = fitCamera([{ lat: 49.28, lng: -123.12 }], BOX)!;
    expect(camera.lat).toBeCloseTo(49.28, 6);
    expect(camera.lng).toBe(-123.12);
    expect(camera.zoom).toBe(14);
  });

  it('never zooms in past the max zoom for pins on the same block', () => {
    const camera = fitCamera(
      [
        { lat: 49.28, lng: -123.12 },
        { lat: 49.2801, lng: -123.1201 },
      ],
      BOX,
    );
    expect(camera?.zoom).toBe(14);
  });

  it('centres on the pins and zooms out until they fit', () => {
    const camera = fitCamera(
      [
        { lat: 40, lng: -10 },
        { lat: 50, lng: 10 },
      ],
      BOX,
    )!;
    expect(camera.lng).toBeCloseTo(0, 5);
    expect(camera.lat).toBeGreaterThan(44.9);
    expect(camera.lat).toBeLessThan(45.5);
    // 20 degrees of longitude across 400 points: 400 / (512 * 20/360) = 14.06 -> zoom 3.8.
    expect(camera.zoom).toBeCloseTo(Math.log2(400 / (512 * (20 / 360))), 1);
  });

  it('leaves room for the padding and the covered parts of the map', () => {
    const pins = [
      { lat: 49.2, lng: -123.2 },
      { lat: 49.3, lng: -123.0 },
    ];
    const open = fitCamera(pins, BOX)!;
    const padded = fitCamera(pins, { ...BOX, padding: 56, insets: { top: 100, bottom: 300 } })!;
    expect(padded.zoom).toBeLessThan(open.zoom);
  });

  it('takes the short way round the antimeridian', () => {
    const camera = fitCamera(
      [
        { lat: 0, lng: 179 },
        { lat: 0, lng: -179 },
      ],
      BOX,
    )!;
    expect(Math.abs(camera.lng)).toBeGreaterThan(179.9);
    expect(camera.zoom).toBeGreaterThan(5);
  });

  it('never goes below zoom 0, even in a tiny box', () => {
    const camera = fitCamera(
      [
        { lat: -60, lng: -170 },
        { lat: 60, lng: 170 },
      ],
      { ...BOX, width: 10, height: 10, padding: 56 },
    )!;
    expect(camera.zoom).toBe(0);
  });
});
