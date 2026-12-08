import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@finalmeal/ui-tokens';
import { SkullMark } from '../components/SkullMark';
import { fontFamily } from '../lib/fonts';
import type { MapPin } from './bridge';

/** The pin's circle, in points: a Final Meal is larger than an Honorable Mention, and both grow when selected. */
export function pinSize(tier: MapPin['tier'], selected: boolean): number {
  if (tier === 'final') return selected ? 44 : 38;
  return selected ? 26 : 18;
}

/** How far the selection ring reaches past the circle. */
function ringWidth(tier: MapPin['tier']): number {
  return tier === 'final' ? 4 : 5;
}

/** `Marutama · 14 lists, Final Meal pick`, and `, selected` when it is the open one. */
export function pinLabel(pin: MapPin, selected: boolean): string {
  const kind = pin.tier === 'final' ? 'Final Meal pick' : 'Honorable Mention pick';
  return `${pin.label}, ${kind}${selected ? ', selected' : ''}`;
}

/**
 * One pin on the map: an ember disc with the skull for a Final Meal pick, a bone disc for an
 * Honorable Mention. The selected pin grows and gets a soft ring. The press itself is the
 * `Marker`'s, which wraps this.
 */
export const MapPinMarker = memo(
  function MapPinMarker({ pin, selected }: { pin: MapPin; selected: boolean }) {
    const final = pin.tier === 'final';
    const size = pinSize(pin.tier, selected);
    const ring = ringWidth(pin.tier);
    const outer = size + ring * 2;
    return (
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={pinLabel(pin, selected)}
        style={{
          width: outer,
          height: outer,
          borderRadius: outer / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: selected
            ? final
              ? colors.emberRing
              : colors.honorableRing
            : 'transparent',
        }}
      >
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: final ? 2 : 3,
            borderColor: colors.night,
            backgroundColor: final ? colors.ember : colors.honorable,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {final ? <SkullMark size={Math.round(size * 0.52)} color={colors.white} /> : null}
        </View>
      </View>
    );
  },
  (a, b) =>
    a.selected === b.selected &&
    a.pin.id === b.pin.id &&
    a.pin.tier === b.pin.tier &&
    a.pin.label === b.pin.label,
);

/** How far under the pin's centre the callout hangs (the pin's radius, its ring and a gap). */
export function calloutOffset(tier: MapPin['tier']): number {
  return pinSize(tier, true) / 2 + ringWidth(tier) + 6;
}

/** The place's name under the selected pin. Read-only: it never takes a touch. */
export function MapPinCallout({ pin }: { pin: MapPin }) {
  return (
    <View style={styles.callout} pointerEvents="none">
      <Text style={styles.calloutText} numberOfLines={1}>
        {pin.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  callout: {
    maxWidth: 220,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.bone,
  },
  calloutText: { fontFamily: fontFamily.uiBold, fontSize: 12, lineHeight: 16, color: colors.night },
});
