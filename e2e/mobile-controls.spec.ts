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
  test('left-thumb movement and right-thumb camera look work simultaneously', async ({ page, context }) => {
    test.setTimeout(180_000);
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);
    await advancePastAct1WakePrologue(page);
    await waitForExplorationInputReady(page);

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
    const canvasBox = await page.locator('canvas[data-engine]').boundingBox();
    expect(joystickBox).toBeTruthy();
    expect(canvasBox).toBeTruthy();

    const leftX = joystickBox!.x + joystickBox!.width / 2;
    const leftY = joystickBox!.y + joystickBox!.height / 2;
    const rightX = canvasBox!.x + canvasBox!.width * 0.76;
    const rightY = canvasBox!.y + canvasBox!.height * 0.46;

    const beforePosition = await e2eBridge.getPlayerPosition(page);
    const beforeHeading = await page.evaluate(() => window.__volodka_e2e?.getCameraHeading?.());
    expect(beforeHeading).toBeTruthy();
    // Four cardinal probes can return the actor near the starting point.
    // Track the greatest live displacement instead of measuring only the
    // final net position (which would incorrectly cancel a valid square path).
    let maxMovedDistance = 0;

    const cdp = await context.newCDPSession(page);
    try {
      // First finger owns the fixed left joystick.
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

      // Move both fingers in the same frame: left joystick drives KCC,
      // right finger changes orbit yaw. This catches accidental gesture theft.
      // Probe the four analog directions while the camera finger keeps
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
      const inputDiagnostics = await page.evaluate(
        () => window.__volodka_e2e?.getInputDiagnostics?.(),
      );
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
    const afterHeading = await page.evaluate(() => window.__volodka_e2e?.getCameraHeading?.());

    const netDisplacement = Math.hypot(
      afterPosition.x - beforePosition.x,
      afterPosition.z - beforePosition.z,
    );
    const movedDistance = Math.max(maxMovedDistance, netDisplacement);
    const yawDelta = Math.abs(
      Math.atan2(
        Math.sin((afterHeading?.yaw ?? 0) - beforeHeading!.yaw),
        Math.cos((afterHeading?.yaw ?? 0) - beforeHeading!.yaw),
      ),
    );

    expect(movedDistance, 'Left touch must move the player through the live KCC path').toBeGreaterThan(0.12);
    expect(yawDelta, 'Right touch must rotate the live camera orbit').toBeGreaterThan(0.08);
  });
});
