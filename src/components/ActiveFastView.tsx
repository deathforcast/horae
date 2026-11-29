import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Button } from '@/src/components/Button';
import { ProgressRing } from '@/src/components/ProgressRing';
import { APP_NAME } from '@/src/config';
import { formatDuration, formatWhen, goalLabel, timerReadout } from '@/src/domain/format';
import { START_SHIFTS, computeTimer, shiftStart } from '@/src/domain/timer';
import type { ActiveFast, TimerMode } from '@/src/domain/types';
import { colors, fonts } from '@/src/theme';

type ActiveFastViewProps = {
  fast: ActiveFast;
  now: number;
  mode: TimerMode;
  busy: boolean;
  actionError: string | null;
  onSetMode: (mode: TimerMode) => void;
  onSetStart: (startedAt: number) => void;
  onEnd: () => void;
};

export function ActiveFastView({ fast, now, mode, busy, actionError, onSetMode, onSetStart, onEnd }: ActiveFastViewProps) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { width } = useWindowDimensions();
  const ringSize = width > 520 ? 280 : Math.min(280, Math.max(220, width - 72));
  const snapshot = computeTimer(fast.startedAt, fast.fastingHours, now);
  const readout = timerReadout(snapshot, mode);
  const heroOvertime = readout.primaryPrefix === '+';
  const chip = snapshot.isOvertime
    ? { label: 'Past goal', color: colors.coral }
    : snapshot.remainingMs === 0
      ? { label: 'Goal reached', color: colors.sage }
      : null;

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      <View style={styles.heading}>
        <Text style={styles.eyebrow}>{APP_NAME}</Text>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{fast.planName}</Text>
          {chip ? (
            <View style={[styles.chip, { borderColor: chip.color }]}>
              <Text style={[styles.chipText, { color: chip.color }]}>{chip.label}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.goal}>{goalLabel(fast.fastingHours)}</Text>
      </View>

      <View style={styles.timer}>
        <ProgressRing progress={snapshot.progress} overtime={snapshot.isOvertime} size={ringSize}>
          <Text
            style={[styles.hero, heroOvertime && styles.overtimeText]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            accessibilityLabel={`${readout.primaryPrefix}${formatDuration(readout.primaryMs)} ${readout.primaryLabel}`}>
            {readout.primaryPrefix}
            {formatDuration(readout.primaryMs)}
          </Text>
          <Text style={styles.heroLabel}>{readout.primaryLabel}</Text>
        </ProgressRing>
        <Text style={[styles.secondary, readout.secondaryOvertime && styles.overtimeText]}>{readout.secondaryText}</Text>
        <View style={styles.toggle} accessibilityRole="tablist">
          {(
            [
              ['elapsed', 'Count up'],
              ['remaining', 'Count down'],
            ] as const
          ).map(([item, label]) => {
            const selected = mode === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                disabled={busy}
                onPress={() => onSetMode(item)}
                testID={`mode-${item}`}
                style={[styles.toggleItem, selected && styles.toggleItemOn]}>
                <Text style={[styles.toggleText, selected && styles.toggleTextOn]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.spacer} />

      <View style={styles.panel}>
        <View style={styles.startRow}>
          <View style={styles.startCopy}>
            <Text style={styles.panelLabel}>Started</Text>
            <Text style={styles.startTime}>{formatWhen(fast.startedAt, now)}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditing((open) => !open)}
            testID="edit-start"
            style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
            <Text style={styles.editText}>{editing ? 'Done' : 'Edit start'}</Text>
          </Pressable>
        </View>
        {editing ? (
          <View style={styles.shifts}>
            <ShiftRow fast={fast} now={now} busy={busy} shifts={START_SHIFTS.slice(0, 4)} onSetStart={onSetStart} />
            <ShiftRow fast={fast} now={now} busy={busy} shifts={START_SHIFTS.slice(4)} onSetStart={onSetStart} />
          </View>
        ) : null}
      </View>

      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}

      {confirming ? (
        <View style={styles.confirm}>
          <Text style={styles.confirmTitle}>End this fast?</Text>
          <Text style={styles.confirmBody}>{endCopy(snapshot.isOvertime, snapshot.elapsedMs, fast.fastingHours)}</Text>
          <View style={styles.confirmRow}>
            <Button label="Keep fasting" tone="ghost" fill onPress={() => setConfirming(false)} />
            <Button label="End and save" tone="danger" fill disabled={busy} onPress={onEnd} testID="confirm-end" />
          </View>
        </View>
      ) : (
        <Button label="End fast" tone="ghost" disabled={busy} onPress={() => setConfirming(true)} testID="end-fast" />
      )}
    </ScrollView>
  );
}

function ShiftRow({
  fast,
  now,
  busy,
  shifts,
  onSetStart,
}: {
  fast: ActiveFast;
  now: number;
  busy: boolean;
  shifts: readonly (typeof START_SHIFTS)[number][];
  onSetStart: (startedAt: number) => void;
}) {
  return (
    <View style={styles.shiftRow}>
      {shifts.map((shift) => {
        const allowed = shiftStart(fast.startedAt, shift.deltaMs, now) != null;
        const direction = shift.deltaMs < 0 ? 'earlier' : 'later';
        return (
          <Pressable
            key={shift.id}
            accessibilityRole="button"
            accessibilityLabel={`Move start ${direction} by ${shift.label.replace(/^[−+]/, '')}`}
            disabled={!allowed || busy}
            testID={`shift-${shift.id}`}
            onPress={() => {
              const next = shiftStart(fast.startedAt, shift.deltaMs, Date.now());
              if (next != null) onSetStart(next);
            }}
            style={({ pressed }) => [styles.shift, (!allowed || busy) && styles.shiftOff, pressed && allowed && styles.pressed]}>
            <Text style={styles.shiftText}>{shift.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function endCopy(overtime: boolean, elapsedMs: number, fastingHours: number): string {
  if (overtime) return 'It will be saved past the goal, overtime included.';
  if (elapsedMs >= fastingHours * 60 * 60 * 1000) return 'It will be saved as meeting the goal.';
  return 'It will be saved at its current length, even though the goal is still ahead.';
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 20,
  },
  heading: {
    gap: 6,
  },
  eyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: colors.ember,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 36,
    lineHeight: 40,
    color: colors.text,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
  },
  goal: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.muted,
  },
  timer: {
    alignItems: 'center',
    marginTop: 28,
    gap: 16,
  },
  hero: {
    fontFamily: fonts.bold,
    fontSize: 44,
    lineHeight: 48,
    color: colors.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  heroLabel: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.muted,
    textTransform: 'lowercase',
  },
  secondary: {
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  overtimeText: {
    color: colors.coral,
  },
  toggle: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.line,
  },
  toggleItem: {
    minWidth: 116,
    minHeight: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  toggleItemOn: {
    backgroundColor: colors.cardSelected,
  },
  toggleText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.faint,
  },
  toggleTextOn: {
    color: colors.ember,
  },
  spacer: {
    flex: 1,
    minHeight: 20,
  },
  panel: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  startRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  startCopy: {
    flex: 1,
    gap: 2,
  },
  panelLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.faint,
  },
  startTime: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.text,
  },
  edit: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  editText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  shifts: {
    gap: 8,
  },
  shiftRow: {
    flexDirection: 'row',
    gap: 8,
  },
  shift: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  shiftOff: {
    opacity: 0.35,
  },
  shiftText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.8,
  },
  error: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.coral,
    marginBottom: 12,
  },
  confirm: {
    gap: 12,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  confirmTitle: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
  },
  confirmBody: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  confirmRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
