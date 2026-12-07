/**
 * Central camera ownership — who drives camera.position each frame.
 * Priority (high → low): cutscene > wakeUp/timeline > cinematicFreeze > transition > followCamera
 */

export type CameraOwner =
  | 'followCamera'
  | 'wakeUp'
  | 'timeline'
  | 'cutscene'
  | 'transition'
  | 'cinematicFreeze';

const OWNER_PRIORITY: Record<CameraOwner, number> = {
  cutscene: 5,
  wakeUp: 4,
  timeline: 4,
  cinematicFreeze: 3,
  transition: 2,
  followCamera: 1,
};

// Keep pre-empted owners active so they can resume when a higher-priority
// cinematic owner releases the camera. A denied acquisition is deliberately
// not registered: it must not unexpectedly become active later.
const activeOwners = new Set<CameraOwner>(['followCamera']);

export function getCameraOwner(): CameraOwner {
  let winner: CameraOwner = 'followCamera';
  let winnerPriority = OWNER_PRIORITY.followCamera;

  // >= preserves the established "latest equal-priority acquisition wins"
  // behavior while allowing the previous owner to resume after release.
  for (const owner of activeOwners) {
    if (OWNER_PRIORITY[owner] >= winnerPriority) {
      winner = owner;
      winnerPriority = OWNER_PRIORITY[owner];
    }
  }

  return winner;
}

export function acquireCameraOwnership(owner: CameraOwner): boolean {
  const currentOwner = getCameraOwner();

  if (activeOwners.has(owner)) {
    if (currentOwner === owner) return true;
    if (OWNER_PRIORITY[owner] < OWNER_PRIORITY[currentOwner]) return false;

    // Equal-priority owners use latest acquisition as the tie-breaker.
    activeOwners.delete(owner);
    activeOwners.add(owner);
    return true;
  }

  if (OWNER_PRIORITY[owner] < OWNER_PRIORITY[currentOwner]) {
    return false;
  }

  activeOwners.add(owner);
  return true;
}

export function releaseCameraOwnership(owner: CameraOwner): void {
  if (owner === 'followCamera') return;
  activeOwners.delete(owner);
}

export function canWriteCamera(owner: CameraOwner): boolean {
  return getCameraOwner() === owner;
}

export function isCameraOwnedBy(owner: CameraOwner): boolean {
  return getCameraOwner() === owner;
}

/** True when FollowCamera should skip its useFrameTick (external owner driving). */
export function shouldFollowCameraYield(): boolean {
  return !canFollowCameraDriveFrame();
}

/** FollowCamera drives cutscene/transition/cinematicFreeze/followCamera; wakeUp is external. */
export function canFollowCameraDriveFrame(): boolean {
  const owner = getCameraOwner();
  switch (owner) {
    case 'followCamera':
    case 'cutscene':
    case 'transition':
    case 'cinematicFreeze':
      return true;
    case 'wakeUp':
    case 'timeline':
      return false;
    default: {
      const _exhaustive: never = owner;
      return _exhaustive;
    }
  }
}

/** @deprecated Use acquireCameraOwnership */
export function registerCameraOwner(owner: CameraOwner): void {
  acquireCameraOwnership(owner);
}

/** @deprecated Use releaseCameraOwnership */
export function releaseCameraOwner(owner: CameraOwner): void {
  releaseCameraOwnership(owner);
}

/** Test helper — reset module state between unit tests. */
export function resetCameraOwnershipForTests(): void {
  activeOwners.clear();
  activeOwners.add('followCamera');
}
