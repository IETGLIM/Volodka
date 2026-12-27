import { test, expect } from '@playwright/test';
import {
  e2eBridge,
  assertExplorationMovement,
  advancePastAct1WakePrologue,
  dismissFirstPlayTutorial,
  dismissFirstReadingBeats,
  expectFirstReadingQuestReady,
  dismissCombatIfPresent,
  skipWakeCinematic,
  waitForExplorationInputReady,
  startNewGameFromMenu,
  waitForMenuReady,
} from './helpers';

async function expectAct1FreeExploration(page: import('@playwright/test').Page) {
  await advancePastAct1WakePrologue(page);
  await dismissFirstReadingBeats(page);
  await dismissFirstPlayTutorial(page);

  const hubDialog = page.getByRole('dialog', { name: /Голос/i });
  await expect(hubDialog).not.toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('diegetic-dialogue-hud')).not.toBeVisible({ timeout: 5000 });

  const gameHud = page.getByTestId('game-hud');
  await expect(gameHud).toBeVisible({ timeout: 20_000 });
  await expect(gameHud).toContainText(/Комната Володьки|Комната небольшая|уютная/i, {
    timeout: 20_000,
  });

  // Assert the cinematic-to-exploration handoff before any locomotion input.
  // assertExplorationMovement intentionally turns the actor toward whichever
  // cardinal direction is traversable, so checking the spawn yaw later would
  // incorrectly treat valid player rotation as a wake-handoff regression.
  const cameraHeading = await page.evaluate(() => window.__volodka_e2e?.getCameraHeading?.());
  expect(cameraHeading, `Unexpected wake handoff camera heading: ${JSON.stringify(cameraHeading)}`)
    .toMatchObject({ firstPerson: false });
  expect(cameraHeading?.playerRotation).toBeCloseTo(0, 6);
  expect(cameraHeading?.yaw).toBeCloseTo(Math.PI, 1);
}

/** The corridor must become playable through its authored entry beat — no hub promotion fallback. */
async function expectCorridorFreeExploration(page: import('@playwright/test').Page) {
  const gameHud = page.getByTestId('game-hud');
  await expect(gameHud).toBeVisible({ timeout: 60_000 });
  await expect(gameHud).toContainText(/Коридор коммуналки/i, { timeout: 60_000 });
  await expect(page.getByRole('dialog', { name: /Голос/i })).not.toBeVisible({ timeout: 5000 });
  await expect(page.getByTestId('diegetic-dialogue-hud')).not.toBeVisible({ timeout: 5000 });
}

/** Kitchen hub — verify the Zarema arrival beat before entering free exploration. */
async function expectKitchenFreeExploration(page: import('@playwright/test').Page) {
  const zaremaBeat = page.getByText(/Садись\. Я налью тебе суп/i).first();
  await expect(zaremaBeat).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press('Escape');
  await expect(zaremaBeat).not.toBeVisible({ timeout: 5000 });

  await expect(page.getByTestId('game-hud')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole('dialog', { name: /Голос/i })).not.toBeVisible({ timeout: 5000 });
  await expect(
    page.getByText(/Кухня — вечер|Общая кухня|чай|варенье|радиоприёмник/i).first(),
  ).toBeVisible({ timeout: 20_000 });
}

/** Street hub — must be reached through the authored door/arrival flow, never a test bootstrap. */
async function expectStreetFreeExploration(page: import('@playwright/test').Page) {
  const arrivalBeat = page.getByText(/Ночной квартал\. Неон дышит — как и ты\./i).first();
  await expect(arrivalBeat).toBeVisible({ timeout: 20_000 });
  await expect(arrivalBeat).not.toBeVisible({ timeout: 20_000 });

  const gameHud = page.getByTestId('game-hud');
  await dismissCombatIfPresent(page);
  await expect(gameHud).toBeVisible({ timeout: 60_000 });
  await expect(gameHud).toContainText(/Улица — ночь|залита неоновым|голограмм|Синяя яма/i, {
    timeout: 60_000,
  });
  await expect(page.getByRole('dialog', { name: /Голос/i })).not.toBeVisible({ timeout: 5000 });
  await expect(page.getByTestId('diegetic-dialogue-hud')).not.toBeVisible({ timeout: 5000 });
}

