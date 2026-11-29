import { useCallback, useContext, useEffect, useMemo, useRef, useState, createContext, type ReactNode } from 'react';

import type { FastRepository } from '@/src/db/repository';
import type { ActiveFast, CompletedFast, FastingPlan, TimerMode } from '@/src/domain/types';

type Snapshot = {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  active: ActiveFast | null;
  history: CompletedFast[];
  mode: TimerMode;
};

export type FastingStore = Snapshot & {
  busy: boolean;
  actionError: string | null;
  reload: () => Promise<void>;
  start: (plan: FastingPlan) => Promise<void>;
  end: () => Promise<void>;
  setStart: (startedAt: number) => Promise<void>;
  setMode: (mode: TimerMode) => Promise<void>;
};

const FastingContext = createContext<FastingStore | null>(null);

export function FastingProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot>({
    status: 'loading',
    error: null,
    active: null,
    history: [],
    mode: 'elapsed',
  });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const repoRef = useRef<FastRepository | null>(null);
  const openingRef = useRef<Promise<FastRepository> | null>(null);
  const aliveRef = useRef(true);
  const lockRef = useRef(false);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const repository = useCallback(async (): Promise<FastRepository> => {
    if (repoRef.current) return repoRef.current;
    if (!openingRef.current) {
      openingRef.current = withTimeout(
        import('@/src/db/deviceRepository').then((mod) => mod.openDeviceRepository()),
        15000,
        'The fast log did not open. Reload the page and try again.',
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

  const readIntoState = useCallback(async (repo: FastRepository) => {
    const [active, history, mode] = await Promise.all([repo.getActive(), repo.listCompleted(), repo.getMode()]);
    if (!aliveRef.current) return;
    setSnapshot({ status: 'ready', error: null, active, history, mode });
  }, []);

  const readOrFail = useCallback(async () => {
    try {
      const repo = await repository();
      await readIntoState(repo);
    } catch (error) {
      if (!aliveRef.current) return;
      setSnapshot({
        status: 'error',
        error: errorMessage(error),
        active: null,
        history: [],
        mode: 'elapsed',
      });
    }
  }, [readIntoState, repository]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const repo = await repository();
        const [active, history, mode] = await Promise.all([repo.getActive(), repo.listCompleted(), repo.getMode()]);
        if (cancelled || !aliveRef.current) return;
        setSnapshot({ status: 'ready', error: null, active, history, mode });
      } catch (error) {
        if (cancelled || !aliveRef.current) return;
        setSnapshot({
          status: 'error',
          error: errorMessage(error),
          active: null,
          history: [],
          mode: 'elapsed',
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [repository]);

  const reload = useCallback(async () => {
    setSnapshot((current) => ({ ...current, status: 'loading', error: null }));
    await readOrFail();
  }, [readOrFail]);

  const mutate = useCallback(
    async (task: (repo: FastRepository) => Promise<unknown>) => {
      if (lockRef.current) return;
      lockRef.current = true;
      setBusy(true);
      setActionError(null);
      try {
        const repo = await repository();
        await task(repo);
        await readIntoState(repo);
      } catch (error) {
        if (aliveRef.current) setActionError(errorMessage(error));
      } finally {
        lockRef.current = false;
        if (aliveRef.current) setBusy(false);
      }
    },
    [readIntoState, repository],
  );

  const value = useMemo<FastingStore>(
    () => ({
      ...snapshot,
      busy,
      actionError,
      reload,
      start: (plan) => {
        const now = Date.now();
        return mutate((repo) => repo.start(plan, now, now));
      },
      end: () => mutate((repo) => repo.end(Date.now())),
      setStart: (startedAt) => mutate((repo) => repo.updateStart(startedAt, Date.now())),
      setMode: (mode) => mutate((repo) => repo.setMode(mode)),
    }),
    [actionError, busy, mutate, reload, snapshot],
  );

  return <FastingContext.Provider value={value}>{children}</FastingContext.Provider>;
}

export function useFasting(): FastingStore {
  const value = useContext(FastingContext);
  if (!value) throw new Error('useFasting must be used inside FastingProvider');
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
