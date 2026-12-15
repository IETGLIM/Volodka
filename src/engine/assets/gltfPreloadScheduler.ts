/**
 * Spreads GLTF preload kicks across idle slices so scene:enter does not start
 * a dozen Draco/Meshopt decodes in the same frame.
 */

import { eventBus } from '@/engine/EventBus';

import { devWarn } from '@/shared/utils/devLog';
export enum GltfPreloadPriority {
  Critical = 0,
  High = 1,
  Normal = 2,
  Low = 3,
  Deferred = 4,
}

type QueueEntry = {
  run: () => void;
  priority: GltfPreloadPriority;
};

const queue = new Map<string, QueueEntry>();
let generation = 0;
let drainHandle: ReturnType<typeof setTimeout> | number | null = null;
let manualPauseActive = false;
let uiOverlayPauseCount = 0;
let preloadPaused = false;
let combatLifecycleHooked = false;

function syncPreloadPaused(): void {
  const nextPaused = manualPauseActive || uiOverlayPauseCount > 0;
  if (preloadPaused === nextPaused) return;
  preloadPaused = nextPaused;
  if (preloadPaused) {
    cancelDrain();
    return;
  }
  if (queue.size > 0) scheduleDrain();
}

const BATCH_SIZE = 1;

function hookCombatPreloadLifecycle(): void {
  if (combatLifecycleHooked) return;
  combatLifecycleHooked = true;
  eventBus.on('combat:end', () => {
    setGltfPreloadPaused(false);
  });
}

/**
 * FIX (v4.17.1): disposeEventBus() стирает listener 'combat:end', но
 * combatLifecycleHooked оставался true — после StrictMode-ремаунта
 * (revive) повторного hook не происходило, и после первого же боя
 * manualPauseActive оставался true НАВСЕГДА: очередь прелоада стояла на
 * паузе, модели не догружались. Сбрасываем хук-флаг и паузу из
 * resetEngineModuleRuntimeState (полный teardown сессии).
 */
export function rearmGltfPreloadCombatHook(): void {
  combatLifecycleHooked = false;
  manualPauseActive = false;
  syncPreloadPaused();
}

/** Pause idle GLB preloads during encounter beat / combat UI mount (main-thread headroom). */
export function setGltfPreloadPaused(paused: boolean): void {
  if (manualPauseActive === paused) return;
  manualPauseActive = paused;
  syncPreloadPaused();
}

/** Pause background GLB preloads while examine / story overlays are open. */
export function pauseGltfPreloadForUiOverlay(): void {
  uiOverlayPauseCount += 1;
  syncPreloadPaused();
}

export function resumeGltfPreloadForUiOverlay(): void {
  uiOverlayPauseCount = Math.max(0, uiOverlayPauseCount - 1);
  syncPreloadPaused();
}

export function isGltfPreloadPaused(): boolean {
  return preloadPaused;
}

/** Encounter presentation — defer background NPC/prop preloads until combat ends. */
export function pauseGltfPreloadForEncounter(): void {
  hookCombatPreloadLifecycle();
  setGltfPreloadPaused(true);
}

function cancelDrain(): void {
  if (drainHandle === null) return;
  if (typeof cancelIdleCallback !== 'undefined' && typeof drainHandle === 'number') {
    cancelIdleCallback(drainHandle);
  } else {
    clearTimeout(drainHandle as ReturnType<typeof setTimeout>);
  }
  drainHandle = null;
}

function scheduleDrain(): void {
  if (preloadPaused || drainHandle !== null || queue.size === 0) return;

  const gen = generation;
  const drain = (deadline?: IdleDeadline) => {
    drainHandle = null;
    if (gen !== generation) return;

    // A timeout-based idle callback can run in the middle of sustained frame
    // work. Starting a GLTF preload there adds parsing/decoder work to an
    // already busy main thread — exactly when gameplay needs input/render time.
    // Only kick a preload when the browser reports a usable idle slice.
    if (deadline && deadline.timeRemaining() < 4) {
      scheduleDrain();
      return;
    }

    drainBatch(gen);
  };

  if (typeof requestIdleCallback !== 'undefined') {
    // No timeout: preloads are opportunistic and must never be forced into a
    // busy frame. They can wait; the active scene already renders on demand.
    drainHandle = requestIdleCallback(drain);
  } else {
    // Safari/older browsers: yield between kicks instead of chaining 0ms tasks.
    drainHandle = setTimeout(drain, 96);
  }
}

function drainBatch(gen: number): void {
  if (preloadPaused || gen !== generation || queue.size === 0) return;

  const entries = [...queue.entries()].sort(
    (a, b) => a[1].priority - b[1].priority,
  );

  let processed = 0;
  for (const [url, entry] of entries) {
    if (processed >= BATCH_SIZE) break;
    queue.delete(url);
    try {
      entry.run();
    } catch (err) {
      devWarn('[gltfPreloadScheduler] preload failed:', url, err);
    }
    processed += 1;
  }

  if (queue.size > 0) scheduleDrain();
}

/** Queue a GLB URL for idle-time preload. Duplicate URLs coalesce to highest priority. */
export function scheduleGltfPreload(
  url: string,
  run: () => void,
  priority: GltfPreloadPriority,
): void {
  if (!url) return;

  const existing = queue.get(url);
  if (existing) {
    if (priority < existing.priority) {
      queue.set(url, { run, priority });
    }
    scheduleDrain();
    return;
  }

  queue.set(url, { run, priority });
  scheduleDrain();
}

/** Drop pending preloads when the destination scene changes. */
export function resetGltfPreloadQueue(): void {
  generation += 1;
  queue.clear();
  cancelDrain();
}

/** Test-only reset */
export function resetGltfPreloadSchedulerForTests(): void {
  resetGltfPreloadQueue();
  combatLifecycleHooked = false;
  manualPauseActive = false;
  uiOverlayPauseCount = 0;
  preloadPaused = false;
}
