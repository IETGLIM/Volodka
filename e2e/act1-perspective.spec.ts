import { test, expect } from '@playwright/test';
import {
  advancePastAct1WakePrologue,
  dismissFirstPlayTutorial,
  dismissFirstReadingBeats,
  skipWakeCinematic,
  startNewGameFromMenu,
  waitForMenuReady,
} from './helpers';

test.describe('Act I camera perspective', () => {
  test('switches between first-person and third-person through HUD and keyboard', async ({ page }) => {
    test.setTimeout(150_000);

    await waitForMenuReady(page);
    await startNewGameFromMenu(page);
    await skipWakeCinematic(page);
    await advancePastAct1WakePrologue(page);
    await dismissFirstReadingBeats(page);
    await dismissFirstPlayTutorial(page);

    const toggle = page.getByTestId('camera-perspective-toggle');
    await expect(toggle).toBeVisible({ timeout: 20_000 });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    // The HUD control must enter first-person and expose the matching state.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');

    // The desktop shortcut must return to third-person without a stale toggle.
    await page.keyboard.press('z');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });
});
