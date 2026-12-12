import { test, expect } from '@playwright/test';
import { startNewGameFromMenu, waitForMenuReady } from './helpers';

test.describe('Volodka smoke', () => {
  test('boots to menu', async ({ page }) => {
    await waitForMenuReady(page);
  });

  test('starts new game and mounts WebGL canvas', async ({ page }) => {
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);
    // The gameplay canvas may remain mounted behind the portal film. Assert
    // the film's own renderer, not a page-wide count across both WebGL layers.
    await expect(page.locator('[data-testid="prologue-film"] canvas[data-engine]')).toHaveCount(1);
  });

  test('canvas renders the first authored prologue shot after new game', async ({ page }, testInfo) => {
    await waitForMenuReady(page);
    await startNewGameFromMenu(page);
    const canvas = page.locator('[data-testid="prologue-film"] canvas[data-engine]');
    await expect(canvas).toBeVisible();
    await expect(canvas).toHaveAttribute('data-prologue-ready-scene', '0');
    await expect
      .poll(async () => canvas.evaluate((el) => el.width > 0 && el.height > 0), {
        timeout: 60_000,
      })
      .toBe(true);

    // Keep a real browser frame with the test run for visual regression review.
    await page.screenshot({ path: testInfo.outputPath('prologue-opening.png'), fullPage: false });
  });
});
