import { expect, test } from '@playwright/test';
import {
  advancePastAct1WakePrologue,
  e2eBridge,
  startNewGameFromMenu,
  waitForExplorationInputReady,
  waitForMenuReady,
} from './helpers';

type TouchPoint = {
  id: number;
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  force: number;
};

function touchPoint(id: number, x: number, y: number): TouchPoint {
  return { id, x, y, radiusX: 4, radiusY: 4, force: 1 };
}

test.describe('Mobile portrait controls', () => {
  test('left-thumb movement remains active during a second touch', async ({ page, context }) => {
    test.setTimeout(180_000);
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    // The new-game route intentionally keeps the authored film playable.
    // This controls test exercises gameplay input, so use the real Skip action
    // before advancing through the Act I wake handoff.
    const prologueFilm = page.getByTestId('prologue-film');
    await expect(prologueFilm).toBeVisible({ timeout: 20_000 });
    await page.getByTestId('prologue-skip').click();
    await expect(prologueFilm).not.toBeVisible({ timeout: 15_000 });

    await advancePastAct1WakePrologue(page);
    await waitForExplorationInputReady(page);

    // HUD visibility can precede the final camera handoff by a few frames.
    // The camera correctly ignores touch while a cinematic timeline owns it.
    // Wait for the live input contract to confirm free exploration before
    // measuring the independent right-thumb camera gesture.
    await page.waitForFunction(
      () => {
        const diagnostics = window.__volodka_e2e?.getInputDiagnostics?.();
        return Boolean(
          diagnostics
          && diagnostics.gamePhase === 'exploration'
          && !diagnostics.timelineActive
          && !diagnostics.cinematicHoldActive
          && diagnostics.movementLockReasons.length === 0
        );
      },
      null,
      { timeout: 30_000 },
    );

    const viewport = await page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
    }));
    expect(viewport.height, 'Mobile test must run in portrait orientation').toBeGreaterThan(viewport.width);
    const movementMode = await page.evaluate(() => window.__volodka_e2e?.getMovementMode?.());
    expect(movementMode).toBe('kcc');

    const joystick = page.getByTestId('virtual-joystick');
    await expect(joystick).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('mobile-action-buttons')).toBeVisible();

    const joystickBox = await joystick.boundingBox();
    const floatingLayer = page.getByTestId('virtual-joystick-floating-layer');
    const floatingLayerBox = await floatingLayer.boundingBox();
    const canvasBox = await page.locator('[data-game-canvas] canvas[data-engine]').boundingBox();
    expect(joystickBox).toBeTruthy();
    expect(canvasBox).toBeTruthy();

    // Floating mode captures touches across the left half of the screen.
    // The visible slider is only a visual base (initially parked at 0,0), so
    // its bounding-box center is not a valid gameplay touch point.
    const leftX = floatingLayerBox
      ? floatingLayerBox.x + floatingLayerBox.width * 0.52
      : joystickBox!.x + joystickBox!.width / 2;
    const leftY = floatingLayerBox
      ? floatingLayerBox.y + floatingLayerBox.height * 0.70
      : joystickBox!.y + joystickBox!.height / 2;
    const cameraTouchPoint = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-game-canvas] canvas[data-engine]',
      );
      if (!canvas) return null;
      const bounds = canvas.getBoundingClientRect();
      const xRatios = [0.88, 0.78, 0.94, 0.68];
      const yRatios = [0.62, 0.52, 0.72, 0.38, 0.28];
      for (const yRatio of yRatios) {
        for (const xRatio of xRatios) {
          const x = bounds.left + bounds.width * xRatio;
          const y = bounds.top + bounds.height * yRatio;
          if (document.elementFromPoint(x, y) === canvas) {
            return { x, y, target: 'canvas' as const };
          }
        }
      }
      return null;
    });
    expect(
      cameraTouchPoint,
      'The right-thumb camera probe must land on the real WebGL canvas, not an overlay',
    ).not.toBeNull();
    const rightX = cameraTouchPoint!.x;
    const rightY = cameraTouchPoint!.y;

    await page.evaluate(() => {
      type TouchProbe = {
        type: string;
        touches: Array<{ id: number; x: number; y: number; target: string }>;
        changed: Array<{ id: number; x: number; y: number; target: string }>;
      };
      const targetName = (target: EventTarget | null) => {
        if (!(target instanceof Element)) return String(target);
        return [
          target.tagName.toLowerCase(),
          target.id ? `#${target.id}` : '',
          typeof target.className === 'string' && target.className
            ? `.${target.className.trim().split(/\\s+/).join('.')}`
            : '',
          target.hasAttribute('data-exploration-ui') ? '[data-exploration-ui]' : '',
        ].join('');
      };
      const probe: TouchProbe[] = [];
      const capture = (event: TouchEvent) => {
        const serialize = (touch: Touch) => ({
          id: touch.identifier,
          x: touch.clientX,
          y: touch.clientY,
          target: targetName(touch.target),
        });
        probe.push({
          type: event.type,
          touches: Array.from(event.touches, serialize),
          changed: Array.from(event.changedTouches, serialize),
        });
      };
      window.addEventListener('touchstart', capture, true);
      window.addEventListener('touchmove', capture, true);
      window.addEventListener('touchend', capture, true);
      (window as typeof window & { __mobileTouchProbe?: TouchProbe[] }).__mobileTouchProbe = probe;
    });

    const beforePosition = await e2eBridge.getPlayerPosition(page);
    const beforeCameraHeading = await e2eBridge.getCameraHeading(page);
    // Four cardinal probes can return the actor near the starting point.
    // Track the greatest live displacement instead of measuring only the
    // final net position (which would incorrectly cancel a valid square path).
    let maxMovedDistance = 0;

    const cdp = await context.newCDPSession(page);
    try {
      // First finger owns the floating left-half movement zone.
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [touchPoint(1, leftX, leftY)],
      });
      await page.waitForTimeout(100);

      // Second finger lands on the canvas right half and owns camera look.
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          touchPoint(1, leftX, leftY),
          touchPoint(2, rightX, rightY),
        ],
      });
      await page.waitForTimeout(100);

      // Move both fingers in the same frame while the second touch remains
      // on the canvas. Probe four analog directions while it is held there.
      // moving. This avoids making the test depend on which side of the
      // authored spawn happens to be unobstructed by furniture.
      const directions = [
        [0, -28],
        [28, 0],
        [0, 28],
        [-28, 0],
      ] as const;
      for (let index = 0; index < directions.length; index += 1) {
        const [dx, dy] = directions[index];
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            touchPoint(1, leftX + dx, leftY + dy),
            touchPoint(2, rightX + (index + 1) * 18, rightY + 4),
          ],
        });
        await page.waitForTimeout(350);
        const samplePosition = await e2eBridge.getPlayerPosition(page);
        maxMovedDistance = Math.max(
          maxMovedDistance,
          Math.hypot(
            samplePosition.x - beforePosition.x,
            samplePosition.z - beforePosition.z,
          ),
        );
      }
      const afterCameraHeading = await e2eBridge.getCameraHeading(page);
      const cameraYawDelta = Math.atan2(
        Math.sin(afterCameraHeading.yaw - beforeCameraHeading.yaw),
        Math.cos(afterCameraHeading.yaw - beforeCameraHeading.yaw),
      );
      const inputDiagnostics = await page.evaluate(
        () => window.__volodka_e2e?.getInputDiagnostics?.(),
      );
      const touchProbe = await page.evaluate(
        () => (window as typeof window & { __mobileTouchProbe?: unknown[] }).__mobileTouchProbe ?? [],
      );
      expect(
        Math.abs(cameraYawDelta),
        `The second touch must rotate the live camera while the left joystick remains active. Input state: ${JSON.stringify(inputDiagnostics)}. Touch events: ${JSON.stringify(touchProbe)}`,
      ).toBeGreaterThan(0.02);

      expect(
        inputDiagnostics?.joystick.active,
        `Touch must activate the joystick. Diagnostics: ${JSON.stringify(inputDiagnostics)}`,
      ).toBe(true);
      expect(
        inputDiagnostics?.controlsWritable,
        `Virtual controls must be writable after wake handoff. Diagnostics: ${JSON.stringify(inputDiagnostics)}`,
      ).toBe(true);
      expect(
        Math.max(
          inputDiagnostics?.virtualControls.forward ?? 0,
          inputDiagnostics?.virtualControls.backward ?? 0,
          inputDiagnostics?.virtualControls.left ?? 0,
          inputDiagnostics?.virtualControls.right ?? 0,
        ),
        `Joystick axes must reach the shared controls bridge. Diagnostics: ${JSON.stringify(inputDiagnostics)}`,
      ).toBeGreaterThan(0.1);
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
    }

    await page.waitForTimeout(350);
    const afterPosition = await e2eBridge.getPlayerPosition(page);

    const netDisplacement = Math.hypot(
      afterPosition.x - beforePosition.x,
      afterPosition.z - beforePosition.z,
    );
    const movedDistance = Math.max(maxMovedDistance, netDisplacement);
    expect(movedDistance, 'Left touch must move the player through the live KCC path').toBeGreaterThan(0.12);
  });
});
