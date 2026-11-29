import { DatabaseSync } from 'node:sqlite';

import type { SqlExecutor, SqlValue } from '@/src/db/executor';

export type ClosableSqlExecutor = SqlExecutor & { close(): void };

/** Test adapter. The app uses expo-sqlite through deviceRepository instead. */
export function openNodeExecutor(filename: string): ClosableSqlExecutor {
  const db = new DatabaseSync(filename);
  return {
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params: SqlValue[] = []) {
      db.prepare(sql).run(...params);
    },
    async get<T>(sql: string, params: SqlValue[] = []) {
      const row = db.prepare(sql).get(...params);
      return (row as T | undefined) ?? null;
    },
    async all<T>(sql: string, params: SqlValue[] = []) {
      return db.prepare(sql).all(...params) as T[];
    },
    close() {
      db.close();
    },
  };
}
