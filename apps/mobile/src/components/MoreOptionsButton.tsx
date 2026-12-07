import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import type { ReportTarget } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { useBlock } from '../state/block';
import { Icon } from './Icon';
import { OptionsSheet } from './OptionsSheet';
import { ReportSheet } from './ReportSheet';
import type { ReportSheetTarget } from './ReportSheet';

export interface ReportOption {
  /** The menu row, such as `Report this pick`. */
  label: string;
  type: ReportTarget;
  id: string;
}

interface MoreOptionsButtonProps {
  /** The things this screen can report, in menu order. */
  reports: ReportOption[];
  /** Whose things they are: the person Block and the done step's Block act on. */
  owner: { id: string; username: string };
  /** On a photo (a scrim circle) rather than on the screen background. */
  overlay?: boolean;
}

/**
 * The 44-point `More options` button and what it opens: the menu (Report …, Block @name), the
 * report sheet and the block confirmation. For other people's things only.
 */
export function MoreOptionsButton({ reports, owner, overlay = false }: MoreOptionsButtonProps) {
  const [menu, setMenu] = useState(false);
  const [target, setTarget] = useState<ReportSheetTarget | null>(null);
  const { confirmBlock } = useBlock();

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="More options"
        onPress={() => setMenu(true)}
        style={[styles.button, overlay && styles.overlay]}
      >
        <Icon name="more" size={21} color={colors.bone} />
      </Pressable>
      <OptionsSheet
        visible={menu}
        onClose={() => setMenu(false)}
        options={[
          ...reports.map((r) => ({
            label: r.label,
            icon: 'flag' as const,
            onPress: () => {
              setMenu(false);
              setTarget({
                type: r.type,
                id: r.id,
                ownerId: owner.id,
                ownerUsername: owner.username,
              });
            },
          })),
          {
            label: `Block @${owner.username}`,
            icon: 'block' as const,
            danger: true,
            onPress: () => {
              setMenu(false);
              confirmBlock(owner);
            },
          },
        ]}
      />
      {target ? <ReportSheet target={target} onClose={() => setTarget(null)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  overlay: { borderRadius: 22, backgroundColor: colors.scrim },
});
