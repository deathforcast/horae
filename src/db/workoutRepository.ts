import type { SqlExecutor } from '@/src/db/executor';
import { migrateDatabase } from '@/src/db/repository';
import { buildSession, elapsedActiveMs, workoutStatus } from '@/src/workouts/timer';
import {
  isSessionPhase,
  isWorkoutStatus,
  type CompletedWorkout,
  type Routine,
  type SessionStep,
  type WorkoutSession,
  type WorkoutStatus,
} from '@/src/workouts/types';

type ActiveColumns = {
  id: string;
  routine_id: string;
  routine_name: string;
  rounds: number | bigint;
  steps_json: string;
  started_at: number | bigint;
  step_index: number | bigint;
  round_index: number | bigint;
  phase: string;
  paused_at: number | bigint | null;
  paused_ms: number | bigint;
  workout_started_at: number | bigint;
  fasted: number | bigint;
  work_skipped_ms: number | bigint;
};

type CompletedColumns = {
  id: string;
  routine_id: string;
  routine_name: string;
  started_at: number | bigint;
  ended_at: number | bigint;
  duration_ms: number | bigint;
  rounds: number | bigint;
  finished: number | bigint;
  status: string;
  fasted: number | bigint;
};

export type WorkoutRepository = {
  getActive(): Promise<WorkoutSession | null>;
  start(routine: Routine, now: number, fasted: boolean): Promise<WorkoutSession>;
  save(session: WorkoutSession): Promise<WorkoutSession>;
  complete(endedAt: number, how: 'end' | 'quit'): Promise<CompletedWorkout>;
  listCompleted(): Promise<CompletedWorkout[]>;
};

export function createWorkoutId(now = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `workout_${now.toString(36)}_${rand}`;
}

export async function createWorkoutRepository(
  db: SqlExecutor,
  options?: { createId?: () => string },
): Promise<WorkoutRepository> {
  const createId = options?.createId ?? createWorkoutId;
  await migrateDatabase(db);

  async function getActive(): Promise<WorkoutSession | null> {
    const row = await db.get<ActiveColumns>(
      `SELECT id, routine_id, routine_name, rounds, steps_json, started_at, step_index, round_index,
              phase, paused_at, paused_ms, workout_started_at, fasted, work_skipped_ms
       FROM active_workout
       LIMIT 1`,
    );
    return row ? readSession(row) : null;
  }

  return {
    getActive,

    async start(routine, now, fasted) {
      const existing = await getActive();
      if (existing) throw new Error('A workout is already running');
      const session = buildSession(routine, now, fasted, createId());
      await db.run(
        `INSERT INTO active_workout (
           id, routine_id, routine_name, rounds, steps_json, started_at, step_index, round_index,
           phase, paused_at, paused_ms, workout_started_at, fasted, work_skipped_ms
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          session.id,
          session.routineId,
          session.routineName,
          session.rounds,
          JSON.stringify(session.steps),
          session.startedAt,
          session.stepIndex,
          session.roundIndex,
          session.phase,
          session.pausedAt,
          session.pausedMs,
          session.workoutStartedAt,
          session.fasted ? 1 : 0,
          session.workSkippedMs,
        ],
      );
      const stored = await getActive();
      if (!stored || stored.id !== session.id) throw new Error('Could not save the workout');
      return stored;
    },

    async save(session) {
      const active = await getActive();
      if (!active || active.id !== session.id) throw new Error('No workout is running');
      if (
        active.routineId !== session.routineId ||
        active.workoutStartedAt !== session.workoutStartedAt ||
        active.fasted !== session.fasted
      ) {
        throw new Error('Stored workout does not match');
      }
      if (session.startedAt < active.startedAt) throw new Error('Workout clock is invalid');
      assertCursor(session);
      await db.run(
        `UPDATE active_workout
         SET started_at = ?, step_index = ?, round_index = ?, phase = ?, paused_at = ?, paused_ms = ?, work_skipped_ms = ?
         WHERE id = ?`,
        [
          session.startedAt,
          session.stepIndex,
          session.roundIndex,
          session.phase,
          session.pausedAt,
          session.pausedMs,
          session.workSkippedMs,
          session.id,
        ],
      );
      const stored = await getActive();
      if (!stored || !sameCursor(stored, session)) throw new Error('Could not save the workout');
      return stored;
    },

    async complete(endedAt, how) {
      const active = await getActive();
      if (!active) throw new Error('No workout is running');
      const durationMs = elapsedActiveMs(active, endedAt);
      const status: WorkoutStatus = how === 'quit' ? 'quit' : workoutStatus(active);
      const completed: CompletedWorkout = {
        id: active.id,
        routineId: active.routineId,
        routineName: active.routineName,
        startedAt: active.workoutStartedAt,
        endedAt,
        durationMs,
        rounds: active.rounds,
        status,
        fasted: active.fasted,
      };
      await transaction(db, async () => {
        await db.run(
          `INSERT INTO completed_workouts (
             id, routine_id, routine_name, started_at, ended_at, duration_ms, rounds, finished, fasted, status
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            completed.id,
            completed.routineId,
            completed.routineName,
            completed.startedAt,
            completed.endedAt,
            completed.durationMs,
            completed.rounds,
            status === 'finished' ? 1 : 0,
            completed.fasted ? 1 : 0,
            status,
          ],
        );
        await db.run('DELETE FROM active_workout WHERE id = ?', [active.id]);
      });
      return completed;
    },

    async listCompleted() {
      const rows = await db.all<CompletedColumns>(
        `SELECT id, routine_id, routine_name, started_at, ended_at, duration_ms, rounds, finished, fasted, status
         FROM completed_workouts
         ORDER BY ended_at DESC, started_at DESC`,
      );
      return rows.map(readCompleted);
    },
  };
}

