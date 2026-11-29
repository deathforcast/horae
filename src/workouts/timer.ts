import { assertRoutine } from '@/src/workouts/routines';
import { exerciseById } from '@/src/workouts/exercises';
import type { Phase, Routine, SessionPhase, SessionStep, WorkoutSession } from '@/src/workouts/types';

/** Countdown before the first move. Long enough to get to the floor, short enough to start. */
export const GET_READY_MS = 5_000;

type Cursor = {
  phase: SessionPhase;
  roundIndex: number;
  stepIndex: number;
};

export type Projection = {
  phase: Phase;
  session: WorkoutSession;
};

/**
 * Remaining time in the current phase, from two timestamps.
 * Calling this again later is the whole ticker. If the clock has crossed one
 * or more phase boundaries, the walk lands on the phase that contains `now`,
 * including a reload that opens mid-rest.
 */
export function projectSession(session: WorkoutSession, now: number): Projection {
  if (!Number.isFinite(now) || !Number.isFinite(session.startedAt)) {
    throw new Error('Timestamps must be finite');
  }

  if (session.pausedAt != null) {
    if (!Number.isFinite(session.pausedAt)) throw new Error('Timestamps must be finite');
    const cursor = cursorOf(session);
    const duration = phaseDurationMs(session, cursor);
    const elapsed = clamp(session.pausedAt - session.startedAt, 0, duration);
    return { phase: describe(session, cursor, elapsed), session };
  }

  // A backward jump must not rewrite the phase start. Elapsed stays 0 until the
  // clock catches up, and the stored session is left untouched.
  if (now < session.startedAt) {
    return { phase: describe(session, cursorOf(session), 0), session };
  }

  let cursor = cursorOf(session);
  let elapsed = Math.max(0, now - session.startedAt);

  for (let guard = 0; guard < 10_000; guard++) {
    const duration = phaseDurationMs(session, cursor);
    if (elapsed < duration) {
      const startedAt = now - elapsed;
      const next = startedAt === session.startedAt && sameCursor(session, cursor) ? session : place(session, cursor, startedAt);
      return { phase: describe(next, cursor, elapsed), session: next };
    }

    const advanced = advance(session, cursor);
    elapsed -= duration;
    if (advanced === 'done') {
      return { phase: { kind: 'done' }, session };
    }
    if (
      advanced.phase === cursor.phase &&
      advanced.stepIndex === cursor.stepIndex &&
      advanced.roundIndex === cursor.roundIndex
    ) {
      throw new Error('Workout could not advance');
    }
    cursor = advanced;
  }

  throw new Error('Could not resolve the workout');
}

export function pauseSession(session: WorkoutSession, now: number): WorkoutSession {
  const projected = projectSession(session, now);
  if (projected.phase.kind === 'done') return projected.session;
  if (projected.session.pausedAt != null) return projected.session;
  if (now < projected.session.startedAt) return projected.session;
  return { ...projected.session, pausedAt: now };
}

/** Shifts the phase clock forward by the paused gap, then catches up if the phase already ended. */
export function resumeSession(session: WorkoutSession, now: number): WorkoutSession | 'done' {
  if (!Number.isFinite(now)) throw new Error('Timestamps must be finite');
  if (now < session.startedAt) return session;
  if (session.pausedAt == null) {
    const projected = projectSession(session, now);
    return projected.phase.kind === 'done' ? 'done' : projected.session;
  }
  const pausedFor = Math.max(0, now - session.pausedAt);
  const elapsed = Math.max(0, session.pausedAt - session.startedAt);
  const shifted: WorkoutSession = {
    ...session,
    pausedMs: session.pausedMs + pausedFor,
    pausedAt: null,
    startedAt: Math.max(session.startedAt, now - elapsed),
  };
  const projected = projectSession(shifted, now);
  return projected.phase.kind === 'done' ? 'done' : projected.session;
}

export type SkipResult = { done: boolean; session: WorkoutSession };

