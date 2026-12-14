import { test, expect } from '@playwright/test';
import { SCENE_IDS } from '../src/config/sceneIds';
import {
  e2eBridge,
  startNewGameFromMenu,
  waitForMenuReady,
} from './helpers';

/**
 * Runtime mount smoke for the complete SceneId registry.
 *
 * This verifies that every registered scene can be requested and becomes the
 * active scene without losing the gameplay canvas or producing an invalid
 * player transform. It does NOT certify physical doorway traversal,
 * collision quality, visual fidelity, audio, or device performance; those
 * remain separate runtime-acceptance checks.
 */
test.describe('All-scene production-readiness smoke', () => {
  test('mounts every registered scene in one gameplay session', async ({ page }) => {
    test.setTimeout(8 * 60 * 1000);

    const uncaughtErrors: string[] = [];
    page.on('pageerror', (error) => uncaughtErrors.push(error.message));

    await waitForMenuReady(page);
    await startNewGameFromMenu(page, { path: 'skip' });

    const canvas = page.locator('[data-game-canvas] canvas[data-engine]');
    await expect(canvas).toBeVisible({ timeout: 90_000 });
    await page.waitForFunction(
      () => typeof window.__volodka_e2e?.bootstrapExtensionScene === 'function',
      null,
      { timeout: 90_000 },
    );

    for (const sceneId of SCENE_IDS) {
      await test.step('mount ' + sceneId, async () => {
        await e2eBridge.bootstrapExtensionScene(page, sceneId);
        await expect(canvas).toBeVisible({ timeout: 45_000 });

        const position = await e2eBridge.getPlayerPosition(page);
        expect(
          [position.x, position.y, position.z].every(Number.isFinite),
          sceneId + ': player position must remain finite after scene load',
        ).toBe(true);
      });
    }

    expect(uncaughtErrors, 'uncaught browser errors during all-scene traversal').toEqual([]);
  });
});
