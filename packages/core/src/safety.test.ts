import { describe, expect, it } from 'vitest';
import {
  REPORT_COPY,
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  reportDoneBody,
  reportTitle,
} from './safety';

describe('safety', () => {
  it('lists the six reasons in order with their labels', () => {
    expect(REPORT_REASONS).toEqual([
      { code: 'spam', label: 'Spam or fake' },
      { code: 'offensive', label: 'Offensive or hateful' },
      { code: 'harassment', label: 'Harassment or bullying' },
      { code: 'private_info', label: 'Someone’s private information' },
      { code: 'undisclosed_owner', label: 'Owner or staff, not disclosed' },
      { code: 'other', label: 'Something else' },
    ]);
    expect(REPORT_DETAILS_MAX).toBe(500);
  });

  it('titles every target', () => {
    expect(reportTitle('pick')).toBe('Report this pick');
    expect(reportTitle('profile', 'alli')).toBe('Report @alli');
    expect(reportTitle('list')).toBe('Report this list');
    expect(reportTitle('place')).toBe('Report this spot');
  });

  it('holds the sheet copy', () => {
    expect(REPORT_COPY).toEqual({
      sub: 'Reports are private. Nobody is told who sent them.',
      detailsLabel: 'Add details (optional)',
      send: 'Send report',
      doneTitle: 'Thanks for telling us.',
      doneBody: 'We’ll take a look.',
    });
    expect(reportDoneBody()).toBe('We’ll take a look.');
    expect(reportDoneBody('alli')).toBe(
      'We’ll take a look. You can also block @alli so you never see each other.',
    );
  });
});
