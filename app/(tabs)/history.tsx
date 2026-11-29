import { HistoryList } from '@/src/components/HistoryList';
import { Screen } from '@/src/components/Screen';
import { ErrorScreen, LoadingScreen } from '@/src/components/StatusScreens';
import { useFasting } from '@/src/fasting/store';
import { useNow } from '@/src/fasting/useNow';

export default function HistoryScreen() {
  const fasting = useFasting();
  const now = useNow();

  if (fasting.status === 'loading') return <LoadingScreen />;
  if (fasting.status === 'error') {
    return <ErrorScreen message={fasting.error ?? 'Something went wrong'} onRetry={() => void fasting.reload()} />;
  }

  return (
    <Screen>
      <HistoryList items={fasting.history} now={now} />
    </Screen>
  );
}
