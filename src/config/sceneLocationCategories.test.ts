import { describe, expect, it } from 'vitest';
import { getSceneLocationCategory } from '@/config/sceneLocationCategories';

describe('scene location categories', () => {
  it('prefers an explicit variant category over its inherited visual root', () => {
    expect(getSceneLocationCategory('forest_clearing')).toBe('park');
  });

  it('inherits the parent category when a variant has no explicit override', () => {
    expect(getSceneLocationCategory('chk_campfire_night')).toBe('unknown');
  });

  it('keeps direct scene categories unchanged', () => {
    expect(getSceneLocationCategory('city_square')).toBe('street');
  });
});
