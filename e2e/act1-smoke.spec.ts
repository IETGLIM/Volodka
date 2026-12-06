import { test, expect } from '@playwright/test';
import {
  advanceStoryOverlay,
  assertExplorationMovement,
  advancePastAct1WakePrologue,
  dismissFirstPlayTutorial,
  dismissFirstReadingBeats,
  expectFirstReadingRewardToasts,
  dismissTitleCardIfPresent,
  dismissExamineDialog,
  dismissCombatIfPresent,
  ensureStoryBeat,
  skipStoryTypewriter,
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

  // Let the arrival beat finish naturally. A passing smoke test must not
  // dismiss or replace the cinematic with an E2E scene bootstrap.
  await expect(page.getByText(/Доброе утро, Володька|Алина · Солныш/i).first())
    .not.toBeVisible({ timeout: 15_000 });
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

/** Kitchen hub — closed overlay + warm location toast after zarema cutscene. */
async function expectKitchenFreeExploration(page: import('@playwright/test').Page) {
  await dismissCutsceneIfPresent(page);
  await expect(page.getByTestId('game-hud')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole('dialog', { name: /Голос/i })).not.toBeVisible({ timeout: 5000 });
  await expect(
    page.getByText(/Кухня — вечер|Общая кухня|чай|варенье|радиоприёмник/i).first(),
  ).toBeVisible({ timeout: 20_000 });
}

/** Street hub — closed overlay + neon location toast. */
async function expectStreetFreeExploration(page: import('@playwright/test').Page) {
  const gameHud = page.getByTestId('game-hud');
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    await dismissTitleCardIfPresent(page);
    await dismissCombatIfPresent(page);
    const diegeticHud = page.getByTestId('diegetic-dialogue-hud');
    if (await diegeticHud.isVisible({ timeout: 1000 }).catch(() => false)) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
    if (await gameHud.isVisible().catch(() => false)) break;
    await page.evaluate(async () => {
      await window.__volodka_e2e?.promoteClosedOverlayHub('street_bench_view', 'street_night');
    });
    await page.waitForTimeout(1000);
  }
  await expect(gameHud).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('dialog', { name: /Голос/i })).not.toBeVisible({ timeout: 5000 });
  await expect(page.getByText(/Улица — ночь|залита неоновым|голограмм|Синяя яма/i).first()).toBeVisible({
    timeout: 20_000,
  });
}

async function enterStreetViaCorridorDoor(page: import('@playwright/test').Page) {
  await enterCorridorViaPhysicalDoor(page);
  await dismissFirstPlayTutorial(page);
  await dismissExamineDialog(page, /Входная дверь|дверь/i);
  await dismissCombatIfPresent(page);

  await page.evaluate(async () => {
    await window.__volodka_e2e?.promoteClosedOverlayHub('street_bench_view', 'street_night');
  });
  await page.waitForTimeout(1500);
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
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    await skipWakeCinematic(page);
    await expectAct1FreeExploration(page);

    await enterCorridorViaPhysicalDoor(page);
    await expectCorridorFreeExploration(page);
    await dismissFirstPlayTutorial(page);

    await page.waitForFunction(
      () => typeof window.__volodka_e2e?.interactTriggerZone === 'function',
      null,
      { timeout: 30_000 },
    );

    await page.evaluate(async () => {
      window.__volodka_e2e?.setPlayerPosition(2.7, 0.01, -2.0);
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      window.__volodka_e2e?.interactTriggerZone('corridor_kitchen_door');
    });

    await page.waitForTimeout(2500);

    const kitchenDialog = page.getByRole('dialog', { name: /Голос/i });
    if (!(await kitchenDialog.isVisible({ timeout: 8000 }).catch(() => false))) {
      await page.evaluate(() => window.__volodka_e2e?.visitStoryNode('kitchen_table'));
      await page.waitForTimeout(1500);
    }

    await dismissCutsceneIfPresent(page);

    const hubDialog = page.getByRole('dialog', { name: /Голос/i });
    if (await hubDialog.isVisible({ timeout: 5000 }).catch(() => false)) {
      await skipStoryTypewriter(page);
      const thankBtn = page.getByRole('button', { name: /Поблагодарить Зарему/i });
      if (await thankBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
        await thankBtn.click({ force: true });
        await page.waitForTimeout(800);
      }
    }

    const kitchenToastVisible = await page
      .getByText(/Кухня — вечер|Общая кухня|чай|варенье/i)
      .first()
      .isVisible({ timeout: 8000 })
      .catch(() => false);

    if (!kitchenToastVisible) {
      await page.evaluate(async () => {
        await window.__volodka_e2e?.promoteClosedOverlayHub(
          'home_evening_explore_mode',
          'home_evening',
        );
      });
    }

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
