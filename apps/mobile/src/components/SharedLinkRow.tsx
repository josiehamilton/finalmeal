import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { Icon } from './Icon';

interface SharedLinkRowProps {
  title: string;
  pickCount: number;
  isActive: boolean;
  onPress: () => void;
}

/** One of your shared links: its name, how many picks, and whether the link is on. */
export function SharedLinkRow({ title, pickCount, isActive, onPress }: SharedLinkRowProps) {
  const picks = `${pickCount} ${pickCount === 1 ? 'pick' : 'picks'}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={styles.row}
    >
      <View style={styles.tile}>
        <Icon name="list" size={18} color={colors.emberGlow} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.sub}>{`${picks} · ${isActive ? 'Live' : 'Link off'}`}</Text>
      </View>
      <Icon name="chev" size={18} color={colors.dim} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.ashRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fontFamily.uiBold, fontSize: 15, color: colors.bone },
  sub: { fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
});
