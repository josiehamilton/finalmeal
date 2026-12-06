export const FIT_PADDING = 48;
/** Most of the canvas's height the top and bottom padding may take together. */
const MAX_VERTICAL_SHARE = 0.7;

export interface Insets {
  top: number;
  bottom: number;
}

/**
 * The padding `fitBounds` keeps clear: the base padding plus the space under the page's overlays,
 * shrunk together when the canvas is too short for them (a phone in landscape), because
 * `fitBounds` refuses padding that leaves no room for the pins.
 */
export function fitPadding(canvasHeight: number, insets: Insets = { top: 0, bottom: 0 }) {
  let top = FIT_PADDING + insets.top;
  let bottom = FIT_PADDING + insets.bottom;
  const allowed = Math.max(0, canvasHeight) * MAX_VERTICAL_SHARE;
  if (top + bottom > allowed) {
    const scale = allowed / (top + bottom);
    top = Math.floor(top * scale);
    bottom = Math.floor(bottom * scale);
  }
  return { top, bottom, left: FIT_PADDING, right: FIT_PADDING };
}
