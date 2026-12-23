import type { GamePhase } from '@/shared/gamePhase';

/**
 * Rain is suppressed during combat to keep the battle UI readable.
 * Story/cutscene overlays only show rain in scenes with an authored preset.
 */
export function isMatrixRainEnabled(input: {
  mode: GamePhase;
  showStoryOverlay: boolean;
  hasScenePreset: boolean;
}): boolean {
  if (input.mode === 'combat') return false;
  if (input.mode === 'cutscene' || input.showStoryOverlay) return input.hasScenePreset;
  return input.hasScenePreset;
}
