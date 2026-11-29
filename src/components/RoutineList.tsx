import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenHeader } from '@/src/components/Screen';
import { APP_NAME } from '@/src/config';
import { routineFacts, routineLength } from '@/src/workouts/format';
import { ROUTINES } from '@/src/workouts/routines';
import type { WorkoutSession } from '@/src/workouts/types';
import { colors, fonts } from '@/src/theme';

type RoutineListProps = {
  active: WorkoutSession | null;
  onOpen: (routineId: string) => void;
  onResume: (routineId: string) => void;
};

export function RoutineList({ active, onOpen, onResume }: RoutineListProps) {
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        eyebrow={APP_NAME}
        title="Workouts"
        subtitle="No equipment. The countdown follows the clock, so leaving the app does not pause it."
      />
      {active ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onResume(active.routineId)}
          testID="resume-workout"
          style={({ pressed }) => [styles.resume, pressed && styles.pressed]}>
          <View style={styles.resumeCopy}>
            <Text style={styles.resumeLabel}>In progress</Text>
            <Text style={styles.resumeTitle}>{active.routineName}</Text>
          </View>
          <Text style={styles.resumeAction}>Resume</Text>
        </Pressable>
      ) : null}
      <View style={styles.list}>
        {ROUTINES.map((routine) => (
          <Pressable
            key={routine.id}
            accessibilityRole="button"
            onPress={() => onOpen(routine.id)}
            testID={`routine-${routine.id}`}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
            <View style={styles.cardCopy}>
              <Text style={styles.cardTitle}>{routine.name}</Text>
              <Text style={styles.cardMeta}>{routineFacts(routine)}</Text>
              <Text style={styles.cardBlurb}>{routine.blurb}</Text>
            </View>
            <Text style={styles.cardLength}>{routineLength(routine)}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 28,
  },
  resume: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.cardSelected,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.ember,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 14,
  },
  resumeCopy: {
    flex: 1,
    gap: 2,
  },
  resumeLabel: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.ember,
  },
  resumeTitle: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
  },
  resumeAction: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ember,
  },
  list: {
    gap: 10,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  pressed: {
    opacity: 0.88,
  },
  cardCopy: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    color: colors.text,
  },
  cardMeta: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.ember,
  },
  cardBlurb: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  cardLength: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.ember,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
});
