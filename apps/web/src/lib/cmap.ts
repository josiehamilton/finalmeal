import { readFileSync } from 'node:fs';

/** The code points a TrueType font has glyphs for (cmap formats 4 and 12). Test helper. */
export function fontCodePoints(file: string): Set<number> {
  const buf = readFileSync(file);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const numTables = dv.getUint16(4);
  let cmapAt = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    if (buf.toString('latin1', rec, rec + 4) === 'cmap') cmapAt = dv.getUint32(rec + 8);
  }
  if (cmapAt < 0) throw new Error('no cmap');
  const out = new Set<number>();
  const count = dv.getUint16(cmapAt + 2);
  for (let i = 0; i < count; i++) {
    const at = cmapAt + dv.getUint32(cmapAt + 4 + i * 8 + 4);
    const format = dv.getUint16(at);
    if (format === 4) {
      const segX2 = dv.getUint16(at + 6);
      const ends = at + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const offs = deltas + segX2;
      for (let s = 0; s < segX2 / 2; s++) {
        const end = dv.getUint16(ends + s * 2);
        const start = dv.getUint16(starts + s * 2);
        const delta = dv.getInt16(deltas + s * 2);
        const off = dv.getUint16(offs + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let g: number;
          if (off === 0) g = (c + delta) & 0xffff;
          else {
            g = dv.getUint16(offs + s * 2 + off + (c - start) * 2);
            if (g !== 0) g = (g + delta) & 0xffff;
          }
          if (g !== 0) out.add(c);
        }
      }
    } else if (format === 12) {
      const groups = dv.getUint32(at + 12);
      for (let g = 0; g < groups; g++) {
        const o = at + 16 + g * 12;
        const start = dv.getUint32(o);
        const end = dv.getUint32(o + 4);
        const gid = dv.getUint32(o + 8);
        if (gid === 0) continue;
        for (let c = start; c <= end; c++) out.add(c);
      }
    }
  }
  return out;
}
