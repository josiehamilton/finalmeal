import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
import { SheetShell } from './SheetShell';

/** The details counter shows once the text is close to the limit. */
const COUNTER_FROM = 400;

export interface ReportSheetTarget {
  type: ReportTarget;
  id: string;
  /** Whose profile, pick, spot or list it is, when the reporter may block them. */
  ownerUsername?: string;
  ownerId?: string;
}

interface ReportFormProps {
  target: ReportSheetTarget;
  onClose: () => void;
}

/** The title for a target. A profile's title names the person, so it takes their username. */
function titleFor(target: ReportSheetTarget): string {
  return target.type === 'profile'
    ? reportTitle('profile', target.ownerUsername ?? '')
    : reportTitle(target.type);
}

/**
 * The report form's content: one reason from the fixed six, optional details, one send. Afterwards
 * it says thanks and offers to block the owner. It has no window of its own (see `ReportSheet`).
 */
export function ReportForm({ target, onClose }: ReportFormProps) {
  const form = useReport(target);
  const { confirmBlock } = useBlock();
  const owner =
    target.ownerId && target.ownerUsername
      ? { id: target.ownerId, username: target.ownerUsername }
      : null;

  if (form.sent) {
    return (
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
              onPress={() => confirmBlock(owner, onClose)}
              style={styles.blockButton}
            >
              <Text style={styles.blockText}>{`Block @${owner.username}`}</Text>
            </Pressable>
          ) : null}
          <PrimaryButton label="Done" onPress={onClose} />
        </View>
      </View>
    );
  }
  return (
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
      <PrimaryButton
        label={REPORT_COPY.send}
        disabled={!form.reason}
        busy={form.busy}
        onPress={() => void form.send()}
      />
      {form.error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {form.error}
        </Text>
      ) : null}
    </ScrollView>
  );
}

/** The report form in a sheet of its own, for a screen that opens it directly. Mounted while shown. */
export function ReportSheet({ target, onClose }: ReportFormProps) {
  return (
    <SheetShell visible onClose={onClose}>
      <ReportForm target={target} onClose={onClose} />
    </SheetShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: 18 },
  head: { gap: 6 },
  title: {
    fontFamily: fontFamily.display,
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
