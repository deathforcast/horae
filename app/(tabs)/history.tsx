import { HistoryList } from '@/src/components/HistoryList';
import { Screen } from '@/src/components/Screen';
import { ErrorScreen, LoadingScreen } from '@/src/components/StatusScreens';
import { useFasting } from '@/src/fasting/store';
import { useNow } from '@/src/fasting/useNow';
import { useWorkouts } from '@/src/workouts/store';

export default function HistoryScreen() {
  const fasting = useFasting();
  const workouts = useWorkouts();
  const now = useNow();

  if (fasting.status === 'loading' || workouts.status === 'loading') return <LoadingScreen />;
  if (fasting.status === 'error') {
    return <ErrorScreen message={fasting.error ?? 'Something went wrong'} onRetry={() => void fasting.reload()} />;
  }
  if (workouts.status === 'error') {
    return <ErrorScreen message={workouts.error ?? 'Something went wrong'} onRetry={() => void workouts.reload()} />;
  }

  return (
    <Screen>
      <HistoryList fasts={fasting.history} workouts={workouts.history} now={now} />
    </Screen>
  );
}
