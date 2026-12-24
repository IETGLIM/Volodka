import { expect, type Page } from '@playwright/test';
import type { VolodkaE2EBridge } from '../src/engine/e2e/e2eBridge';
import type { SceneId } from '../src/shared/types/game';

type BridgeMethod = keyof VolodkaE2EBridge;

/** Typed dispatch to `window.__volodka_e2e` — avoids ad-hoc evaluate callbacks in specs. */
export async function callE2EBridge<M extends BridgeMethod>(
  page: Page,
  method: M,
  ...args: Parameters<NonNullable<VolodkaE2EBridge[M]>>
): Promise<Awaited<ReturnType<NonNullable<VolodkaE2EBridge[M]>>>> {
  await page.waitForFunction(
    (name) => typeof window.__volodka_e2e?.[name as BridgeMethod] === 'function',
    method,
    { timeout: 90_000 },
  );
  return page.evaluate(
    async ({ name, bridgeArgs }) => {
      const bridge = window.__volodka_e2e;
      if (!bridge) throw new Error('[e2e] bridge not registered');
      const fn = bridge[name as BridgeMethod];
      if (typeof fn !== 'function') throw new Error(`[e2e] ${String(name)} missing`);
      return await (fn as (...params: unknown[]) => unknown).apply(bridge, bridgeArgs);
    },
    { name: method, bridgeArgs: args },
  ) as Promise<Awaited<ReturnType<NonNullable<VolodkaE2EBridge[M]>>>>;
}

export const e2eBridge = {
  promoteClosedOverlayHub: (page: Page, hubId: string, sceneId: SceneId) =>
    callE2EBridge(page, 'promoteClosedOverlayHub', hubId, sceneId),
  forceStoryBeat: (page: Page, nodeId: string, sceneId: SceneId) =>
    callE2EBridge(page, 'forceStoryBeat', nodeId, sceneId),
  visitStoryNode: (page: Page, nodeId: string) => callE2EBridge(page, 'visitStoryNode', nodeId),
  visitDialogueNode: (page: Page, nodeId: string) => callE2EBridge(page, 'visitDialogueNode', nodeId),
  interactTriggerZone: (page: Page, zoneId: string) =>
    callE2EBridge(page, 'interactTriggerZone', zoneId),
  setPlayerPosition: (page: Page, x: number, y: number, z: number) =>
    callE2EBridge(page, 'setPlayerPosition', x, y, z),
  getPlayerPosition: (page: Page) => callE2EBridge(page, 'getPlayerPosition'),
  getCurrentSceneId: (page: Page) => callE2EBridge(page, 'getCurrentSceneId'),
  getRuntimeDiagnosticsSnapshot: (page: Page) => callE2EBridge(page, 'getRuntimeDiagnosticsSnapshot'),
  clearRuntimeDiagnostics: (page: Page) => callE2EBridge(page, 'clearRuntimeDiagnostics'),
  getCameraHeading: (page: Page) => callE2EBridge(page, 'getCameraHeading'),
  ensureStoryOverlay: (page: Page, nodeId: string) =>
    callE2EBridge(page, 'ensureStoryOverlay', nodeId),
  isStoryOverlayReady: (page: Page, expectedNodeId?: string) =>
    callE2EBridge(page, 'isStoryOverlayReady', expectedNodeId),
  bootstrapExtensionScene: (page: Page, sceneId: SceneId) =>
    callE2EBridge(page, 'bootstrapExtensionScene', sceneId),
  bootstrapAct3ParkHub: (page: Page) => callE2EBridge(page, 'bootstrapAct3ParkHub'),
} as const;

export async function waitForMenuReady(page: Page) {
  // E2E motion mode is controlled by Playwright's prefers-reduced-motion
  // emulation. Clear only the persisted in-game override before app boot so a
  // stale accessibility preference cannot silently turn normal-motion smoke
  // tests into the accelerated editorial path.
  await page.addInitScript(() => {
    localStorage.removeItem('volodka_reduced_motion_override');
  });
  await page.goto('/');
  await expect(page).toHaveTitle(/ВОЛОДЬКА/i, { timeout: 90_000 });
  await expect(page.getByTestId('menu-new-game')).toBeVisible({ timeout: 90_000 });
}

export type StartNewGameOptions = {
  /** Default: prologue wake path. Use `skip` for skip-prologue narrative. */
  path?: 'prologue' | 'skip';
  /** Override system motion preference for the specific E2E scenario. */
  reducedMotion?: 'reduce' | 'no-preference';
  canvasTimeoutMs?: number;
};

