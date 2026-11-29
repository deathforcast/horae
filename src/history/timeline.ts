import type { CompletedFast } from '@/src/domain/types';
import type { CompletedWorkout } from '@/src/workouts/types';

export type HistoryEntry =
  | { kind: 'fast'; at: number; fast: CompletedFast }
  | { kind: 'workout'; at: number; workout: CompletedWorkout };

/** Fasts and workouts in one list, newest end time first. */
export function mergeHistory(fasts: readonly CompletedFast[], workouts: readonly CompletedWorkout[]): HistoryEntry[] {
  const entries: HistoryEntry[] = [
    ...fasts.map((fast) => ({ kind: 'fast' as const, at: fast.endedAt, fast })),
    ...workouts.map((workout) => ({ kind: 'workout' as const, at: workout.endedAt, workout })),
  ];
  entries.sort((a, b) => b.at - a.at);
  return entries;
}
