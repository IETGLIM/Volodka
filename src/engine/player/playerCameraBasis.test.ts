import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { setCameraRelativeMovementBasis } from './playerCameraBasis';

describe('setCameraRelativeMovementBasis', () => {
  const up = new Vector3(0, 1, 0);

  it('maps forward and right correctly when first-person looks along +Z', () => {
    const forward = new Vector3();
    const right = new Vector3();

    setCameraRelativeMovementBasis(0, true, forward, right, up);

    expect(forward.x).toBeCloseTo(0);
    expect(forward.z).toBeCloseTo(1);
    expect(right.x).toBeCloseTo(1);
    expect(right.z).toBeCloseTo(0);
  });

  it('keeps the same world movement basis when third-person orbit yaw is behind the actor', () => {
    const forward = new Vector3();
    const right = new Vector3();

    setCameraRelativeMovementBasis(Math.PI, false, forward, right, up);

    expect(forward.x).toBeCloseTo(0);
    expect(forward.z).toBeCloseTo(1);
    expect(right.x).toBeCloseTo(1);
    expect(right.z).toBeCloseTo(0);
  });

  it('rotates right with the camera heading', () => {
    const forward = new Vector3();
    const right = new Vector3();

    setCameraRelativeMovementBasis(Math.PI / 2, true, forward, right, up);

    expect(forward.x).toBeCloseTo(1);
    expect(forward.z).toBeCloseTo(0);
    expect(right.x).toBeCloseTo(0);
    expect(right.z).toBeCloseTo(-1);
  });
});
