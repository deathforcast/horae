import { assertFastingHours, assertPlan } from '@/src/domain/plans';
import { assertEndTime, assertStartTime } from '@/src/domain/timer';
import { isPlanId, isTimerMode, type ActiveFast, type CompletedFast, type FastingPlan, type TimerMode } from '@/src/domain/types';
import type { SqlExecutor } from '@/src/db/executor';
import { SCHEMA_SQL } from '@/src/db/schema';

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
  await db.exec(SCHEMA_SQL);

  async function getActive(): Promise<ActiveFast | null> {
    const row = await db.get<FastColumns>(
      'SELECT id, plan_id, plan_name, fasting_hours, started_at FROM active_fast LIMIT 1',
    );
    return row ? readFast(row) : null;
  }

  return {
    getActive,

    async start(plan, startedAt, now) {
      assertPlan(plan);
      assertStartTime(startedAt, now);
      const existing = await getActive();
      if (existing) throw new Error('A fast is already running');
      const fast: ActiveFast = {
        id: createId(),
        planId: plan.id,
        planName: plan.name,
        fastingHours: plan.fastingHours,
        startedAt,
      };
      await db.run(
        `INSERT INTO active_fast (id, plan_id, plan_name, fasting_hours, started_at)
         VALUES (?, ?, ?, ?, ?)`,
        [fast.id, fast.planId, fast.planName, fast.fastingHours, fast.startedAt],
      );
      const stored = await getActive();
      if (!stored || stored.id !== fast.id) throw new Error('Could not save the fast');
      return stored;
    },

    async updateStart(startedAt, now) {
      assertStartTime(startedAt, now);
      const active = await getActive();
      if (!active) throw new Error('No fast is running');
      await db.run('UPDATE active_fast SET started_at = ? WHERE id = ?', [startedAt, active.id]);
      const stored = await getActive();
      if (!stored || stored.startedAt !== startedAt) throw new Error('Could not update the start time');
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
      return rows.map(readCompleted);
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
  return { ...readFast(row), endedAt: asFiniteNumber(row.ended_at, 'End time') };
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
