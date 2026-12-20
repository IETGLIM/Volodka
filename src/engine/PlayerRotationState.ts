/**
 * Live presentation mirrors for HUD (Compass / MiniMap).
 *
 * AAA ownership:
 * - Body yaw: PhysicsPlayer locomotion → livePlayerRotationRef → sharedPlayerRotationRef
 * - Look yaw: FollowCamera → sharedCameraYawRef (TP: independent of body)
 * - Position: finalizePlayerFrame → livePlayerPositionRef → sharedPlayerPositionRef
 * - Store exploration.playerPosition/Rotation: transitions / cinematics / save only
 */

export const sharedPlayerRotationRef: { current: number } = { current: Math.PI };

/** Live world position mirror — do not write from React store selectors. */
export const sharedPlayerPositionRef: {
  current: { x: number; y: number; z: number };
} = { current: { x: 0, y: 0, z: 0 } };

/** Camera yaw (horizontal look) — used for FPS interaction targeting. */
export const sharedCameraYawRef: { current: number } = { current: Math.PI };

/** Player crouch state — written by playerMainMovement, read by camera strategies. */
export const sharedPlayerCrouchRef: { current: boolean } = { current: false };

/** Player block state (RMB) — written by input, read by camera/movement. */
export const sharedPlayerBlockRef: { current: boolean } = { current: false };


/** Camera projection mode mirrored for deterministic camera-relative locomotion. */
export const sharedCameraFirstPersonRef: { current: boolean } = { current: false };

/**
 * Interaction target direction must follow the actual aim direction:
 * first person uses camera look; third person uses the character's body yaw.
 * Orbit yaw is not the direction the avatar is facing in third-person mode.
 */
export function getInteractionTargetYaw(): number {
  return sharedCameraFirstPersonRef.current
    ? sharedCameraYawRef.current
    : sharedPlayerRotationRef.current;
}