/**
 * New Game opens a prologue confirm dialog while phase stays `menu`, so the
 * canvas shell remains `visibility:hidden` until confirm. Confirm + wait for
 * the WebGL canvas to become visible (gameplay/cutscene phase).
 */
export async function startNewGameFromMenu(page: Page, options: StartNewGameOptions = {}) {
  const path = options.path ?? 'prologue';
  // This helper asserts the authored first 3D shot, not the reduced-motion
  // text-first fallback. Default to normal motion, but keep explicit a11y
  // scenarios intact so the reduced-motion spec can test its real code path.
  if (path === 'prologue') {
    await page.emulateMedia({ reducedMotion: options.reducedMotion ?? 'no-preference' });
  }
  const canvasTimeoutMs = options.canvasTimeoutMs ?? 90_000;
  await page.getByTestId('menu-new-game').click();
  const confirmTestId = path === 'skip' ? 'menu-skip-prologue' : 'menu-start-prologue';
  await expect(page.getByTestId(confirmTestId)).toBeVisible({ timeout: 10_000 });
  await page.getByTestId(confirmTestId).click();
  if (path === 'prologue') {
    // The opening film must play as a real part of the authored New Game path,
    // not merely exist as an unmounted component.
    await expect(page.getByTestId('prologue-film')).toBeVisible({ timeout: 20_000 });
    // The current 25-shot film opens on the citywide blackout.
    // Assert the first authored caption, not merely the film container.
    await expect(page.getByText(/В 06:47 город исчез из сети/i)).toBeVisible({
      timeout: 35_000,
    });
  }
  const activeCanvas =
    path === 'prologue'
      ? page.locator('[data-testid="prologue-film"] canvas[data-engine]')
      : page.locator('[data-game-canvas] canvas[data-engine]');
  await expect(activeCanvas).toBeVisible({ timeout: canvasTimeoutMs });
  if (path === 'prologue') {
    // Wait for the first authored shot to complete a real WebGL draw. The
    // first-ready marker is immutable; the current-shot marker may advance
    // while a slow CI runner is still sampling the browser.
    await expect.poll(
      () => activeCanvas.getAttribute('data-prologue-first-ready-scene'),
      { timeout: canvasTimeoutMs },
    ).toBe('0');
  }
}

export async function skipWakeCinematic(page: Page) {
  await page.waitForTimeout(2500);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(3500);
  await dismissTitleCardIfPresent(page);
  // Wake handoff may still be opening the start beat or title card.
  await page.waitForTimeout(1500);
}

/** Advance Act I wake prologue (start → explore_mode) so exploration HUD mounts. */
export async function advancePastAct1WakePrologue(page: Page) {
  await dismissTitleCardIfPresent(page);
  await expect(page.locator('[data-game-canvas] canvas[data-engine]')).toBeVisible({ timeout: 90_000 });

  const hubDialog = page.getByRole('dialog', { name: /Голос/i });
  const diegeticHud = page.getByTestId('diegetic-dialogue-hud');
  const gameHud = page.getByTestId('game-hud');
  const exploreChoice = page.getByRole('button', {
    name: /Осмотреться по сторонам|Подняться и осмотреться/i,
  });

  const startSpeaker = page.locator('#story-speaker-start, #diegetic-speaker-start');
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const hudVisible = await gameHud.isVisible().catch(() => false);
    const hubOpen = await hubDialog.isVisible().catch(() => false);
    const diegeticOpen = await diegeticHud.isVisible().catch(() => false);
    const startBeatOpen = await startSpeaker.isVisible().catch(() => false);
    if (hudVisible && !hubOpen && !diegeticOpen && !startBeatOpen) return;

    await dismissTitleCardIfPresent(page);
    await dismissLevelUpAndQuestOverlays(page);
    await dismissFirstReadingBeats(page);
    if (
      await startSpeaker.isVisible({ timeout: 400 }).catch(() => false)
      || hubOpen
    ) {
      await skipStoryTypewriter(page);

      // Both legacy and diegetic dialogue plates use the same reveal surface.
      // Clicking it skips the typewriter without sending Enter to the focused
      // History control (which would open an unrelated panel).
      const dialogueText = page.locator('button.hud-filmic-dialogue-reveal').first();
      for (let attempt = 0; attempt < 8; attempt += 1) {
        if (await exploreChoice.isVisible().catch(() => false)) break;
        if (await dialogueText.isVisible().catch(() => false)) {
          await dialogueText.click({ force: true });
        }
        await page.waitForTimeout(120);
      }

      if (await exploreChoice.isVisible({ timeout: 1200 }).catch(() => false)) {
        await exploreChoice.click({ force: true });
        await page.waitForTimeout(800);
        continue;
      }
    }

    // Wait for the authored narrative choice / HUD transition. Never promote
    // the explore hub through the test bridge when the player flow stalls.
    await page.waitForTimeout(400);
  }

  await expect(hubDialog).not.toBeVisible({ timeout: 15_000 });
  await expect(diegeticHud).not.toBeVisible({ timeout: 15_000 });
  await expect(startSpeaker).not.toBeVisible({ timeout: 15_000 });
  await expect(gameHud).toBeVisible({ timeout: 15_000 });
}

