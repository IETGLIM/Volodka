import { test, expect } from '@playwright/test';
import { SCENE_IDS } from '../src/config/sceneIds';
import {
  advancePastAct1WakePrologue,
  e2eBridge,
  startNewGameFromMenu,
  waitForExplorationInputReady,
  waitForMenuReady,
} from './helpers';

/**
 * Runtime mount smoke for the complete SceneId registry.
 *
 * This verifies that every registered scene becomes the active scene, retains
 * the gameplay canvas and a finite player transform, and does not introduce
 * GLB/texture loading failures. It does NOT certify physical doorway traversal,
 * collision quality, visual fidelity, audio, or device performance; those
 * remain separate runtime-acceptance checks.
 */
test.describe('All-scene production-readiness smoke', () => {
  test('mounts every registered scene in one gameplay session', async ({ page }) => {
    test.setTimeout(8 * 60 * 1000);

    const uncaughtErrors: Array<{
      sceneId: string;
      message: string;
      stack: string;
    }> = [];
    let activeSceneUnderTest = 'startup';
    const assetFailures = new Map<string, {
      firstObservedAfterScene: string;
      kind: string;
      url: string;
      count: number;
    }>();
    page.on('pageerror', (error) => {
      uncaughtErrors.push({
        sceneId: activeSceneUnderTest,
        message: error.message,
        stack: error.stack ?? '',
      });
    });

    await waitForMenuReady(page);
    await startNewGameFromMenu(page);

    // Use the real in-film Skip action, then advance through the authored wake
    // handoff to free exploration. The menu's separate "skip prologue" route
    // opens a narrative typewriter overlay and is not equivalent to gameplay.
    const prologueFilm = page.getByTestId('prologue-film');
    await expect(prologueFilm).toBeVisible({ timeout: 20_000 });
    await page.getByTestId('prologue-skip').click();
    await expect(prologueFilm).not.toBeVisible({ timeout: 15_000 });
    await advancePastAct1WakePrologue(page);
    await waitForExplorationInputReady(page);

    const canvas = page.locator('[data-game-canvas] canvas[data-engine]');
    await expect(canvas).toBeVisible({ timeout: 90_000 });
    await page.waitForFunction(
      () => typeof window.__volodka_e2e?.bootstrapExtensionScene === 'function',
      null,
      { timeout: 90_000 },
    );

    // The opening-film and wake path have their own smoke coverage. Clear only
    // startup diagnostics so this test isolates failures caused by scene mounts.
    uncaughtErrors.length = 0;
    activeSceneUnderTest = 'scene traversal setup';
    await e2eBridge.clearRuntimeDiagnostics(page);

    for (const sceneId of SCENE_IDS) {
      await test.step('mount ' + sceneId, async () => {
        activeSceneUnderTest = sceneId;
        await e2eBridge.bootstrapExtensionScene(page, sceneId);
        await expect(canvas).toBeVisible({ timeout: 45_000 });

        const actualSceneId = await e2eBridge.getCurrentSceneId(page);
        expect(actualSceneId, 'active scene after bootstrap').toBe(sceneId);

        const position = await e2eBridge.getPlayerPosition(page);
        expect(
          [position.x, position.y, position.z].every(Number.isFinite),
          sceneId + ': player position must remain finite after scene load',
        ).toBe(true);

        // Let lazy visual imports and their first GLTF requests enter the shared
        // LoadingManager before reading its failure snapshot.
        await page.waitForTimeout(500);
        const diagnostics = await e2eBridge.getRuntimeDiagnosticsSnapshot(page);
        for (const failure of diagnostics.failures) {
          const key = failure.kind + ':' + failure.url;
          if (!assetFailures.has(key)) {
            assetFailures.set(key, {
              firstObservedAfterScene: sceneId,
              kind: failure.kind,
              url: failure.url,
              count: failure.count,
            });
          }
        }
        expect(diagnostics.rapier, 'Rapier status after ' + sceneId).not.toBe('failed');
      });
    }

    // Capture late failures from the final scene as well.
    activeSceneUnderTest = SCENE_IDS[SCENE_IDS.length - 1] ?? 'final scene';
    await page.waitForTimeout(1_000);
    const finalDiagnostics = await e2eBridge.getRuntimeDiagnosticsSnapshot(page);
    for (const failure of finalDiagnostics.failures) {
      const key = failure.kind + ':' + failure.url;
      if (!assetFailures.has(key)) {
        assetFailures.set(key, {
          firstObservedAfterScene: SCENE_IDS[SCENE_IDS.length - 1] ?? 'unknown',
          kind: failure.kind,
          url: failure.url,
          count: failure.count,
        });
      }
    }

    expect(
      [...assetFailures.values()],
      'GLB/texture/audio loading failures observed during scene traversal',
    ).toEqual([]);
    expect(uncaughtErrors, 'uncaught browser errors during all-scene traversal').toEqual([]);
    expect(finalDiagnostics.rapier).not.toBe('failed');
  });
});
