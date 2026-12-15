import { devWarn } from '@/shared/utils/devLog';

type IdleDeadlineLike = {
  timeRemaining(): number;
  didTimeout: boolean;
};

type IdleWindow = Window & {
  requestIdleCallback?: (callback: (deadline: IdleDeadlineLike) => void) => number;
  cancelIdleCallback?: (handle: number) => void;
};

const MIN_IDLE_MS = 3;
const FALLBACK_DELAY_MS = 96;
const workQueue = new Map<number, () => void>();
let nextTaskId = 0;
let idleHandle: number | null = null;
let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

function getIdleWindow(): IdleWindow | null {
  return typeof window === 'undefined' ? null : window as IdleWindow;
}

function cancelScheduledDrain(): void {
  const idleWindow = getIdleWindow();
  if (idleHandle !== null) {
    idleWindow?.cancelIdleCallback?.(idleHandle);
    idleHandle = null;
  }
  if (fallbackTimer !== null) {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }
}

function runOneTask(): void {
  const entry = workQueue.entries().next().value as [number, (() => void)] | undefined;
  if (!entry) return;

  workQueue.delete(entry[0]);
  try {
    entry[1]();
  } catch (error) {
    devWarn('[sceneWorkScheduler] scene task failed:', error);
  }
  scheduleDrain();
}

/**
 * Serialize expensive scene assembly work across all mounted components.
 * requestIdleCallback browsers run one task only in a genuine idle slot.
 * Browsers without it receive a throttled fallback (not one task per frame),
 * so heavy clone/measurement work cannot consume every rendered frame.
 */
function scheduleDrain(): void {
  if (workQueue.size === 0 || idleHandle !== null || fallbackTimer !== null) return;

  const idleWindow = getIdleWindow();
  if (idleWindow?.requestIdleCallback) {
    idleHandle = idleWindow.requestIdleCallback((deadline) => {
      idleHandle = null;
      if (workQueue.size === 0) return;
      if (!deadline.didTimeout && deadline.timeRemaining() < MIN_IDLE_MS) {
        scheduleDrain();
        return;
      }
      runOneTask();
    });
    return;
  }

  fallbackTimer = setTimeout(() => {
    fallbackTimer = null;
    runOneTask();
  }, FALLBACK_DELAY_MS);
}

/** Queue one synchronous scene task; the returned function removes it if pending. */
export function scheduleSceneIdleTask(task: () => void): () => void {
  const taskId = ++nextTaskId;
  let active = true;
  workQueue.set(taskId, task);
  scheduleDrain();

  return () => {
    if (!active) return;
    active = false;
    workQueue.delete(taskId);
    if (workQueue.size === 0) cancelScheduledDrain();
  };
}

/** Test-only reset for the module-level work queue. */
export function resetSceneWorkSchedulerForTests(): void {
  workQueue.clear();
  cancelScheduledDrain();
  nextTaskId = 0;
}
