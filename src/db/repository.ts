import { assertFastingHours, assertPlan } from '@/src/domain/plans';
import { assertEndTime, assertStartTime } from '@/src/domain/timer';
import { isPlanId, isTimerMode, type ActiveFast, type CompletedFast, type FastingPlan, type TimerMode } from '@/src/domain/types';
import type { SqlExecutor } from '@/src/db/executor';
import {
  ADD_WORK_SKIPPED_MS_SQL,
  ADD_WORKOUT_STATUS_SQL,
  BACKFILL_WORKOUT_STATUS_SQL,
  SCHEMA_SQL,
  SCHEMA_VERSION,
  WORKOUT_TABLES_SQL,
} from '@/src/db/schema';

const TIMER_MODE_KEY = 'timer_mode';

type FastColumns = {
  id: string;
  plan_id: string;
  plan_name: string;
  fasting_hours: number | bigint;
  started_at: number | bigint;
  ended_at?: number | bigint | null;
};

export type FastRepository = {
  getActive(): Promise<ActiveFast | null>;
  start(plan: FastingPlan, startedAt: number, now: number): Promise<ActiveFast>;
  updateStart(startedAt: number, now: number): Promise<ActiveFast>;
  end(endedAt: number): Promise<CompletedFast>;
  listCompleted(): Promise<CompletedFast[]>;
  getMode(): Promise<TimerMode>;
  setMode(mode: TimerMode): Promise<void>;
};

export function createFastId(now = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `fast_${now.toString(36)}_${rand}`;
}

