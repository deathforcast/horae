import { describe, expect, it } from 'vitest';

import { mergeHistory } from '@/src/history/timeline';
import type { CompletedFast } from '@/src/domain/types';
import type { CompletedWorkout } from '@/src/workouts/types';

describe('mergeHistory', () => {
  it('interleaves fasts and workouts by end time, newest first', () => {
    const fast = { id: 'fast', endedAt: 200 } as CompletedFast;
    const earlier = { id: 'early', endedAt: 100 } as CompletedWorkout;
    const later = { id: 'late', endedAt: 300 } as CompletedWorkout;
    expect(mergeHistory([fast], [earlier, later]).map((entry) => entry.at)).toEqual([300, 200, 100]);
  });
});
