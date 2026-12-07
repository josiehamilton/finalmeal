import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import type { ReportTarget } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { useBlock } from '../state/block';
import { Icon } from './Icon';
import { OptionsRows } from './OptionsSheet';
import { ReportForm } from './ReportSheet';
import { SheetShell } from './SheetShell';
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
  const close = () => {
    setMenu(false);
    setTarget(null);
  };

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
      {/* One window: the menu's rows give way to the report form, never a second Modal on top. */}
      <SheetShell visible={menu || target !== null} onClose={close}>
        {target ? (
          <ReportForm target={target} onClose={close} />
        ) : (
          <OptionsRows
            onClose={close}
            options={[
              ...reports.map((r) => ({
                label: r.label,
                icon: 'flag' as const,
                onPress: () =>
                  setTarget({
                    type: r.type,
                    id: r.id,
                    ownerId: owner.id,
                    ownerUsername: owner.username,
                  }),
              })),
              {
                label: `Block @${owner.username}`,
                icon: 'block' as const,
                danger: true,
                onPress: () => {
                  close();
                  confirmBlock(owner);
                },
              },
            ]}
          />
        )}
      </SheetShell>
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  overlay: { borderRadius: 22, backgroundColor: colors.scrim },
});
