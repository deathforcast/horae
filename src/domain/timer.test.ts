import { describe, expect, it } from 'vitest';

import { formatDuration, formatLength, formatWhen, goalLabel, outcomeLabel, timerReadout } from '@/src/domain/format';
import {
  HOUR_MS,
  MAX_LOOKBACK_MS,
  MINUTE_MS,
  computeTimer,
  describeCompleted,
  shiftStart,
} from '@/src/domain/timer';

const START = Date.UTC(2026, 10, 29, 8, 0, 0);

describe('computeTimer', () => {
  it('reports elapsed and remaining before the goal', () => {
    const snapshot = computeTimer(START, 16, START + 2 * HOUR_MS + 3 * MINUTE_MS + 4_000);
    expect(snapshot.elapsedMs).toBe(2 * HOUR_MS + 3 * MINUTE_MS + 4_000);
    expect(snapshot.remainingMs).toBe(13 * HOUR_MS + 56 * MINUTE_MS + 56_000);
    expect(snapshot.overtimeMs).toBe(0);
    expect(snapshot.isOvertime).toBe(false);
    expect(snapshot.progress).toBeCloseTo((2 * HOUR_MS + 3 * MINUTE_MS + 4_000) / (16 * HOUR_MS));
    expect(formatDuration(snapshot.elapsedMs)).toBe('02:03:04');
    expect(formatDuration(snapshot.remainingMs)).toBe('13:56:56');
  });

  it('is derived from timestamps, so a later read does not need a stored tick', () => {
    const first = computeTimer(START, 16, START + 90 * MINUTE_MS);
    const later = computeTimer(START, 16, START + 90 * MINUTE_MS + 5_000);
    expect(later.elapsedMs - first.elapsedMs).toBe(5_000);
  });

  it('treats the exact goal as met, with no overtime yet', () => {
    const snapshot = computeTimer(START, 16, START + 16 * HOUR_MS);
    expect(snapshot.remainingMs).toBe(0);
    expect(snapshot.overtimeMs).toBe(0);
    expect(snapshot.isOvertime).toBe(false);
    expect(snapshot.progress).toBe(1);
  });

  it('keeps counting past the goal and records overtime', () => {
    const snapshot = computeTimer(START, 16, START + 18 * HOUR_MS + MINUTE_MS);
    expect(snapshot.elapsedMs).toBe(18 * HOUR_MS + MINUTE_MS);
    expect(snapshot.remainingMs).toBe(0);
    expect(snapshot.overtimeMs).toBe(2 * HOUR_MS + MINUTE_MS);
    expect(snapshot.isOvertime).toBe(true);
    expect(snapshot.progress).toBe(1);
    expect(formatDuration(snapshot.overtimeMs)).toBe('02:01:00');
  });

  it('does not show negative elapsed when the start is still ahead of the clock', () => {
    const snapshot = computeTimer(START, 16, START - 5_000);
    expect(snapshot.elapsedMs).toBe(0);
    expect(snapshot.remainingMs).toBe(16 * HOUR_MS);
    expect(snapshot.progress).toBe(0);
    expect(snapshot.isOvertime).toBe(false);
  });

  it('floors elapsed and remaining from one second so they add up to the goal', () => {
    const snapshot = computeTimer(START, 16, START + 2 * HOUR_MS + 3 * MINUTE_MS + 4_600);
    expect(snapshot.elapsedMs).toBe(2 * HOUR_MS + 3 * MINUTE_MS + 4_000);
    expect(snapshot.remainingMs).toBe(13 * HOUR_MS + 56 * MINUTE_MS + 56_000);
    expect(snapshot.overtimeMs).toBe(0);
    expect(snapshot.elapsedMs + snapshot.remainingMs).toBe(snapshot.goalMs);

    const over = computeTimer(START, 16, START + 16 * HOUR_MS + 1_600);
    expect(over.elapsedMs).toBe(16 * HOUR_MS + 1_000);
    expect(over.remainingMs).toBe(0);
    expect(over.overtimeMs).toBe(1_000);
    expect(over.isOvertime).toBe(true);
    expect(over.elapsedMs - over.overtimeMs + over.remainingMs).toBe(over.goalMs);
  });

  it('rejects a goal that is not a real fasting length', () => {
    expect(() => computeTimer(START, 0, START)).toThrow(/whole number/);
    expect(() => computeTimer(START, 16, Number.NaN)).toThrow(/finite/);
  });
});