/** Jump to the following phase. The new phase starts at `now`, never earlier than the current one. */
export function skipSession(session: WorkoutSession, now: number): SkipResult {
  if (!Number.isFinite(now)) throw new Error('Timestamps must be finite');
  if (now < session.startedAt) return { done: false, session };
  let base = session;
  if (session.pausedAt != null) {
    const resumed = resumeSession(session, now);
    if (resumed === 'done') return { done: true, session };
    base = resumed;
  }
  const projected = projectSession(base, now);
  if (projected.phase.kind === 'done') return { done: true, session: projected.session };
  const skipped =
    projected.phase.kind === 'work'
      ? { ...projected.session, workSkippedMs: projected.session.workSkippedMs + projected.phase.remainingMs }
      : projected.session;
  const advanced = advance(skipped, cursorOf(skipped));
  if (advanced === 'done') return { done: true, session: skipped };
  return { done: false, session: place(skipped, advanced, Math.max(now, skipped.startedAt)) };
}

export function samePlace(a: WorkoutSession, b: WorkoutSession): boolean {
  return (
    a.phase === b.phase &&
    a.stepIndex === b.stepIndex &&
    a.roundIndex === b.roundIndex &&
    a.startedAt === b.startedAt &&
    a.pausedAt === b.pausedAt &&
    a.pausedMs === b.pausedMs
  );
}

/** Active milliseconds, with closed and open pauses removed. */
export function elapsedActiveMs(session: WorkoutSession, endedAt: number): number {
  if (!Number.isFinite(endedAt)) throw new Error('End time must be a real timestamp');
  if (endedAt < session.workoutStartedAt) throw new Error('End time cannot be before the start');
  const openPause = session.pausedAt != null ? Math.max(0, endedAt - session.pausedAt) : 0;
  return Math.max(0, endedAt - session.workoutStartedAt - session.pausedMs - openPause);
}

/** Guided work and rest. Get-ready is not included. The rest after the final move is not included. */
export function routineDurationMs(steps: readonly Pick<SessionStep, 'workSeconds' | 'restSeconds'>[], rounds: number): number {
  let total = 0;
  for (let round = 0; round < rounds; round++) {
    for (let index = 0; index < steps.length; index++) {
      const step = steps[index];
      if (!step) continue;
      total += step.workSeconds * 1000;
      const last = round === rounds - 1 && index === steps.length - 1;
      if (!last && step.restSeconds > 0) total += step.restSeconds * 1000;
    }
  }
  return total;
}

export function buildSession(routine: Routine, now: number, fasted: boolean, id: string): WorkoutSession {
  assertRoutine(routine);
  if (!Number.isFinite(now)) throw new Error('Timestamps must be finite');
  if (id.trim().length === 0) throw new Error('Workout id is required');
  return {
    id,
    routineId: routine.id,
    routineName: routine.name,
    rounds: routine.rounds,
    steps: routine.steps.map((step) => {
      const exercise = exerciseById(step.exerciseId);
      return {
        exerciseId: exercise.id,
        name: exercise.name,
        cue: exercise.cue,
        reps: exercise.defaultReps,
        workSeconds: step.workSeconds,
        restSeconds: step.restSeconds,
      };
    }),
    startedAt: now,
    stepIndex: -1,
    roundIndex: 0,
    phase: 'get-ready',
    pausedAt: null,
    pausedMs: 0,
    workSkippedMs: 0,
    workoutStartedAt: now,
    fasted,
  };
}

/** Work time in the routine. Rest and get-ready are not included. */
export function routineWorkMs(steps: readonly Pick<SessionStep, 'workSeconds'>[], rounds: number): number {
  return steps.reduce((total, step) => total + step.workSeconds * 1000, 0) * rounds;
}

/** Finished when the work played out. Skipped when most of it was jumped. */
export function workoutStatus(session: WorkoutSession): 'finished' | 'partial' | 'skipped' {
  const workMs = routineWorkMs(session.steps, session.rounds);
  if (session.workSkippedMs <= 0) return 'finished';
  if (workMs > 0 && session.workSkippedMs * 2 > workMs) return 'skipped';
  return 'partial';
}

