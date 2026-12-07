import { useCallback, useRef, useState } from 'react';
import { friendlyMessage, reportContent } from '@finalmeal/api';
import { REPORT_DETAILS_MAX } from '@finalmeal/core';
import type { ReportReason, ReportTarget } from '@finalmeal/core';
import { getSupabase } from '../lib/supabase';

export interface ReportControl {
  reason: ReportReason | null;
  setReason: (reason: ReportReason) => void;
  details: string;
  setDetails: (details: string) => void;
  busy: boolean;
  error: string | null;
  sent: boolean;
  /** Sends once; taps while a send is in flight are ignored. Never rejects. */
  send: () => Promise<void>;
}

/** The report form's state for one target: the reason, the details, and the single send. */
export function useReport(target: { type: ReportTarget; id: string }): ReportControl {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetailsState] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  // State lags a second tap; the ref does not.
  const inFlight = useRef(false);

  const setDetails = useCallback((text: string) => {
    setDetailsState(text.slice(0, REPORT_DETAILS_MAX));
  }, []);

  const send = useCallback(async () => {
    if (!reason || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await reportContent(getSupabase(), {
        targetType: target.type,
        targetId: target.id,
        reason,
        details: details.trim() ? details : null,
      });
      setSent(true);
    } catch (e) {
      setError(friendlyMessage(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [reason, details, target.type, target.id]);

  return { reason, setReason, details, setDetails, busy, error, sent, send };
}
