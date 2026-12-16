import { describe, it, expect, vi } from 'vitest';
import type { RapierCollider, RapierRigidBody } from '@react-three/rapier';
import type { RapierCharacterController } from '@/engine/physics/rapierTypes';
import {
  MAX_PHYSICS_DT,
  MAX_PHYSICS_STEPS,
  RAPIER_PHYSICS_TIMESTEP,
  computeKccMovementSubstepped,
  getPhysicsSubstepCount,
} from './physicsSubstep';

describe('physicsSubstep', () => {
  it('aligns KCC max step with Rapier physics timestep', () => {
    expect(MAX_PHYSICS_DT).toBeGreaterThanOrEqual(RAPIER_PHYSICS_TIMESTEP);
    expect(MAX_PHYSICS_DT / RAPIER_PHYSICS_TIMESTEP).toBeCloseTo(2, 5);
  });

  it('uses a single step at 60fps', () => {
    expect(getPhysicsSubstepCount(1 / 60)).toBe(1);
  });

  it('sub-steps when delta exceeds MAX_PHYSICS_DT', () => {
    expect(getPhysicsSubstepCount(0.05)).toBe(2);
    expect(getPhysicsSubstepCount(MAX_PHYSICS_DT * 2)).toBe(2);
  });

  it('caps sub-steps to avoid spiral of death', () => {
    expect(getPhysicsSubstepCount(1)).toBe(MAX_PHYSICS_STEPS);
    expect(getPhysicsSubstepCount(0.2)).toBe(MAX_PHYSICS_STEPS);
  });

  it('publishes the collision-resolved pose as the next kinematic target', () => {
    const position = { x: 1, y: 2, z: 3 };
    const setNextKinematicTranslation = vi.fn((_target: typeof position) => undefined);
    const rb = {
      translation: () => ({ ...position }),
      setTranslation: (next: typeof position) => Object.assign(position, next),
      setNextKinematicTranslation,
    } as unknown as RapierRigidBody;
    const controller = {
      computeColliderMovement: vi.fn(),
      computedMovement: () => ({ x: 0.1, y: 0, z: -0.2 }),
      computedGrounded: () => true,
      numComputedCollisions: () => 0,
    } as unknown as RapierCharacterController;

    const result = computeKccMovementSubstepped(
      controller,
      {} as RapierCollider,
      rb,
      { x: 0.2, y: 0, z: -0.4 },
      0.05,
    );

    expect(result.actualDisplacement).toEqual({ x: 0.2, y: 0, z: -0.4 });
    expect(setNextKinematicTranslation).toHaveBeenCalledOnce();
    const [target] = setNextKinematicTranslation.mock.calls[0] ?? [];
    expect(target.x).toBeCloseTo(1.2, 10);
    expect(target.y).toBeCloseTo(2, 10);
    expect(target.z).toBeCloseTo(2.6, 10);
  });
});
