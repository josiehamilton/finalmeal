/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Final Meal is a post-meal diary: nothing on the web reads where the viewer is. */
const root = __dirname;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.(ts|tsx)$/.test(full) && !/\.test\.tsx?$/.test(full) ? [full] : [];
  });
}

describe('the web app and the current location', () => {
  const files = sources(root);

  it('covers the map', () => {
    expect(files.map((f) => f.slice(root.length + 1))).toContain('map/ListMap.tsx');
  });

  it('never touches geolocation', () => {
    const offenders = files.filter((file) =>
      /geolocation|GeolocateControl|expo-location/i.test(readFileSync(file, 'utf8')),
    );
    expect(offenders.map((f) => f.slice(root.length + 1))).toEqual([]);
  });
});
