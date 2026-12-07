/** Reporting: what can be reported, the fixed reasons, and the words the report sheet uses. */

export type ReportTarget = 'pick' | 'profile' | 'list' | 'place';

export type ReportReason =
  'spam' | 'offensive' | 'harassment' | 'private_info' | 'undisclosed_owner' | 'other';

/** The reasons, in the order the sheet shows them. */
export const REPORT_REASONS: ReadonlyArray<{ code: ReportReason; label: string }> = [
  { code: 'spam', label: 'Spam or fake' },
  { code: 'offensive', label: 'Offensive or hateful' },
  { code: 'harassment', label: 'Harassment or bullying' },
  { code: 'private_info', label: 'Someone’s private information' },
  { code: 'undisclosed_owner', label: 'Owner or staff, not disclosed' },
  { code: 'other', label: 'Something else' },
];

/** The most characters of optional details a report can carry. */
export const REPORT_DETAILS_MAX = 500;

/** The report sheet's title for a target. `username` is the profile's, without the @. */
export function reportTitle(target: 'profile', username: string): string;
export function reportTitle(target: Exclude<ReportTarget, 'profile'>): string;
export function reportTitle(target: ReportTarget, username?: string): string {
  switch (target) {
    case 'pick':
      return 'Report this pick';
    case 'profile':
      return `Report @${username ?? ''}`;
    case 'list':
      return 'Report this list';
    case 'place':
      return 'Report this spot';
  }
}

/** Shared by the app's sheet and the web's dialog. */
export const REPORT_COPY = {
  sub: 'Reports are private. Nobody is told who sent them.',
  detailsLabel: 'Add details (optional)',
  send: 'Send report',
  doneTitle: 'Thanks for telling us.',
  doneBody: 'We’ll take a look.',
} as const;

/** The done text with, when there is an owner to block, the offer to block them (app only). */
export function reportDoneBody(username?: string): string {
  return username
    ? `${REPORT_COPY.doneBody} You can also block @${username} so you never see each other.`
    : REPORT_COPY.doneBody;
}
