import { render, screen } from '@testing-library/react-native';
import { colors, skull } from '@finalmeal/ui-tokens';
import type { MapPin } from './bridge';
import { MapPinCallout, MapPinMarker, pinLabel, pinSize } from './MapPinMarker';

const FINAL: MapPin = { id: 'a', lat: 1, lng: 2, tier: 'final', label: 'Marutama · 14 lists' };
const HONORABLE: MapPin = { id: 'b', lat: 1, lng: 2, tier: 'honorable', label: 'Skewers' };

describe('pinLabel', () => {
  it('names the place and the kind of pick, and whether it is selected', () => {
    expect(pinLabel(FINAL, false)).toBe('Marutama · 14 lists, Final Meal pick');
    expect(pinLabel(HONORABLE, false)).toBe('Skewers, Honorable Mention pick');
    expect(pinLabel(FINAL, true)).toBe('Marutama · 14 lists, Final Meal pick, selected');
  });
});

describe('pinSize', () => {
  it('uses the page’s sizes: final 38 or 44 selected, honorable 18 or 26 selected', () => {
    expect(pinSize('final', false)).toBe(38);
    expect(pinSize('final', true)).toBe(44);
    expect(pinSize('honorable', false)).toBe(18);
    expect(pinSize('honorable', true)).toBe(26);
  });
});

describe('MapPinMarker', () => {
  it('is a button with its label', async () => {
    await render(<MapPinMarker pin={FINAL} selected={false} />);
    expect(
      screen.getByRole('button', { name: 'Marutama · 14 lists, Final Meal pick' }),
    ).toBeOnTheScreen();
  });

  it('draws the skull on a final pin', async () => {
    const view = await render(<MapPinMarker pin={FINAL} selected={false} />);
    expect(JSON.stringify(view.toJSON())).toContain(skull.path);
  });

  it('draws nothing inside an honorable pin, selected or not', async () => {
    const view = await render(<MapPinMarker pin={HONORABLE} selected />);
    expect(JSON.stringify(view.toJSON())).not.toContain(skull.path);
    expect(
      screen.getByRole('button', { name: 'Skewers, Honorable Mention pick, selected' }),
    ).toBeOnTheScreen();
  });

  it('fills with ember for a final pick', async () => {
    const view = await render(<MapPinMarker pin={FINAL} selected={false} />);
    expect(JSON.stringify(view.toJSON())).toContain(colors.ember);
  });

  it('fills with the honorable tone for an honorable pick', async () => {
    const view = await render(<MapPinMarker pin={HONORABLE} selected={false} />);
    expect(JSON.stringify(view.toJSON())).toContain(colors.honorable);
  });
});

describe('MapPinCallout', () => {
  it('shows the place’s callout text', async () => {
    await render(<MapPinCallout pin={FINAL} />);
    expect(screen.getByText('Marutama · 14 lists')).toBeOnTheScreen();
  });
});
