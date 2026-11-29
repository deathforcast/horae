import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProgressRing } from '@/src/components/ProgressRing';
import { ScreenHeader } from '@/src/components/Screen';
import { APP_NAME } from '@/src/config';
import { formatLength, formatWhen, outcomeLabel } from '@/src/domain/format';
import { describeCompleted } from '@/src/domain/timer';
import type { CompletedFast } from '@/src/domain/types';
import { colors, fonts } from '@/src/theme';

export function HistoryList({ items, now }: { items: CompletedFast[]; now: number }) {
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        eyebrow={APP_NAME}
        title="History"
        subtitle={
          items.length === 0 ? 'Completed fasts stay on this phone.' : 'Newest first. Stored on this phone.'
        }
      />
      {items.length === 0 ? (
        <View style={styles.empty}>
          <ProgressRing progress={0.18} overtime={false} size={112} stroke={8} />
          <Text style={styles.emptyTitle}>No completed fasts</Text>
          <Text style={styles.emptyBody}>
            End a fast and it lands here with its length, and whether you stopped early or went past the goal.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((fast) => (
            <HistoryRow key={fast.id} fast={fast} now={now} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function HistoryRow({ fast, now }: { fast: CompletedFast; now: number }) {
  const result = describeCompleted(fast);
  const outcome = outcomeLabel(result);
  const tone = outcome.tone === 'over' ? colors.coral : outcome.tone === 'met' ? colors.sage : colors.muted;

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.name}>{fast.planName}</Text>
        <Text style={[styles.outcome, { color: tone }]}>{outcome.text}</Text>
      </View>
      <Text style={styles.length}>
        {formatLength(result.durationMs)} of a {fast.fastingHours}h goal
      </Text>
      <Text style={styles.when}>Ended {formatWhen(fast.endedAt, now)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 28,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 36,
    gap: 12,
  },
  emptyTitle: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    color: colors.text,
    marginTop: 8,
  },
  emptyBody: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
    textAlign: 'center',
    maxWidth: 300,
  },
  list: {
    gap: 10,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  name: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text,
  },
  outcome: {
    fontFamily: fonts.semibold,
    fontSize: 13,
  },
  length: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  when: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.muted,
  },
});
