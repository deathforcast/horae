import { describe, expect, it } from 'vitest';

import { createAdvanceGuard } from '@/src/workouts/advanceGuard';

describe('createAdvanceGuard', () => {
  it('accepts one tap while an advance is in flight, then the next settled tap', async () => {
    const guard = createAdvanceGuard();
    let advances = 0;

    async function tap() {
      if (!guard.begin()) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
      advances += 1;
      guard.end();
    }

    await Promise.all(Array.from({ length: 8 }, () => tap()));
    expect(advances).toBe(1);

    await tap();
    expect(advances).toBe(2);
  });
});
