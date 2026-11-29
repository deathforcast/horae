/**
 * Slice 2 domain.
 *
 * Exercise          a bodyweight move. It has a cue and either default seconds or reps.
 * Routine           ordered steps (exercise, work, rest) repeated for a number of rounds.
 * WorkoutSession    the one running workout. The phase clock is a timestamp plus the
 *                   step index, the same idea as ActiveFast. Elapsed time is derived
 *                   from those, never from an interval tick.
 * CompletedWorkout  what gets logged when the routine ends or the user quits.
 * Phase             get-ready, work, rest, or done.
 */

export type Exercise = {
  id: string;
  name: string;
  cue: string;
} & (
  | { defaultSecs: number; defaultReps: null }
  | { defaultSecs: null; defaultReps: number }
);

export type RoutineStep = {
  exerciseId: string;
  workSeconds: number;
  restSeconds: number;
};

export type Routine = {
  id: string;
  name: string;
  blurb: string;
  rounds: number;
  /** One round, in order. `rounds` repeats it. */
  steps: readonly RoutineStep[];
};

/** Exercise fields copied onto the session so a later catalog edit cannot rewrite a log. */
export type SessionStep = {
  exerciseId: string;
  name: string;
  cue: string;
  /** Rep target for the work window. Null when the move is a timed hold. */
  reps: number | null;
  workSeconds: number;
  restSeconds: number;
};

/** The segment stored on a running session. Done is computed, not stored. */
export type SessionPhase = 'get-ready' | 'work' | 'rest';

export type WorkoutSession = {
  id: string;
  routineId: string;
  routineName: string;
  rounds: number;
  steps: readonly SessionStep[];
  /**
   * When the current phase started, in unix epoch milliseconds.
   * Resume shifts this forward by the paused gap so elapsed stays `now - startedAt`.
   */
  startedAt: number;
  /** -1 during get-ready. Otherwise the index of the step inside the round. */
  stepIndex: number;
  roundIndex: number;
  phase: SessionPhase;
  /** Set while the user has paused. The phase does not advance until resume. */
  pausedAt: number | null;
  /** Milliseconds already spent paused, not including an open pause. */
  pausedMs: number;
  /** Work time jumped by Skip. Rest and get-ready do not count. */
  workSkippedMs: number;
  /** Wall clock when the user started. Pause and phase changes do not move this. */
  workoutStartedAt: number;
  /** A fast was active when the workout started. */
  fasted: boolean;
};

export type CompletedWorkout = {
  id: string;
  routineId: string;
  routineName: string;
  /** Unix epoch milliseconds. */
  startedAt: number;
  /** Unix epoch milliseconds. */
  endedAt: number;
  /** Active time, with pauses removed. */
  durationMs: number;
  rounds: number;
  /**
   * finished: the work played out.
   * partial: some work was skipped, but not most of it.
   * skipped: most of the work was skipped.
   * quit: the user left before the end.
   */
  status: WorkoutStatus;
  /** A fast was active when the workout started. */
  fasted: boolean;
};

export type WorkoutStatus = 'finished' | 'partial' | 'skipped' | 'quit';

const WORKOUT_STATUSES: readonly WorkoutStatus[] = ['finished', 'partial', 'skipped', 'quit'];

export function isWorkoutStatus(value: string): value is WorkoutStatus {
  return (WORKOUT_STATUSES as readonly string[]).includes(value);
}

type PhaseClock = {
  remainingMs: number;
  elapsedMs: number;
  totalMs: number;
  /** 0 to 1 within this phase. */
  progress: number;
  roundIndex: number;
  rounds: number;
};

export type Phase =
  | (PhaseClock & {
      kind: 'get-ready';
      upcoming: SessionStep;
    })
  | (PhaseClock & {
      kind: 'work';
      stepIndex: number;
      stepCount: number;
      step: SessionStep;
      next: SessionStep | null;
    })
  | (PhaseClock & {
      kind: 'rest';
      stepIndex: number;
      stepCount: number;
      /** The move that starts when this rest ends. */
      upcoming: SessionStep;
      next: SessionStep | null;
    })
  | { kind: 'done' };

const SESSION_PHASES: readonly SessionPhase[] = ['get-ready', 'work', 'rest'];

export function isSessionPhase(value: string): value is SessionPhase {
  return (SESSION_PHASES as readonly string[]).includes(value);
}
