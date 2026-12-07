import { useSyncExternalStore } from 'react';

/**
 * A tiny store that tells screens the person's picks changed (added, swapped, edited, moved,
 * removed), so lists and the profile's dish count refresh, and that a pick was saved without its
 * photo (You shows a banner until it is dismissed). The Task 7 lists subscribe to the version.
 */
let version = 0;
/** 'merge' (tags and note didn't save) wins over 'photo' when both happen. */
let notice: 'photo' | 'merge' | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Call after any change to the person's picks. `photoFailed` raises the saved-without-photo notice. */
export function announcePicksChanged({
  photoFailed = false,
  mergeFailed = false,
}: { photoFailed?: boolean; mergeFailed?: boolean } = {}): void {
  version += 1;
  if (mergeFailed) notice = 'merge';
  else if (photoFailed && notice !== 'merge') notice = 'photo';
  emit();
}

export function dismissPhotoNotice(): void {
  if (notice === null) return;
  notice = null;
  emit();
}

/** For tests. */
export function resetPickChanges(): void {
  version = 0;
  notice = null;
  emit();
}

/** The current version, for a screen that made a change itself and does not need to reload for it. */
export function getPicksVersion(): number {
  return version;
}

/** Counts up each time the picks change; 0 until then. */
export function usePicksVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}

/** Which "saved, but..." banner is waiting to be shown or dismissed, if any. */
export function usePickNotice(): 'photo' | 'merge' | null {
  return useSyncExternalStore(subscribe, () => notice);
}

/** True while any such banner is waiting. */
export function usePhotoNotice(): boolean {
  return usePickNotice() !== null;
}
