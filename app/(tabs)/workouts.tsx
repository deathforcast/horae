import { useRouter } from 'expo-router';

import { RoutineList } from '@/src/components/RoutineList';
import { Screen } from '@/src/components/Screen';
import { ErrorScreen, LoadingScreen } from '@/src/components/StatusScreens';
import { useWorkouts } from '@/src/workouts/store';

export default function WorkoutsScreen() {
  const workouts = useWorkouts();
  const router = useRouter();

  if (workouts.status === 'loading') return <LoadingScreen />;
  if (workouts.status === 'error') {
    return <ErrorScreen message={workouts.error ?? 'Something went wrong'} onRetry={() => void workouts.reload()} />;
  }

  return (
    <Screen>
      <RoutineList
        active={workouts.active}
        onOpen={(id) => router.push({ pathname: '/routine/[id]', params: { id } })}
        onResume={(id) => router.push({ pathname: '/routine/[id]/play', params: { id } })}
      />
    </Screen>
  );
}
