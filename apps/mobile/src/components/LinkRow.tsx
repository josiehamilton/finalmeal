import { StyleSheet, Text, View } from 'react-native';
import { displayLink } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { LivePill } from './LivePill';

/** The Live pill and the link without its scheme, on one line (the ShareList footer). */
export function LinkRow({ url }: { url: string }) {
  return (
    <View style={styles.row} testID="link-row">
      <LivePill />
      <Text style={styles.link} numberOfLines={1} selectable>
        {displayLink(url)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.ash,
    borderWidth: 1,
    borderColor: colors.line,
  },
  link: { flex: 1, fontFamily: fontFamily.ui, fontSize: 13, color: colors.smoke },
});
