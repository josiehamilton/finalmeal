import { friendlyMessage, reportContent } from '@finalmeal/api';
import type { FinalMealClient } from '@finalmeal/api';
import type { ReportReason } from '@finalmeal/core';

/** Send is off until a reason is chosen, and while a send is under way. */
export function canSendReport(reason: ReportReason | null, busy: boolean): boolean {
  return reason !== null && !busy;
}

export type ReportOutcome = { ok: true } | { ok: false; message: string | null };

/**
 * Reports a shared list. `inFlight` is a ref-like guard (state lags a second click, the ref does
 * not): a send while one is running does nothing (`message: null`). Never rejects.
 */
export async function sendListReport(
  client: FinalMealClient,
  listId: string,
  reason: ReportReason,
  details: string,
  inFlight: { current: boolean },
): Promise<ReportOutcome> {
  if (inFlight.current) return { ok: false, message: null };
  inFlight.current = true;
  try {
    await reportContent(client, {
      targetType: 'list',
      targetId: listId,
      reason,
      details: details.trim() ? details : null,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, message: friendlyMessage(e) };
  } finally {
    inFlight.current = false;
  }
}