export async function createRepository(
  db: SqlExecutor,
  options?: { createId?: () => string },
): Promise<FastRepository> {
  const createId = options?.createId ?? createFastId;
  await migrateDatabase(db);

  async function getActive(): Promise<ActiveFast | null> {
    const row = await db.get<FastColumns>(
      'SELECT id, plan_id, plan_name, fasting_hours, started_at FROM active_fast LIMIT 1',
    );
    if (!row) return null;
    try {
      return readFast(row);
    } catch (error) {
      logInvalidFast(row, error);
      if (typeof row.id === 'string' && row.id.length > 0) {
        await db.run('DELETE FROM active_fast WHERE id = ?', [row.id]);
      } else {
        await db.run('DELETE FROM active_fast');
      }
      return null;
    }
  }

  async function clampStart(startedAt: number, now: number): Promise<number> {
    const earliest = await previousCompletedEnd(db);
    return Math.min(now, earliest == null ? startedAt : Math.max(startedAt, earliest));
  }

  return {
    getActive,

    async start(plan, startedAt, now) {
      assertPlan(plan);
      assertStartTime(startedAt, now);
      const existing = await getActive();
      if (existing) throw new Error('A fast is already running');
      const clamped = await clampStart(startedAt, now);
      const fast: ActiveFast = {
        id: createId(),
        planId: plan.id,
        planName: plan.name,
        fastingHours: plan.fastingHours,
        startedAt: clamped,
      };
      await db.run(
        `INSERT INTO active_fast (id, plan_id, plan_name, fasting_hours, started_at)
         VALUES (?, ?, ?, ?, ?)`,
        [fast.id, fast.planId, fast.planName, fast.fastingHours, clamped],
      );
      const stored = await getActive();
      if (!stored || stored.id !== fast.id) throw new Error('Could not save the fast');
      return stored;
    },

    async updateStart(startedAt, now) {
      assertStartTime(startedAt, now);
      const active = await getActive();
      if (!active) throw new Error('No fast is running');
      const clamped = await clampStart(startedAt, now);
      await db.run('UPDATE active_fast SET started_at = ? WHERE id = ?', [clamped, active.id]);
      const stored = await getActive();
      if (!stored || stored.startedAt !== clamped) throw new Error('Could not update the start time');
      return stored;
    },

    async end(endedAt) {
      const active = await getActive();
      if (!active) throw new Error('No fast is running');
      assertEndTime(active.startedAt, endedAt);
      await transaction(db, async () => {
        await db.run(
          `INSERT INTO completed_fasts (id, plan_id, plan_name, fasting_hours, started_at, ended_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [active.id, active.planId, active.planName, active.fastingHours, active.startedAt, endedAt],
        );
        await db.run('DELETE FROM active_fast WHERE id = ?', [active.id]);
      });
      return { ...active, endedAt };
    },

    async listCompleted() {
      const rows = await db.all<FastColumns>(
        `SELECT id, plan_id, plan_name, fasting_hours, started_at, ended_at
         FROM completed_fasts
         ORDER BY ended_at DESC, started_at DESC`,
      );
      const fasts: CompletedFast[] = [];
      for (const row of rows) {
        try {
          fasts.push(readCompleted(row));
        } catch (error) {
          logInvalidFast(row, error);
        }
      }
      return fasts;
    },

    async getMode() {
      const row = await db.get<{ value: string }>('SELECT value FROM preferences WHERE key = ?', [TIMER_MODE_KEY]);
      if (row && isTimerMode(row.value)) return row.value;
      return 'elapsed';
    },

    async setMode(mode) {
      if (!isTimerMode(mode)) throw new Error('Unknown timer mode');
      await db.run(
        `INSERT INTO preferences (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [TIMER_MODE_KEY, mode],
      );
    },
  };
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

function readFast(row: FastColumns): ActiveFast {
  if (typeof row.id !== 'string' || typeof row.plan_name !== 'string' || typeof row.plan_id !== 'string') {
    throw new Error('Stored fast is unreadable');
  }
  if (!isPlanId(row.plan_id)) throw new Error(`Stored fast has an unknown plan: ${row.plan_id}`);
  const fastingHours = asFiniteNumber(row.fasting_hours, 'Fasting hours');
  assertFastingHours(fastingHours);
  return {
    id: row.id,
    planId: row.plan_id,
    planName: row.plan_name,
    fastingHours,
    startedAt: asFiniteNumber(row.started_at, 'Start time'),
  };
}

function readCompleted(row: FastColumns): CompletedFast {
  if (row.ended_at == null) throw new Error('Stored fast is missing an end time');
  const endedAt = asFiniteNumber(row.ended_at, 'End time');
  const fast = readFast(row);
  if (endedAt < fast.startedAt) throw new Error('Stored fast ends before it starts');
  return { ...fast, endedAt };
}

type Migration = {
  version: number;
  run: (db: SqlExecutor) => Promise<void>;
};

const MIGRATIONS: readonly Migration[] = [
  { version: 1, run: (db) => db.exec(SCHEMA_SQL) },
  { version: 2, run: (db) => db.exec(WORKOUT_TABLES_SQL) },
  { version: 3, run: applyWorkoutStatus },
];

export async function migrateDatabase(db: SqlExecutor): Promise<void> {
  const latest = MIGRATIONS.at(-1);
  if (!latest || latest.version !== SCHEMA_VERSION) {
    throw new Error(`Migrations must reach schema version ${SCHEMA_VERSION}`);
  }
  const current = await readUserVersion(db);
  const pending = MIGRATIONS.filter((migration) => migration.version > current);
  if (pending.length === 0) return;
  await transaction(db, async () => {
    for (const migration of pending) {
      await migration.run(db);
      await db.exec(`PRAGMA user_version = ${migration.version}`);
    }
  });
}

async function applyWorkoutStatus(db: SqlExecutor): Promise<void> {
  if (!(await hasColumn(db, 'active_workout', 'work_skipped_ms'))) {
    await db.exec(ADD_WORK_SKIPPED_MS_SQL);
  }
  if (!(await hasColumn(db, 'completed_workouts', 'status'))) {
    await db.exec(ADD_WORKOUT_STATUS_SQL);
    await db.exec(BACKFILL_WORKOUT_STATUS_SQL);
  }
}

async function hasColumn(db: SqlExecutor, table: string, column: string): Promise<boolean> {
  const rows = await db.all<{ name: string }>(`PRAGMA table_info(${table})`);
  return rows.some((row) => row.name === column);
}

async function readUserVersion(db: SqlExecutor): Promise<number> {
  const row = await db.get<{ user_version?: number | bigint | null }>('PRAGMA user_version');
  const value = row?.user_version;
  if (value == null) return 0;
  const version = typeof value === 'bigint' ? Number(value) : value;
  if (!Number.isInteger(version) || version < 0) throw new Error('Database version is unreadable');
  return version;
}

async function previousCompletedEnd(db: SqlExecutor): Promise<number | null> {
  const row = await db.get<{ ended_at: number | bigint }>(
    `SELECT ended_at FROM completed_fasts
     WHERE ended_at >= started_at
     ORDER BY ended_at DESC
     LIMIT 1`,
  );
  if (!row) return null;
  return asFiniteNumber(row.ended_at, 'End time');
}

function logInvalidFast(row: FastColumns, error: unknown): void {
  const id = typeof row.id === 'string' && row.id.length > 0 ? row.id : 'unknown';
  const message = error instanceof Error ? error.message : 'Unreadable fast';
  console.warn(`Skipping invalid fast ${id}: ${message}`);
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
