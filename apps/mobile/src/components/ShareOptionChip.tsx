import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';

interface ShareOptionChipProps {
  name: string;
  /** How many picks it holds; left out for the `+n more` chip. */
  count?: number;
  /** A share for this chip is in flight: a spinner replaces the count. */
  busy?: boolean;
  onPress: () => void;
}

/** A city, food type or tag on the Share hub: 42 high with the pick count in ember glow. */
export function ShareOptionChip({ name, count, busy, onPress }: ShareOptionChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count === undefined ? name : `${name} ${count}`}
      onPress={onPress}
      style={styles.chip}
    >
      <Text style={styles.name}>{name}</Text>
      {busy ? (
        <ActivityIndicator testID="share-chip-busy" size="small" color={colors.emberGlow} />
      ) : count === undefined ? null : (
        <Text style={styles.count}>{count}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.ash,
    borderWidth: 1,
    borderColor: colors.line,
  },
  name: { fontFamily: fontFamily.uiSemiBold, fontSize: 14, color: colors.bone },
  count: { fontFamily: fontFamily.uiExtraBold, fontSize: 14, color: colors.emberGlow },
});
