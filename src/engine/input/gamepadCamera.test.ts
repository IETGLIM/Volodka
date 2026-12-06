import { afterEach, describe, expect, it } from 'vitest';
import {
  applyPendingGamepadOrbit,
  setPendingGamepadOrbit,
} from './gamepadCamera';
import type { GamepadFrame } from './gamepad';

const frame = (overrides: Partial<GamepadFrame> = {}): GamepadFrame => ({
  connected: true,
  index: 0,
  id: 'test-pad',
  leftStick: { x: 0, y: 0 },
  rightStick: { x: 0, y: 0 },
  buttons: [],
  lt: 0,
  rt: 0,
  ...overrides,
});

describe('gamepad camera zoom', () => {
  afterEach(() => setPendingGamepadOrbit(null));

  it('uses distance zoom in third person', () => {
    const yaw = { current: 0 };
    const pitch = { current: 0.3 };
    const distance = { current: 3 };
    const interactionDistance = { current: 3 };
    const fov = { current: 74 };
    setPendingGamepadOrbit(frame({ lt: 1 }));

    applyPendingGamepadOrbit(yaw, pitch, distance, interactionDistance, 1 / 60, { current: false }, fov);

    expect(distance.current).toBeGreaterThan(3);
    expect(fov.current).toBe(74);
  });

  it('uses FOV zoom in first person', () => {
    const yaw = { current: 0 };
    const pitch = { current: 0 };
    const distance = { current: 0 };
    const interactionDistance = { current: 0 };
    const fov = { current: 74 };
    setPendingGamepadOrbit(frame({ lt: 1 }));

    applyPendingGamepadOrbit(yaw, pitch, distance, interactionDistance, 1 / 60, { current: true }, fov);

    expect(fov.current).toBeLessThan(74);
    expect(distance.current).toBe(0);
  });
});