async function enterStreetViaCorridorDoor(page: import('@playwright/test').Page) {
  await enterCorridorViaPhysicalDoor(page);
  await expectCorridorFreeExploration(page);
  await waitForExplorationInputReady(page);

  const movementMode = await page.evaluate(() => window.__volodka_e2e?.getMovementMode?.());
  expect(movementMode).toBe('kcc');

  const canvas = page.locator('canvas[data-engine]');
  await expect(canvas).toBeVisible();
  const gameSurface = page.locator('[data-game-canvas]');
  await gameSurface.focus();
  await expect(gameSurface).toBeFocused();

  const streetDoorDistance = async () => {
    const pos = await e2eBridge.getPlayerPosition(page);
    return Math.hypot(pos.x + 2.7, pos.z + 2.0);
  };
  const initialDistance = await streetDoorDistance();
  expect(initialDistance).toBeGreaterThan(4.0);

  // The left-hand stairwell door is approached by walking down the hall
  // (S) and toward screen-right (D) from the authored corridor spawn.
  await page.keyboard.down('s');
  await page.keyboard.down('d');
  try {
    await expect
      .poll(streetDoorDistance, { timeout: 12_000, intervals: [150, 250, 400] })
      .toBeLessThan(1.65);
  } finally {
    await page.keyboard.up('d');
    await page.keyboard.up('s');
  }

  const approachDistance = await streetDoorDistance();
  expect(approachDistance).toBeLessThan(1.65);
  expect(approachDistance).toBeLessThan(initialDistance - 0.5);

  await page.keyboard.press('e');
}

/** Physical 3D path: walk to room_door → press E → authored corridor entry beat. */
async function enterCorridorViaPhysicalDoor(page: import('@playwright/test').Page) {
  await dismissFirstReadingBeats(page);
  await dismissFirstPlayTutorial(page);
  await waitForExplorationInputReady(page);

  await page.waitForFunction(
    () => Boolean(window.__volodka_e2e?.getPlayerPosition()),
    null,
    { timeout: 45_000 },
  );
  const movementMode = await page.evaluate(() => window.__volodka_e2e?.getMovementMode?.());
  expect(movementMode).toBe('kcc');

  const canvas = page.locator('canvas[data-engine]');
  await expect(canvas).toBeVisible();
  const gameSurface = page.locator('[data-game-canvas]');
  await gameSurface.focus();
  await expect(gameSurface).toBeFocused();

  let lastDoorSampleAt = 0;
  const doorDistance = async () => {
    const pos = await e2eBridge.getPlayerPosition(page);
    const distance = Math.hypot(pos.x, pos.z - 4.128);
    const now = Date.now();
    if (now - lastDoorSampleAt >= 900) {
      lastDoorSampleAt = now;
      console.info('[act1-smoke] room-door movement sample', JSON.stringify({
        position: pos,
        distance,
        heading: await page.evaluate(() => window.__volodka_e2e?.getCameraHeading?.()),
        input: await page.evaluate(() => window.__volodka_e2e?.getInputDiagnostics?.()),
      }));
    }
    return distance;
  };
  const initialDistance = await doorDistance();
  expect(initialDistance).toBeGreaterThan(1.9);

  // assertExplorationMovement above deliberately leaves the player wherever
  // the first traversable cardinal input took them. Recompute the world-space
  // approach direction from the live orbit basis instead of assuming W still
  // points at the doorway after that movement.
  const heading = await page.evaluate(() => window.__volodka_e2e?.getCameraHeading?.());
  const currentPosition = await e2eBridge.getPlayerPosition(page);
  expect(heading).toBeTruthy();
  const forwardSign = heading!.firstPerson ? 1 : -1;
  const forwardX = Math.sin(heading!.yaw) * forwardSign;
  const forwardZ = Math.cos(heading!.yaw) * forwardSign;
  const rightX = forwardZ;
  const rightZ = -forwardX;
  const dx = -currentPosition.x;
  const dz = 4.128 - currentPosition.z;
  const forwardProjection = dx * forwardX + dz * forwardZ;
  const rightProjection = dx * rightX + dz * rightZ;
  const approachKeys: Array<'w' | 'a' | 's' | 'd'> = [];
  if (forwardProjection > 0.15) approachKeys.push('w');
  else if (forwardProjection < -0.15) approachKeys.push('s');
  if (rightProjection > 0.15) approachKeys.push('d');
  else if (rightProjection < -0.15) approachKeys.push('a');

  console.info('[act1-smoke] room door approach plan', {
    position: currentPosition,
    heading,
    target: { x: 0, z: 4.128 },
    forwardProjection,
    rightProjection,
    approachKeys,
  });

  // A diagonal world-space target generally needs two simultaneous inputs.
  // Choosing only the largest projection leaves the other coordinate
  // unchanged, so the player can never enter the doorway's narrow radius.
  if (approachKeys.length === 0) {
    approachKeys.push(
      Math.abs(forwardProjection) >= Math.abs(rightProjection)
        ? (forwardProjection >= 0 ? 'w' : 's')
        : (rightProjection >= 0 ? 'd' : 'a'),
    );
  }

  for (const key of approachKeys) await page.keyboard.down(key);
  try {
    await expect
      .poll(doorDistance, { timeout: 8_000, intervals: [150, 250, 400] })
      .toBeLessThan(1.65);
  } finally {
    for (const key of approachKeys) await page.keyboard.up(key);
  }

  const approachDistance = await doorDistance();
  console.info('[act1-smoke] room door approach result', {
    position: await e2eBridge.getPlayerPosition(page),
    approachDistance,
    movementMode: await page.evaluate(() => window.__volodka_e2e?.getMovementMode?.()),
  });
  expect(approachDistance).toBeLessThan(1.65);
  expect(approachDistance).toBeLessThan(initialDistance - 0.25);

  // Interact through the same KeyE path used by a player. No bridge trigger,
  // position setter, forced story node, or forced scene/hub promotion.
  await page.keyboard.press('e');

  // Capture the authored entry title before waiting for the destination HUD.
  // On a slow renderer the HUD can take 10–12s to mount, while this cinematic
  // title is intentionally brief; checking it after the HUD races past the beat.
  const solnyshBeat = page.getByText(/Алина · Солныш/i).first();
  await expect(solnyshBeat).toBeVisible({ timeout: 20_000 });
  await expect(solnyshBeat).not.toBeVisible({ timeout: 15_000 });

  const gameHud = page.getByTestId('game-hud');
  await expect(gameHud).toContainText(/Коридор коммуналки/i, { timeout: 60_000 });
}

