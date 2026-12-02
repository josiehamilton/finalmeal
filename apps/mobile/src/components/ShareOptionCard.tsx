import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';

interface ShareOptionCardProps {
  /** The skull or the list icon, already in ember glow. */
  mark: ReactNode;
  title: string;
  sub: string;
  onPress: () => void;
}

/** One of the two big options on the Share hub (ShareHub board). */
export function ShareOptionCard({ mark, title, sub, onPress }: ShareOptionCardProps) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.card}>
      <View style={styles.mark}>{mark}</View>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    gap: 10,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.ash,
    borderWidth: 1,
    borderColor: colors.line,
  },
  mark: { height: 22, alignItems: 'flex-start', justifyContent: 'center' },
  text: { gap: 2 },
  title: { fontFamily: fontFamily.serif, fontSize: 22, lineHeight: 22 * 1.1, color: colors.bone },
  sub: { fontFamily: fontFamily.ui, fontSize: 12, color: colors.smoke },
});