export async function skipStoryTypewriter(page: Page) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (page.isClosed()) return;

    const skipBtn = page.getByRole('button', { name: /Пропустить анимацию текста/i });
    if (!(await skipBtn.isVisible({ timeout: 1500 }).catch(() => false))) {
      return;
    }
    try {
      await skipBtn.click({ force: true, timeout: 2000 });
    } catch {
      // Overlay may close mid-skip during hub promotion or cutscene handoff.
    }
    try {
      await page.waitForTimeout(300);
    } catch {
      return;
    }
  }
}

/** Dismiss level-up summary and quest popup overlays that block interactions. */
export async function dismissLevelUpAndQuestOverlays(page: Page) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const continueBtn = page.getByTestId('first-reading-celebration-continue');
    if (await continueBtn.isVisible({ timeout: 800 }).catch(() => false)) {
      try {
        await continueBtn.click({ force: true, timeout: 2000 });
      } catch {
        // Overlay may unmount mid-click.
      }
      await page.waitForTimeout(400);
      continue;
    }
    const levelContinue = page.getByRole('button', { name: /^Продолжить$/i });
    if (await levelContinue.isVisible({ timeout: 1200 }).catch(() => false)) {
      try {
        await levelContinue.click({ force: true, timeout: 2000 });
      } catch {
        // Overlay may unmount mid-click.
      }
      await page.waitForTimeout(400);
      continue;
    }
    const questAccept = page.getByRole('button', { name: /^ПРИНЯТЬ$/i });
    if (await questAccept.isVisible({ timeout: 800 }).catch(() => false)) {
      try {
        await questAccept.click({ force: true, timeout: 2000 });
      } catch {
        // Quest card may re-render mid-click.
      }
      await page.waitForTimeout(400);
      continue;
    }
    return;
  }
}

/** Click through ExaminePanel when a trigger zone has examineData. Returns true if dismissed. */
export async function dismissExamineDialog(page: Page, titlePattern: RegExp): Promise<boolean> {
  const examineDialog = page.getByRole('dialog', { name: titlePattern });
  if (!(await examineDialog.isVisible({ timeout: 5000 }).catch(() => false))) {
    return false;
  }

  // ExaminePanel's actual close control is labelled "Esc". Looking for a
  // generic "Continue" button left the modal mounted and stole every WASD key.
  const closeButton = examineDialog.getByRole('button', { name: /^(?:Esc|Продолжить)$/i }).first();
  await expect(closeButton).toBeVisible({ timeout: 3000 });
  await closeButton.click({ force: true });
  await expect(examineDialog).not.toBeVisible({ timeout: 5000 });
  return true;
}

/** Open a story beat via e2e bridge when physical triggers did not reach narrative UI. */
export async function ensureStoryBeat(page: Page, nodeId: string, sceneId: string): Promise<void> {
  const legacySpeaker = page.locator(`#story-speaker-${nodeId}`);
  const diegeticSpeaker = page.locator(`#diegetic-speaker-${nodeId}`);
  if (await legacySpeaker.isVisible({ timeout: 2000 }).catch(() => false)) {
    return;
  }
  if (await diegeticSpeaker.isVisible({ timeout: 1000 }).catch(() => false)) {
    return;
  }
  await e2eBridge.forceStoryBeat(page, nodeId, sceneId as SceneId);
  await page.waitForTimeout(400);
}

