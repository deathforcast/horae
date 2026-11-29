import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/src/components/Screen';
import { ErrorScreen, LoadingScreen } from '@/src/components/StatusScreens';
import { WorkoutDone, WorkoutPlayer } from '@/src/components/WorkoutPlayer';
import { useNow } from '@/src/fasting/useNow';
import { colors, fonts } from '@/src/theme';
import { cuePhase } from '@/src/workouts/cue';
import { useWorkouts } from '@/src/workouts/store';
import { projectSession, samePlace } from '@/src/workouts/timer';
import type { Phase } from '@/src/workouts/types';

export default function PlayScreen() {
  const workouts = useWorkouts();
  const now = useNow(200);
  const router = useRouter();
  const saw = useRef(false);
  const { catchUp, dismiss, pause, quit, resume, skip } = workouts;

  const active = workouts.status === 'ready' ? workouts.active : null;
  const projected = active ? projectSession(active, now) : null;
  const needsCatchUp =
    active != null &&
    projected != null &&
    now >= active.startedAt &&
    projected.session.startedAt >= active.startedAt &&
    (projected.phase.kind === 'done' || !samePlace(active, projected.session));

  usePhaseCue(projected?.phase ?? (workouts.lastCompleted ? { kind: 'done' } : null));

  useEffect(() => {
    if (active || workouts.lastCompleted) saw.current = true;
  }, [active, workouts.lastCompleted]);

  useEffect(() => {
    if (!needsCatchUp) return;
    void catchUp();
  }, [catchUp, needsCatchUp, now]);

  useEffect(() => {
    if (workouts.status !== 'ready') return;
    if (workouts.active || workouts.lastCompleted) return;
    if (saw.current) return;
    router.back();
  }, [router, workouts.active, workouts.lastCompleted, workouts.status]);

  if (workouts.status === 'loading') return <LoadingScreen />;
  if (workouts.status === 'error') {
    return <ErrorScreen message={workouts.error ?? 'Something went wrong'} onRetry={() => void workouts.reload()} />;
  }
  if (workouts.lastCompleted) {
    return (
      <Screen>
        <WorkoutDone
          workout={workouts.lastCompleted}
          onClose={() => {
            dismiss();
            router.dismissTo('/workouts');
          }}
        />
      </Screen>
    );
  }
  if (active && projected && projected.phase.kind !== 'done') {
    return (
      <Screen>
        <WorkoutPlayer
          routineName={active.routineName}
          phase={projected.phase}
          paused={active.pausedAt != null}
          fasted={active.fasted}
          busy={workouts.busy}
          actionError={workouts.actionError}
          onPause={() => void pause()}
          onResume={() => void resume()}
          onSkip={() => skip()}
          onQuit={() => {
            void quit().then((ok) => {
              if (ok) router.dismissTo('/workouts');
            });
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.saving}>
        <Text style={styles.savingTitle}>Saving workout…</Text>
      </View>
    </Screen>
  );
}

function usePhaseCue(phase: Phase | null) {
  const key = phase == null ? null : phaseCueKey(phase);
  const seen = useRef<string | null>(null);

  useEffect(() => {
    if (key == null) return;
    if (seen.current == null) {
      seen.current = key;
      return;
    }
    if (seen.current === key) return;
    seen.current = key;
    cuePhase();
  }, [key]);
}

function phaseCueKey(phase: Phase): string {
  if (phase.kind === 'done' || phase.kind === 'get-ready') return phase.kind;
  return `${phase.kind}:${phase.roundIndex}:${phase.stepIndex}`;
}

const styles = StyleSheet.create({
  saving: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savingTitle: {
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.muted,
  },
});
