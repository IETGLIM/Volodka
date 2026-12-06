import { useEffect, useState } from 'react';

/**
 * Whether the current browser can reasonably be operated by touch.
 *
 * Keep this capability check aligned with useMobileDetection: relying only on
 * `ontouchstart` / `maxTouchPoints` can hide the joystick on browsers that
 * expose a coarse primary pointer but report no touch points (common in
 * embedded/mobile browser modes and some hybrid-device configurations).
 *
 * SSR-safe: the server and first client render both start at false; capability
 * is detected after mount and refreshed when the input environment changes.
 */
function detectTouchCapability(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;

  const hasTouchEvents = 'ontouchstart' in window;
  const hasTouchPoints = navigator.maxTouchPoints > 0;
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  return hasTouchEvents || hasTouchPoints || hasCoarsePointer;
}

export function useTouchDevice(): boolean {
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    const update = () => setIsTouchDevice(detectTouchCapability());
    update();

    const coarsePointer = window.matchMedia?.('(pointer: coarse)');
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    if (coarsePointer?.addEventListener) {
      coarsePointer.addEventListener('change', update);
    } else {
      // Safari versions predating MediaQueryList.addEventListener.
      coarsePointer?.addListener?.(update);
    }

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      if (coarsePointer?.removeEventListener) {
        coarsePointer.removeEventListener('change', update);
      } else {
        coarsePointer?.removeListener?.(update);
      }
    };
  }, []);

  return isTouchDevice;
}
