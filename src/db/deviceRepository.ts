import * as SQLite from 'expo-sqlite';

import { DB_FILE_NAME } from '@/src/config';
import type { SqlExecutor, SqlValue } from '@/src/db/executor';
import { createRepository, type FastRepository } from '@/src/db/repository';

export async function openDeviceRepository(): Promise<FastRepository> {
  const db = await SQLite.openDatabaseAsync(DB_FILE_NAME);
  const executor: SqlExecutor = {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlValue[] = []) => {
      await db.runAsync(sql, params);
    },
    get: async <T>(sql: string, params: SqlValue[] = []) => (await db.getFirstAsync<T>(sql, params)) ?? null,
    all: <T>(sql: string, params: SqlValue[] = []) => db.getAllAsync<T>(sql, params),
  };
  return createRepository(executor);
}
