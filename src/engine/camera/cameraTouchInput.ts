import { isCanvasAreaTarget } from '@/engine/input/domUtils';

export type CameraTouchPoint = Pick<Touch, 'clientX' | 'clientY' | 'target'>;

/**
 * A camera gesture belongs to the right half of the live game canvas.
 * DOM hit-testing alone is insufficient: transparent overlays and the
 * movement joystick can be retargeted to generic ancestors such as body.
 */
export function isCameraLookTouch(
  touch: CameraTouchPoint | null | undefined,
  canvas: HTMLCanvasElement | null,
): boolean {
  if (!touch || !canvas || !isCanvasAreaTarget(touch.target)) return false;
  const bounds = canvas.getBoundingClientRect();
  return (
    touch.clientX >= bounds.left + bounds.width * 0.5
    && touch.clientX <= bounds.right
    && touch.clientY >= bounds.top
    && touch.clientY <= bounds.bottom
  );
}

/** Pinch-zoom is reserved for two fingers that both begin in camera-look space. */
export function areCameraPinchTouches(
  first: CameraTouchPoint | null | undefined,
  second: CameraTouchPoint | null | undefined,
  canvas: HTMLCanvasElement | null,
): boolean {
  return isCameraLookTouch(first, canvas) && isCameraLookTouch(second, canvas);
}