function sameCursor(stored: WorkoutSession, session: WorkoutSession): boolean {
  return (
    stored.phase === session.phase &&
    stored.stepIndex === session.stepIndex &&
    stored.roundIndex === session.roundIndex &&
    stored.startedAt === session.startedAt &&
    stored.pausedAt === session.pausedAt &&
    stored.pausedMs === session.pausedMs &&
    stored.workSkippedMs === session.workSkippedMs
  );
}

function assertCursor(session: WorkoutSession): void {
  if (!Number.isFinite(session.startedAt) || !Number.isFinite(session.pausedMs) || session.pausedMs < 0) {
    throw new Error('Workout clock is invalid');
  }
  if (!Number.isFinite(session.workSkippedMs) || session.workSkippedMs < 0) {
    throw new Error('Workout clock is invalid');
  }
  if (session.pausedAt != null && (!Number.isFinite(session.pausedAt) || session.pausedAt < session.startedAt)) {
    throw new Error('Workout clock is invalid');
  }
  if (!isSessionPhase(session.phase)) throw new Error('Workout phase is invalid');
  if (session.phase === 'get-ready') {
    if (session.stepIndex !== -1) throw new Error('Workout phase is invalid');
    return;
  }
  if (session.stepIndex < 0 || session.stepIndex >= session.steps.length) throw new Error('Workout phase is invalid');
  if (session.roundIndex < 0 || session.roundIndex >= session.rounds) throw new Error('Workout phase is invalid');
}

async function transaction(db: SqlExecutor, work: () => Promise<void>): Promise<void> {
  await db.exec('BEGIN');
  try {
    await work();
    await db.exec('COMMIT');
  } catch (error) {
    try {
      await db.exec('ROLLBACK');
    } catch {
      // The original failure is the one to surface.
    }
    throw error;
  }
}

