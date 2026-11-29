import { describe, expect, it } from 'vitest';

import { EXERCISES } from '@/src/workouts/exercises';
import { formatCountdown, routineMeta } from '@/src/workouts/format';
import { ROUTINES } from '@/src/workouts/routines';
import {
  GET_READY_MS,
  buildSession,
  elapsedActiveMs,
  pauseSession,
  projectSession,
  resumeSession,
  routineDurationMs,
  routineWorkMs,
  skipSession,
  workoutStatus,
} from '@/src/workouts/timer';
import type { Routine, WorkoutSession } from '@/src/workouts/types';

const START = Date.UTC(2026, 10, 29, 8, 0, 0);

const fixture: Routine = {
  id: 'fixture',
  name: 'Fixture',
  blurb: 'Two moves, two rounds.',
  rounds: 2,
  steps: [
    { exerciseId: 'squat', workSeconds: 30, restSeconds: 10 },
    { exerciseId: 'plank', workSeconds: 20, restSeconds: 10 },
  ],
};

describe('projectSession', () => {
  const session = buildSession(fixture, START, false, 'workout_1');

  it('starts in get-ready and names the first exercise', () => {
    const projected = projectSession(session, START);
    expect(projected.phase).toMatchObject({
      kind: 'get-ready',
      remainingMs: GET_READY_MS,
      elapsedMs: 0,
      upcoming: { name: 'Squat' },
    });
    expect(projected.session).toBe(session);
  });

  it('lands mid-rest from the start timestamp alone, with no ticks in between', () => {
    const intoRest = 4_000;
    const at = START + GET_READY_MS + 30_000 + intoRest;
    const projected = projectSession(session, at);

    expect(projected.phase).toMatchObject({
      kind: 'rest',
      remainingMs: 10_000 - intoRest,
      elapsedMs: intoRest,
      roundIndex: 0,
      stepIndex: 0,
      upcoming: { name: 'Plank' },
    });
    expect(projected.session).toMatchObject({
      phase: 'rest',
      stepIndex: 0,
      roundIndex: 0,
      startedAt: at - intoRest,
    });
  });

  it('reads the same rest after a reload of the stored session', () => {
    const at = START + GET_READY_MS + 30_000 + 4_000;
    const first = projectSession(session, at);
    const stored = JSON.parse(JSON.stringify(first.session)) as WorkoutSession;
    const reloaded = projectSession(stored, at);

    expect(reloaded.phase).toEqual(first.phase);
    expect(reloaded.session.phase).toBe('rest');
    expect(reloaded.session.stepIndex).toBe(0);
    expect(reloaded.phase.kind === 'rest' && reloaded.phase.remainingMs).toBe(6_000);
  });

  it('crosses into the next round from a single timestamp', () => {
    const roundTwo = START + GET_READY_MS + 30_000 + 10_000 + 20_000 + 10_000;
    const projected = projectSession(session, roundTwo + 3_000);
    expect(projected.phase).toMatchObject({
      kind: 'work',
      roundIndex: 1,
      stepIndex: 0,
      elapsedMs: 3_000,
      step: { name: 'Squat' },
    });
  });

  it('is done at the end of the last work, with no trailing rest', () => {
    const duration = routineDurationMs(fixture.steps, fixture.rounds);
    expect(projectSession(session, START + GET_READY_MS + duration - 1).phase.kind).not.toBe('done');
    expect(projectSession(session, START + GET_READY_MS + duration).phase.kind).toBe('done');
    expect(duration).toBe((30 + 10 + 20 + 10 + 30 + 10 + 20) * 1000);
  });

  it('does not move while paused, then continues from the same point', () => {
    const at = START + GET_READY_MS + 5_000;
    const paused = pauseSession(session, at);
    const held = projectSession(paused, at + 60_000);
    expect(held.phase).toMatchObject({ kind: 'work', remainingMs: 25_000, step: { name: 'Squat' } });

    const resumed = resumeSession(held.session, at + 60_000);
    expect(resumed).not.toBe('done');
    if (resumed === 'done') return;
    const later = projectSession(resumed, at + 62_000);
    expect(later.phase).toMatchObject({ kind: 'work', remainingMs: 23_000 });
  });

  it('skips to the next phase, and skipping the last work finishes', () => {
    const at = START + GET_READY_MS + 5_000;
    const skipped = skipSession(session, at);
    expect(skipped.done).toBe(false);
    expect(projectSession(skipped.session, at).phase).toMatchObject({
      kind: 'rest',
      elapsedMs: 0,
      totalMs: 10_000,
      upcoming: { name: 'Plank' },
    });
    expect(skipped.session.workSkippedMs).toBe(25_000);

    const duration = routineDurationMs(fixture.steps, fixture.rounds);
    const lastWork = START + GET_READY_MS + duration - 20_000 + 1_000;
    expect(skipSession(session, lastWork).done).toBe(true);
  });

  it('stays in get-ready when a backward clock jump is restored', () => {
    const running = projectSession(session, START + 2_000);
    expect(running.phase).toMatchObject({ kind: 'get-ready', remainingMs: GET_READY_MS - 2_000 });

    const rewound = projectSession(running.session, START + 2_000 - 60_000);
    expect(rewound.session).toBe(running.session);
    expect(rewound.session.startedAt).toBe(START);
    expect(rewound.phase).toMatchObject({ kind: 'get-ready' });

    const restored = projectSession(rewound.session, START + 2_000);
    expect(restored.phase).toMatchObject({ kind: 'get-ready', remainingMs: 3_000 });
    expect(restored.session.startedAt).toBe(START);
  });

  it('records a fully skipped routine as skipped, not finished', () => {
    let cursor = session;
    let now = START;
    for (let i = 0; i < 40; i++) {
      const outcome = skipSession(cursor, now);
      cursor = outcome.session;
      if (outcome.done) break;
      now += 20;
    }
    expect(workoutStatus(cursor)).toBe('skipped');
    expect(cursor.workSkippedMs * 2).toBeGreaterThan(routineWorkMs(cursor.steps, cursor.rounds));
  });

  it('drops paused time out of the logged length', () => {
    const paused = pauseSession(session, START + 10_000);
    const resumed = resumeSession(paused, START + 25_000);
    expect(resumed).not.toBe('done');
    if (resumed === 'done') return;
    expect(elapsedActiveMs(resumed, START + 40_000)).toBe(25_000);
  });
});

