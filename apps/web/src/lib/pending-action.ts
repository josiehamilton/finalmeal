import { followUser, saveDish } from '@finalmeal/api';
import type { FinalMealClient } from '@finalmeal/api';
import { slugFromPath } from '@finalmeal/core';

/** What a visitor was about to do when the sign-up sheet opened; `/join` finishes it once they are in. */
export type PendingAction =
  | { kind: 'save'; dishId: string; pickId: string }
  | { kind: 'follow'; userId: string }
  | { kind: 'report' }
  | { kind: 'join' };

export type PendingResult = 'saved' | 'followed' | 'requested' | 'none';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `save.<dishId>.<pickId>`, `follow.<userId>`, `report` or `join`: the `do` parameter of `/join`. */
export function encodeAction(a: PendingAction): string {
  if (a.kind === 'save') return `save.${a.dishId}.${a.pickId}`;
  if (a.kind === 'follow') return `follow.${a.userId}`;
  if (a.kind === 'report') return 'report';
  return 'join';
}

/** The action in a `do` parameter; anything malformed (or missing) is `join`. */
export function parseAction(s: string | null): PendingAction {
  const parts = (s ?? '').split('.');
  if (parts.length === 3 && parts[0] === 'save' && UUID.test(parts[1]!) && UUID.test(parts[2]!)) {
    return { kind: 'save', dishId: parts[1]!, pickId: parts[2]! };
  }
  if (parts.length === 2 && parts[0] === 'follow' && UUID.test(parts[1]!)) {
    return { kind: 'follow', userId: parts[1]! };
  }
  if (parts.length === 1 && parts[0] === 'report') return { kind: 'report' };
  return { kind: 'join' };
}

/** Where to go after joining: only a `/l/<slug>` path on this site, otherwise the home page. */
export function safeNext(next: string | null): string {
  return next !== null && slugFromPath(next) !== null ? next : '/';
}

/** Finishes what the visitor started, now that they are signed in. */
export async function runPendingAction(
  client: FinalMealClient,
  a: PendingAction,
): Promise<PendingResult> {
  if (a.kind === 'save') {
    await saveDish(client, a.dishId, a.pickId);
    return 'saved';
  }
  if (a.kind === 'follow') {
    const state = await followUser(client, a.userId);
    return state === 'requested' ? 'requested' : 'followed';
  }
  // `report` has nothing to run: the list page opens its dialog on return.
  return 'none';
}

const MARKER_KEY = 'fm.join.started';

/** The same-tab marker's value: one action on one list. */
function markerValue(a: PendingAction, next: string | null): string {
  return `${encodeAction(a)}|${safeNext(next)}`;
}

/**
 * Remembers, in this tab only, that the person themselves started this action (tapped Save or Follow,
 * or came back from the provider they chose). `/join` runs a stored-session save or follow at once only
 * when it finds this; a bare link never does.
 */
export function markStarted(a: PendingAction, next: string | null): void {
  try {
    window.sessionStorage.setItem(MARKER_KEY, markerValue(a, next));
  } catch {
    // Storage blocked: /join then asks for a tap, which is safe.
  }
}

/** True when the marker names exactly this action and list. The marker is deleted either way: it works once. */
export function consumeStarted(a: PendingAction, next: string | null): boolean {
  try {
    const stored = window.sessionStorage.getItem(MARKER_KEY);
    window.sessionStorage.removeItem(MARKER_KEY);
    return stored !== null && stored === markerValue(a, next);
  } catch {
    return false;
  }
}
