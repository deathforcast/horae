import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/src/components/Button';
import { ProgressRing } from '@/src/components/ProgressRing';
import { formatLength } from '@/src/domain/format';
import { createAdvanceGuard } from '@/src/workouts/advanceGuard';
import { fastedLabel, formatCountdown, roundLabel } from '@/src/workouts/format';
import type { CompletedWorkout, Phase, SessionStep } from '@/src/workouts/types';
import { colors, fonts } from '@/src/theme';

type RunningPhase = Exclude<Phase, { kind: 'done' }>;

type WorkoutPlayerProps = {
  routineName: string;
  phase: RunningPhase;
  paused: boolean;
  fasted: boolean;
  busy: boolean;
  actionError: string | null;
  onPause: () => void;
  onResume: () => void;
  onSkip: () => void | Promise<unknown>;
  onQuit: () => void;
};

export function WorkoutPlayer({
  routineName,
  phase,
  paused,
  fasted,
  busy,
  actionError,
  onPause,
  onResume,
  onSkip,
  onQuit,
}: WorkoutPlayerProps) {
  const [confirming, setConfirming] = useState(false);
  const skipGuard = useRef(createAdvanceGuard());
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const ringSize = width > 520 ? 280 : Math.min(280, Math.max(220, width - 72));
  const countdown = formatCountdown(phase.remainingMs);
  const accent = phase.kind === 'rest' ? colors.sage : colors.ember;
  const current = currentBlock(phase);
  const next = nextBlock(phase);

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, 16) }]}
      showsVerticalScrollIndicator={false}>
      <View style={styles.heading}>
        <Text style={styles.eyebrow}>{routineName}</Text>
        <View style={styles.titleRow}>
          <Text style={styles.phase}>{phaseTitle(phase.kind)}</Text>
          {paused ? <Chip label="Paused" color={colors.muted} /> : null}
          {fasted ? <Chip label="Fasted" color={colors.sage} /> : null}
        </View>
        <Text style={styles.round}>
          {roundLabel(phase.roundIndex, phase.rounds)}
          {phase.kind === 'get-ready' ? '' : ` · Move ${phase.stepIndex + 1} of ${phase.stepCount}`}
        </Text>
      </View>

      <View style={styles.timer}>
        <ProgressRing progress={phase.progress} overtime={false} size={ringSize} color={accent}>
          <Text
            style={[styles.hero, countdown.text.length > 2 && styles.heroCompact]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            accessibilityLabel={`${countdown.text} ${paused ? 'paused' : countdown.unit}`}>
            {countdown.text}
          </Text>
          <Text style={[styles.heroLabel, { color: accent }]}>{paused ? 'paused' : countdown.unit}</Text>
        </ProgressRing>
      </View>

      <View style={styles.blocks}>
        <ExerciseBlock kicker="Current" title={current.title} body={current.body} extra={current.extra} />
        <ExerciseBlock kicker="Next" title={next.title} body={next.body} />
      </View>

      <View style={styles.spacer} />

      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}

      {confirming ? (
        <View style={styles.confirm}>
          <Text style={styles.confirmTitle}>Quit this workout?</Text>
          <Text style={styles.confirmBody}>It will be saved at the time you spent, marked as quit.</Text>
          <View style={styles.confirmRow}>
            <Button label="Keep going" tone="ghost" fill onPress={() => setConfirming(false)} />
            <Button
              label="Quit and save"
              tone="danger"
              fill
              disabled={busy}
              onPress={onQuit}
              testID="confirm-quit"
            />
          </View>
        </View>
      ) : (
        <View style={styles.controls}>
          {paused ? (
            <Button label="Resume" disabled={busy} onPress={onResume} testID="resume-workout" />
          ) : (
            <Button label="Pause" disabled={busy} onPress={onPause} testID="pause-workout" />
          )}
          <View style={styles.secondaryRow}>
            <Button
              label="Skip"
              tone="ghost"
              fill
              disabled={busy}
              onPress={() => {
                if (!skipGuard.current.begin()) return;
                void Promise.resolve(onSkip()).finally(() => skipGuard.current.end());
              }}
              testID="skip-phase"
            />
            <Button label="Quit" tone="ghost" fill disabled={busy} onPress={() => setConfirming(true)} testID="quit-workout" />
          </View>
        </View>
      )}
    </ScrollView>
  );
}

