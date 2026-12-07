/**
 * Story cutscenes that have already been represented by an earlier gameplay
 * sequence must not replay when their narrative node is promoted.
 */
export function shouldPlayStoryCutscene(
  cutsceneId: string,
  triggeredCutscenes: readonly string[],
  wokeUp: boolean,
): boolean {
  if (triggeredCutscenes.includes(cutsceneId)) return false;

  // The unified intro_wakeup timeline already contains the Act I reveal.
  // Replaying the legacy act1_prologue title card after the wake sequence
  // duplicates the opening and, more importantly, starts a second timeline
  // while the player is entering exploration.
  if (cutsceneId === 'act1_prologue' && wokeUp) return false;

  return true;
}
