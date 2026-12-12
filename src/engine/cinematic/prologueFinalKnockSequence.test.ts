import { describe, expect, it } from 'vitest';
import {
  getPrologueFinalKnockPulse,
  PROLOGUE_FINAL_KNOCK_OFFSETS_MS,
  PROLOGUE_FINAL_KNOCK_INTENSITIES,
} from './prologueFinalKnockSequence';

describe('prologue final knock sequence', () => {
  it('defines exactly three strikes whose physical intensity escalates', () => {
    expect(PROLOGUE_FINAL_KNOCK_OFFSETS_MS).toEqual([320, 610, 900]);
    expect(PROLOGUE_FINAL_KNOCK_INTENSITIES).toEqual([0.62, 0.78, 1]);
    expect(PROLOGUE_FINAL_KNOCK_INTENSITIES[0]).toBeLessThan(PROLOGUE_FINAL_KNOCK_INTENSITIES[1]);
    expect(PROLOGUE_FINAL_KNOCK_INTENSITIES[1]).toBeLessThan(PROLOGUE_FINAL_KNOCK_INTENSITIES[2]);
  });

  it('does not react before the first strike and decays after the final one', () => {
    expect(getPrologueFinalKnockPulse(319)).toBe(0);
    expect(getPrologueFinalKnockPulse(900 + 361)).toBe(0);
  });

  it('creates a measurable transient and gives the final strike the greatest weight', () => {
    const firstStrike = getPrologueFinalKnockPulse(320 + 24);
    const finalStrike = getPrologueFinalKnockPulse(900 + 24);

    expect(firstStrike).toBeGreaterThan(0);
    expect(finalStrike).toBeGreaterThan(firstStrike);
    expect(finalStrike).toBeLessThanOrEqual(1);
  });

  it('ignores invalid elapsed times', () => {
    expect(getPrologueFinalKnockPulse(-1)).toBe(0);
    expect(getPrologueFinalKnockPulse(Number.NaN)).toBe(0);
    expect(getPrologueFinalKnockPulse(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