export function WorkoutDone({ workout, onClose }: { workout: CompletedWorkout; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const ringSize = width > 520 ? 280 : Math.min(280, Math.max(220, width - 72));

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, styles.doneScroll, { paddingBottom: Math.max(insets.bottom, 16) }]}
      showsVerticalScrollIndicator={false}>
      <View style={styles.heading}>
        <Text style={styles.eyebrow}>{workout.routineName}</Text>
        <Text style={styles.phase}>{doneHeadline(workout.status)}</Text>
      </View>
      <View style={styles.timer}>
        <ProgressRing progress={1} overtime={false} size={ringSize} color={workout.status === 'finished' ? colors.sage : colors.muted}>
          <Text style={styles.doneWord}>{doneHeadline(workout.status)}</Text>
          <Text style={[styles.heroLabel, { color: workout.status === 'finished' ? colors.sage : colors.muted }]}>
            {formatLength(workout.durationMs)}
          </Text>
        </ProgressRing>
      </View>
      <View style={styles.doneCopy}>
        <Text style={[styles.doneLine, !workout.fasted && styles.doneLineMuted]}>{fastedLabel(workout.fasted)}</Text>
        <Text style={styles.doneBody}>{doneBody(workout)}</Text>
      </View>
      <View style={styles.spacer} />
      <Button label={workout.status === 'finished' ? 'Done' : 'Close'} onPress={onClose} testID="close-done" />
    </ScrollView>
  );
}

function ExerciseBlock({ kicker, title, body, extra }: { kicker: string; title: string; body: string; extra?: string }) {
  return (
    <View style={styles.block}>
      <Text style={styles.kicker}>{kicker}</Text>
      <Text style={styles.blockTitle}>{title}</Text>
      {extra ? <Text style={styles.extra}>{extra}</Text> : null}
      {body.length > 0 ? <Text style={styles.blockBody}>{body}</Text> : null}
    </View>
  );
}

function Chip({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.chip, { borderColor: color }]}>
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  );
}

function doneHeadline(status: CompletedWorkout['status']): string {
  if (status === 'skipped') return 'Skipped';
  if (status === 'partial') return 'Partly done';
  if (status === 'quit') return 'Quit';
  return 'Done';
}

function doneBody(workout: CompletedWorkout): string {
  const fasted = workout.fasted
    ? 'A fast was open when you started.'
    : 'No fast was open when you started.';
  if (workout.status === 'skipped') {
    return `Most of the work was skipped, so this is not saved as finished. ${fasted}`;
  }
  if (workout.status === 'partial') {
    return `Some moves were skipped, so this is not a full session. ${fasted}`;
  }
  if (workout.status === 'quit') return `You left before the end. ${fasted}`;
  return workout.fasted
    ? 'A fast was open when you started. The log keeps that with the workout.'
    : 'No fast was open when you started.';
}

function phaseTitle(kind: RunningPhase['kind']): string {
  if (kind === 'get-ready') return 'Get ready';
  if (kind === 'work') return 'Work';
  return 'Rest';
}

function currentBlock(phase: RunningPhase): { title: string; body: string; extra?: string } {
  if (phase.kind === 'work') {
    return {
      title: phase.step.name,
      body: phase.step.cue,
      extra: phase.step.reps != null ? `${phase.step.reps} reps` : undefined,
    };
  }
  if (phase.kind === 'rest') {
    return { title: 'Rest', body: 'Shake it out. The next move is below.' };
  }
  return { title: 'Get ready', body: 'Find some space. The first move is next.' };
}

function nextBlock(phase: RunningPhase): { title: string; body: string } {
  if (phase.kind === 'work') return stepOrLast(phase.next);
  if (phase.kind === 'rest') return { title: phase.upcoming.name, body: phase.upcoming.cue };
  return { title: phase.upcoming.name, body: phase.upcoming.cue };
}

function stepOrLast(step: SessionStep | null): { title: string; body: string } {
  if (!step) return { title: 'Last move', body: 'This is the end of the routine.' };
  return { title: step.name, body: step.reps != null ? `${step.reps} reps · ${step.cue}` : step.cue };
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
  },
  doneScroll: {
    flexGrow: 1,
  },
  heading: {
    gap: 6,
  },
  eyebrow: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: colors.ember,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  phase: {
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
  round: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.muted,
  },
  timer: {
    alignItems: 'center',
    marginTop: 22,
  },
  hero: {
    fontFamily: fonts.bold,
    fontSize: 84,
    lineHeight: 88,
    color: colors.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: -2,
  },
  heroCompact: {
    fontSize: 64,
    lineHeight: 68,
  },
  heroLabel: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: 14,
  },
  doneWord: {
    fontFamily: fonts.bold,
    fontSize: 42,
    lineHeight: 46,
    color: colors.text,
  },
  blocks: {
    marginTop: 22,
    gap: 10,
  },
  block: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 2,
  },
  kicker: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.faint,
  },
  blockTitle: {
    fontFamily: fonts.semibold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.text,
  },
  extra: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ember,
  },
  blockBody: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.muted,
  },
  spacer: {
    flex: 1,
    minHeight: 20,
  },
  controls: {
    gap: 10,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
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
  doneCopy: {
    marginTop: 22,
    gap: 6,
  },
  doneLine: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.sage,
  },
  doneLineMuted: {
    color: colors.muted,
  },
  doneBody: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.muted,
  },
});
