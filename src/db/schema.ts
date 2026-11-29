/**
 * Shipped migrations are append-only.
 * user_version 1 shipped in 54453f7. Never edit a migration that has already shipped.
 * Add a new version after the last one for every later change.
 */

/** Shipped as user_version 1. Do not edit this string. */
export const SCHEMA_SQL = `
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

/** user_version 2. Workout tables. Appended after the shipped v1 schema. */
export const WORKOUT_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS active_workout (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL,
  routine_name TEXT NOT NULL,
  rounds INTEGER NOT NULL,
  steps_json TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  step_index INTEGER NOT NULL,
  round_index INTEGER NOT NULL,
  phase TEXT NOT NULL,
  paused_at INTEGER,
  paused_ms INTEGER NOT NULL,
  workout_started_at INTEGER NOT NULL,
  fasted INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS completed_workouts (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL,
  routine_name TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  rounds INTEGER NOT NULL,
  finished INTEGER NOT NULL,
  fasted INTEGER NOT NULL
);
`;

/** user_version 3. Skipped-work time and the end status. */
export const WORKOUT_STATUS_SQL = `
ALTER TABLE active_workout ADD COLUMN work_skipped_ms INTEGER NOT NULL DEFAULT 0;
ALTER TABLE completed_workouts ADD COLUMN status TEXT NOT NULL DEFAULT 'finished';
UPDATE completed_workouts SET status = CASE WHEN finished = 0 THEN 'quit' ELSE 'finished' END;
`;

export const SCHEMA_VERSION = 3;
