import { describe, expect, it } from 'vitest';
import {
  applyRadialDeadzone,
  DEFAULT_DEADZONE,
  stickToVirtualMovement,
  supportsGamepadCameraZoom,
} from './gamepad';

describe('applyRadialDeadzone', () => {
  it('returns zero inside the deadzone', () => {
    expect(applyRadialDeadzone(0.1, 0.1, DEFAULT_DEADZONE)).toEqual({ x: 0, y: 0 });
  });

  it('preserves direction outside the deadzone', () => {
    const { x, y } = applyRadialDeadzone(0.5, 0.5, DEFAULT_DEADZONE);
    expect(x).toBeCloseTo(y);
    expect(Math.hypot(x, y)).toBeGreaterThan(0);
  });

  it('zeros stick input when vector magnitude is inside the deadzone', () => {
    expect(applyRadialDeadzone(0.08, 0.08, DEFAULT_DEADZONE)).toEqual({ x: 0, y: 0 });
  });
});

describe('stickToVirtualMovement', () => {
  it('applies a responsive locomotion curve for partial stick deflection', () => {
    const move = stickToVirtualMovement({ x: 0, y: -0.5 });
    expect(move.forward).toBeGreaterThan(0.5);
    expect(move.moveMagnitude).toBeGreaterThan(0.5);
    expect(move.forward).toBeCloseTo(move.moveMagnitude);
  });

  it('preserves stick direction after the locomotion response curve', () => {
    const move = stickToVirtualMovement({ x: 0.3, y: -0.4 });
    expect(move.forward / move.right).toBeCloseTo(4 / 3);
  });
});


describe('supportsGamepadCameraZoom', () => {
  it('allows zoom in exploration and combat, independent of perspective', () => {
    expect(supportsGamepadCameraZoom('exploration')).toBe(true);
    expect(supportsGamepadCameraZoom('combat')).toBe(true);
  });

  it('keeps camera zoom locked in menu, intro, and cutscenes', () => {
    expect(supportsGamepadCameraZoom('menu')).toBe(false);
    expect(supportsGamepadCameraZoom('intro')).toBe(false);
    expect(supportsGamepadCameraZoom('cutscene')).toBe(false);
  });
});
