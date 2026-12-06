import { Object3D } from 'three';
import { measureGltfBounds } from '@/engine/assets/gltfScale';

/** Legacy Khronos exports before root 0.01 normalization (~100+ unit extent). */
export const FULL_BODY_INTERIM_MIN_HEIGHT_UNITS = 8;
/** Meter-normalized full-body interim (Soldier.glb ≈ 1.8 m max axis). */
export const FPS_METER_FULL_BODY_MIN_EXTENT_M = 1.4;
/** Scale for procedural finger coords authored in legacy Khronos space. */
export const FPS_PROCEDURAL_RIG_SCALE = 0.012;

export interface FpsArmsPresentation {
  proceduralOnly: boolean;
  glbScale: number;
  fingerScale: number;
}

export function rigHasTorsoBones(scene: Object3D): boolean {
  let found = false;
  scene.traverse((obj) => {
    const n = obj.name.toLowerCase();
    if (n.includes('hips') || n.includes('spine')) found = true;
  });
  return found;
}

/**
 * Keep the dedicated meter-scale CC0 arm viewmodel visible even though its
 * fingers are part of one skinned mesh. Hide only the known full-body Soldier
 * interim or legacy centimetre-scale exports.
 */
export function resolveFpsArmsPresentation(scene: Object3D): FpsArmsPresentation {
  scene.updateWorldMatrix(true, true);
  const bounds = measureGltfBounds(scene);
  const maxExtent = Math.max(bounds.size.x, bounds.size.y, bounds.size.z);
  const legacyCentimeter = maxExtent > FULL_BODY_INTERIM_MIN_HEIGHT_UNITS;
  const fullBodyMeterInterim =
    !legacyCentimeter &&
    maxExtent >= FPS_METER_FULL_BODY_MIN_EXTENT_M &&
    rigHasTorsoBones(scene);
  // Do not infer a bad/placeholder rig from mesh names: proper first-person
  // assets often combine all fingers into one skinned mesh. Reject only the
  // known full-body interim or legacy centimetre-scale exports.
  const proceduralOnly = legacyCentimeter || fullBodyMeterInterim;
  const glbScale = legacyCentimeter ? FPS_PROCEDURAL_RIG_SCALE : 1;

  return {
    proceduralOnly,
    glbScale,
    fingerScale: FPS_PROCEDURAL_RIG_SCALE,
  };
}

/** Prefer a named side-specific viewmodel clip before a generic action fallback. */
export function resolveFpsArmClipName(
  names: readonly string[],
  preferredName: string,
  fallbackPattern: RegExp,
): string | null {
  const preferred = names.find((name) => name.toLowerCase() === preferredName.toLowerCase());
  return preferred ?? names.find((name) => fallbackPattern.test(name)) ?? null;
}