describe('count up and count down', () => {
  const before = computeTimer(START, 16, START + 2 * HOUR_MS);
  const over = computeTimer(START, 16, START + 18 * HOUR_MS);

  it('shows elapsed as the hero while counting up, and overtime underneath', () => {
    expect(timerReadout(before, 'elapsed')).toEqual({
      primaryMs: 2 * HOUR_MS,
      primaryPrefix: '',
      primaryLabel: 'elapsed',
      secondaryText: '14:00:00 remaining',
      secondaryOvertime: false,
    });
    expect(timerReadout(over, 'elapsed')).toEqual({
      primaryMs: 18 * HOUR_MS,
      primaryPrefix: '',
      primaryLabel: 'elapsed',
      secondaryText: '02:00:00 over goal',
      secondaryOvertime: true,
    });
  });

  it('shows remaining as the hero while counting down, then the overtime', () => {
    expect(timerReadout(before, 'remaining')).toEqual({
      primaryMs: 14 * HOUR_MS,
      primaryPrefix: '',
      primaryLabel: 'remaining',
      secondaryText: '02:00:00 elapsed',
      secondaryOvertime: false,
    });
    expect(timerReadout(over, 'remaining')).toEqual({
      primaryMs: 2 * HOUR_MS,
      primaryPrefix: '+',
      primaryLabel: 'over goal',
      secondaryText: '18:00:00 elapsed',
      secondaryOvertime: false,
    });
  });

  it('names the moment the goal is reached', () => {
    const met = computeTimer(START, 16, START + 16 * HOUR_MS);
    expect(timerReadout(met, 'elapsed').secondaryText).toBe('Goal reached');
    expect(timerReadout(met, 'remaining').primaryLabel).toBe('goal reached');
  });
});

describe('start edits and completed fasts', () => {
  it('nudges the start and refuses a future time or a time past the lookback', () => {
    const now = START + 3 * HOUR_MS;
    expect(shiftStart(now, -2 * HOUR_MS, now)).toBe(now - 2 * HOUR_MS);
    expect(shiftStart(now, 60_000, now)).toBeNull();
    expect(shiftStart(now - MAX_LOOKBACK_MS, -1, now)).toBeNull();
    expect(shiftStart(now - MAX_LOOKBACK_MS, 0, now)).toBe(now - MAX_LOOKBACK_MS);
  });

  it('describes an early finish and an overtime finish', () => {
    const early = describeCompleted({ startedAt: START, endedAt: START + 5 * HOUR_MS, fastingHours: 16 });
    expect(early).toEqual({ durationMs: 5 * HOUR_MS, overtimeMs: 0, endedEarly: true });
    expect(outcomeLabel(early)).toEqual({ text: 'Ended early', tone: 'early' });

    const late = describeCompleted({
      startedAt: START,
      endedAt: START + 18 * HOUR_MS + 10 * MINUTE_MS,
      fastingHours: 16,
    });
    expect(late.endedEarly).toBe(false);
    expect(late.overtimeMs).toBe(2 * HOUR_MS + 10 * MINUTE_MS);
    expect(outcomeLabel(late)).toEqual({ text: '2h 10m over', tone: 'over' });

    const met = describeCompleted({ startedAt: START, endedAt: START + 16 * HOUR_MS, fastingHours: 16 });
    expect(outcomeLabel(met)).toEqual({ text: 'Goal met', tone: 'met' });

    const justOver = describeCompleted({
      startedAt: START,
      endedAt: START + 16 * HOUR_MS + 45_000,
      fastingHours: 16,
    });
    expect(outcomeLabel(justOver)).toEqual({ text: '45s over', tone: 'over' });
  });

  it('refuses an end time before the start', () => {
    expect(() => describeCompleted({ startedAt: START, endedAt: START - 1, fastingHours: 16 })).toThrow(/before the start/);
  });
});

describe('display formatting', () => {
  it('formats clock durations and shorter lengths', () => {
    expect(formatDuration(0)).toBe('00:00:00');
    expect(formatDuration(-50)).toBe('00:00:00');
    expect(formatDuration(26 * HOUR_MS)).toBe('26:00:00');
    expect(formatLength(45_000)).toBe('45s');
    expect(formatLength(5 * MINUTE_MS)).toBe('5m');
    expect(formatLength(2 * HOUR_MS)).toBe('2h');
    expect(formatLength(2 * HOUR_MS + 30_000)).toBe('2h 0m 30s');
    expect(formatLength(2 * HOUR_MS + 4 * MINUTE_MS)).toBe('2h 4m');
    expect(formatLength(2 * HOUR_MS + 4 * MINUTE_MS + 5_000)).toBe('2h 4m 5s');
    expect(goalLabel(1)).toBe('1 hour goal');
    expect(goalLabel(16)).toBe('16 hour goal');
  });

  it('labels today, yesterday, and older days in a fixed zone', () => {
    const now = Date.UTC(2026, 10, 29, 18, 0, 0);
    expect(formatWhen(Date.UTC(2026, 10, 29, 8, 5), now, 'UTC')).toBe('Today, 8:05 AM');
    expect(formatWhen(Date.UTC(2026, 10, 28, 21, 30), now, 'UTC')).toBe('Yesterday, 9:30 PM');
    expect(formatWhen(Date.UTC(2026, 10, 20, 15, 0), now, 'UTC')).toBe('Nov 20, 3:00 PM');
  });
});
