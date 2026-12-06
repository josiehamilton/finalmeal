import { USERNAME_PATTERN } from '@finalmeal/core';

/** A starting handle from a display name (lower case, words joined by underscores), or '' when too little is left. */
export function suggestUsername(displayName: string): string {
  const handle = displayName
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30)
    .replace(/_+$/g, '');
  return USERNAME_PATTERN.test(handle) ? handle : '';
}
