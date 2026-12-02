import { StyleSheet, Text, View } from 'react-native';
import { colors, radii } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';

/** The `Live` pill beside a shared list's link: 24 high, ember wash, a dot and the word. */
export function LivePill() {
  return (
    <View style={styles.pill} testID="live-pill">
      <View style={styles.dot} />
      <Text style={styles.label}>Live</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 24,
    paddingHorizontal: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.emberWash,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.emberGlow },
  label: {
    fontFamily: fontFamily.uiExtraBold,
    fontSize: 11,
    letterSpacing: 0.08 * 11,
    textTransform: 'uppercase',
    color: colors.emberGlow,
  },
});
