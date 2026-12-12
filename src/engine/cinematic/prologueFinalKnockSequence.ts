/**
 * Authored impact timing for the prologue's final three-knock reveal.
 *
 * One schedule drives the audio, camera, performer and monitor-light response
 * so the physical event reads as a single directed beat instead of loose timers.
 */
export const PROLOGUE_FINAL_KNOCK_OFFSETS_MS = [320, 610, 900] as const;
export const PROLOGUE_FINAL_KNOCK_INTENSITIES = [0.62, 0.78, 1] as const;
const KNOCK_RESPONSE_WINDOW_MS = 360;

/** A fast attack and soft decay, with the final strike carrying the most weight. */
export function getPrologueFinalKnockPulse(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return 0;

  let strongestPulse = 0;
  for (let index = 0; index < PROLOGUE_FINAL_KNOCK_OFFSETS_MS.length; index += 1) {
    const ageMs = elapsedMs - PROLOGUE_FINAL_KNOCK_OFFSETS_MS[index];
    if (ageMs < 0 || ageMs > KNOCK_RESPONSE_WINDOW_MS) continue;

    const attack = 1 - Math.exp(-ageMs / 18);
    const decay = Math.exp(-ageMs / 118);
    const pulse = PROLOGUE_FINAL_KNOCK_INTENSITIES[index] * attack * decay;
    strongestPulse = Math.max(strongestPulse, pulse);
  }

  return strongestPulse;
}
