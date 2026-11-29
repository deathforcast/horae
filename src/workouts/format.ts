import { formatLength } from '@/src/domain/format';
import { routineDurationMs } from '@/src/workouts/timer';
import type { Exercise, Routine, RoutineStep } from '@/src/workouts/types';

export function formatCountdown(ms: number): { text: string; unit: string } {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  if (totalSeconds >= 60) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return { text: `${minutes}:${String(seconds).padStart(2, '0')}`, unit: 'remaining' };
  }
  return { text: String(totalSeconds), unit: totalSeconds === 1 ? 'second' : 'seconds' };
}

export function routineLength(routine: Pick<Routine, 'steps' | 'rounds'>): string {
  return formatLength(routineDurationMs(routine.steps, routine.rounds));
}

export function routineFacts(routine: Routine): string {
  const moves = routine.steps.length === 1 ? '1 move' : `${routine.steps.length} moves`;
  const rounds = routine.rounds === 1 ? '1 round' : `${routine.rounds} rounds`;
  return `${rounds} · ${moves}`;
}

export function routineMeta(routine: Routine): string {
  return `${routineLength(routine)} · ${routineFacts(routine)}`;
}

export function stepDetail(step: RoutineStep, exercise: Exercise): string {
  const work = exercise.defaultReps != null ? `${exercise.defaultReps} reps · ${step.workSeconds}s` : `${step.workSeconds}s`;
  if (step.restSeconds > 0) return `${work} on · ${step.restSeconds}s rest`;
  return `${work} on`;
}

export function fastedLabel(fasted: boolean): string {
  return fasted ? 'During a fast' : 'Not fasted';
}

export function roundLabel(roundIndex: number, rounds: number): string {
  return `Round ${roundIndex + 1} of ${rounds}`;
}
