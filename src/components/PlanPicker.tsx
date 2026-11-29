import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/src/components/Button';
import { ScreenHeader } from '@/src/components/Screen';
import { APP_NAME } from '@/src/config';
import {
  MAX_FASTING_HOURS,
  MIN_FASTING_HOURS,
  PLAN_PRESETS,
  clampFastingHours,
  createCustomPlan,
  parseFastingHoursInput,
  planSummary,
  presetDetail,
} from '@/src/domain/plans';
import type { FastingPlan, PlanId } from '@/src/domain/types';
import { colors, fonts } from '@/src/theme';

type PlanPickerProps = {
  busy: boolean;
  actionError: string | null;
  onStart: (plan: FastingPlan) => void;
};

export function PlanPicker({ busy, actionError, onStart }: PlanPickerProps) {
  const [selectedId, setSelectedId] = useState<PlanId>('16-8');
  const [customText, setCustomText] = useState('14');

  const customHours = parseFastingHoursInput(customText);
  const preset = PLAN_PRESETS.find((plan) => plan.id === selectedId) ?? null;
  const plan = selectedId === 'custom' ? (customHours == null ? null : createCustomPlan(customHours)) : preset;

  function setCustom(next: number) {
    const hours = clampFastingHours(next);
    setCustomText(String(hours));
    setSelectedId('custom');
  }

  return (
    <View style={styles.body}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <ScreenHeader
          eyebrow={APP_NAME}
          title="Start a fast"
          subtitle="Pick a window. The timer follows the clock, so closing the app does not pause it."
        />
        <View style={styles.list}>
          {PLAN_PRESETS.map((item) => (
            <PlanCard
              key={item.id}
              title={item.name}
              detail={presetDetail(item.id)}
              hours={item.fastingHours}
              selected={selectedId === item.id}
              onPress={() => setSelectedId(item.id)}
              testID={`plan-${item.id}`}
            />
          ))}
          <View style={[styles.card, selectedId === 'custom' && styles.cardSelected]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selectedId === 'custom' }}
              onPress={() => setSelectedId('custom')}
              testID="plan-custom"
              style={styles.cardMain}>
              <View style={styles.cardCopy}>
                <Text style={styles.cardTitle}>Custom</Text>
                <Text style={styles.cardDetail}>{presetDetail('custom')}</Text>
              </View>
              <Text style={styles.cardHours}>{customHours == null ? '—' : `${customHours}h`}</Text>
            </Pressable>
            {selectedId === 'custom' ? (
              <View style={styles.custom}>
                <View style={styles.stepper}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Decrease fasting hours"
                    disabled={customHours != null && customHours <= MIN_FASTING_HOURS}
                    onPress={() => setCustom((customHours ?? 14) - 1)}
                    style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
                    <Text style={styles.stepLabel}>−</Text>
                  </Pressable>
                  <TextInput
                    accessibilityLabel="Custom fasting hours"
                    keyboardType="number-pad"
                    inputMode="numeric"
                    value={customText}
                    onChangeText={(text) => {
                      setSelectedId('custom');
                      setCustomText(text);
                    }}
                    onFocus={() => setSelectedId('custom')}
                    style={styles.hoursInput}
                    testID="custom-hours"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Increase fasting hours"
                    disabled={customHours != null && customHours >= MAX_FASTING_HOURS}
                    onPress={() => setCustom((customHours ?? 14) + 1)}
                    style={({ pressed }) => [styles.step, pressed && styles.pressed]}>
                    <Text style={styles.stepLabel}>+</Text>
                  </Pressable>
                </View>
                {customHours == null ? (
                  <Text style={styles.customError} accessibilityRole="alert" testID="custom-hours-error">
                    Use a whole number from 1 to 168.
                  </Text>
                ) : (
                  <Text style={styles.customHint}>{planSummary(createCustomPlan(customHours))}</Text>
                )}
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
        <Button
          label={plan ? `Start ${plan.name}` : 'Enter 1–168 hours'}
          disabled={!plan || busy}
          onPress={() => {
            if (plan) onStart(plan);
          }}
          testID="start-fast"
        />
      </View>
    </View>
  );
}

function PlanCard({
  title,
  detail,
  hours,
  selected,
  onPress,
  testID,
}: {
  title: string;
  detail: string;
  hours: number;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.card, styles.cardMain, selected && styles.cardSelected, pressed && styles.pressed]}>
      <View style={styles.cardCopy}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardDetail}>{detail}</Text>
      </View>
      <Text style={styles.cardHours}>{hours}h</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 12,
  },
  list: {
    gap: 10,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cardMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  cardSelected: {
    backgroundColor: colors.cardSelected,
    borderColor: colors.ember,
  },
  pressed: {
    opacity: 0.88,
  },
  cardCopy: {
    flex: 1,
    gap: 3,
  },
  cardTitle: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    color: colors.text,
  },
  cardDetail: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.muted,
  },
  cardHours: {
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.ember,
    fontVariant: ['tabular-nums'],
  },
  custom: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  step: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  stepLabel: {
    fontFamily: fonts.semibold,
    fontSize: 24,
    color: colors.text,
    lineHeight: 28,
  },
  hoursInput: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.bg,
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: 24,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  customHint: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
  customError: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.coral,
  },
  footer: {
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 16,
    gap: 10,
  },
  error: {
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.coral,
  },
});