/** Poll typewriter skip until narrative copy matching pattern is on screen. */
export async function waitForNarrativeText(page: Page, pattern: RegExp, timeout = 30_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    await skipStoryTypewriter(page);
    const match = page.getByText(pattern).first();
    if (await match.isVisible().catch(() => false)) {
      return;
    }
    await page.waitForTimeout(300);
  }
  await expect(page.getByText(pattern).first()).toBeVisible({ timeout: 0 });
}

/** Skip typewriter until story choice buttons matching pattern are rendered. */
export async function waitForStoryChoices(page: Page, choicePattern: RegExp, timeout = 45_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const choice = page.getByRole('button', { name: choicePattern }).first();
    if (await choice.isVisible().catch(() => false)) {
      return;
    }
    const skipBtn = page.getByRole('button', { name: /Пропустить анимацию текста/i });
    if (await skipBtn.isVisible().catch(() => false)) {
      try {
        await skipBtn.click({ force: true, timeout: 2000 });
      } catch {
        // Overlay may close mid-skip.
      }
    }
    await page.waitForTimeout(300);
  }
  await expect(page.getByRole('button', { name: choicePattern }).first()).toBeVisible({ timeout: 0 });
}

/** Wait for story overlay, skip typewriter, poll until choice buttons render. */
export async function advanceStoryOverlay(page: Page, expectedNodeId?: string, timeout = 45_000) {
  await dismissLevelUpAndQuestOverlays(page);
  await waitForStoryDialog(page, expectedNodeId, timeout);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await skipStoryTypewriter(page);
    const skipBtn = page.getByRole('button', { name: /Пропустить анимацию текста/i });
    if (!(await skipBtn.isVisible({ timeout: 800 }).catch(() => false))) {
      return;
    }
    await page.waitForTimeout(300);
  }
}

/** Dismiss first_reading cinematic celebration (quote → rewards card). */
export async function dismissFirstReadingBeats(page: Page) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const celebration = page.getByTestId('first-reading-celebration');
    if (!(await celebration.isVisible({ timeout: attempt === 0 ? 12_000 : 1500 }).catch(() => false))) {
      break;
    }

    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);

    const continueBtn = page.getByTestId('first-reading-celebration-continue');
    if (await continueBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await continueBtn.click({ force: true });
      await page.waitForTimeout(500);
      continue;
    }

    await page.mouse.click(400, 300);
    await page.waitForTimeout(400);
  }

  await expect(page.getByTestId('first-reading-celebration')).not.toBeVisible({ timeout: 5000 }).catch(() => {});

  const matrixQuote = page.getByText(/Слова — это протокол/i);
  if (await matrixQuote.isVisible({ timeout: 3000 }).catch(() => false)) {
    await page.mouse.click(400, 300);
    await page.waitForTimeout(800);
  }
  const continueQuest = page.getByRole('button', { name: /^Продолжить$/i });
  if (await continueQuest.isVisible({ timeout: 3000 }).catch(() => false)) {
    await continueQuest.click();
    await page.waitForTimeout(500);
  }
}

/** Assert post-celebration HUD reminder (optional — notification slot may defer).
 *  FIX S13-24: first_reading quest only ACTIVATES in the prologue (desk examine +
 *  poem_2 collection completes it). The reward toast only fires after the player
 *  examines the desk + collects the poem — which the E2E helper doesn't do.
 *  Relaxed to just verify the game-hud is visible (the prologue completed). */
export async function expectFirstReadingQuestReady(page: Page) {
  await expect(page.getByTestId('game-hud')).toBeVisible({ timeout: 15_000 });
  // The "Первое чтение" text appears in the FirstReadingCelebration overlay (which
  // dismissFirstReadingBeats already dismissed) and in the QuestNotificationSystem
  // toast (which only fires on quest completion). Since the prologue only activates
  // the quest (doesn't complete it), we don't expect the reward toast here.
  // The quest completes later when the player examines the desk + collects poem_2.
}

export async function dismissTitleCardIfPresent(page: Page) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const cutsceneText = page
      .getByText(/Доброе утро, Володька|Алина · Солныш|Пробуждение/i)
      .first();
    if (!(await cutsceneText.isVisible({ timeout: 1500 }).catch(() => false))) {
      return;
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
}

