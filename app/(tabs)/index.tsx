import { ActiveFastView } from '@/src/components/ActiveFastView';
import { PlanPicker } from '@/src/components/PlanPicker';
import { Screen } from '@/src/components/Screen';
import { ErrorScreen, LoadingScreen } from '@/src/components/StatusScreens';
import { useFasting } from '@/src/fasting/store';
import { useNow } from '@/src/fasting/useNow';

export default function TodayScreen() {
  const fasting = useFasting();
  const now = useNow();

  if (fasting.status === 'loading') return <LoadingScreen />;
  if (fasting.status === 'error') {
    return <ErrorScreen message={fasting.error ?? 'Something went wrong'} onRetry={() => void fasting.reload()} />;
  }

  return (
    <Screen>
      {fasting.active ? (
        <ActiveFastView
          fast={fasting.active}
          now={now}
          mode={fasting.mode}
          busy={fasting.busy}
          actionError={fasting.actionError}
          onSetMode={(mode) => void fasting.setMode(mode)}
          onSetStart={(startedAt) => void fasting.setStart(startedAt)}
          onEnd={() => void fasting.end()}
        />
      ) : (
        <PlanPicker
          busy={fasting.busy}
          actionError={fasting.actionError}
          onStart={(plan) => void fasting.start(plan)}
        />
      )}
    </Screen>
  );
}
