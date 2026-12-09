import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { DishPhoto } from './DishPhoto';
import { Icon } from './Icon';

interface AutoListCardProps {
  name: string;
  /** Up to three photo URLs; a missing one shows the placeholder tile. */
  photos: (string | null)[];
  sub: string;
  onOpen: () => void;
  onShare: () => void;
}

/** A list built from your picks (a city, food type or tag): overlapping photos, its name, counts and Share. */
export function AutoListCard({ name, photos, sub, onOpen, onShare }: AutoListCardProps) {
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        onPress={onOpen}
        style={styles.main}
      >
        <View style={styles.photos}>
          {photos.slice(0, 3).map((uri, i) => (
            <View key={i} style={[styles.ring, i > 0 && styles.overlap]}>
              <DishPhoto uri={uri} size={30} radius={8} />
            </View>
          ))}
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.sub}>{sub}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Share ${name}`}
        onPress={onShare}
        hitSlop={8}
        style={styles.share}
      >
        <Icon name="share" size={14} color={colors.emberGlow} />
        <Text style={styles.shareText}>Share</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.ash,
    borderWidth: 1,
    borderColor: colors.line,
  },
  main: { gap: 2 },
  photos: { flexDirection: 'row', height: 34, alignItems: 'center', marginBottom: 4 },
  ring: { borderRadius: 10, borderWidth: 2, borderColor: colors.ash },
  overlap: { marginLeft: -10 },
  name: { fontFamily: fontFamily.serif, fontSize: 21, lineHeight: 21 * 1.1, color: colors.bone },
  sub: { fontFamily: fontFamily.ui, fontSize: 12, color: colors.smoke },
  share: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  shareText: { fontFamily: fontFamily.uiBold, fontSize: 12, color: colors.emberGlow },
});
