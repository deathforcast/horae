import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/src/components/Button';
import { ScreenHeader } from '@/src/components/Screen';
import { exerciseById } from '@/src/workouts/exercises';
import { routineMeta, stepDetail } from '@/src/workouts/format';
import type { Routine, WorkoutSession } from '@/src/workouts/types';
import { colors, fonts } from '@/src/theme';

type RoutineDetailProps = {
  routine: Routine;
  active: WorkoutSession | null;
  busy: boolean;
  actionError: string | null;
  onBack: () => void;
  onStart: () => void;
  onResume: () => void;
};

export function RoutineDetail({ routine, active, busy, actionError, onBack, onStart, onResume }: RoutineDetailProps) {
  const insets = useSafeAreaInsets();
  const runningThis = active?.routineId === routine.id;
  const runningOther = active != null && !runningThis;

  return (
    <View style={styles.body}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Pressable accessibilityRole="button" onPress={onBack} testID="back-to-workouts" style={styles.backHit}>
          <Text style={styles.back}>Workouts</Text>
        </Pressable>
        <ScreenHeader eyebrow="Routine" title={routine.name} subtitle={routine.blurb} />
        <Text style={styles.meta}>{routineMeta(routine)} · No equipment</Text>
        <View style={styles.safety}>
          <Text style={styles.safetyText}>
            Stop for pain, dizziness, or lightheadedness. If you’re new to training fasted, check with your doctor first.
          </Text>
        </View>
        <View style={styles.list}>
          {routine.steps.map((step, index) => {
            const exercise = exerciseById(step.exerciseId);
            return (
              <View key={`${step.exerciseId}-${index}`} style={styles.step}>
                <Text style={styles.index}>{String(index + 1).padStart(2, '0')}</Text>
                <View style={styles.stepCopy}>
                  <Text style={styles.stepName}>{exercise.name}</Text>
                  <Text style={styles.stepCue}>{exercise.cue}</Text>
                  <Text style={styles.stepDetail}>{stepDetail(step, exercise)}</Text>
                </View>
              </View>
            );
          })}
        </View>
        {routine.rounds > 1 ? (
          <Text style={styles.repeat}>The list repeats for {routine.rounds} rounds. Rest is skipped after the last move.</Text>
        ) : (
          <Text style={styles.repeat}>Rest is skipped after the last move.</Text>
        )}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {runningOther ? <Text style={styles.note}>Quit the workout in progress before starting another.</Text> : null}
        {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
        {runningThis ? (
          <Button label="Resume" onPress={onResume} testID="resume-routine" />
        ) : (
          <Button label="Start" disabled={busy || runningOther} onPress={onStart} testID="start-workout" />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 16,
  },
  backHit: {
    alignSelf: 'flex-start',
    minHeight: 36,
    justifyContent: 'center',
    marginBottom: 8,
  },
  back: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ember,
  },
  meta: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.ember,
    marginTop: -12,
    marginBottom: 12,
  },
  safety: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 18,
  },
  safetyText: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  list: {
    gap: 8,
  },
  step: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  index: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.faint,
    fontVariant: ['tabular-nums'],
    marginTop: 3,
    width: 22,
  },
  stepCopy: {
    flex: 1,
    gap: 2,
  },
  stepName: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.text,
  },
  stepCue: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  stepDetail: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.ember,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  repeat: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.faint,
    marginTop: 12,
  },
  footer: {
    paddingHorizontal: 22,
    paddingTop: 8,
    gap: 10,
  },
  note: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  error: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.coral,
  },
});
