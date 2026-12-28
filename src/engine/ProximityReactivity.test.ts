import { describe, expect, it } from 'vitest';
import { getProximityEffectsForScene } from './ProximityReactivity';

describe('street_night proximity effects', () => {
  it('reacts to the actual lamp, not to removed neon signage', () => {
    const effects = getProximityEffectsForScene('street_night');
    const ids = effects.map(({ id }) => id);

    expect(ids).toContain('street_lamp_hum');
    expect(ids).not.toContain('street_neon_flicker');
  });
});
