/* ─── Brief hold on virtual movement axes — smooths touch input glitches ─── */

import type { VirtualControls } from '@/hooks/useGamePhysics';

const MOVEMENT_AXES: (keyof VirtualControls)[] = [
  'forward',
  'backward',
  'left',
  'right',
  'jump',
];

const HOLD_SEC = 0.1;

interface HeldInputSample {
  time: number;
  value: number;
}

/** Last non-zero analog samples, retained briefly across touch event gaps. */
export type VirtualHoldTimes = Partial<Record<keyof VirtualControls, HeldInputSample>>;

/**
 * Keep the last actual analog values briefly after release to absorb 1–2 frame
 * touch drops. Never promote a partial stick deflection to a full-strength 1.
 */
export function sampleHeldVirtualControls(
  virtual: VirtualControls | undefined,
  clockTime: number,
  lastActive: VirtualHoldTimes,
): VirtualControls | undefined {
  if (!virtual) return undefined;

  const sampled = { ...virtual };
  let heldMove = false;

  for (const key of MOVEMENT_AXES) {
    const value = virtual[key];
    if (value > 0) {
      lastActive[key] = { time: clockTime, value };
      if (key !== 'jump') heldMove = true;
      continue;
    }

    const previous = lastActive[key];
    const heldValue = previous && clockTime - previous.time < HOLD_SEC
      ? previous.value
      : 0;
    sampled[key] = heldValue;
    if (key !== 'jump' && heldValue > 0) heldMove = true;
  }

  // A fresh input on the opposite side of an axis is an intentional
  // direction change, not a dropped touch event. Do not let the 100 ms hold
  // keep the previous direction active and cancel or dilute the new one.
  if (virtual.forward > 0 && virtual.backward <= 0) sampled.backward = 0;
  else if (virtual.backward > 0 && virtual.forward <= 0) sampled.forward = 0;
  if (virtual.left > 0 && virtual.right <= 0) sampled.right = 0;
  else if (virtual.right > 0 && virtual.left <= 0) sampled.left = 0;

  if (virtual.moveMagnitude > 0) {
    lastActive.moveMagnitude = { time: clockTime, value: virtual.moveMagnitude };
  } else {
    const previousMagnitude = lastActive.moveMagnitude;
    sampled.moveMagnitude = previousMagnitude && clockTime - previousMagnitude.time < HOLD_SEC
      ? previousMagnitude.value
      : 0;
  }

  // Some touch providers report axis values but briefly drop the aggregate
  // magnitude. Preserve the prior analog magnitude during that same hold.
  if (heldMove && sampled.moveMagnitude <= 0) {
    sampled.moveMagnitude = Math.min(1, Math.hypot(
      sampled.forward - sampled.backward,
      sampled.right - sampled.left,
    ));
    if (sampled.moveMagnitude <= 0) {
      sampled.moveMagnitude = Math.max(
        sampled.forward,
        sampled.backward,
        sampled.left,
        sampled.right,
      );
    }
  }

  return sampled;
}