function cursorOf(session: WorkoutSession): Cursor {
  return { phase: session.phase, roundIndex: session.roundIndex, stepIndex: session.stepIndex };
}

function sameCursor(session: WorkoutSession, cursor: Cursor): boolean {
  return session.phase === cursor.phase && session.roundIndex === cursor.roundIndex && session.stepIndex === cursor.stepIndex;
}

function place(session: WorkoutSession, cursor: Cursor, startedAt: number): WorkoutSession {
  return {
    ...session,
    phase: cursor.phase,
    roundIndex: cursor.roundIndex,
    stepIndex: cursor.stepIndex,
    startedAt,
    pausedAt: null,
  };
}

function advance(session: WorkoutSession, cursor: Cursor): Cursor | 'done' {
  if (cursor.phase === 'get-ready') {
    return { phase: 'work', roundIndex: 0, stepIndex: 0 };
  }
  if (cursor.phase === 'work') {
    const step = session.steps[cursor.stepIndex];
    if (!step) throw new Error('Workout step is missing');
    const last = cursor.roundIndex === session.rounds - 1 && cursor.stepIndex === session.steps.length - 1;
    if (!last && step.restSeconds > 0) {
      return { phase: 'rest', roundIndex: cursor.roundIndex, stepIndex: cursor.stepIndex };
    }
    return stepForward(session, cursor);
  }
  return stepForward(session, cursor);
}

function stepForward(session: WorkoutSession, cursor: Cursor): Cursor | 'done' {
  if (cursor.stepIndex + 1 < session.steps.length) {
    return { phase: 'work', roundIndex: cursor.roundIndex, stepIndex: cursor.stepIndex + 1 };
  }
  if (cursor.roundIndex + 1 < session.rounds) {
    return { phase: 'work', roundIndex: cursor.roundIndex + 1, stepIndex: 0 };
  }
  return 'done';
}

function phaseDurationMs(session: WorkoutSession, cursor: Cursor): number {
  if (cursor.phase === 'get-ready') return GET_READY_MS;
  const step = session.steps[cursor.stepIndex];
  if (!step) throw new Error('Workout step is missing');
  if (cursor.phase === 'work') return step.workSeconds * 1000;
  return step.restSeconds * 1000;
}

function describe(session: WorkoutSession, cursor: Cursor, elapsedMs: number): Phase {
  const totalMs = phaseDurationMs(session, cursor);
  const elapsed = clamp(elapsedMs, 0, totalMs);
  const clock = {
    remainingMs: totalMs - elapsed,
    elapsedMs: elapsed,
    totalMs,
    progress: totalMs === 0 ? 1 : elapsed / totalMs,
    roundIndex: cursor.roundIndex,
    rounds: session.rounds,
  };

  if (cursor.phase === 'get-ready') {
    const upcoming = session.steps[0];
    if (!upcoming) throw new Error('Workout step is missing');
    return { kind: 'get-ready', ...clock, upcoming };
  }

  const step = session.steps[cursor.stepIndex];
  if (!step) throw new Error('Workout step is missing');

  if (cursor.phase === 'work') {
    return {
      kind: 'work',
      ...clock,
      stepIndex: cursor.stepIndex,
      stepCount: session.steps.length,
      step,
      next: nextWorkStep(session, cursor),
    };
  }

  const upcomingCursor = advance(session, cursor);
  if (upcomingCursor === 'done' || upcomingCursor.phase !== 'work') {
    throw new Error('Rest is missing a following exercise');
  }
  const upcoming = session.steps[upcomingCursor.stepIndex];
  if (!upcoming) throw new Error('Workout step is missing');
  return {
    kind: 'rest',
    ...clock,
    stepIndex: cursor.stepIndex,
    stepCount: session.steps.length,
    upcoming,
    next: nextWorkStep(session, upcomingCursor),
  };
}

function nextWorkStep(session: WorkoutSession, cursor: Cursor): SessionStep | null {
  let next = advance(session, cursor);
  while (next !== 'done' && next.phase !== 'work') {
    next = advance(session, next);
  }
  if (next === 'done') return null;
  return session.steps[next.stepIndex] ?? null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
