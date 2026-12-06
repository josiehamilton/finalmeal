/** Map-art tones from design/canvas-generator/gen.py `map_svg`. Not brand colours: used only for the maps. */
export const map = Object.freeze({
  land: '#141210',
  water: '#0F1A1F',
  park: '#16201A',
  /** Minor roads and railways. */
  road: 'rgba(243,237,228,0.07)',
  /** Motorways, trunk and primary roads. */
  roadMajor: 'rgba(243,237,228,0.12)',
  /** Place and street names (the same grey as `colors.dim`). */
  label: '#8C847A',
  /** The halo that keeps a label legible over a road (the same as `colors.night`). */
  labelHalo: '#0B0A09',
});

/** The OpenFreeMap style both the app map and the web map load (then recolour to the tones above). */
export const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
