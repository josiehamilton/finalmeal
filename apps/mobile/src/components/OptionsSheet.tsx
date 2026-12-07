import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { PrimaryButton } from './PrimaryButton';

export interface SheetOption {
  label: string;
  icon: IconName;
  /** Paints the row in the danger colour (Block). */
  danger?: boolean;
  onPress: () => void;
}

interface OptionsSheetProps {
  visible: boolean;
  title?: string;
  options: SheetOption[];
  onClose: () => void;
}

/**
 * A bottom sheet of rows (the More options menu), in the Filters sheet's container. The backdrop,
 * the system back gesture and Cancel close it; a row runs its action (the caller closes the sheet).
 */
export function OptionsSheet({ visible, title, options, onClose }: OptionsSheetProps) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={styles.backdrop}
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />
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
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: 34,
    gap: 16,
    backgroundColor: colors.ash,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderTopColor: colors.lineStrong,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.lineStrong,
  },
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
