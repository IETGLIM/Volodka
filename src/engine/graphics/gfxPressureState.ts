import type { GfxPressureLevel } from './qualityPresets';

/** Session-only render pressure. Never writes or overwrites user visual settings. */
let currentPressure: GfxPressureLevel = 'none';
const listeners = new Set<(pressure: GfxPressureLevel) => void>();

export function getGfxPressureLevel(): GfxPressureLevel {
  return currentPressure;
}

export function setGfxPressureLevel(next: GfxPressureLevel): void {
  if (currentPressure === next) return;
  currentPressure = next;
  for (const listener of listeners) listener(next);
}

export function subscribeGfxPressureLevel(
  listener: (pressure: GfxPressureLevel) => void,
): () => void {
  listeners.add(listener);
  listener(currentPressure);
  return () => listeners.delete(listener);
}

/** Reset transient pressure when the graphics runtime is torn down. */
export function resetGfxPressureLevel(): void {
  setGfxPressureLevel('none');
}
