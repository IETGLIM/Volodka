import { describe, expect, it } from 'vitest';
import {
  areRequiredQuestObjectivesComplete,
  calculateRequiredQuestProgress,
  findNextRequiredQuestObjective,
  getRequiredQuestObjectives,
} from './questObjectives';

const OBJECTIVES = [
  { id: 'terminal' },
  { id: 'wardrobe' },
  { id: 'tap_repair', optional: true },
] as const;

describe('optional quest objectives', () => {
  it('excludes optional objectives from required completion and progress', () => {
    const completed = { terminal: true, wardrobe: true, tap_repair: false };
    expect(getRequiredQuestObjectives(OBJECTIVES).map((objective) => objective.id)).toEqual(['terminal', 'wardrobe']);
    expect(areRequiredQuestObjectivesComplete(OBJECTIVES, completed)).toBe(true);
    expect(calculateRequiredQuestProgress(OBJECTIVES, completed)).toBe(100);
  });

  it('keeps the next required objective ahead of optional content', () => {
    expect(findNextRequiredQuestObjective(OBJECTIVES, { terminal: true })).toEqual({ id: 'wardrobe' });
    expect(findNextRequiredQuestObjective(OBJECTIVES, { terminal: true, wardrobe: true })).toBeUndefined();
  });

  it('does not complete or show progress for an optional-only quest', () => {
    const optionalOnly = [{ id: 'bonus', optional: true }];
    expect(areRequiredQuestObjectivesComplete(optionalOnly, {})).toBe(false);
    expect(calculateRequiredQuestProgress(optionalOnly, { bonus: true })).toBe(0);
  });
});
