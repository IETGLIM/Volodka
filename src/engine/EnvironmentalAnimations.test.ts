import { describe, expect, it } from 'vitest';
import { getSceneEnvAnimations } from './EnvironmentalAnimations';

describe('getSceneEnvAnimations(street_night)', () => {
  it('keeps rain-adjacent water detail but does not add neon pulse or flicker loops', () => {
    const animations = getSceneEnvAnimations('street_night');

    expect(animations.map(({ id, type }) => ({ id, type }))).toEqual([
      { id: 'awning_drip', type: 'drip' },
    ]);
    expect(animations.some(({ type }) => type === 'neon_pulse' || type === 'neon_flicker')).toBe(false);
  });
});
