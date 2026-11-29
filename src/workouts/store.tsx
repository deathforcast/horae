import { useCallback, useContext, useEffect, useMemo, useRef, useState, createContext, type ReactNode } from 'react';

import type { WorkoutRepository } from '@/src/db/workoutRepository';
import { createAdvanceGuard } from '@/src/workouts/advanceGuard';
import { routineById } from '@/src/workouts/routines';
import { pauseSession, projectSession, resumeSession, skipSession } from '@/src/workouts/timer';
import type { CompletedWorkout, WorkoutSession } from '@/src/workouts/types';

type Snapshot = {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  active: WorkoutSession | null;
  history: CompletedWorkout[];
};

export type WorkoutStore = Snapshot & {
  busy: boolean;
  actionError: string | null;
  /** Set when a routine reaches the end in this visit. Quit does not set it. */
  lastCompleted: CompletedWorkout | null;
  reload: () => Promise<void>;
  start: (routineId: string, fasted: boolean) => Promise<boolean>;
  pause: () => Promise<boolean>;
  resume: () => Promise<boolean>;
  skip: () => Promise<boolean>;
  quit: () => Promise<boolean>;
  catchUp: () => Promise<boolean>;
  dismiss: () => void;
};

const WorkoutContext = createContext<WorkoutStore | null>(null);

