import { describe, expect, it } from 'vitest';

import {
  MAX_FASTING_HOURS,
  MIN_FASTING_HOURS,
  PLAN_PRESETS,
  clampFastingHours,
  createCustomPlan,
  isValidFastingHours,
  parseFastingHoursInput,
  planSummary,
  presetDetail,
} from '@/src/domain/plans';

describe('plan presets', () => {
  it('offers 16:8, 18:6, 20:4, and OMAD at 23:1', () => {
    expect(PLAN_PRESETS.map((plan) => [plan.id, plan.name, plan.fastingHours, plan.eatingHours])).toEqual([
      ['16-8', '16:8', 16, 8],
      ['18-6', '18:6', 18, 6],
      ['20-4', '20:4', 20, 4],
      ['omad', 'OMAD', 23, 1],
    ]);
    for (const plan of PLAN_PRESETS) {
      expect(plan.fastingHours + (plan.eatingHours ?? 0)).toBe(24);
      expect(presetDetail(plan.id).length).toBeGreaterThan(0);
    }
  });
});

describe('custom plans', () => {
  it('accepts whole hours from 1 through 168', () => {
    expect(isValidFastingHours(MIN_FASTING_HOURS)).toBe(true);
    expect(isValidFastingHours(MAX_FASTING_HOURS)).toBe(true);
    expect(isValidFastingHours(0)).toBe(false);
    expect(isValidFastingHours(169)).toBe(false);
    expect(isValidFastingHours(16.5)).toBe(false);
    expect(isValidFastingHours(Number.NaN)).toBe(false);
    expect(clampFastingHours(0)).toBe(1);
    expect(clampFastingHours(200)).toBe(168);
    expect(clampFastingHours(14.4)).toBe(14);
  });

  it('builds a daily custom plan with the leftover eating window', () => {
    expect(createCustomPlan(14)).toEqual({
      id: 'custom',
      name: '14h custom',
      fastingHours: 14,
      eatingHours: 10,
    });
    expect(planSummary(createCustomPlan(14))).toBe('14h fast · 10h eat');
  });

  it('treats a 24 hour fast as a full day and a longer fast as extended', () => {
    expect(createCustomPlan(24).eatingHours).toBe(0);
    expect(planSummary(createCustomPlan(24))).toBe('24h fast');
    expect(createCustomPlan(36)).toMatchObject({ fastingHours: 36, eatingHours: null });
    expect(planSummary(createCustomPlan(36))).toBe('36h fast');
  });

  it('rejects decimals, signs, and extra digits instead of coercing them', () => {
    expect(parseFastingHoursInput('1')).toBe(1);
    expect(parseFastingHoursInput('16')).toBe(16);
    expect(parseFastingHoursInput('168')).toBe(168);
    expect(parseFastingHoursInput('16.5')).toBeNull();
    expect(parseFastingHoursInput('-5')).toBeNull();
    expect(parseFastingHoursInput('1680')).toBeNull();
    expect(parseFastingHoursInput('0')).toBeNull();
    expect(parseFastingHoursInput('01')).toBeNull();
    expect(parseFastingHoursInput('')).toBeNull();
  });

  it('rejects hours outside the allowed range', () => {
    expect(() => createCustomPlan(0)).toThrow(/whole number/);
    expect(() => createCustomPlan(169)).toThrow(/whole number/);
  });
});
