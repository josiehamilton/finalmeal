import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SharedListHit } from '@finalmeal/api';
import { listOwnerLine } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { Icon } from './Icon';

interface SharedListRowProps {
  list: SharedListHit;
  onPress: (list: SharedListHit) => void;
}

/** A shared list in Discover search: a list tile, its title, `@owner · 2 picks` and a chevron. */
export function SharedListRow({ list, onPress }: SharedListRowProps) {
  const owner = listOwnerLine(list.ownerUsername, list.pickCount);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${list.title}, ${owner}`}
      onPress={() => onPress(list)}
      style={styles.row}
    >
      <View style={styles.tile}>
        <Icon name="list" size={18} color={colors.emberGlow} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {list.title}
        </Text>
        <Text style={styles.owner} numberOfLines={1}>
          {owner}
        </Text>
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
  text: { flex: 1, gap: 2, minWidth: 0 },
  title: { fontFamily: fontFamily.uiBold, fontSize: 15, color: colors.bone },
  owner: { fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
});