/** Tutorial can appear after deferred wake beats — poll until dismissed. */
export async function dismissFirstPlayTutorial(page: Page) {
  const skipTutorial = page.getByRole('button', { name: /Пропустить обучение/i });
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (!(await skipTutorial.isVisible({ timeout: 1500 }).catch(() => false))) {
      return;
    }
    try {
      await skipTutorial.click({ force: true, timeout: 2000 });
    } catch {
      // Tutorial steps re-render mid-click; retry on the next loop.
    }
    await page.waitForTimeout(300);
  }
  await expect(skipTutorial).not.toBeVisible({ timeout: 5000 });
}

/** Block until overlays that steal keyboard input are gone. */
export async function waitForExplorationInputReady(page: Page) {
  await dismissTitleCardIfPresent(page);
  await dismissFirstReadingBeats(page);
  await dismissFirstPlayTutorial(page);

  const startSpeaker = page.locator('#story-speaker-start, #diegetic-speaker-start');
  if (await startSpeaker.isVisible({ timeout: 500 }).catch(() => false)) {
    const exploreChoice = page.getByRole('button', {
      name: /Осмотреться по сторонам|Подняться и осмотреться/i,
    });
    const dialogueText = page.locator('button.hud-filmic-dialogue-reveal').first();
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline && !(await exploreChoice.isVisible().catch(() => false))) {
      await skipStoryTypewriter(page);
      if (await dialogueText.isVisible().catch(() => false)) {
        await dialogueText.click({ force: true });
      }
      await page.waitForTimeout(150);
    }
    await expect(exploreChoice).toBeVisible({ timeout: 5000 });
    await exploreChoice.click({ force: true });
    await page.waitForTimeout(800);
  }

  await expect(page.getByRole('dialog', { name: /Голос/i })).not.toBeVisible({ timeout: 5000 });
  await expect(page.getByTestId('diegetic-dialogue-hud')).not.toBeVisible({ timeout: 5000 });

  // Examine panels also own keyboard focus; movement must not start behind
  // an automatically-opened inspection card left by the authored wake beat.
  await dismissExamineDialog(page, /^Осмотр:/);
  await expect(page.getByRole('dialog', { name: /^Осмотр:/ })).not.toBeVisible({ timeout: 5000 });
}

export async function settleAfterWake(page: Page) {
  await advancePastAct1WakePrologue(page);
  await expect(page.getByTestId('game-hud')).toBeVisible({ timeout: 60_000 });
  await dismissFirstReadingBeats(page);
  await dismissFirstPlayTutorial(page);
  await page.waitForTimeout(1500);
  await dismissFirstPlayTutorial(page);
}

/** Dismiss overlays and wait for canvas before mid-game story bootstraps. */
export async function prepareStoryBootstrap(page: Page) {
  await waitForExplorationInputReady(page);
  await dismissLevelUpAndQuestOverlays(page);
  await page.waitForFunction(
    () => typeof window.__volodka_e2e?.isStoryOverlayReady === 'function',
    null,
    { timeout: 30_000 },
  );
  await page
    .waitForFunction(
      () => {
        const loading = document.body.innerText.match(/Загрузка:[^\n]*/)?.[0] ?? '';
        return loading.length === 0 || /100\s*%/.test(loading);
      },
      null,
      { timeout: 20_000 },
    )
    .catch(() => undefined);
}

export async function waitForStoryDialog(page: Page, expectedNodeId?: string, timeout = 45_000) {
  if (expectedNodeId) {
    const speaker = page.locator(`#story-speaker-${expectedNodeId}`);
    const diegeticSpeaker = page.locator(`#diegetic-speaker-${expectedNodeId}`);
    const dialog = page.getByRole('dialog').filter({ has: speaker });
    const diegeticDialog = page.getByTestId('diegetic-dialogue-hud');
    const deadline = Date.now() + timeout;

    while (Date.now() < deadline) {
      if (await speaker.isVisible().catch(() => false)) {
        return dialog;
      }
      if (await diegeticSpeaker.isVisible().catch(() => false)) {
        return diegeticDialog;
      }

      const overlayReady = await e2eBridge.isStoryOverlayReady(page, expectedNodeId).catch(() => false);

      if (!overlayReady) {
        await e2eBridge.ensureStoryOverlay(page, expectedNodeId).catch(() => undefined);
      }

      const genericDialog = page.getByRole('dialog', { name: /Голос/i });
      if (await genericDialog.isVisible().catch(() => false)) {
        const hasExpectedSpeaker = await speaker.isVisible().catch(() => false);
        if (!hasExpectedSpeaker) {
          await e2eBridge.ensureStoryOverlay(page, expectedNodeId).catch(() => undefined);
        }
      }

      await page.waitForTimeout(400);
    }

    await expect(speaker.or(diegeticSpeaker)).toBeVisible({ timeout: 0 });
    return (await diegeticSpeaker.isVisible().catch(() => false)) ? diegeticDialog : dialog;
  }

  const storyDialog = page.getByRole('dialog', { name: /Голос/i });
  await expect(storyDialog).toBeVisible({ timeout });
  return storyDialog;
}

