// @vitest-environment jsdom
import { colors } from '@finalmeal/ui-tokens';
import { describe, expect, it } from 'vitest';
import { markerElement } from './markers';

describe('markerElement', () => {
  it('draws an unselected Final Meal pin: 38 px ember with the skull', () => {
    const el = markerElement({ tier: 'final', label: 'Skewers' }, false);
    expect(el.tagName).toBe('BUTTON');
    expect(el.getAttribute('aria-label')).toBe('Final Meal pick');
    expect(el.style.width).toBe('38px');
    expect(el.style.height).toBe('38px');
    expect(el.style.boxShadow).toBe('none');
    expect(el.querySelector('svg')).not.toBeNull();
    expect(el.textContent).toBe('');
  });

  it('draws a selected Final Meal pin: 44 px with an ember ring and a callout', () => {
    const el = markerElement({ tier: 'final', label: 'Skewers' }, true);
    expect(el.getAttribute('aria-label')).toBe('Final Meal pick, selected');
    expect(el.style.width).toBe('44px');
    expect(el.style.boxShadow).toContain('4px');
    expect(el.textContent).toBe('Skewers');
  });

  it('draws an Honorable pin: 18 px, 26 px with a ring when selected, no skull', () => {
    const plain = markerElement({ tier: 'honorable', label: 'Kin Kao' }, false);
    expect(plain.getAttribute('aria-label')).toBe('Honorable Mention pick');
    expect(plain.style.width).toBe('18px');
    expect(plain.querySelector('svg')).toBeNull();
    const picked = markerElement({ tier: 'honorable', label: 'Kin Kao' }, true);
    expect(picked.getAttribute('aria-label')).toBe('Honorable Mention pick, selected');
    expect(picked.style.width).toBe('26px');
    expect(picked.style.boxShadow).toContain('5px');
    expect(picked.textContent).toBe('Kin Kao');
  });

  it('shows a hostile label as text, never as markup', () => {
    const el = markerElement({ tier: 'final', label: '<img src=x onerror=alert(1)>' }, true);
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('takes its colours from the tokens', () => {
    const final = markerElement({ tier: 'final', label: 'a' }, false);
    const honorable = markerElement({ tier: 'honorable', label: 'a' }, false);
    const probe = document.createElement('div');
    probe.style.background = colors.ember;
    expect(final.style.background).toBe(probe.style.background);
    probe.style.background = colors.honorable;
    expect(honorable.style.background).toBe(probe.style.background);
  });
});
