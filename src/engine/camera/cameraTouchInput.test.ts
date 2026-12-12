/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  areCameraPinchTouches,
  isCameraLookTouch,
  type CameraTouchPoint,
} from './cameraTouchInput';

function createCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
    x: 10,
    y: 20,
    left: 10,
    top: 20,
    right: 410,
    bottom: 620,
    width: 400,
    height: 600,
    toJSON: () => ({}),
  } as DOMRect);
  document.body.appendChild(canvas);
  return canvas;
}

function touch(x: number, y: number, target: Element): CameraTouchPoint {
  return { clientX: x, clientY: y, target };
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('camera touch ownership', () => {
  it('accepts camera orbit only in the right half of the live canvas', () => {
    const canvas = createCanvas();
    expect(isCameraLookTouch(touch(300, 320, canvas), canvas)).toBe(true);
    expect(isCameraLookTouch(touch(150, 320, canvas), canvas)).toBe(false);
    expect(isCameraLookTouch(touch(300, 10, canvas), canvas)).toBe(false);
  });

  it('does not mistake a left movement-zone touch for a camera pinch finger', () => {
    const canvas = createCanvas();
    const movementLayer = document.createElement('div');
    movementLayer.setAttribute('data-exploration-ui', '');
    document.body.appendChild(movementLayer);

    expect(
      areCameraPinchTouches(
        touch(150, 420, movementLayer),
        touch(300, 320, canvas),
        canvas,
      ),
    ).toBe(false);
    // Even if browser retargeting reports body/canvas for the left touch,
    // the coordinate contract still prevents it from becoming a pinch.
    expect(
      areCameraPinchTouches(
        touch(150, 420, document.body),
        touch(300, 320, canvas),
        canvas,
      ),
    ).toBe(false);
  });

  it('keeps pinch-zoom available when both fingers start in camera-look space', () => {
    const canvas = createCanvas();
    expect(
      areCameraPinchTouches(
        touch(270, 300, canvas),
        touch(360, 330, canvas),
        canvas,
      ),
    ).toBe(true);
  });

  it('does not start a pinch over a right-side HUD control', () => {
    const canvas = createCanvas();
    const button = document.createElement('button');
    document.body.appendChild(button);

    expect(
      areCameraPinchTouches(
        touch(300, 320, button),
        touch(360, 330, canvas),
        canvas,
      ),
    ).toBe(false);
  });
});