function readSession(row: ActiveColumns): WorkoutSession {
  if (typeof row.id !== 'string' || typeof row.routine_id !== 'string' || typeof row.routine_name !== 'string') {
    throw new Error('Stored workout is unreadable');
  }
  if (typeof row.phase !== 'string' || !isSessionPhase(row.phase)) {
    throw new Error('Stored workout is unreadable');
  }
  const steps = readSteps(row.steps_json);
  const rounds = asFiniteNumber(row.rounds, 'Rounds');
  const stepIndex = asFiniteNumber(row.step_index, 'Step');
  const roundIndex = asFiniteNumber(row.round_index, 'Round');
  if (!Number.isInteger(rounds) || rounds < 1) throw new Error('Stored workout is unreadable');
  if (!Number.isInteger(stepIndex) || !Number.isInteger(roundIndex)) throw new Error('Stored workout is unreadable');
  if (row.phase === 'get-ready') {
    if (stepIndex !== -1 || roundIndex !== 0) throw new Error('Stored workout is unreadable');
  } else if (stepIndex < 0 || stepIndex >= steps.length || roundIndex < 0 || roundIndex >= rounds) {
    throw new Error('Stored workout is unreadable');
  }
  const pausedAt = row.paused_at == null ? null : asFiniteNumber(row.paused_at, 'Pause time');
  return {
    id: row.id,
    routineId: row.routine_id,
    routineName: row.routine_name,
    rounds,
    steps,
    startedAt: asFiniteNumber(row.started_at, 'Start time'),
    stepIndex,
    roundIndex,
    phase: row.phase,
    pausedAt,
    pausedMs: asFiniteNumber(row.paused_ms, 'Paused time'),
    workSkippedMs: asFiniteNumber(row.work_skipped_ms, 'Skipped work'),
    workoutStartedAt: asFiniteNumber(row.workout_started_at, 'Workout start'),
    fasted: readFlag(row.fasted, 'Fasted'),
  };
}

function readCompleted(row: CompletedColumns): CompletedWorkout {
  if (typeof row.id !== 'string' || typeof row.routine_id !== 'string' || typeof row.routine_name !== 'string') {
    throw new Error('Stored workout is unreadable');
  }
  return {
    id: row.id,
    routineId: row.routine_id,
    routineName: row.routine_name,
    startedAt: asFiniteNumber(row.started_at, 'Start time'),
    endedAt: asFiniteNumber(row.ended_at, 'End time'),
    durationMs: asFiniteNumber(row.duration_ms, 'Duration'),
    rounds: asFiniteNumber(row.rounds, 'Rounds'),
    status: readStatus(row.status),
    fasted: readFlag(row.fasted, 'Fasted'),
  };
}

function readStatus(value: string): WorkoutStatus {
  if (!isWorkoutStatus(value)) throw new Error('Stored workout is unreadable');
  return value;
}

function readSteps(json: string): SessionStep[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Stored workout steps are unreadable');
  }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Stored workout steps are unreadable');
  return parsed.map(readStep);
}

function readStep(value: unknown): SessionStep {
  if (!value || typeof value !== 'object') throw new Error('Stored workout steps are unreadable');
  const step = value as Record<string, unknown>;
  if (typeof step.exerciseId !== 'string' || step.exerciseId.length === 0) {
    throw new Error('Stored workout steps are unreadable');
  }
  if (typeof step.name !== 'string' || step.name.trim().length === 0) {
    throw new Error('Stored workout steps are unreadable');
  }
  if (typeof step.cue !== 'string' || step.cue.trim().length === 0) {
    throw new Error('Stored workout steps are unreadable');
  }
  if (step.reps !== null && (typeof step.reps !== 'number' || !Number.isInteger(step.reps) || step.reps < 1)) {
    throw new Error('Stored workout steps are unreadable');
  }
  if (typeof step.workSeconds !== 'number' || !Number.isInteger(step.workSeconds) || step.workSeconds < 1) {
    throw new Error('Stored workout steps are unreadable');
  }
  if (typeof step.restSeconds !== 'number' || !Number.isInteger(step.restSeconds) || step.restSeconds < 0) {
    throw new Error('Stored workout steps are unreadable');
  }
  return {
    exerciseId: step.exerciseId,
    name: step.name,
    cue: step.cue,
    reps: step.reps,
    workSeconds: step.workSeconds,
    restSeconds: step.restSeconds,
  };
}

function readFlag(value: number | bigint, label: string): boolean {
  const number = asFiniteNumber(value, label);
  if (number !== 0 && number !== 1) throw new Error(`${label} is invalid`);
  return number === 1;
}

function asFiniteNumber(value: unknown, label: string): number {
  if (typeof value === 'bigint') {
    const number = Number(value);
    if (!Number.isSafeInteger(number)) throw new Error(`${label} is out of range`);
    return number;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  throw new Error(`${label} is missing`);
}
