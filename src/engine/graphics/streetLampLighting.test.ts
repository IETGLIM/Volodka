import { describe, expect, it } from 'vitest';
import {
  getStreetLampIntensity,
  STREET_LAMP_BASE_POSITION,
  STREET_LAMP_HEAD_HEIGHT,
  STREET_LAMP_HEAD_POSITION,
  STREET_LAMP_PRACTICAL_INTENSITY,
  STREET_LAMP_RAY_COLOR,
  STREET_LAMP_SHAFT_HEIGHT,
  STREET_LAMP_SHAFT_POSITION,
} from './streetLampLighting';

describe('street lamp lighting rig', () => {
  it('keeps the light, shaft and authored lamp on one world-space anchor', () => {
    expect(STREET_LAMP_HEAD_POSITION[0]).toBe(STREET_LAMP_BASE_POSITION[0]);
    expect(STREET_LAMP_HEAD_POSITION[2]).toBe(STREET_LAMP_BASE_POSITION[2]);
    expect(STREET_LAMP_SHAFT_POSITION[0]).toBe(STREET_LAMP_BASE_POSITION[0]);
    expect(STREET_LAMP_SHAFT_POSITION[2]).toBe(STREET_LAMP_BASE_POSITION[2]);
    expect(STREET_LAMP_SHAFT_POSITION[1] + STREET_LAMP_SHAFT_HEIGHT / 2)
      .toBeCloseTo(STREET_LAMP_HEAD_HEIGHT, 8);
    expect(STREET_LAMP_SHAFT_POSITION[1] - STREET_LAMP_SHAFT_HEIGHT / 2)
      .toBeCloseTo(0, 8);
    expect(STREET_LAMP_RAY_COLOR).toBe('#d6a06a');
  });

  it('keeps the sodium practical stable and finite over time', () => {
    const samples = Array.from({ length: 401 }, (_, index) =>
      getStreetLampIntensity(index * 0.05),
    );
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(Math.min(...samples)).toBeGreaterThan(STREET_LAMP_PRACTICAL_INTENSITY * 0.75);
    expect(Math.max(...samples)).toBeLessThan(STREET_LAMP_PRACTICAL_INTENSITY);
    expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(0.05);
    expect(getStreetLampIntensity(Number.NaN)).toBeCloseTo(getStreetLampIntensity(0), 8);
  });
});
