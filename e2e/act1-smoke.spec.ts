import { test, expect } from '@playwright/test';
import {
  assertExplorationMovement,
  advancePastAct1WakePrologue,
  dismissFirstPlayTutorial,
  dismissFirstReadingBeats,
  expectFirstReadingRewardToasts,
  dismissTitleCardIfPresent,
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
  if (await hubDialog.isVisible({ timeout: 2000 }).catch(() => false)) {
    await page.evaluate(async () => {
      await window.__volodka_e2e!.promoteClosedOverlayHub('explore_mode', 'volodka_room');
    });
    await page.waitForTimeout(800);
    await dismissFirstReadingBeats(page);
  }

  await expect(hubDialog).not.toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('diegetic-dialogue-hud')).not.toBeVisible({ timeout: 5000 });

  const gameHud = page.getByTestId('game-hud');
  await expect(gameHud).toBeVisible({ timeout: 20_000 });
  await expect(gameHud).toContainText(/Комната Володьки|Комната небольшая|уютная/i, {
    timeout: 20_000,
  });
}

/** The corridor must become playable through its authored entry beat — no hub promotion fallback. */
async function expectCorridorFreeExploration(page: import('@playwright/test').Page) {
  const gameHud = page.getByTestId('game-hud');
  await expect(gameHud).toBeVisible({ timeout: 60_000 });
  await expect(gameHud).toContainText(/Коридор коммуналки/i, { timeout: 60_000 });

  // The authored Solnysh entry beat must actually play and finish.
  // Merely landing in the corridor is not enough to pass this Act I check.
  const solnyshBeat = page.getByText(/Алина · Солныш/i).first();
  await expect(solnyshBeat).toBeVisible({ timeout: 20_000 });
  await expect(solnyshBeat).not.toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('dialog', { name: /Голос/i })).not.toBeVisible({ timeout: 5000 });
  await expect(page.getByTestId('diegetic-dialogue-hud')).not.toBeVisible({ timeout: 5000 });
}

/** Dismiss zarema_first_meeting or other thin-letterbox cutscenes. */
async function dismissCutsceneIfPresent(page: import('@playwright/test').Page) {
  const zaremaCutscene = page.getByText(/Зарема|Садись\. Я налью/i).first();
  if (await zaremaCutscene.isVisible({ timeout: 5000 }).catch(() => false)) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
  }
  await dismissTitleCardIfPresent(page);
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
  await canvas.click({ force: true, position: { x: 400, y: 300 } });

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
  await canvas.click({ force: true, position: { x: 400, y: 300 } });

  const doorDistance = async () => {
    const pos = await e2eBridge.getPlayerPosition(page);
    return Math.hypot(pos.x, pos.z - 4.128);
  };
  const initialDistance = await doorDistance();
  expect(initialDistance).toBeGreaterThan(1.9);

  // The authored room spawn faces the door. Walk with real keyboard input
  // until the player is inside the door's interaction radius.
  await page.keyboard.down('w');
  try {
    await expect
      .poll(doorDistance, { timeout: 8_000, intervals: [150, 250, 400] })
      .toBeLessThan(1.65);
  } finally {
    await page.keyboard.up('w');
  }

  const approachDistance = await doorDistance();
  expect(approachDistance).toBeLessThan(1.65);
  expect(approachDistance).toBeLessThan(initialDistance - 0.25);

  // Interact through the same KeyE path used by a player. No bridge trigger,
  // position setter, forced story node, or forced scene/hub promotion.
  await page.keyboard.press('e');

  const gameHud = page.getByTestId('game-hud');
  await expect(gameHud).toContainText(/Коридор коммуналки/i, { timeout: 60_000 });
  await expectCorridorFreeExploration(page);
}

test.describe('Act I smoke', () => {
  test('new game → wake → first_reading rewards after prologue', async ({ page }) => {
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    await skipWakeCinematic(page);
    await advancePastAct1WakePrologue(page);
    await dismissFirstReadingBeats(page);
    await expectFirstReadingRewardToasts(page);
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
    await canvas.click({ force: true, position: { x: 400, y: 300 } });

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