export function WorkoutProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot>({
    status: 'loading',
    error: null,
    active: null,
    history: [],
  });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastCompleted, setLastCompleted] = useState<CompletedWorkout | null>(null);
  const repoRef = useRef<WorkoutRepository | null>(null);
  const openingRef = useRef<Promise<WorkoutRepository> | null>(null);
  const aliveRef = useRef(true);
  const tailRef = useRef<Promise<void>>(Promise.resolve());
  const catchingRef = useRef(false);
  const caughtUpOnLoad = useRef(false);
  const skipGuard = useRef(createAdvanceGuard());

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const repository = useCallback(async (): Promise<WorkoutRepository> => {
    if (repoRef.current) return repoRef.current;
    if (!openingRef.current) {
      openingRef.current = withTimeout(
        import('@/src/db/deviceRepository').then((mod) => mod.openDeviceWorkoutRepository()),
        15000,
        'The workout log did not open. Reload the page and try again.',
      )
        .then((repo) => {
          repoRef.current = repo;
          return repo;
        })
        .finally(() => {
          openingRef.current = null;
        });
    }
    return openingRef.current;
  }, []);

  const readIntoState = useCallback(async (repo: WorkoutRepository) => {
    const [active, history] = await Promise.all([repo.getActive(), repo.listCompleted()]);
    if (!aliveRef.current) return;
    setSnapshot({ status: 'ready', error: null, active, history });
  }, []);

  const readOrFail = useCallback(async () => {
    try {
      const repo = await repository();
      await readIntoState(repo);
    } catch (error) {
      if (!aliveRef.current) return;
      setSnapshot({ status: 'error', error: errorMessage(error), active: null, history: [] });
    }
  }, [readIntoState, repository]);

  const enqueue = useCallback(
    (task: (repo: WorkoutRepository) => Promise<void>, quiet = false): Promise<boolean> => {
      const run = tailRef.current.then(async () => {
        if (!quiet && aliveRef.current) {
          setBusy(true);
          setActionError(null);
        }
        try {
          const repo = await repository();
          await task(repo);
          await readIntoState(repo);
          return true;
        } catch (error) {
          if (aliveRef.current) setActionError(errorMessage(error));
          return false;
        } finally {
          if (!quiet && aliveRef.current) setBusy(false);
        }
      });
      tailRef.current = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
    [readIntoState, repository],
  );

  const finish = useCallback((repo: WorkoutRepository, endedAt: number, how: 'end' | 'quit') => {
    return repo.complete(endedAt, how).then((saved) => {
      if (how === 'end' && aliveRef.current) setLastCompleted(saved);
    });
  }, []);

  const catchUp = useCallback(() => {
    if (catchingRef.current) return Promise.resolve(true);
    catchingRef.current = true;
    return enqueue(async (repo) => {
      const active = await repo.getActive();
      if (!active) return;
      const now = Date.now();
      if (now < active.startedAt) return;
      const projected = projectSession(active, now);
      if (projected.session.startedAt < active.startedAt) return;
      if (projected.phase.kind === 'done') {
        await finish(repo, now, 'end');
        return;
      }
      if (
        projected.session.phase !== active.phase ||
        projected.session.stepIndex !== active.stepIndex ||
        projected.session.roundIndex !== active.roundIndex ||
        projected.session.startedAt !== active.startedAt
      ) {
        await repo.save(projected.session);
      }
    }, true).finally(() => {
      catchingRef.current = false;
    });
  }, [enqueue, finish]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const repo = await repository();
        const [active, history] = await Promise.all([repo.getActive(), repo.listCompleted()]);
        if (cancelled || !aliveRef.current) return;
        setSnapshot({ status: 'ready', error: null, active, history });
      } catch (error) {
        if (cancelled || !aliveRef.current) return;
        setSnapshot({ status: 'error', error: errorMessage(error), active: null, history: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [repository]);

  useEffect(() => {
    if (snapshot.status !== 'ready' || caughtUpOnLoad.current) return;
    caughtUpOnLoad.current = true;
    if (snapshot.active) void catchUp();
  }, [snapshot.status, snapshot.active, catchUp]);

  const reload = useCallback(async () => {
    setSnapshot((current) => ({ ...current, status: 'loading', error: null }));
    await readOrFail();
  }, [readOrFail]);

  const value = useMemo<WorkoutStore>(
    () => ({
      ...snapshot,
      busy,
      actionError,
      lastCompleted,
      reload,
      dismiss: () => setLastCompleted(null),
      start: (routineId, fasted) =>
        enqueue(async (repo) => {
          await repo.start(routineById(routineId), Date.now(), fasted);
          if (aliveRef.current) setLastCompleted(null);
        }),
      pause: () =>
        enqueue(async (repo) => {
          const active = await repo.getActive();
          if (!active) throw new Error('No workout is running');
          const now = Date.now();
          const paused = pauseSession(active, now);
          if (projectSession(paused, now).phase.kind === 'done') {
            await finish(repo, now, 'end');
            return;
          }
          await repo.save(paused);
        }),
      resume: () =>
        enqueue(async (repo) => {
          const active = await repo.getActive();
          if (!active) throw new Error('No workout is running');
          const now = Date.now();
          const resumed = resumeSession(active, now);
          if (resumed === 'done') {
            await finish(repo, now, 'end');
            return;
          }
          await repo.save(resumed);
        }),
      skip: () => {
        if (!skipGuard.current.begin()) return Promise.resolve(false);
        return enqueue(async (repo) => {
          const active = await repo.getActive();
          if (!active) throw new Error('No workout is running');
          const now = Date.now();
          const skipped = skipSession(active, now);
          if (skipped.session.startedAt < active.startedAt) return;
          await repo.save(skipped.session);
          if (skipped.done) await finish(repo, now, 'end');
        }).finally(() => {
          skipGuard.current.end();
        });
      },
      quit: () =>
        enqueue(async (repo) => {
          const active = await repo.getActive();
          if (!active) throw new Error('No workout is running');
          await repo.complete(Date.now(), 'quit');
        }),
      catchUp,
    }),
    [actionError, busy, catchUp, enqueue, finish, lastCompleted, reload, snapshot],
  );

  return <WorkoutContext.Provider value={value}>{children}</WorkoutContext.Provider>;
}

export function useWorkouts(): WorkoutStore {
  const value = useContext(WorkoutContext);
  if (!value) throw new Error('useWorkouts must be used inside WorkoutProvider');
  return value;
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  return 'Something went wrong';
}
