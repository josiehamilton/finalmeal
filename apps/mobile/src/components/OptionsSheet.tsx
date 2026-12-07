import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { PrimaryButton } from './PrimaryButton';
import { SheetShell } from './SheetShell';

export interface SheetOption {
  label: string;
  icon: IconName;
  /** Paints the row in the danger colour (Block). */
  danger?: boolean;
  onPress: () => void;
}

interface OptionsRowsProps {
  title?: string;
  options: SheetOption[];
  onClose: () => void;
}

/** The menu's content: rows in the `SettingsRow` style, danger rows in `danger`, then Cancel. */
export function OptionsRows({ title, options, onClose }: OptionsRowsProps) {
  return (
    <>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <View>
        {options.map((option) => {
          const tint = option.danger ? colors.danger : colors.smoke;
          return (
            <Pressable
              key={option.label}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              onPress={option.onPress}
              style={styles.row}
            >
              <Icon name={option.icon} size={20} color={tint} />
              <Text style={[styles.label, option.danger && { color: colors.danger }]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <PrimaryButton label="Cancel" variant="ghost" onPress={onClose} />
    </>
  );
}

interface OptionsSheetProps extends OptionsRowsProps {
  visible: boolean;
}

/**
 * A bottom sheet of rows (the More options menu). The backdrop, the system back gesture and Cancel
 * close it; a row runs its action (the caller closes the sheet).
 */
export function OptionsSheet({ visible, onClose, ...rows }: OptionsSheetProps) {
  return (
    <SheetShell visible={visible} onClose={onClose}>
      <OptionsRows {...rows} onClose={onClose} />
    </SheetShell>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fontFamily.uiBold, fontSize: 15, color: colors.bone },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 54,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  label: { flexGrow: 1, fontFamily: fontFamily.uiSemiBold, fontSize: 15, color: colors.bone },
});