describe('built-in routines', () => {
  it('offers four bodyweight routines, mixing timed holds and rep targets', () => {
    expect(ROUTINES.map((routine) => routine.name)).toEqual([
      '7-minute full body',
      'Beginner 10',
      'Fasted mobility',
      'Core finisher',
    ]);
    expect(EXERCISES.some((exercise) => exercise.defaultSecs != null && exercise.defaultReps == null)).toBe(true);
    expect(EXERCISES.some((exercise) => exercise.defaultReps != null && exercise.defaultSecs == null)).toBe(true);

    const fullBody = ROUTINES[0]!;
    const beginner = ROUTINES[1]!;
    const mobility = ROUTINES[2]!;
    const core = ROUTINES[3]!;
    expect(routineDurationMs(fullBody.steps, fullBody.rounds)).toBe(420_000);
    expect(routineDurationMs(beginner.steps, beginner.rounds)).toBe(600_000);
    expect(routineDurationMs(mobility.steps, mobility.rounds)).toBe(480_000);
    expect(routineDurationMs(core.steps, core.rounds)).toBe(310_000);
    expect(core.rounds).toBe(2);
    expect(mobility.blurb.toLowerCase()).toContain('fast');
    expect(routineMeta(fullBody)).toBe('7m · 1 round · 7 moves');
    expect(routineMeta(beginner)).toBe('10m · 1 round · 8 moves');

    for (const routine of ROUTINES) {
      const started = buildSession(routine, START, true, `workout_${routine.id}`);
      expect(started.fasted).toBe(true);
      const finished = projectSession(started, START + GET_READY_MS + routineDurationMs(routine.steps, routine.rounds));
      expect(finished.phase.kind).toBe('done');
    }
  });
});

describe('formatCountdown', () => {
  it('counts whole seconds down, then minutes', () => {
    expect(formatCountdown(30_000)).toEqual({ text: '30', unit: 'seconds' });
    expect(formatCountdown(1_001)).toEqual({ text: '2', unit: 'seconds' });
    expect(formatCountdown(1_000)).toEqual({ text: '1', unit: 'second' });
    expect(formatCountdown(0)).toEqual({ text: '0', unit: 'seconds' });
    expect(formatCountdown(65_000)).toEqual({ text: '1:05', unit: 'remaining' });
  });
});
