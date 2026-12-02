import { StyleSheet, View } from 'react-native';
import type { ListTier } from '@finalmeal/core';
import { TagChip } from './TagChip';

interface TierTogglesProps {
  /** The tiers that are on; never empty. */
  tiers: readonly ListTier[];
  onChange: (tiers: ListTier[]) => void;
}

const TIERS: { tier: ListTier; label: string }[] = [
  { tier: 'final', label: 'Final Meal' },
  { tier: 'honorable', label: 'Honorable' },
];

/** `Final Meal` and `Honorable` as two toggles. At least one stays on, so the last one cannot be turned off. */
export function TierToggles({ tiers, onChange }: TierTogglesProps) {
  return (
    <View style={styles.row} testID="tier-toggles">
      {TIERS.map(({ tier, label }) => {
        const on = tiers.includes(tier);
        const last = on && tiers.length === 1;
        return (
          <TagChip
            key={tier}
            label={label}
            selected={on}
            disabled={last}
            onPress={() => {
              if (last) return;
              onChange(on ? tiers.filter((t) => t !== tier) : [...tiers, tier]);
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 8 } });
