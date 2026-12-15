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
 * This verifies that every registered scene becomes the active scene, retains
 * the gameplay canvas and a finite player transform, and does not introduce
 * GLB/texture loading failures. It does NOT certify physical doorway traversal,
 * collision quality, visual fidelity, audio, or device performance; those
 * remain separate runtime-acceptance checks.
 */
test.describe('All-scene production-readiness smoke', () => {
  test('mounts every registered scene in one gameplay session', async ({ page }) => {
    test.setTimeout(8 * 60 * 1000);

    const uncaughtErrors: string[] = [];
    const assetFailures = new Map<string, {
      firstObservedAfterScene: string;
      kind: string;
      url: string;
      count: number;
    }>();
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

    // Ignore any startup diagnostics from the menu/new-game handoff. From this
    // point onward every recorded failure belongs to the scene traversal run.
    await e2eBridge.clearRuntimeDiagnostics(page);

    for (const sceneId of SCENE_IDS) {
      await test.step('mount ' + sceneId, async () => {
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
