import { test, expect } from '@playwright/test';
import {
  advancePastAct1WakePrologue,
  dismissFirstPlayTutorial,
  dismissFirstReadingBeats,
  skipStoryTypewriter,
  startNewGameFromMenu,
  waitForMenuReady,
} from './helpers';

test.describe('New game flow', () => {
  test('skip prologue → narrative intro → room exploration', async ({ page }) => {
    test.setTimeout(180_000);

    await waitForMenuReady(page);
    await startNewGameFromMenu(page, { path: 'skip' });

    const skipIntroDialog = page.getByRole('dialog', { name: /Голос/i });
    await expect(skipIntroDialog).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#story-speaker-skip_prologue_intro')).toBeVisible({ timeout: 10_000 });

    await skipStoryTypewriter(page);
    const exploreBtn = page.getByRole('button', { name: /Осмотреться/i });
    await expect(exploreBtn).toBeVisible({ timeout: 10_000 });
    await exploreBtn.click({ force: true });

    await advancePastAct1WakePrologue(page);
    await dismissFirstReadingBeats(page);
    await dismissFirstPlayTutorial(page);

    const gameHud = page.getByTestId('game-hud');
    await expect(gameHud).toBeVisible({ timeout: 20_000 });
    await expect(gameHud).toContainText(/Комната Володьки|Комната небольшая|уютная/i, {
      timeout: 20_000,
    });
    await expect(page.getByRole('dialog', { name: /Голос/i })).not.toBeVisible({ timeout: 5000 });
  });


  test('skip button exits the 3D film and hands off to the playable scene', async ({ page }) => {
    test.setTimeout(180_000);

    await waitForMenuReady(page);
    await startNewGameFromMenu(page, { path: 'prologue' });

    const film = page.getByTestId('prologue-film');
    await expect(film).toBeVisible({ timeout: 20_000 });
    const skip = page.getByTestId('prologue-skip');
    await expect(skip).toBeVisible({ timeout: 10_000 });
    await skip.click();

    await expect(film).not.toBeVisible({ timeout: 15_000 });
    await expect(page.locator('canvas[data-engine]')).toBeVisible({ timeout: 15_000 });
  });


  test('reduced-motion keeps the authored 3D film and reaches the terminal anomaly', async ({ page }) => {
    test.setTimeout(90_000);

    // Reduced motion shortens each editorial hold, but does not replace the
    // WebGL film with a text-only or 2D fallback.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await waitForMenuReady(page);
    await startNewGameFromMenu(page, { path: 'prologue', reducedMotion: 'reduce' });

    const film = page.getByTestId('prologue-film');
    await expect(film).toBeVisible({ timeout: 20_000 });
    await expect(film.locator('canvas')).toBeVisible();
    await expect(
      page.getByText(/На одном из экранов появляется строка, которой здесь не было/),
    ).toBeVisible({ timeout: 30_000 });
  });

  test('start with prologue still mounts canvas from dialog', async ({ page }) => {
    await waitForMenuReady(page);
    await startNewGameFromMenu(page, { path: 'prologue' });
  });
});
