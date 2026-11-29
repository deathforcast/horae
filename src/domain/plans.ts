import { isPlanId, type FastingPlan, type PlanId } from '@/src/domain/types';

export const MIN_FASTING_HOURS = 1;
export const MAX_FASTING_HOURS = 168;

export const PLAN_PRESETS: readonly FastingPlan[] = [
  { id: '16-8', name: '16:8', fastingHours: 16, eatingHours: 8 },
  { id: '18-6', name: '18:6', fastingHours: 18, eatingHours: 6 },
  { id: '20-4', name: '20:4', fastingHours: 20, eatingHours: 4 },
  { id: 'omad', name: 'OMAD', fastingHours: 23, eatingHours: 1 },
];

export function isValidFastingHours(hours: number): boolean {
  return Number.isInteger(hours) && hours >= MIN_FASTING_HOURS && hours <= MAX_FASTING_HOURS;
}

/** Whole hours typed as digits, from 1 to 168. Decimals, signs, and extra digits are rejected. */
export function parseFastingHoursInput(text: string): number | null {
  if (!/^[1-9]\d{0,2}$/.test(text)) return null;
  const hours = Number(text);
  return isValidFastingHours(hours) ? hours : null;
}

export function assertFastingHours(hours: number): void {
  if (!isValidFastingHours(hours)) {
    throw new Error(`Fasting hours must be a whole number from ${MIN_FASTING_HOURS} to ${MAX_FASTING_HOURS}`);
  }
}

export function clampFastingHours(hours: number): number {
  if (!Number.isFinite(hours)) return MIN_FASTING_HOURS;
  return Math.min(MAX_FASTING_HOURS, Math.max(MIN_FASTING_HOURS, Math.round(hours)));
}

export function createCustomPlan(fastingHours: number): FastingPlan {
  assertFastingHours(fastingHours);
  return {
    id: 'custom',
    name: `${fastingHours}h custom`,
    fastingHours,
    eatingHours: fastingHours > 24 ? null : 24 - fastingHours,
  };
}

export function planSummary(plan: FastingPlan): string {
  if (plan.eatingHours == null || plan.eatingHours === 0) {
    return `${plan.fastingHours}h fast`;
  }
  return `${plan.fastingHours}h fast · ${plan.eatingHours}h eat`;
}

export function presetDetail(id: PlanId): string {
  switch (id) {
    case '16-8':
      return '8 hours to eat';
    case '18-6':
      return '6 hours to eat';
    case '20-4':
      return '4 hours to eat';
    case 'omad':
      return '23:1 · one meal';
    case 'custom':
      return '1–168 hours';
  }
}

export function assertPlan(plan: FastingPlan): void {
  if (!isPlanId(plan.id)) {
    throw new Error('Unknown plan');
  }
  assertFastingHours(plan.fastingHours);
  if (plan.name.trim().length === 0) {
    throw new Error('Plan name is required');
  }
  if (plan.eatingHours != null && (!Number.isFinite(plan.eatingHours) || plan.eatingHours < 0)) {
    throw new Error('Eating window is invalid');
  }
}
