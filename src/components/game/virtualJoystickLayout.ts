import { UI_LAYERS } from '@/shared/constants/uiLayers';

/**
 * The floating joystick owns a full left-half touch surface. Keep that
 * transparent hit layer below all interactive HUD/dialogue layers so it
 * cannot swallow taps intended for narrative choices or HUD controls.
 * Fixed mode only exposes the visible pad's own hit target and can retain
 * the normal mobile-controls layer.
 */
export function getVirtualJoystickLayerZIndex(floating: boolean): number {
  return floating ? UI_LAYERS.HUD - 1 : UI_LAYERS.MOBILE_CONTROLS;
}
