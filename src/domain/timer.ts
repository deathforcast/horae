import { assertFastingHours } from '@/src/domain/plans';
import type { FastRecord, FastResult, TimerSnapshot } from '@/src/domain/types';

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

/** How far back a start time may be moved. Keeps a mis-tap from landing in 1970. */
export const MAX_LOOKBACK_MS = 30 * DAY_MS;

export const START_SHIFTS = [
  { id: 'minus-12h', label: '−12h', deltaMs: -12 * HOUR_MS },
  { id: 'minus-6h', label: '−6h', deltaMs: -6 * HOUR_MS },
  { id: 'minus-1h', label: '−1h', deltaMs: -1 * HOUR_MS },
  { id: 'minus-15m', label: '−15m', deltaMs: -15 * MINUTE_MS },
  { id: 'plus-15m', label: '+15m', deltaMs: 15 * MINUTE_MS },
  { id: 'plus-1h', label: '+1h', deltaMs: 1 * HOUR_MS },
  { id: 'plus-6h', label: '+6h', deltaMs: 6 * HOUR_MS },
  { id: 'plus-12h', label: '+12h', deltaMs: 12 * HOUR_MS },
] as const;

export function goalMs(fastingHours: number): number {
  assertFastingHours(fastingHours);
  return fastingHours * HOUR_MS;
}

export function assertStartTime(startedAt: number, now: number): void {
  if (!Number.isFinite(startedAt) || !Number.isFinite(now)) {
    throw new Error('Start time must be a real timestamp');
  }
  if (startedAt > now) {
    throw new Error('Start time cannot be in the future');
  }
  if (now - startedAt > MAX_LOOKBACK_MS) {
    throw new Error('Start time is too far in the past');
  }
}

export function assertEndTime(startedAt: number, endedAt: number): void {
  if (!Number.isFinite(endedAt)) {
    throw new Error('End time must be a real timestamp');
  }
  if (endedAt < startedAt) {
    throw new Error('End time cannot be before the start');
  }
}

/**
 * Next start time after a nudge, or null when the result would be in the
 * future or older than the lookback limit. The fast itself is not stored here.
 */
export function shiftStart(startedAt: number, deltaMs: number, now: number): number | null {
  const next = startedAt + deltaMs;
  try {
    assertStartTime(next, now);
    return next;
  } catch {
    return null;
  }
}

/**
 * Elapsed, remaining, and overtime from two timestamps.
 * Calling this again later is the whole ticker. Nothing is accumulated.
 */
export function computeTimer(startedAt: number, fastingHours: number, now: number): TimerSnapshot {
  if (!Number.isFinite(startedAt) || !Number.isFinite(now)) {
    throw new Error('Timestamps must be finite');
  }
  const goal = goalMs(fastingHours);
  const goalSeconds = goal / 1000;
  const elapsedSeconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const remainingSeconds = Math.max(0, goalSeconds - elapsedSeconds);
  const overtimeSeconds = Math.max(0, elapsedSeconds - goalSeconds);
  const elapsedMs = elapsedSeconds * 1000;
  const remainingMs = remainingSeconds * 1000;
  const overtimeMs = overtimeSeconds * 1000;
  return {
    elapsedMs,
    goalMs: goal,
    remainingMs,
    overtimeMs,
    progress: Math.min(1, elapsedMs / goal),
    isOvertime: overtimeSeconds > 0,
  };
}

export function describeCompleted(fast: Pick<FastRecord, 'startedAt' | 'fastingHours'> & { endedAt: number }): FastResult {
  assertEndTime(fast.startedAt, fast.endedAt);
  const durationMs = fast.endedAt - fast.startedAt;
  const goal = goalMs(fast.fastingHours);
  return {
    durationMs,
    overtimeMs: Math.max(0, durationMs - goal),
    endedEarly: durationMs < goal,
  };
}
