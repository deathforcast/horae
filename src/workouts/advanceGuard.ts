/**
 * One in-flight advance at a time. `begin` is synchronous, so taps that arrive
 * before the previous advance settles are ignored.
 */
export function createAdvanceGuard() {
  let pending = false;
  return {
    begin(): boolean {
      if (pending) return false;
      pending = true;
      return true;
    },
    end(): void {
      pending = false;
    },
  };
}
