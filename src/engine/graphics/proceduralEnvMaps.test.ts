import { describe, expect, it } from 'vitest';
import { resolveHeroEnvKind } from './proceduralEnvMaps';

describe('resolveHeroEnvKind', () => {
  it('uses a motivated sodium environment for the rainy residential street', () => {
    expect(resolveHeroEnvKind('street_night')).toBe('rainy_sodium_night');
  });

  it('keeps the neon environment for authored neon hubs', () => {
    expect(resolveHeroEnvKind('city_square')).toBe('neon_night');
    expect(resolveHeroEnvKind('cafe_evening')).toBe('neon_night');
  });

  it('keeps warm and neutral hero environments unchanged', () => {
    expect(resolveHeroEnvKind('volodka_room')).toBe('warm_apartment');
    expect(resolveHeroEnvKind('office_day')).toBe('cool_lobby');
    expect(resolveHeroEnvKind('unknown_scene')).toBeNull();
  });
});
