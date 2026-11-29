import * as Haptics from 'expo-haptics';

/** A short tap when the phase changes. Web uses vibration when the browser has it. */
export function cuePhase(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