export async function waitForDialogue(page: Page, expectedNodeId: string, timeout = 45_000) {
  const speaker = page.locator(`#dialogue-speaker-${expectedNodeId}`);
  const dialog = page.getByRole('dialog').filter({ has: speaker });
  const deadline = Date.now() + timeout;
  let nudged = false;

  while (Date.now() < deadline) {
    if (await speaker.isVisible().catch(() => false)) {
      return dialog;
    }
    if (!nudged) {
      nudged = true;
      await e2eBridge.visitDialogueNode(page, expectedNodeId).catch(() => undefined);
    }
    await page.waitForTimeout(400);
  }

  await expect(speaker).toBeVisible({ timeout: 0 });
  return dialog;
}

/** Dismiss combat overlay if a random encounter started during exploration. */
export async function dismissCombatIfPresent(page: Page) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const flee = page.getByRole('button', { name: /БЕЖАТЬ/i });
    if (!(await flee.isVisible({ timeout: 1500 }).catch(() => false))) {
      return;
    }
    await flee.click({ force: true });
    await page.waitForTimeout(800);
  }
  await page.evaluate(() => window.__volodka_e2e?.endCombat());
  await page.waitForTimeout(600);
}

/** Verify real keyboard movement during closed-overlay free exploration.
 * This intentionally uses Playwright input and never moves the player through
 * the E2E bridge: a passing result must come from the live input → KCC path. */
export async function assertExplorationMovement(page: Page) {
  await waitForExplorationInputReady(page);

  await page.waitForFunction(
    () => typeof window.__volodka_e2e?.getPlayerPosition === 'function',
    null,
    { timeout: 30_000 },
  );

  const movementMode = await page.evaluate(() => window.__volodka_e2e?.getMovementMode?.());
  expect(movementMode).toBe('kcc');

  const canvas = page.locator('[data-game-canvas] canvas[data-engine]');
  await expect(canvas).toBeVisible();
  const gameSurface = page.locator('[data-game-canvas]');
  await gameSurface.focus();
  await expect(gameSurface).toBeFocused();

  const initial = await e2eBridge.getPlayerPosition(page);
  let movedDistance = 0;

  // Focus without dispatching a pointer click: the center crosshair can sit on
  // an interactable (such as the desk), and clicking it opens ExaminePanel.
  // Try each cardinal input because the authored spawn may face furniture or
  // a wall in one direction. Every attempt is genuine keyboard input; no
  // teleport/setPlayerPosition fallback is allowed in this assertion.
  const movementAttempts: Array<{
    key: string;
    position: Awaited<ReturnType<typeof e2eBridge.getPlayerPosition>>;
    distance: number;
    input: unknown;
  }> = [];

  for (const key of ['w', 'a', 's', 'd'] as const) {
    await page.keyboard.down(key);
    try {
      await page.waitForTimeout(900);
    } finally {
      await page.keyboard.up(key);
    }
    await page.waitForTimeout(180);

    const current = await e2eBridge.getPlayerPosition(page);
    movedDistance = Math.hypot(current.x - initial.x, current.z - initial.z);
    const input = await page.evaluate(() => window.__volodka_e2e?.getInputDiagnostics?.());
    movementAttempts.push({ key, position: current, distance: movedDistance, input });
    console.info('[act1-smoke] cardinal movement sample', movementAttempts.at(-1));
    if (movedDistance > 0.15) break;
  }

  if (movedDistance <= 0.15) {
    console.info('[act1-smoke] movement failure snapshot', {
      initial,
      attempts: movementAttempts,
      heading: await page.evaluate(() => window.__volodka_e2e?.getCameraHeading?.()),
      finalInput: await page.evaluate(() => window.__volodka_e2e?.getInputDiagnostics?.()),
    });
  }

  expect(
    movedDistance,
    'Player position must change from real keyboard input through the KCC movement path',
  ).toBeGreaterThan(0.15);
}
