import { MINUTE_MS } from '@/src/domain/timer';
import type { FastResult, TimerMode, TimerSnapshot } from '@/src/domain/types';

export type TimerReadout = {
  primaryMs: number;
  /** "+" once count-down has passed the goal. Empty otherwise. */
  primaryPrefix: string;
  primaryLabel: string;
  secondaryText: string;
  secondaryOvertime: boolean;
};

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

export function formatLength(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0 && minutes === 0) return `${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0 && seconds === 0) return `${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function goalLabel(fastingHours: number): string {
  return fastingHours === 1 ? '1 hour goal' : `${fastingHours} hour goal`;
}

/** What the ring's center and the line under it should say for this mode. */
export function timerReadout(snapshot: TimerSnapshot, mode: TimerMode): TimerReadout {
  const goalJustMet = !snapshot.isOvertime && snapshot.remainingMs === 0;

  if (mode === 'elapsed') {
    return {
      primaryMs: snapshot.elapsedMs,
      primaryPrefix: '',
      primaryLabel: 'elapsed',
      secondaryText: snapshot.isOvertime
        ? `${formatDuration(snapshot.overtimeMs)} over goal`
        : goalJustMet
          ? 'Goal reached'
          : `${formatDuration(snapshot.remainingMs)} remaining`,
      secondaryOvertime: snapshot.isOvertime,
    };
  }

  if (snapshot.isOvertime) {
    return {
      primaryMs: snapshot.overtimeMs,
      primaryPrefix: '+',
      primaryLabel: 'over goal',
      secondaryText: `${formatDuration(snapshot.elapsedMs)} elapsed`,
      secondaryOvertime: false,
    };
  }

  return {
    primaryMs: snapshot.remainingMs,
    primaryPrefix: '',
    primaryLabel: goalJustMet ? 'goal reached' : 'remaining',
    secondaryText: `${formatDuration(snapshot.elapsedMs)} elapsed`,
    secondaryOvertime: false,
  };
}

export function outcomeLabel(result: FastResult): { text: string; tone: 'early' | 'met' | 'over' } {
  if (result.endedEarly) return { text: 'Ended early', tone: 'early' };
  if (result.overtimeMs >= MINUTE_MS) return { text: `${formatLength(result.overtimeMs)} over`, tone: 'over' };
  return { text: 'Goal met', tone: 'met' };
}

export function formatWhen(timestamp: number, now: number, timeZone?: string): string {
  const zone = timeZone ? { timeZone } : {};
  const time = new Intl.DateTimeFormat('en-US', {
    ...zone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(timestamp);
  const dayGap = calendarDayIndex(now, timeZone) - calendarDayIndex(timestamp, timeZone);
  if (dayGap === 0) return `Today, ${time}`;
  if (dayGap === 1) return `Yesterday, ${time}`;
  const date = new Intl.DateTimeFormat('en-US', {
    ...zone,
    month: 'short',
    day: 'numeric',
  }).format(timestamp);
  return `${date}, ${time}`;
}

function calendarDayIndex(timestamp: number, timeZone?: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(timestamp);
  const year = part(parts, 'year');
  const month = part(parts, 'month');
  const day = part(parts, 'day');
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const value = parts.find((item) => item.type === type)?.value;
  if (!value) throw new Error(`Missing date ${type}`);
  return Number(value);
}
