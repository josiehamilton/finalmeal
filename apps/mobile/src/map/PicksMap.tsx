import { forwardRef } from 'react';
import { NativePicksMap, TOUCH_LOCK_TIMEOUT_MS } from './NativePicksMap';
import type { PicksMapHandle, PicksMapProps } from './NativePicksMap';

export { TOUCH_LOCK_TIMEOUT_MS };
export type { PicksMapHandle, PicksMapProps };

/**
 * The map every screen uses. It is the native MapLibre map (`NativePicksMap`); this wrapper keeps
 * the props and the handle the screens already know, so a screen never names the map library.
 */
export const PicksMap = forwardRef<PicksMapHandle, PicksMapProps>(function PicksMap(props, ref) {
  return <NativePicksMap ref={ref} {...props} />;
});
