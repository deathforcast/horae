import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { PLAN_PRESETS, createCustomPlan } from '@/src/domain/plans';
import { HOUR_MS, MAX_LOOKBACK_MS, computeTimer } from '@/src/domain/timer';
import type { SqlExecutor } from '@/src/db/executor';
import { openNodeExecutor, type ClosableSqlExecutor } from '@/src/db/nodeExecutor';
import { createRepository, type FastRepository } from '@/src/db/repository';
import { SCHEMA_SQL, SCHEMA_VERSION, WORKOUT_TABLES_SQL } from '@/src/db/schema';
import { createWorkoutRepository } from '@/src/db/workoutRepository';
import { ROUTINES } from '@/src/workouts/routines';

const NOW = Date.UTC(2026, 10, 29, 12, 0, 0);
const daily = PLAN_PRESETS[0]!;
const omad = PLAN_PRESETS[3]!;

describe('fast repository', () => {
  const cleanups: (() => void)[] = [];

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.();
  });

  it('saves an active fast and reads the same timestamps after the database is reopened', async () => {
    const session = await tempSession();
    cleanups.push(session.close);
    const startedAt = NOW - 2 * HOUR_MS;

    const started = await session.repo.start(daily, startedAt, NOW);
    expect(started).toMatchObject({
      planId: '16-8',
      planName: '16:8',
      fastingHours: 16,
      startedAt,
    });

    await session.reopen();
    const active = await session.repo.getActive();
    expect(active).toEqual(started);
    expect(computeTimer(active!.startedAt, active!.fastingHours, NOW)).toMatchObject({
      elapsedMs: 2 * HOUR_MS,
      remainingMs: 14 * HOUR_MS,
      overtimeMs: 0,
      isOvertime: false,
    });
  });

  it('edits the start, then keeps an early fast and an overtime fast in history', async () => {
    const session = await tempSession();
    cleanups.push(session.close);

    await session.repo.start(daily, NOW - HOUR_MS, NOW);
    const edited = await session.repo.updateStart(NOW - 22 * HOUR_MS, NOW);
    expect(edited.startedAt).toBe(NOW - 22 * HOUR_MS);
    await session.repo.end(NOW - 2 * HOUR_MS);

    await session.repo.start(createCustomPlan(14), NOW - 2 * HOUR_MS, NOW);
    await session.repo.end(NOW);

    const history = await session.repo.listCompleted();
    expect(history.map((fast) => [fast.planName, fast.endedAt - fast.startedAt])).toEqual([
      ['14h custom', 2 * HOUR_MS],
      ['16:8', 20 * HOUR_MS],
    ]);

    await session.reopen();
    expect(await session.repo.getActive()).toBeNull();
    expect(await session.repo.listCompleted()).toEqual(history);

    const longFast = history.find((fast) => fast.planName === '16:8');
    const overtime = computeTimer(longFast!.startedAt, longFast!.fastingHours, longFast!.endedAt);
    expect(overtime.overtimeMs).toBe(4 * HOUR_MS);
    expect(overtime.isOvertime).toBe(true);
  });

  it('refuses a second fast, a future start, a start past the lookback, and an end with nothing running', async () => {
    const session = await tempSession();
    cleanups.push(session.close);

    await expect(session.repo.start(daily, NOW + 1, NOW)).rejects.toThrow(/future/);
    await expect(session.repo.start(daily, NOW - MAX_LOOKBACK_MS - 1, NOW)).rejects.toThrow(/past/);
    await expect(session.repo.end(NOW)).rejects.toThrow(/No fast is running/);
    await expect(session.repo.updateStart(NOW, NOW)).rejects.toThrow(/No fast is running/);

    await session.repo.start(omad, NOW - MAX_LOOKBACK_MS, NOW);
    await expect(session.repo.start(daily, NOW, NOW)).rejects.toThrow(/already running/);
    expect((await session.repo.getActive())?.planId).toBe('omad');
  });

  it('round-trips the count-up / count-down preference and ignores an unknown value', async () => {
    const session = await tempSession();
    cleanups.push(session.close);

    expect(await session.repo.getMode()).toBe('elapsed');
    await session.repo.setMode('remaining');
    await session.reopen();
    expect(await session.repo.getMode()).toBe('remaining');

    await session.executor.run(
      `INSERT INTO preferences (key, value) VALUES ('timer_mode', 'sideways')
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    );
    expect(await session.repo.getMode()).toBe('elapsed');
  });

  it('clamps a new fast to the previous fast and never later than now', async () => {
    const session = await tempSession();
    cleanups.push(session.close);

    await session.repo.start(daily, NOW - 10 * HOUR_MS, NOW);
    await session.repo.end(NOW - 4 * HOUR_MS);

    const overlapped = await session.repo.start(omad, NOW - 8 * HOUR_MS, NOW);
    expect(overlapped.startedAt).toBe(NOW - 4 * HOUR_MS);
    await session.repo.end(NOW - HOUR_MS);

    const clearOfThePreviousFast = await session.repo.start(daily, NOW - 30 * 60 * 1000, NOW);
    expect(clearOfThePreviousFast.startedAt).toBe(NOW - 30 * 60 * 1000);
  });

  it('discards an unreadable active fast and still lists history', async () => {
    const session = await tempSession();
    cleanups.push(session.close);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await session.repo.start(daily, NOW - HOUR_MS, NOW);
      await session.repo.end(NOW);
      await session.executor.run(
        `INSERT INTO active_fast (id, plan_id, plan_name, fasting_hours, started_at)
         VALUES ('bad', 'nope', 'Nope', 16, ?)`,
        [NOW],
      );

      expect(await session.repo.getActive()).toBeNull();
      expect((await session.repo.listCompleted()).map((fast) => fast.id)).toEqual(['fast_1']);
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/bad/));
      expect(await session.executor.get('SELECT id FROM active_fast')).toBeNull();

      const started = await session.repo.start(daily, NOW, NOW);
      expect(started.planId).toBe('16-8');
    } finally {
      warn.mockRestore();
    }
  });

  it('clamps a start edit to the previous fast and never later than now', async () => {
    const session = await tempSession();
    cleanups.push(session.close);

    await session.repo.start(daily, NOW - 20 * HOUR_MS, NOW - 8 * HOUR_MS);
    await session.repo.end(NOW - 8 * HOUR_MS);
    await session.repo.start(daily, NOW - HOUR_MS, NOW);

    const overlapped = await session.repo.updateStart(NOW - 12 * HOUR_MS, NOW);
    expect(overlapped.startedAt).toBe(NOW - 8 * HOUR_MS);

    const clearOfThePreviousFast = await session.repo.updateStart(NOW - 2 * HOUR_MS, NOW);
    expect(clearOfThePreviousFast.startedAt).toBe(NOW - 2 * HOUR_MS);

    await session.executor.run('UPDATE completed_fasts SET ended_at = ? WHERE id = ?', [NOW + 5 * HOUR_MS, 'fast_1']);
    const notFuture = await session.repo.updateStart(NOW - 3 * HOUR_MS, NOW);
    expect(notFuture.startedAt).toBe(NOW);
  });

  it('skips invalid history rows and still returns the rest', async () => {
    const session = await tempSession();
    cleanups.push(session.close);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await session.executor.run(
        `INSERT INTO completed_fasts (id, plan_id, plan_name, fasting_hours, started_at, ended_at)
         VALUES ('bad-plan', 'nope', 'Nope', 16, ?, ?)`,
        [NOW - 5 * HOUR_MS, NOW - 4 * HOUR_MS],
      );
      await session.executor.run(
        `INSERT INTO completed_fasts (id, plan_id, plan_name, fasting_hours, started_at, ended_at)
         VALUES ('bad-order', '16-8', '16:8', 16, ?, ?)`,
        [NOW - HOUR_MS, NOW - 3 * HOUR_MS],
      );
      await session.repo.start(daily, NOW - 30 * 60 * 1000, NOW);
      await session.repo.end(NOW);

      const history = await session.repo.listCompleted();
      expect(history.map((fast) => fast.id)).toEqual(['fast_1']);
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/bad-plan/));
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/bad-order/));
    } finally {
      warn.mockRestore();
    }
  });

  it('migrates a fresh version 0 database to the current version and does not run migrations again', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'horae-'));
    const path = join(dir, 'horae.db');
    const execs: string[] = [];
    const open = () => {
      const executor = openNodeExecutor(path);
      const watching: ClosableSqlExecutor = {
        exec: async (sql) => {
          execs.push(sql);
          await executor.exec(sql);
        },
        run: (sql, params) => executor.run(sql, params),
        get: (sql, params) => executor.get(sql, params),
        all: (sql, params) => executor.all(sql, params),
        close: () => executor.close(),
      };
      return watching;
    };

    const first = open();
    try {
      await createRepository(first, { createId: () => 'fast_1' });
      expect(await first.get<{ user_version: number }>('PRAGMA user_version')).toEqual({ user_version: SCHEMA_VERSION });
      expect(execs.some((sql) => sql.includes('CREATE TABLE'))).toBe(true);
      first.close();

      execs.length = 0;
      const second = open();
      await createRepository(second, { createId: () => 'fast_2' });
      expect(await second.get<{ user_version: number }>('PRAGMA user_version')).toEqual({ user_version: SCHEMA_VERSION });
      expect(execs).toEqual([]);
      second.close();
    } finally {
      try {
        first.close();
      } catch {
        // Already closed after a successful first open.
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps the shipped v1 migration byte for byte', () => {
    expect(SCHEMA_SQL).toBe(SHIPPED_V1_SQL);
  });

  it('upgrades a shipped v1 database without dropping its fasts', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'horae-v1-'));
    const path = join(dir, 'horae.db');
    const setup = openNodeExecutor(path);
    await setup.exec(SCHEMA_SQL);
    await setup.exec('PRAGMA user_version = 1');
    await setup.run(
      `INSERT INTO active_fast (id, plan_id, plan_name, fasting_hours, started_at)
       VALUES ('active-16', '16-8', '16:8', 16, ?)`,
      [NOW - 2 * HOUR_MS],
    );
    await setup.run(
      `INSERT INTO completed_fasts (id, plan_id, plan_name, fasting_hours, started_at, ended_at)
       VALUES ('done-18', '18-6', '18:6', 18, ?, ?)`,
      [NOW - 20 * HOUR_MS, NOW - 2 * HOUR_MS],
    );
    setup.close();

    const db = openNodeExecutor(path);
    try {
      expect(SCHEMA_SQL).not.toContain('active_workout');
      const repo = await createRepository(db, { createId: () => 'fast_next' });
      expect(await db.get('PRAGMA user_version')).toEqual({ user_version: SCHEMA_VERSION });
      expect(SCHEMA_VERSION).toBeGreaterThan(1);

      await expect(repo.getActive()).resolves.toMatchObject({
        id: 'active-16',
        planId: '16-8',
        planName: '16:8',
        fastingHours: 16,
        startedAt: NOW - 2 * HOUR_MS,
      });
      await expect(repo.listCompleted()).resolves.toMatchObject([
        {
          id: 'done-18',
          planId: '18-6',
          planName: '18:6',
          fastingHours: 18,
          startedAt: NOW - 20 * HOUR_MS,
          endedAt: NOW - 2 * HOUR_MS,
        },
      ]);

      const workouts = await createWorkoutRepository(db, { createId: () => 'workout_1' });
      const started = await workouts.start(ROUTINES[3]!, NOW, true);
      expect(started.routineId).toBe('core-finisher');
      expect(started.fasted).toBe(true);
      const saved = await workouts.complete(NOW + 1_000, 'quit');
      expect(saved.status).toBe('quit');
      expect(await workouts.listCompleted()).toEqual([saved]);
      expect((await repo.getActive())?.id).toBe('active-16');
      expect((await repo.listCompleted())[0]?.id).toBe('done-18');
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('upgrades a 690f937 database that already has the status columns', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'horae-v2-'));
    const path = join(dir, 'horae.db');
    const setup = openNodeExecutor(path);
    await setup.exec(SCHEMA_SQL);
    await setup.exec(WORKOUT_TABLES_SQL);
    await setup.exec('ALTER TABLE active_workout ADD COLUMN work_skipped_ms INTEGER NOT NULL DEFAULT 0');
    await setup.exec(`ALTER TABLE completed_workouts ADD COLUMN status TEXT NOT NULL DEFAULT 'finished'`);
    await setup.exec('PRAGMA user_version = 2');
    await setup.run(
      `INSERT INTO active_fast (id, plan_id, plan_name, fasting_hours, started_at)
       VALUES ('active-16', '16-8', '16:8', 16, ?)`,
      [NOW - HOUR_MS],
    );
    setup.close();

    const db = openNodeExecutor(path);
    try {
      const repo = await createRepository(db, { createId: () => 'fast_next' });
      expect(await db.get('PRAGMA user_version')).toEqual({ user_version: SCHEMA_VERSION });
      await expect(repo.getActive()).resolves.toMatchObject({
        id: 'active-16',
        planId: '16-8',
        planName: '16:8',
        fastingHours: 16,
        startedAt: NOW - HOUR_MS,
      });
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('reads integer columns that come back as bigint', async () => {
    const repo = await createRepository(bigintActiveFast());
    await expect(repo.getActive()).resolves.toMatchObject({
      id: 'fast_1',
      planId: '16-8',
      planName: '16:8',
      fastingHours: 16,
      startedAt: 1_700_000_000_000,
    });
  });
});

async function tempSession(): Promise<{
  repo: FastRepository;
  executor: ClosableSqlExecutor;
  reopen: () => Promise<void>;
  close: () => void;
}> {
  const dir = mkdtempSync(join(tmpdir(), 'horae-'));
  const path = join(dir, 'horae.db');
  let executor = openNodeExecutor(path);
  let n = 0;
  const session = {
    executor,
    repo: await createRepository(executor, { createId: () => `fast_${++n}` }),
    async reopen() {
      executor.close();
      executor = openNodeExecutor(path);
      session.executor = executor;
      session.repo = await createRepository(executor, { createId: () => `fast_${++n}` });
    },
    close() {
      executor.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return session;
}

/** user_version 1 as shipped in 54453f7. */
const SHIPPED_V1_SQL = `
CREATE TABLE IF NOT EXISTS active_fast (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  fasting_hours REAL NOT NULL,
  started_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS completed_fasts (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  fasting_hours REAL NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS preferences (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

function bigintActiveFast(): SqlExecutor {
  return {
    async exec() {},
    async run() {},
    async get<T>(sql: string) {
      if (sql.includes('user_version')) return { user_version: 1 } as T;
      return {
        id: 'fast_1',
        plan_id: '16-8',
        plan_name: '16:8',
        fasting_hours: 16n,
        started_at: 1_700_000_000_000n,
      } as T;
    },
    async all() {
      return [];
    },
  };
}
