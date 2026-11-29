import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { PLAN_PRESETS } from '@/src/domain/plans';
import { HOUR_MS } from '@/src/domain/timer';
import type { SqlExecutor } from '@/src/db/executor';
import { openNodeExecutor, type ClosableSqlExecutor } from '@/src/db/nodeExecutor';
import { createRepository } from '@/src/db/repository';
import { createWorkoutRepository, type WorkoutRepository } from '@/src/db/workoutRepository';
import { ROUTINES } from '@/src/workouts/routines';
import { GET_READY_MS, pauseSession, projectSession, skipSession } from '@/src/workouts/timer';

const NOW = Date.UTC(2026, 10, 29, 12, 0, 0);
const fullBody = ROUTINES[0]!;
const mobility = ROUTINES[2]!;
const daily = PLAN_PRESETS[0]!;

describe('workout repository', () => {
  const cleanups: (() => void)[] = [];

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.();
  });

  it('reopens mid-rest with the same time left', async () => {
    const session = await tempSession();
    cleanups.push(session.close);
    const intoRest = 2_500;
    const at = NOW + GET_READY_MS + 48_000 + intoRest;

    const started = await session.workouts.start(fullBody, NOW, false);
    const fromStart = projectSession(started, at);
    expect(fromStart.phase.kind).toBe('rest');

    await session.workouts.save(fromStart.session);
    await session.reopen();

    const loaded = await session.workouts.getActive();
    expect(loaded).toMatchObject({
      routineId: 'full-body-7',
      phase: 'rest',
      stepIndex: 0,
      roundIndex: 0,
      fasted: false,
      startedAt: at - intoRest,
    });
    const again = projectSession(loaded!, at);
    expect(again.phase.kind).toBe('rest');
    expect(again.phase.kind === 'rest' && again.phase.remainingMs).toBe(14_000 - intoRest);
    expect(again.phase).toEqual(fromStart.phase);
  });

  it('catches up to rest from a stored start when the clock has moved', async () => {
    const session = await tempSession();
    cleanups.push(session.close);
    const at = NOW + GET_READY_MS + 48_000 + 4_000;

    await session.workouts.start(fullBody, NOW, false);
    await session.reopen();
    const loaded = await session.workouts.getActive();
    const projected = projectSession(loaded!, at);
    expect(projected.phase).toMatchObject({ kind: 'rest', remainingMs: 10_000, upcoming: { name: 'Squat' } });
    expect(projected.phase.kind === 'rest' && projected.phase.upcoming.name).toBe('Squat');
  });

  it('records whether a fast was active when the workout started', async () => {
    const session = await tempSession();
    cleanups.push(session.close);

    expect(await session.fasts.getActive()).toBeNull();
    const fed = await session.workouts.start(mobility, NOW, (await session.fasts.getActive()) != null);
    expect(fed.fasted).toBe(false);
    await session.workouts.complete(NOW + 5_000, 'quit');

    await session.fasts.start(daily, NOW - HOUR_MS, NOW);
    const fasted = await session.workouts.start(mobility, NOW + 6_000, (await session.fasts.getActive()) != null);
    expect(fasted.fasted).toBe(true);
    const saved = await session.workouts.complete(NOW + 14_000, 'end');
    expect(saved).toMatchObject({
      routineName: 'Fasted mobility',
      fasted: true,
      status: 'finished',
      startedAt: NOW + 6_000,
      durationMs: 8_000,
    });

    await session.reopen();
    expect(await session.workouts.getActive()).toBeNull();
    const history = await session.workouts.listCompleted();
    expect(history.map((workout) => [workout.fasted, workout.status])).toEqual([
      [true, 'finished'],
      [false, 'quit'],
    ]);
  });

  it('saves a fully skipped workout as skipped instead of finished', async () => {
    const session = await tempSession();
    cleanups.push(session.close);
    const core = ROUTINES[3]!;
    let active = await session.workouts.start(core, NOW, false);
    let now = NOW;
    for (let i = 0; i < 40; i++) {
      const outcome = skipSession(active, now);
      await session.workouts.save(outcome.session);
      if (outcome.done) {
        const saved = await session.workouts.complete(now, 'end');
        expect(saved.status).toBe('skipped');
        expect(saved.durationMs).toBeLessThan(5_000);
        return;
      }
      active = outcome.session;
      now += 20;
    }
    throw new Error('skipped routine did not finish');
  });

  it('keeps a paused gap out of the saved duration and refuses a second workout', async () => {
    const session = await tempSession();
    cleanups.push(session.close);

    const started = await session.workouts.start(fullBody, NOW, true);
    const paused = pauseSession(started, NOW + 20_000);
    await session.workouts.save(paused);
    const completed = await session.workouts.complete(NOW + 50_000, 'quit');
    expect(completed.fasted).toBe(true);
    expect(completed.status).toBe('quit');
    expect(completed.durationMs).toBe(20_000);
    expect(await session.workouts.getActive()).toBeNull();

    await expect(session.workouts.complete(NOW, 'end')).rejects.toThrow(/No workout is running/);
    await session.workouts.start(fullBody, NOW, false);
    await expect(session.workouts.start(mobility, NOW, false)).rejects.toThrow(/already running/);
  });

  it('rejects a stored phase or step list that cannot be read', async () => {
    const session = await tempSession();
    cleanups.push(session.close);
    await session.workouts.start(fullBody, NOW, false);

    await session.executor.run(`UPDATE active_workout SET phase = 'sideways'`);
    await expect(session.workouts.getActive()).rejects.toThrow(/unreadable/);

    await session.executor.run(`UPDATE active_workout SET phase = 'work', steps_json = '[]'`);
    await expect(session.workouts.getActive()).rejects.toThrow(/unreadable/);
  });

  it('reads integer columns that come back as bigint', async () => {
    const repo = await createWorkoutRepository(bigintWorkout());
    await expect(repo.getActive()).resolves.toMatchObject({
      id: 'workout_1',
      routineId: 'fasted-mobility',
      phase: 'rest',
      stepIndex: 2,
      roundIndex: 0,
      fasted: true,
      startedAt: 1_700_000_000_000,
      pausedMs: 0,
      workSkippedMs: 0,
    });
    await expect(repo.listCompleted()).resolves.toEqual([
      {
        id: 'workout_1',
        routineId: 'fasted-mobility',
        routineName: 'Fasted mobility',
        startedAt: 1_700_000_000_000,
        endedAt: 1_700_000_008_000,
        durationMs: 8_000,
        rounds: 1,
        status: 'finished',
        fasted: true,
      },
    ]);
  });
});