test.describe('Act I smoke', () => {
  test('new game → wake → first_reading quest available after prologue', async ({ page }) => {
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    await skipWakeCinematic(page);
    await advancePastAct1WakePrologue(page);
    await dismissFirstReadingBeats(page);
    await expectFirstReadingQuestReady(page);
    await expect(page.getByTestId('game-hud')).toBeVisible({ timeout: 15_000 });
  });

  test('new game → wake → movement + first_reading → corridor door', async ({ page }) => {
    test.setTimeout(180_000);
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    await skipWakeCinematic(page);

    await expectAct1FreeExploration(page);
    await assertExplorationMovement(page);

    await enterCorridorViaPhysicalDoor(page);
    await expectCorridorFreeExploration(page);
  });

  test('corridor door → solnysh cutscene → corridor free exploration', async ({ page }) => {
    test.setTimeout(180_000);
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    await skipWakeCinematic(page);
    await expectAct1FreeExploration(page);

    await enterCorridorViaPhysicalDoor(page);
    await expectCorridorFreeExploration(page);
    // Movement already covered in the first smoke test; corridor physics can lag after cutscene.
  });

  test('physical room_door → corridor cutscene → corridor free exploration', async ({ page }) => {
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    await skipWakeCinematic(page);
    await expectAct1FreeExploration(page);

    await enterCorridorViaPhysicalDoor(page);
    await expectCorridorFreeExploration(page);
  });

  test('corridor → kitchen door → home_evening free exploration', async ({ page }) => {
    test.setTimeout(180_000);
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    await skipWakeCinematic(page);
    await expectAct1FreeExploration(page);

    await enterCorridorViaPhysicalDoor(page);
    await expectCorridorFreeExploration(page);
    await waitForExplorationInputReady(page);

    const movementMode = await page.evaluate(() => window.__volodka_e2e?.getMovementMode?.());
    expect(movementMode).toBe('kcc');

    const canvas = page.locator('canvas[data-engine]');
    await expect(canvas).toBeVisible();
    const gameSurface = page.locator('[data-game-canvas]');
    await gameSurface.focus();
    await expect(gameSurface).toBeFocused();

    const kitchenDoorDistance = async () => {
      const pos = await e2eBridge.getPlayerPosition(page);
      return Math.hypot(pos.x - 2.7, pos.z + 2.0);
    };
    const initialDistance = await kitchenDoorDistance();
    expect(initialDistance).toBeGreaterThan(4.0);

    // From the authored corridor spawn, S moves down the hall and A moves
    // toward the kitchen-side wall. Both are genuine keyboard inputs.
    await page.keyboard.down('s');
    await page.keyboard.down('a');
    try {
      await expect
        .poll(kitchenDoorDistance, { timeout: 12_000, intervals: [150, 250, 400] })
        .toBeLessThan(1.65);
    } finally {
      await page.keyboard.up('a');
      await page.keyboard.up('s');
    }

    const approachDistance = await kitchenDoorDistance();
    expect(approachDistance).toBeLessThan(1.65);
    expect(approachDistance).toBeLessThan(initialDistance - 0.5);

    // The first E press opens the one-time kitchen door story link; the
    // authored arrival beat then transitions into the kitchen hub.
    await page.keyboard.press('e');
    await expectKitchenFreeExploration(page);
  });

  test('corridor → street door → street_bench_view free exploration', async ({ page }) => {
    test.setTimeout(180_000);
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    await skipWakeCinematic(page);
    await expectAct1FreeExploration(page);

    await enterStreetViaCorridorDoor(page);
    await expectStreetFreeExploration(page);
  });
});
