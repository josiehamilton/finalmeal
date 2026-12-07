import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@finalmeal/ui-tokens';
import { KeyboardAvoider } from './KeyboardAvoider';

interface SheetShellProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * The bottom-sheet window shared by the options menu and the report form: one Modal over the
 * scrim, in the Filters sheet's container (ash, top radius 28, `lineStrong` top border, the 40×5
 * handle). The backdrop, the system back gesture and `onClose` close it. The sheet stays above an
 * open keyboard. Callers swap what is inside it rather than stacking a second Modal, which iOS
 * refuses to present while the first is still on screen.
 */
export function SheetShell({ visible, onClose, children }: SheetShellProps) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.root}>
        <KeyboardAvoider>
          <View style={styles.column}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={styles.backdrop}
            />
            <View style={styles.sheet}>
              <View style={styles.handle} />
              {children}
            </View>
          </View>
        </KeyboardAvoider>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.scrim },
  column: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1 },
  sheet: {
    maxHeight: '92%',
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
});