async function tempSession(): Promise<{
  workouts: WorkoutRepository;
  fasts: Awaited<ReturnType<typeof createRepository>>;
  executor: ClosableSqlExecutor;
  reopen: () => Promise<void>;
  close: () => void;
}> {
  const dir = mkdtempSync(join(tmpdir(), 'horae-workout-'));
  const path = join(dir, 'horae.db');
  let executor = openNodeExecutor(path);
  let n = 0;
  const session = {
    executor,
    workouts: await createWorkoutRepository(executor, { createId: () => `workout_${++n}` }),
    fasts: await createRepository(executor, { createId: () => `fast_${n}` }),
    async reopen() {
      executor.close();
      executor = openNodeExecutor(path);
      session.executor = executor;
      session.workouts = await createWorkoutRepository(executor, { createId: () => `workout_${++n}` });
      session.fasts = await createRepository(executor, { createId: () => `fast_${n}` });
    },
    close() {
      executor.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return session;
}

function bigintWorkout(): SqlExecutor {
  const step = {
    exerciseId: 'cat-cow',
    name: 'Cat-cow',
    cue: 'Move with the breath.',
    reps: null,
    workSeconds: 40,
    restSeconds: 15,
  };
  return {
    async exec() {},
    async run() {},
    async get<T>() {
      return {
        id: 'workout_1',
        routine_id: 'fasted-mobility',
        routine_name: 'Fasted mobility',
        rounds: 1n,
        steps_json: JSON.stringify([step, step, step, step]),
        started_at: 1_700_000_000_000n,
        step_index: 2n,
        round_index: 0n,
        phase: 'rest',
        paused_at: null,
        paused_ms: 0n,
        workout_started_at: 1_700_000_000_000n,
        fasted: 1n,
        work_skipped_ms: 0n,
      } as T;
    },
    async all<T>() {
      return [
        {
          id: 'workout_1',
          routine_id: 'fasted-mobility',
          routine_name: 'Fasted mobility',
          started_at: 1_700_000_000_000n,
          ended_at: 1_700_000_008_000n,
          duration_ms: 8_000n,
          rounds: 1n,
          finished: 1n,
          status: 'finished',
          fasted: 1n,
        },
      ] as T[];
    },
  };
}
