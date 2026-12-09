import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

export interface OgFont {
  name: string;
  data: ArrayBuffer;
  weight: 300 | 400 | 700;
  style: 'normal' | 'italic';
}

const FILES = [
  [
    'Instrument Serif',
    400,
    'normal',
    '@expo-google-fonts/instrument-serif/400Regular/InstrumentSerif_400Regular.ttf',
  ],
  [
    'Newsreader',
    300,
    'italic',
    '@expo-google-fonts/newsreader/300Light_Italic/Newsreader_300Light_Italic.ttf',
  ],
  [
    'Newsreader',
    400,
    'normal',
    '@expo-google-fonts/newsreader/400Regular/Newsreader_400Regular.ttf',
  ],
  ['Manrope', 400, 'normal', '@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf'],
  ['Manrope', 700, 'normal', '@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf'],
] as const;

let cached: Promise<OgFont[]> | null = null;

/** The brand fonts for the preview image, read once from the font packages. */
export function loadOgFonts(): Promise<OgFont[]> {
  cached ??= (async () => {
    const resolve = createRequire(`${process.cwd()}/`).resolve;
    return Promise.all(
      FILES.map(async ([name, weight, style, file]) => {
        const buffer = await readFile(resolve(file));
        const data = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
        return { name, data: data as ArrayBuffer, weight, style };
      }),
    );
  })().catch((error: unknown) => {
    cached = null;
    throw error;
  });
  return cached;
}
