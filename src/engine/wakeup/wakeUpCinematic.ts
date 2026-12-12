/**
 * Shared workstation handoff anchors and cinematic camera interpolation.
 * The legacy bed → rise → walk choreography has been removed; the authored
 * intro timeline owns the only opening sequence.
 */

import { PerspectiveCamera, Vector3 } from 'three';
import { PLAYER_METRIC } from '@/config/metricScaleCoherence';

// Actor root/feet anchor for the authored seated Mixamo pose. The retargeted
// Hips offset places the pelvis at the chair centre z=-1.7; the feet remain
// on the floor just in front of the desk rather than floating in front of it.
export const CHAIR_POSITION = new Vector3(0.0, 0.01, -2.03);
/** Canonical avatar yaw: the rig faces +Z at 0, so the desk at -Z is Math.PI. */
export const CHAIR_FACING_DESK_YAW = Math.PI;
/**
 * Standing KCC root after the authored chair exit. The seated Mixamo root is
 * embedded in the workstation furniture footprint; the actor walks here
 * during the final camera handoff before physics ownership is released.
 */
export const WORKSTATION_EXPLORATION_POSITION = new Vector3(0.0, 0.01, -0.75);

/** Third-person handoff: full-body framing from the room side, clear of the desk. */
export const DESK_EXPLORATION_CAM = {
  position: new Vector3(0.0, 2.45, 2.75),
  lookAt: new Vector3(0, 1.1, WORKSTATION_EXPLORATION_POSITION.z),
  fov: 56,
};

export interface WakeCameraWaypoint {
  position: Vector3;
  lookAt: Vector3;
  fov: number;
  duration: number;
  controlPoint?: Vector3;
}

export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/** Y rotation so a humanoid model (GLB / procedural lite facing +Z at yaw 0)
 * faces the movement direction (dx, dz). CesiumPlayerModel adds no extra π.
 */
export function facingYFromDirection(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

export function facingYBetween(from: Vector3, to: Vector3): number {
  return facingYFromDirection(to.x - from.x, to.z - from.z);
}

export function clampToVolodkaRoom(v: Vector3): Vector3 {
  v.x = Math.max(-2.3, Math.min(2.3, v.x));
  v.z = Math.max(-3.3, Math.min(3.3, v.z));
  v.y = Math.max(0.5, Math.min(2.8, v.y));
  return v;
}

function quadraticBezier(a: Vector3, c: Vector3, b: Vector3, t: number): Vector3 {
  const u = 1 - t;
  return new Vector3(
    u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    u * u * a.z + 2 * u * t * c.z + t * t * b.z,
  );
}

export function lerpWakeCamera(
  fromPos: Vector3,
  fromLook: Vector3,
  fromFov: number,
  wp: WakeCameraWaypoint,
  t: number,
  outPos: Vector3,
  outLook: Vector3,
  clampRoom?: boolean,
): number {
  const e = easeInOutCubic(t);
  if (wp.controlPoint) {
    outPos.copy(quadraticBezier(fromPos, wp.controlPoint, wp.position, e));
    const lookCtrl = new Vector3().lerpVectors(fromLook, wp.lookAt, 0.45);
    outLook.copy(quadraticBezier(fromLook, lookCtrl, wp.lookAt, e));
  } else {
    outPos.lerpVectors(fromPos, wp.position, e);
    outLook.lerpVectors(fromLook, wp.lookAt, e);
  }
  if (clampRoom) clampToVolodkaRoom(outPos);
  return fromFov + (wp.fov - fromFov) * e;
}

/** Blend a cinematic camera toward the workstation exploration camera. */
export function applyHandoffCamera(
  t: number,
  fromPos: Vector3,
  fromLook: Vector3,
  fromFov: number,
  camera: PerspectiveCamera,
  targetCam?: { position: Vector3; lookAt: Vector3; fov: number },
  clampRoom?: boolean,
): void {
  const dest = targetCam ?? DESK_EXPLORATION_CAM;
  const e = easeInOutCubic(t);
  camera.position.lerpVectors(fromPos, dest.position, e);
  if (clampRoom) clampToVolodkaRoom(camera.position);
  const look = new Vector3().lerpVectors(fromLook, dest.lookAt, e);
  camera.lookAt(look);
  camera.fov = fromFov + (dest.fov - fromFov) * e;
  camera.updateProjectionMatrix();
}
