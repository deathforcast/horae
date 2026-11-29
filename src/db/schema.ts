/** Current schema. Migrations in the repository apply this as user_version 1. */
export const SCHEMA_VERSION = 1;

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
