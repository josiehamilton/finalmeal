import { StyleSheet, Text, View } from 'react-native';
import type { SharedListView } from '@finalmeal/api';
import { listCountsLabel, updatedAgo } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { Avatar } from './Avatar';
import { LivePill } from './LivePill';

interface SharedListHeaderProps {
  list: SharedListView;
  now: Date;
  onOpenOwner: (ownerId: string) => void;
}

/** The top of a shared list (the SharedList board): who shared it, its title, Live + counts, and the note. */
export function SharedListHeader({ list, now, onOpenOwner }: SharedListHeaderProps) {
  const { owner } = list;
  return (
    <View style={styles.head}>
      <View style={styles.by}>
        <Avatar uri={owner.avatarUrl} name={owner.displayName} size={26} />
        <Text style={styles.byText}>
          {'Shared by '}
          <Text
            accessibilityRole="link"
            onPress={() => onOpenOwner(owner.id)}
            style={styles.handle}
          >{`@${owner.username}`}</Text>
        </Text>
      </View>
      <View style={styles.titleBlock}>
        <Text style={styles.title} accessibilityRole="header">
          {list.title}
        </Text>
        <View style={styles.meta}>
          {list.isActive ? <LivePill /> : null}
          <Text style={styles.counts}>
            {[listCountsLabel(list.pickCount, list.placeCount), updatedAgo(list.updatedAt, now)]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </View>
      {list.note ? (
        <View style={styles.note} testID="list-note">
          <Text style={styles.noteText}>{`“${list.note}”`}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: 14 },
  titleBlock: { gap: 6 },
  by: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  byText: { fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
  handle: { fontFamily: fontFamily.uiBold, color: colors.bone },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 38,
    lineHeight: 38 * 1.05,
    color: colors.bone,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  counts: { fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
  note: {
    marginTop: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.ash,
  },
  noteText: {
    fontFamily: fontFamily.serifItalic,
    fontSize: 17,
    lineHeight: 17 * 1.35,
    color: colors.honorable,
  },
});
