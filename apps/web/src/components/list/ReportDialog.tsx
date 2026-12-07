'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  REPORT_COPY,
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  reportDoneBody,
  reportTitle,
} from '@finalmeal/core';
import type { ReportReason } from '@finalmeal/core';
import { browserClient } from '@/lib/browser-client';
import { canSendReport, sendListReport } from '@/lib/report-list';
import { CloseIcon } from './icons';
import { useDialog } from './useDialog';
import styles from './ReportDialog.module.css';

interface ReportDialogProps {
  /** The shared list being reported. */
  listId: string;
  onClose: () => void;
}

/** The details counter shows once the text is close to the limit. */
const COUNTER_FROM = 400;

/** Reports a shared list: one reason from the fixed six, optional details, one send, then thanks. */
export function ReportDialog({ listId, onClose }: ReportDialogProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const doneButton = useRef<HTMLButtonElement>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const onKeyDown = useDialog(dialog, onClose);
  const title = reportTitle('list');
  const headingId = 'report-dialog-title';

  // The Send button goes away once the report is sent; keep focus inside the dialog.
  useEffect(() => {
    if (sent) doneButton.current?.focus();
  }, [sent]);

  async function send() {
    if (!reason || !canSendReport(reason, busy)) return;
    setBusy(true);
    setError(null);
    const result = await sendListReport(browserClient(), listId, reason, details, inFlight);
    if (result.ok) setSent(true);
    else if (result.message) setError(result.message);
    setBusy(false);
  }

  return createPortal(
    <div className={styles.layer} onKeyDown={onKeyDown}>
      <div
        className={styles.backdrop}
        data-testid="report-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialog}
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
      >
        <span className={styles.handle} aria-hidden="true" />
        <div className={styles.top}>
          <h2 id={headingId} className={styles.heading}>
            {sent ? REPORT_COPY.doneTitle : title}
          </h2>
          <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
            <CloseIcon size={21} />
          </button>
        </div>
        {sent ? (
          <>
            <p className={styles.sub}>{reportDoneBody()}</p>
            <button ref={doneButton} type="button" className={styles.send} onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <p className={styles.sub}>{REPORT_COPY.sub}</p>
            <div role="radiogroup" aria-label="Reason" className={styles.reasons}>
              {REPORT_REASONS.map(({ code, label }) => (
                <label
                  key={code}
                  className={
                    reason === code ? `${styles.reason} ${styles.reasonOn}` : styles.reason
                  }
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={code}
                    checked={reason === code}
                    onChange={() => setReason(code)}
                    className={styles.radio}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <textarea
              className={styles.details}
              value={details}
              onChange={(e) => setDetails(e.target.value.slice(0, REPORT_DETAILS_MAX))}
              placeholder={REPORT_COPY.detailsLabel}
              aria-label={REPORT_COPY.detailsLabel}
              maxLength={REPORT_DETAILS_MAX}
              rows={3}
            />
            {details.length > COUNTER_FROM ? (
              <span className={styles.counter}>{`${details.length}/${REPORT_DETAILS_MAX}`}</span>
            ) : null}
            <button
              type="button"
              className={styles.send}
              aria-disabled={!canSendReport(reason, busy)}
              onClick={() => void send()}
            >
              {REPORT_COPY.send}
            </button>
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
