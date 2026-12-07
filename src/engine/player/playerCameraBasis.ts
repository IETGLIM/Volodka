import type { Vector3 } from 'three';

/**
 * Build a camera-relative movement basis.
 * Yaw follows the game's look convention: (sin(yaw), 0, cos(yaw)).
 * In third person the orbit yaw points from the actor toward the camera,
 * therefore locomotion forward is the opposite horizontal direction.
 */
export function setCameraRelativeMovementBasis(
  yaw: number,
  firstPerson: boolean,
  forward: Vector3,
  right: Vector3,
  up: Vector3,
): void {
  const forwardSign = firstPerson ? 1 : -1;
  forward.set(
    Math.sin(yaw) * forwardSign,
    0,
    Math.cos(yaw) * forwardSign,
  );
  right.crossVectors(up, forward).normalize();
}
