import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { PLAN_PRESETS, createCustomPlan } from '@/src/domain/plans';
import { HOUR_MS, MAX_LOOKBACK_MS, computeTimer } from '@/src/domain/timer';
import type { SqlExecutor } from '@/src/db/executor';
import { openNodeExecutor, type ClosableSqlExecutor } from '@/src/db/nodeExecutor';
import { createRepository, type FastRepository } from '@/src/db/repository';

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
    const edited = await session.repo.updateStart(NOW - 20 * HOUR_MS, NOW);
    expect(edited.startedAt).toBe(NOW - 20 * HOUR_MS);
    await session.repo.end(NOW);

    await session.repo.start(createCustomPlan(14), NOW - 3 * HOUR_MS, NOW);
    await session.repo.end(NOW - HOUR_MS);

    const history = await session.repo.listCompleted();
    expect(history.map((fast) => [fast.planName, fast.endedAt - fast.startedAt])).toEqual([
      ['16:8', 20 * HOUR_MS],
      ['14h custom', 2 * HOUR_MS],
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
  const dir = mkdtempSync(join(tmpdir(), 'fastfit-'));
  const path = join(dir, 'fastfit.db');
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

function bigintActiveFast(): SqlExecutor {
  return {
    async exec() {},
    async run() {},
    async get<T>() {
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
