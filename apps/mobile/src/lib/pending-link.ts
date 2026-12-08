import { slugFromPath } from '@finalmeal/core';

/**
 * A list link that arrived while nobody was signed in, kept in memory until sign-in finishes.
 * Only `/l/<valid slug>` paths are ever kept, so nothing else can ride along into a `router.replace`.
 */
let pending: string | null = null;

export function setPendingLink(path: string): void {
  if (slugFromPath(path) !== null) pending = path;
}

/** The kept link, once: it is forgotten as it is handed over. */
export function takePendingLink(): string | null {
  const path = pending;
  pending = null;
  return path;
}
