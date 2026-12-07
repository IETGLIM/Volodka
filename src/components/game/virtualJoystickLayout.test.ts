import { describe, expect, it } from 'vitest';
import { UI_LAYERS } from '@/shared/constants/uiLayers';
import { getVirtualJoystickLayerZIndex } from './virtualJoystickLayout';

describe('getVirtualJoystickLayerZIndex', () => {
  it('keeps the full-screen floating hit layer below HUD and narrative overlays', () => {
    const zIndex = getVirtualJoystickLayerZIndex(true);

    expect(zIndex).toBeLessThan(UI_LAYERS.HUD);
    expect(zIndex).toBeLessThan(UI_LAYERS.DIALOGUE);
    expect(zIndex).toBeLessThan(UI_LAYERS.PANEL);
  });

  it('keeps the fixed joystick on the standard mobile-controls layer', () => {
    expect(getVirtualJoystickLayerZIndex(false)).toBe(UI_LAYERS.MOBILE_CONTROLS);
  });
});
