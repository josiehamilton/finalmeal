/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Colours come from @finalmeal/ui-tokens (or its CSS variables): no literal colour in the web app's source. */
const root = __dirname;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return /\.(ts|tsx|css)$/.test(full) && !/\.test\.tsx?$/.test(full) ? [full] : [];
  });
}

describe('colours', () => {
  const files = sources(root);
  const names = files.map((f) => f.slice(root.length + 1));

  it('covers the list page, its styles, the map and the preview image', () => {
    for (const expected of [
      'app/globals.css',
      'app/l/[slug]/page.tsx',
      'app/l/[slug]/opengraph-image.tsx',
      'components/list/ListBody.tsx',
      'map/recolour.ts',
      'map/markers.ts',
      'map/ListMap.tsx',
    ]) {
      expect(names).toContain(expected);
    }
    expect(names.some((n) => n.endsWith('.module.css'))).toBe(true);
  });

  it('has no hex, rgb( or rgba( colour outside the tokens', () => {
    const offenders = files.filter((file) =>
      /#[0-9A-Fa-f]{3,8}\b|\brgba?\(|\bhsla?\(/.test(readFileSync(file, 'utf8')),
    );
    expect(offenders.map((f) => f.slice(root.length + 1))).toEqual([]);
  });
});
