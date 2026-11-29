import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProgressRing } from '@/src/components/ProgressRing';
import { ScreenHeader } from '@/src/components/Screen';
import { APP_NAME } from '@/src/config';
import { formatLength, formatWhen, outcomeLabel } from '@/src/domain/format';
import { describeCompleted } from '@/src/domain/timer';
import type { CompletedFast } from '@/src/domain/types';
import { mergeHistory } from '@/src/history/timeline';
import { fastedLabel } from '@/src/workouts/format';
import type { CompletedWorkout, WorkoutStatus } from '@/src/workouts/types';
import { colors, fonts } from '@/src/theme';

export function HistoryList({
  fasts,
  workouts,
  now,
}: {
  fasts: CompletedFast[];
  workouts: CompletedWorkout[];
  now: number;
}) {
  const empty = fasts.length === 0 && workouts.length === 0;

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        eyebrow={APP_NAME}
        title="History"
        subtitle={empty ? 'Completed fasts and workouts stay on this phone.' : 'Newest first. Stored on this phone.'}
      />
      {empty ? (
        <View style={styles.empty}>
          <ProgressRing progress={0.18} overtime={false} size={112} stroke={8} />
          <Text style={styles.emptyTitle}>Nothing saved yet</Text>
          <Text style={styles.emptyBody}>
            End a fast or finish a workout and it lands here, including whether a fast was open when you trained.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {mergeHistory(fasts, workouts).map((entry) =>
            entry.kind === 'fast' ? (
              <FastRow key={entry.fast.id} fast={entry.fast} now={now} />
            ) : (
              <WorkoutRow key={entry.workout.id} workout={entry.workout} now={now} />
            ),
          )}
        </View>
      )}
    </ScrollView>
  );
}

function workoutStatusLabel(status: WorkoutStatus): string {
  if (status === 'finished') return 'Finished';
  if (status === 'partial') return 'Partial';
  if (status === 'skipped') return 'Skipped';
  return 'Quit early';
}

function FastRow({ fast, now }: { fast: CompletedFast; now: number }) {
  const result = describeCompleted(fast);
  const outcome = outcomeLabel(result);
  const tone = outcome.tone === 'over' ? colors.coral : outcome.tone === 'met' ? colors.sage : colors.muted;

  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>Fast</Text>
      <View style={styles.row}>
        <Text style={styles.name}>{fast.planName}</Text>
        <Text style={[styles.outcome, { color: tone }]}>{outcome.text}</Text>
      </View>
      <Text style={styles.length}>
        {formatLength(result.durationMs)} of a {fast.fastingHours}h goal
      </Text>
      <Text style={styles.when}>Ended {formatWhen(fast.endedAt, now)}</Text>
    </View>
  );
}

function WorkoutRow({ workout, now }: { workout: CompletedWorkout; now: number }) {
  const tone = workout.status === 'finished' ? colors.sage : colors.muted;
  const length = formatLength(workout.durationMs);
  const rounds = workout.rounds > 1 ? ` · ${workout.rounds} rounds` : '';

  return (
    <View style={styles.card} testID={`history-workout-${workout.id}`}>
      <Text style={styles.kicker}>Workout</Text>
      <View style={styles.row}>
        <Text style={styles.name}>{workout.routineName}</Text>
        <Text style={[styles.outcome, { color: tone }]}>{workoutStatusLabel(workout.status)}</Text>
      </View>
      <Text style={styles.length}>
        {length}
        {rounds}
      </Text>
      <Text style={[styles.fasted, workout.fasted && styles.fastedOn]}>{fastedLabel(workout.fasted)}</Text>
      <Text style={styles.when}>Ended {formatWhen(workout.endedAt, now)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 28,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 36,
    gap: 12,
  },
  emptyTitle: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    color: colors.text,
    marginTop: 8,
  },
  emptyBody: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 300,
  },
  list: {
    gap: 10,
  },
  kicker: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.faint,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  name: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
  },
  outcome: {
    fontFamily: fonts.semibold,
    fontSize: 13,
  },
  length: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  fasted: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.faint,
  },
  fastedOn: {
    color: colors.sage,
  },
  when: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
});
