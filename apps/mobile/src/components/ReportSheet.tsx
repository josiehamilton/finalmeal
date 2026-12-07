import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  REPORT_COPY,
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  reportDoneBody,
  reportTitle,
} from '@finalmeal/core';
import type { ReportTarget } from '@finalmeal/core';
import { colors } from '@finalmeal/ui-tokens';
import { fontFamily } from '../lib/fonts';
import { useBlock } from '../state/block';
import { useReport } from '../state/report';
import { Icon } from './Icon';
import { PrimaryButton } from './PrimaryButton';

/** The details counter shows once the text is close to the limit. */
const COUNTER_FROM = 400;

export interface ReportSheetTarget {
  type: ReportTarget;
  id: string;
  /** Whose profile, pick, spot or list it is, when the reporter may block them. */
  ownerUsername?: string;
  ownerId?: string;
}

interface ReportSheetProps {
  target: ReportSheetTarget;
  onClose: () => void;
}

/** The title for a target; a profile needs its username, so without one it reads as a pick-less fallback. */
function titleFor(target: ReportSheetTarget): string {
  return target.type === 'profile'
    ? reportTitle('profile', target.ownerUsername ?? '')
    : reportTitle(target.type);
}

/**
 * Report a profile, pick, spot or list: one reason from the fixed six, optional details, one send.
 * Afterwards it says thanks and offers to block the owner. Shown while mounted; `onClose` unmounts it.
 */
export function ReportSheet({ target, onClose }: ReportSheetProps) {
  const form = useReport(target);
  const { confirmBlock } = useBlock();
  const owner =
    target.ownerId && target.ownerUsername
      ? { id: target.ownerId, username: target.ownerUsername }
      : null;

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.root}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          style={styles.backdrop}
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          {form.sent ? (
            <View style={styles.content}>
              <Text style={styles.title} accessibilityRole="header">
                {REPORT_COPY.doneTitle}
              </Text>
              <Text style={styles.sub}>{reportDoneBody(owner?.username)}</Text>
              <View style={styles.actions}>
                {owner ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Block @${owner.username}`}
                    onPress={() => confirmBlock(owner)}
                    style={styles.blockButton}
                  >
                    <Text style={styles.blockText}>{`Block @${owner.username}`}</Text>
                  </Pressable>
                ) : null}
                <PrimaryButton label="Done" onPress={onClose} />
              </View>
            </View>
          ) : (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.content}
            >
              <View style={styles.head}>
                <Text style={styles.title} accessibilityRole="header">
                  {titleFor(target)}
                </Text>
                <Text style={styles.sub}>{REPORT_COPY.sub}</Text>
              </View>
              <View accessibilityRole="radiogroup">
                {REPORT_REASONS.map(({ code, label }) => {
                  const checked = form.reason === code;
                  return (
                    <Pressable
                      key={code}
                      accessibilityRole="radio"
                      accessibilityLabel={label}
                      accessibilityState={{ checked }}
                      onPress={() => form.setReason(code)}
                      style={[styles.reason, checked && styles.reasonOn]}
                    >
                      <Text style={styles.reasonText}>{label}</Text>
                      {checked ? <Icon name="check" size={20} color={colors.emberGlow} /> : null}
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.details}>
                <TextInput
                  value={form.details}
                  onChangeText={form.setDetails}
                  placeholder={REPORT_COPY.detailsLabel}
                  placeholderTextColor={colors.dim}
                  accessibilityLabel={REPORT_COPY.detailsLabel}
                  multiline
                  maxLength={REPORT_DETAILS_MAX}
                  textAlignVertical="top"
                  style={styles.input}
                />
                {form.details.length > COUNTER_FROM ? (
                  <Text style={styles.counter}>{`${form.details.length}/${REPORT_DETAILS_MAX}`}</Text>
                ) : null}
              </View>
              {form.error ? (
                <Text style={styles.error} accessibilityRole="alert">
                  {form.error}
                </Text>
              ) : null}
              <PrimaryButton
                label={REPORT_COPY.send}
                disabled={!form.reason}
                busy={form.busy}
                onPress={() => void form.send()}
              />
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  backdrop: { ...StyleSheet.absoluteFill },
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
  content: { gap: 18 },
  head: { gap: 6 },
  title: {
    fontFamily: fontFamily.serifItalic,
    fontSize: 28,
    lineHeight: 28 * 1.1,
    color: colors.bone,
  },
  sub: { fontFamily: fontFamily.ui, fontSize: 14, lineHeight: 14 * 1.5, color: colors.smoke },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 54,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  reasonOn: { backgroundColor: colors.emberWash },
  reasonText: { fontFamily: fontFamily.uiSemiBold, fontSize: 15, color: colors.bone },
  details: { gap: 6 },
  input: {
    minHeight: 88,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.ashRaised,
    fontFamily: fontFamily.ui,
    fontSize: 15,
    color: colors.bone,
  },
  counter: { alignSelf: 'flex-end', fontFamily: fontFamily.ui, fontSize: 12, color: colors.dim },
  error: { fontFamily: fontFamily.uiMedium, fontSize: 13, color: colors.danger },
  actions: { gap: 10 },
  blockButton: {
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockText: { fontFamily: fontFamily.uiBold, fontSize: 15, color: colors.danger },
});
