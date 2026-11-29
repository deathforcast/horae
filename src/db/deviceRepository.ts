import * as SQLite from 'expo-sqlite';

import { DB_FILE_NAME } from '@/src/config';
import type { SqlExecutor, SqlValue } from '@/src/db/executor';
import { createRepository, type FastRepository } from '@/src/db/repository';
import { createWorkoutRepository, type WorkoutRepository } from '@/src/db/workoutRepository';

type DeviceDatabase = {
  fasts: FastRepository;
  workouts: WorkoutRepository;
};

let opening: Promise<DeviceDatabase> | null = null;

function openDeviceDatabase(): Promise<DeviceDatabase> {
  if (!opening) {
    opening = open().catch((error: unknown) => {
      opening = null;
      throw error;
    });
  }
  return opening;
}

async function open(): Promise<DeviceDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_FILE_NAME);
  const executor: SqlExecutor = {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlValue[] = []) => {
      await db.runAsync(sql, params);
    },
    get: async <T>(sql: string, params: SqlValue[] = []) => (await db.getFirstAsync<T>(sql, params)) ?? null,
    all: <T>(sql: string, params: SqlValue[] = []) => db.getAllAsync<T>(sql, params),
  };
  const fasts = await createRepository(executor);
  const workouts = await createWorkoutRepository(executor);
  return { fasts, workouts };
}

export function openDeviceRepository(): Promise<FastRepository> {
  return openDeviceDatabase().then((database) => database.fasts);
}

export function openDeviceWorkoutRepository(): Promise<WorkoutRepository> {
  return openDeviceDatabase().then((database) => database.workouts);
}
