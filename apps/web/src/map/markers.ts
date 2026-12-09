import { colors, skull } from '@finalmeal/ui-tokens';

export interface MarkerPin {
  tier: 'final' | 'honorable';
  /** The place name, shown in the callout when the pin is selected. */
  label: string;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function skullSvg(height: number): SVGSVGElement {
  const [, , width, viewHeight] = skull.viewBox.split(' ').map(Number);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', skull.viewBox);
  svg.setAttribute('width', String((height * (width ?? 1)) / (viewHeight ?? 1)));
  svg.setAttribute('height', String(height));
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', skull.path);
  path.setAttribute('fill', colors.white);
  svg.appendChild(path);
  return svg;
}

function callout(label: string): HTMLDivElement {
  const el = document.createElement('div');
  el.textContent = label;
  Object.assign(el.style, {
    position: 'absolute',
    top: '100%',
    left: '50%',
    transform: 'translateX(-50%)',
    marginTop: '8px',
    padding: '6px 10px',
    borderRadius: '10px',
    background: colors.bone,
    color: colors.night,
    fontFamily: 'var(--fm-font-ui), system-ui, sans-serif',
    fontSize: '12px',
    fontWeight: '700',
    lineHeight: '1.3',
    whiteSpace: 'nowrap',
    maxWidth: '220px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    pointerEvents: 'none',
  });
  return el;
}

/** A map pin as a button (the app's sizes and rings): the label is set as text, never as markup. */
export function markerElement(pin: MarkerPin, selected: boolean): HTMLButtonElement {
  const final = pin.tier === 'final';
  const size = final ? (selected ? 44 : 38) : selected ? 26 : 18;
  const ring = selected
    ? `0 0 0 ${final ? 4 : 5}px ${final ? colors.emberRing : colors.honorableRing}`
    : 'none';
  const el = document.createElement('button');
  el.type = 'button';
  el.setAttribute(
    'aria-label',
    `${final ? 'Final Meal pick' : 'Honorable Mention pick'}${selected ? ', selected' : ''}`,
  );
  Object.assign(el.style, {
    boxSizing: 'border-box',
    width: `${size}px`,
    height: `${size}px`,
    padding: '0',
    borderRadius: '50%',
    border: `${final ? 2 : 3}px solid ${colors.night}`,
    background: final ? colors.ember : colors.honorable,
    boxShadow: ring,
    zIndex: selected ? '3' : final ? '2' : '1',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    touchAction: 'manipulation',
  });
  if (final) el.appendChild(skullSvg(Math.round(size * 0.52)));
  if (selected) el.appendChild(callout(pin.label));
  return el;
}
