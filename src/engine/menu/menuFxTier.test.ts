import { describe, expect, it } from 'vitest';
import { getMenuScreenFx } from './menuFxTier';

describe('menu FX tier', () => {
  it('honours Matrix Rain on normal low, medium and high tiers', () => {
    expect(getMenuScreenFx('low', false).matrixRain).toBe(true);
    expect(getMenuScreenFx('medium', false).matrixRain).toBe(true);
    expect(getMenuScreenFx('high', false).matrixRain).toBe(true);
  });

  it('does not animate Matrix Rain when reduced motion is requested', () => {
    expect(getMenuScreenFx('low', true).matrixRain).toBe(false);
    expect(getMenuScreenFx('high', true).matrixRain).toBe(false);
  });
});
