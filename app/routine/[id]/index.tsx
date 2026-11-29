import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RoutineDetail } from '@/src/components/RoutineDetail';
import { Screen } from '@/src/components/Screen';
import { ErrorScreen, LoadingScreen } from '@/src/components/StatusScreens';
import { useFasting } from '@/src/fasting/store';
import { colors, fonts } from '@/src/theme';
import { findRoutine } from '@/src/workouts/routines';
import { useWorkouts } from '@/src/workouts/store';

export default function RoutineScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const routine = id ? findRoutine(id) : null;
  const workouts = useWorkouts();
  const fasting = useFasting();
  const router = useRouter();
  const starting = useRef(false);
  const pendingId = useRef<string | null>(null);
  const [navNonce, setNavNonce] = useState(0);

  useEffect(() => {
    const nextId = pendingId.current;
    if (!nextId || workouts.active?.routineId !== nextId) return;
    pendingId.current = null;
    router.push({ pathname: '/routine/[id]/play', params: { id: nextId } });
  }, [navNonce, router, workouts.active]);

  if (workouts.status === 'loading' || fasting.status === 'loading') return <LoadingScreen />;
  if (workouts.status === 'error') {
    return <ErrorScreen message={workouts.error ?? 'Something went wrong'} onRetry={() => void workouts.reload()} />;
  }
  if (fasting.status === 'error') {
    return <ErrorScreen message={fasting.error ?? 'Something went wrong'} onRetry={() => void fasting.reload()} />;
  }
  if (!routine) {
    return (
      <Screen>
        <View style={styles.missing}>
          <Text style={styles.missingTitle}>That routine is not here.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.back()}>
            <Text style={styles.missingLink}>Back to workouts</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <RoutineDetail
        routine={routine}
        active={workouts.active}
        busy={workouts.busy}
        actionError={workouts.actionError}
        onBack={() => router.back()}
        onResume={() => router.push({ pathname: '/routine/[id]/play', params: { id: routine.id } })}
        onStart={() => {
          if (starting.current || fasting.status !== 'ready') return;
          starting.current = true;
          void workouts.start(routine.id, fasting.active != null).then((ok) => {
            starting.current = false;
            if (!ok) return;
            pendingId.current = routine.id;
            setNavNonce((nonce) => nonce + 1);
          });
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  missing: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 28,
  },
  missingTitle: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    color: colors.text,
  },
  missingLink: {
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.ember,
  },
});
