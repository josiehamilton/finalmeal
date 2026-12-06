import { describe, expect, it } from 'vitest';
import { suggestUsername } from './suggest-username';

describe('suggestUsername', () => {
  it('lower-cases, joins with underscores and drops other characters', () => {
    expect(suggestUsername('Josie Hamilton')).toBe('josie_hamilton');
    expect(suggestUsername('  Zoë  O’Neil-Smith ')).toBe('zoe_oneilsmith');
    expect(suggestUsername('A'.repeat(40))).toBe('a'.repeat(30));
  });
  it('suggests nothing when too little is left', () => {
    expect(suggestUsername('Jo')).toBe('');
    expect(suggestUsername('!!!')).toBe('');
  });
});
