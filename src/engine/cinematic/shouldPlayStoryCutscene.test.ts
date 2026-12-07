import { describe, expect, it } from 'vitest';
import { shouldPlayStoryCutscene } from './shouldPlayStoryCutscene';

describe('shouldPlayStoryCutscene', () => {
  it('does not replay the Act I title cutscene after the wake timeline', () => {
    expect(shouldPlayStoryCutscene('act1_prologue', [], true)).toBe(false);
  });

  it('allows the Act I title cutscene before the wake handoff when not triggered', () => {
    expect(shouldPlayStoryCutscene('act1_prologue', [], false)).toBe(true);
  });

  it('does not replay any already-triggered story cutscene', () => {
    expect(shouldPlayStoryCutscene('act1_evening_transition', ['act1_evening_transition'], false)).toBe(false);
  });

  it('allows unrelated story cutscenes after wake', () => {
    expect(shouldPlayStoryCutscene('act1_evening_transition', [], true)).toBe(true);
  });
});
