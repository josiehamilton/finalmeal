import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Pick, Place } from '@finalmeal/api';
import { colors, radii } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { DishPhoto } from './DishPhoto';
import { Icon } from './Icon';
import { SkullMark } from './SkullMark';
import { TagChips } from './TagChips';

export type RestaurantGroupMode = 'check' | 'view' | 'save';

interface RestaurantGroupProps<P extends Pick> {
  place: Place;
  picks: readonly P[];
  /**
   * `check`: a ticked tile (what a list will contain); `view`: a chevron (a list you open);
   * `save`: a directions button, and each dish may carry a save button.
   */
  mode: RestaurantGroupMode;
  /** Makes each dish a link to its pick (see `canOpen`). */
  onOpenPick?: (pick: P) => void;
  /** Which dishes open: a dish is a button only when `onOpenPick` is given and this is absent or true. */
  canOpen?: (pick: P) => boolean;
  /** The save button beside a dish (`save` mode). */
  renderSave?: (pick: P) => ReactNode;
  onDirections?: () => void;
}

function Mark({ pick }: { pick: Pick }) {
  if (pick.tier === 'final') {
    return (
      <View style={styles.mark}>
        <SkullMark size={11} color={colors.emberGlow} />
        <Text style={[styles.markText, styles.markFinal]}>{`Final Meal #${pick.slot ?? ''}`}</Text>
      </View>
    );
  }
  return <Text style={[styles.markText, styles.markHonorable]}>Honorable</Text>;
}

/** One restaurant with its dishes nested under it (the `rgroup` of the ShareList and SharedList boards). */
export function RestaurantGroup<P extends Pick>({
  place,
  picks,
  mode,
  onOpenPick,
  canOpen,
  renderSave,
  onDirections,
}: RestaurantGroupProps<P>) {
  return (
    <View style={styles.group} testID="restaurant-group">
      <View style={styles.head}>
        <View style={styles.tile}>
          <Icon name="pin" size={18} color={colors.emberGlow} />
        </View>
        <View style={styles.headText}>
          <Text style={styles.name}>{place.name}</Text>
          <Text style={styles.where}>
            {place.label}
            {picks.length > 1 ? ' · ' : null}
            {picks.length > 1 ? <Text style={styles.count}>{`${picks.length} dishes`}</Text> : null}
          </Text>
        </View>
        {mode === 'check' ? (
          <View style={styles.check} testID="group-check">
            <Icon name="check" size={15} color={colors.white} strokeWidth={2.75} />
          </View>
        ) : mode === 'view' ? (
          <Icon name="chev" size={18} color={colors.dim} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Directions to ${place.name}`}
            onPress={onDirections}
            style={styles.round}
          >
            <Icon name="directions" size={15} color={colors.bone} />
          </Pressable>
        )}
      </View>
      <View style={styles.dishes}>
        {picks.map((pick) => {
          const body = (
            <>
              <DishPhoto uri={pick.photoUrl} size={42} radius={10} />
              <View style={styles.dishText}>
                <Text style={styles.dish}>{pick.dish.name}</Text>
                <Mark pick={pick} />
                {mode === 'check' ? null : (
                  <TagChips tags={pick.tags.filter((t) => t.kind !== 'personal')} />
                )}
              </View>
            </>
          );
          return (
            <View key={pick.id} style={styles.dishRow}>
              {onOpenPick && (canOpen ? canOpen(pick) : true) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={pick.dish.name}
                  onPress={() => onOpenPick(pick)}
                  style={styles.dishMain}
                >
                  {body}
                </Pressable>
              ) : (
                <View style={styles.dishMain}>{body}</View>
              )}
              {mode === 'save' && renderSave ? renderSave(pick) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 10,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.ashRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: { flex: 1, gap: 2 },
  name: {
    fontFamily: fontFamily.uiExtraBold,
    fontSize: 16,
    letterSpacing: 0.005 * 16,
    color: colors.bone,
  },
  where: { fontFamily: fontFamily.ui, fontSize: 12, color: colors.smoke },
  count: { fontFamily: fontFamily.uiBold, color: colors.bone },
  check: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: colors.ember,
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dishes: {
    gap: 12,
    marginLeft: 19,
    paddingLeft: 32,
    borderLeftWidth: 1,
    borderLeftColor: colors.lineStrong,
  },
  dishRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dishMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  dishText: { flex: 1, gap: 3 },
  dish: { fontFamily: fontFamily.serif, fontSize: 18, lineHeight: 18 * 1.1, color: colors.bone },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  markText: {
    fontFamily: fontFamily.uiBold,
    fontSize: 11,
    letterSpacing: 0.06 * 11,
    textTransform: 'uppercase',
  },
  markFinal: { color: colors.emberGlow },
  markHonorable: { color: colors.bone },
});
