import { describe, expect, it } from 'vitest';
import { isGameplayPhase } from './gamePhase';

describe('isGameplayPhase', () => {
  it('does not treat the cold-boot matrix intro as gameplay', () => {
    expect(isGameplayPhase('intro')).toBe(false);
  });

  it.each(['exploration', 'cutscene', 'combat'] as const)(
    'allows scene audio ownership during %s',
    (phase) => {
      expect(isGameplayPhase(phase)).toBe(true);
    },
  );

  it('does not treat the main menu as gameplay', () => {
    expect(isGameplayPhase('menu')).toBe(false);
  });
});
