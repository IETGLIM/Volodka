import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  CHAIR_FACING_DESK_YAW,
  CHAIR_POSITION,
  facingYBetween,
  facingYFromDirection,
} from './wakeUpCinematic';

describe('wakeUpCinematic facing helpers', () => {
  it('faces -Z when moving along -Z', () => {
    expect(facingYFromDirection(0, -1)).toBeCloseTo(Math.PI, 5);
  });

  it('faces +Z when moving along +Z', () => {
    expect(facingYFromDirection(0, 1)).toBeCloseTo(0, 5);
  });

  it('faces the workstation from the canonical seated actor anchor', () => {
    const deskDirection = new THREE.Vector3(0, 0, -2.5);
    const facing = facingYBetween(CHAIR_POSITION, deskDirection);
    expect(facing).toBeCloseTo(CHAIR_FACING_DESK_YAW, 5);
    expect(CHAIR_POSITION.z).toBeCloseTo(-2.03, 2);
  });

  // Regression: yaw must match +Z-facing models with FORWARD_OFFSET=0
  // (CesiumPlayerModel / ProceduralPlayerModelLite / playerMainMovement).
  it('faces +X correctly when moving along +X (not backwards)', () => {
    const facing = facingYFromDirection(1, 0);
    const forwardX = Math.sin(facing);
    const forwardZ = Math.cos(facing);
    expect(forwardX).toBeGreaterThan(0.99);
    expect(Math.abs(forwardZ)).toBeLessThan(0.01);
  });

  it('faces -X correctly when moving along -X (not backwards)', () => {
    const facing = facingYFromDirection(-1, 0);
    const forwardX = Math.sin(facing);
    expect(forwardX).toBeLessThan(-0.99);
  });
});
