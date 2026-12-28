import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { startNewGameFromMenu, waitForMenuReady } from './helpers';

/** Install the synthetic controller before app code captures its input loops. */
async function installVirtualGamepad(page: Page) {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 16 }, () => ({
      pressed: false,
      value: 0,
      touched: false,
    }));
    const gamepad = {
      index: 0,
      connected: true,
      id: 'Volodka E2E Controller',
      mapping: 'standard',
      timestamp: performance.now(),
      axes: [0, 0, 0, 0],
      buttons,
    } as unknown as Gamepad;

    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [gamepad],
    });

    (window as unknown as {
      __setVolodkaPadButton: (index: number, pressed: boolean) => void;
    }).__setVolodkaPadButton = (index, pressed) => {
      buttons[index]!.pressed = pressed;
      buttons[index]!.value = pressed ? 1 : 0;
    };
  });
}

async function setVirtualGamepadButton(page: Page, index: number, pressed: boolean) {
  await page.evaluate(({ buttonIndex, isPressed }) => {
    (window as unknown as {
      __setVolodkaPadButton: (index: number, pressed: boolean) => void;
    }).__setVolodkaPadButton(buttonIndex, isPressed);
  }, { buttonIndex: index, isPressed: pressed });
}

test.describe('Volodka smoke', () => {
  test('boots to menu', async ({ page }) => {
    await waitForMenuReady(page);
  });

  test('new-game dialog traps focus and restores it on close', async ({ page }) => {
    await waitForMenuReady(page);
    const trigger = page.getByTestId('menu-new-game');
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: 'Новая игра' });
    const start = page.getByTestId('menu-start-prologue');
    const skip = page.getByTestId('menu-skip-prologue');
    const cancel = page.getByTestId('menu-new-game-cancel');

    await expect(dialog).toBeVisible();
    await expect(start).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(cancel).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(start).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test('new-game dialog cancel button restores focus to its opener', async ({ page }) => {
    await waitForMenuReady(page);
    const trigger = page.getByTestId('menu-new-game');
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: 'Новая игра' });
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId('menu-start-prologue')).toBeFocused();

    await page.getByTestId('menu-new-game-cancel').click();
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test('new-game dialog can be cancelled with gamepad B', async ({ page }) => {
    await installVirtualGamepad(page);
    await waitForMenuReady(page);
    const trigger = page.getByTestId('menu-new-game');
    const dialog = page.getByRole('dialog', { name: 'Новая игра' });

    await expect.poll(
      () => page.evaluate(() => navigator.getGamepads()[0]?.connected ?? false),
    ).toBe(true);
    // Let the menu navigation loop register the controller before opening the modal.
    await page.waitForTimeout(300);
    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(300);

    await setVirtualGamepadButton(page, 1, true);
    await expect(dialog).not.toBeVisible({ timeout: 2_000 });
    await setVirtualGamepadButton(page, 1, false);
    await expect(trigger).toBeFocused();
  });

  test('new-game dialog supports full gamepad navigation and does not replay the opening A press', async ({ page }) => {
    await installVirtualGamepad(page);
    await waitForMenuReady(page);
    const dialog = page.getByRole('dialog', { name: 'Новая игра' });
    const start = page.getByTestId('menu-start-prologue');
    const skip = page.getByTestId('menu-skip-prologue');
    const cancel = page.getByTestId('menu-new-game-cancel');

    await expect.poll(
      () => page.evaluate(() => navigator.getGamepads()[0]?.connected ?? false),
    ).toBe(true);
    // Establish the connected controller before transferring navigation to the dialog.
    await page.waitForTimeout(300);
    await setVirtualGamepadButton(page, 0, true);
    await expect(dialog).toBeVisible();

    // The modal navigator must seed the held opening A, not replay it as Start.
    await page.waitForTimeout(220);
    await setVirtualGamepadButton(page, 0, false);
    await expect(dialog).toBeVisible();
    await expect(start).toBeFocused();

    await page.waitForTimeout(220);
    await setVirtualGamepadButton(page, 13, true);
    await page.waitForTimeout(80);
    await setVirtualGamepadButton(page, 13, false);
    await expect(skip).toBeFocused();

    await page.waitForTimeout(220);
    await setVirtualGamepadButton(page, 13, true);
    await page.waitForTimeout(80);
    await setVirtualGamepadButton(page, 13, false);
    await expect(cancel).toBeFocused();

    await page.waitForTimeout(220);
    await setVirtualGamepadButton(page, 0, true);
    await page.waitForTimeout(80);
    await setVirtualGamepadButton(page, 0, false);
    await expect(dialog).not.toBeVisible({ timeout: 2_000 });
    await expect(page.getByTestId('menu-new-game')).toBeFocused();
  });

  test('renders the actual bedroom as the live main-menu world', async ({ page }, testInfo) => {
    await waitForMenuReady(page);

    const canvasShell = page.locator('[data-game-canvas-shell]');
    await expect(canvasShell).toBeVisible({ timeout: 30_000 });

    const canvas = canvasShell.locator('canvas[data-engine]');
    await expect(canvas).toBeVisible();
    await expect(canvas).toHaveAttribute('data-menu-room-ready', 'true', { timeout: 60_000 });

    await expect(page.getByTestId('menu-screen')).toBeVisible();
    const photoPlate = page.getByTestId('menu-photographic-plate');
    await expect(photoPlate).toBeVisible();
    await expect(photoPlate).toHaveCSS('opacity', '0.14');
    await expect(page.getByTestId('menu-screen')).toHaveCSS('background-color', 'rgba(3, 5, 8, 0.14)');
    await expect(page.getByTestId('menu-amber-practical')).toBeAttached();
    const primaryNavigation = page.getByTestId('menu-primary-navigation');
    await expect(primaryNavigation).toHaveCSS('filter', 'none');
    await expect(primaryNavigation).toHaveCSS('opacity', '1');
    await expect(page.getByTestId('menu-new-game')).toHaveCSS('opacity', '1');
    const evidenceDir = resolve(testInfo.config.rootDir, 'browser-evidence');
    await mkdir(evidenceDir, { recursive: true });
    const screenshotPath = resolve(evidenceDir, 'main-menu-room.png');
    await page.screenshot({
      path: screenshotPath,
      fullPage: false,
    });
    await testInfo.attach('main-menu-room', {
      path: screenshotPath,
      contentType: 'image/png',
    });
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
    await expect(canvas).toHaveAttribute('data-prologue-first-ready-scene', '0');
    await expect
      .poll(async () => canvas.evaluate((el) => el.width > 0 && el.height > 0), {
        timeout: 60_000,
      })
      .toBe(true);
    await expect(canvas).toHaveAttribute('data-prologue-ready-scene', '0');
    // Capture an actual composed part of the opening shot, not the first two
    // renderer ticks before its camera move and practical lighting settle.
    await page.waitForTimeout(900);

    // Keep a real browser frame with the test run for visual regression review.
    const evidenceDir = resolve(testInfo.config.rootDir, 'browser-evidence');
    await mkdir(evidenceDir, { recursive: true });
    const screenshotPath = resolve(evidenceDir, 'prologue-opening.png');
    await page.screenshot({ path: screenshotPath, fullPage: false });
    await testInfo.attach('prologue-opening', {
      path: screenshotPath,
      contentType: 'image/png',
    });
  });
});
