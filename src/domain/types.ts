/**
 * Slice 1 domain.
 *
 * FastingPlan    the window you pick. A preset or a custom hour count.
 * ActiveFast     the one running fast. Progress is computed from startedAt,
 *                never from an in-memory tick count.
 * CompletedFast  the same record plus the time it ended.
 *
 * Layout, so later slices can land beside this without a rewrite:
 *   src/config.ts            product name
 *   src/domain               plans, timer math, display formatting
 *   src/db                   sqlite schema, repository, device adapter
 *   src/fasting              screen state and the display clock
 *   src/components           plan picker, timer, history
 *   app/                     Expo Router screens
 *
 * Workouts, water, the week timeline, charts, and backup are later slices.
 * They should be new domain modules, tables, and routes, not flags on a fast.
 */

export type PlanId = '16-8' | '18-6' | '20-4' | 'omad' | 'custom';

export type FastingPlan = {
  id: PlanId;
  name: string;
  fastingHours: number;
  /** Eating window when the plan fits in a day. Null when the fast is longer than 24h. */
  eatingHours: number | null;
};

/** Fields shared by the running fast and a saved one. The plan is copied onto the fast. */
export type FastRecord = {
  id: string;
  planId: PlanId;
  planName: string;
  fastingHours: number;
  /** Unix epoch milliseconds. */
  startedAt: number;
};

export type ActiveFast = FastRecord;

export type CompletedFast = FastRecord & {
  /** Unix epoch milliseconds. */
  endedAt: number;
};

/** Count up shows elapsed. Count down shows what is left, then overtime. */
export type TimerMode = 'elapsed' | 'remaining';

export type TimerSnapshot = {
  elapsedMs: number;
  goalMs: number;
  remainingMs: number;
  overtimeMs: number;
  /** 0 to 1. Stays at 1 once the goal is met so the ring can read as full. */
  progress: number;
  isOvertime: boolean;
};

export type FastResult = {
  durationMs: number;
  overtimeMs: number;
  endedEarly: boolean;
};

const PLAN_IDS: readonly PlanId[] = ['16-8', '18-6', '20-4', 'omad', 'custom'];

export function isPlanId(value: string): value is PlanId {
  return (PLAN_IDS as readonly string[]).includes(value);
}

export function isTimerMode(value: string): value is TimerMode {
  return value === 'elapsed' || value === 'remaining';
}
