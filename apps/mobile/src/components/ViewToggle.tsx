import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { Icon } from './Icon';

export type ListView = 'list' | 'map';

interface ViewToggleProps {
  value: ListView;
  onChange: (next: ListView) => void;
}

const HALVES: { view: ListView; label: string }[] = [
  { view: 'list', label: 'List' },
  { view: 'map', label: 'Map' },
];

/** The List / Map switch: a padded ash pill with two halves, the chosen one raised. */
export function ViewToggle({ value, onChange }: ViewToggleProps) {
  return (
    <View style={styles.pill} accessibilityRole="tablist" testID="view-toggle">
      {HALVES.map(({ view, label }) => {
        const selected = value === view;
        const color = selected ? colors.bone : colors.smoke;
        return (
          <Pressable
            key={view}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            onPress={() => onChange(view)}
            style={[styles.half, selected && styles.selected]}
          >
            <Icon name={view} size={16} color={color} />
            <Text style={[styles.label, { color }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    padding: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.ash,
    borderWidth: 1,
    borderColor: colors.line,
  },
  half: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  selected: { backgroundColor: colors.ashRaised },
  label: { fontFamily: fontFamily.uiBold, fontSize: 14 },
});
