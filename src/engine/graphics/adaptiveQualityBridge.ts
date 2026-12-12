/**
 * Runtime adaptive quality — subscribes to budget violations and degrades preset
 * after sustained FPS failures (15s window), then re-arms upward after 30s clean budget.
 * Bound at engine boot via reviveGameEngine (kept as "bridge" to match gpuResourceBaselineBridge).
 */

import {
  degradeQualityPresetOneTier,
  upgradeQualityPresetOneTier,
} from '@/engine/graphics/adaptiveQualityDegrade';
import { subscribeRuntimeBudgetViolations } from '@/engine/performance/runtimeBudgetEvents';
import type { BudgetViolation } from '@/engine/performance/RuntimeBudgetMonitor';
import { registerHmrDispose } from '@/shared/dev/hmrDispose';
import { setGfxPressureLevel } from '@/engine/graphics/gfxPressureState';

/** Max one strike per second — ignores per-frame violation spam. */
const STRIKE_INTERVAL_MS = 1000;
/** Strikes required before degrading (15s sustained bad FPS — avoids degrading on transient spikes). */
const STRIKES_REQUIRED = 15;
/** Clear strike counter after this long without FPS fail. */
const STRIKE_RESET_MS = 5000;
/** Upgrade one tier after this long without FPS fail since last failure. */
const CLEAN_BUDGET_MS = 30_000;
const CLEAN_CHECK_INTERVAL_MS = 1000;
/** Recovery requires recent frame-budget observations; idle time is not proof of a clean GPU. */
const BUDGET_SAMPLE_STALE_MS = 5000;
/** After a successful upgrade, wait this long before attempting another recovery step. */
const RECOVERY_COOLDOWN_MS = 20_000;

let unsubViolations: (() => void) | null = null;
let cleanCheckInterval: ReturnType<typeof setInterval> | null = null;
/** Fractional strikes: fps-fail = +1, drawCalls-fail = +0.5 (см. v4.48). */
let strikes = 0;
let lastStrikeMs = 0;
let lastFailMs: number | null = null;
/** Timestamp of the last successful upgrade, used to pace multi-step recovery. */
let lastUpgradeMs: number | null = null;
let lastBudgetSampleMs = 0;
let enabled = true;

function hasFpsFail(violations: BudgetViolation[]): boolean {
  return violations.some((v) => v.id === 'fps' && v.severity === 'fail');
}

/* PERF FIX (v4.48): GPU-давление раньше падения FPS. Превышение
 * per-scene бюджета drawCalls раньше только warning'алось — автопилот
 * качества реагировал уже ПОСЛЕ обвала FPS. Теперь sustained drawCalls-fail
 * тоже копит страйки, но вдвое медленнее (30с вместо 15с) — GPU-давление
 * деградирует пресет заранее, не дожидаясь фризов. */
function hasDrawCallsFail(violations: BudgetViolation[]): boolean {
  return violations.some((v) => v.id === 'drawCalls' && v.severity === 'fail');
}

/** Hard GPU resource pressure must also block automatic quality recovery. */
function hasGpuResourceFail(violations: BudgetViolation[]): boolean {
  return violations.some((v) =>
    (v.id === 'gpuMemory' || v.id === 'gpuMemoryDrift'
      || v.id === 'gpuTextures' || v.id === 'gpuGeometries')
    && v.severity === 'fail',
  );
}

function tryUpgradeAfterCleanBudget(now: number): void {
  if (!enabled || lastFailMs == null) return;
  if (lastBudgetSampleMs === 0 || now - lastBudgetSampleMs > BUDGET_SAMPLE_STALE_MS) return;
  if (now - lastFailMs < CLEAN_BUDGET_MS) return;
  // Pace multi-step recovery: don't upgrade again too soon after a previous upgrade
  if (lastUpgradeMs != null && now - lastUpgradeMs < RECOVERY_COOLDOWN_MS) return;

  const result = upgradeQualityPresetOneTier();
  if (result != null) {
    // Restore the user's authored visual settings; only the temporary pressure
    // overlay is cleared. Keep lastFailMs so multi-tier recovery stays paced.
    setGfxPressureLevel('none');
    lastUpgradeMs = now;
  } else {
    // Already at max tier — no more recovery needed.
    setGfxPressureLevel('none');
    lastFailMs = null;
  }
  strikes = 0;
  lastStrikeMs = 0;
}

function onRuntimeBudgetViolations(violations: BudgetViolation[]): void {
  if (!enabled) return;

  const now = performance.now();
  lastBudgetSampleMs = now;

  const fpsFail = hasFpsFail(violations);
  const drawCallsFail = hasDrawCallsFail(violations);
  const gpuResourceFail = hasGpuResourceFail(violations);
  const hasRenderPressure = fpsFail || drawCallsFail || gpuResourceFail;

  if (!hasRenderPressure) {
    if (lastFailMs != null && now - lastFailMs > STRIKE_RESET_MS) {
      strikes = 0;
    }
    tryUpgradeAfterCleanBudget(now);
    return;
  }

  lastFailMs = now;

  if (lastStrikeMs > 0 && now - lastStrikeMs < STRIKE_INTERVAL_MS) return;
  lastStrikeMs = now;
  /* FPS/GPU-resource fail = full strike; drawCalls-only fail = half strike.
   * Degrade after 15s of sustained FPS/resource pressure or 30s of draw-call
   * pressure. A simultaneous FPS + drawCalls failure is not double-counted. */
  if (fpsFail || gpuResourceFail) {
    strikes += 1;
  } else if (drawCallsFail) {
    strikes += 0.5;
  }

  if (strikes < STRIKES_REQUIRED) return;

  // Reduce the effective render workload without writing to localStorage:
  // an explicit user opt-out (or opt-in) for PostFX/particles must survive.
  if (gpuResourceFail || fpsFail) {
    setGfxPressureLevel('critical');
  } else if (drawCallsFail) {
    setGfxPressureLevel('memory');
  }
  degradeQualityPresetOneTier();
  strikes = 0;
}

export function setAdaptiveQualityBridgeEnabled(value: boolean): void {
  enabled = value;
  if (!value) {
    strikes = 0;
    lastStrikeMs = 0;
    lastFailMs = null;
    lastUpgradeMs = null;
    lastBudgetSampleMs = 0;
    setGfxPressureLevel('none');
  }
}

export function bindAdaptiveQualityBridge(): void {
  unsubViolations?.();
  if (cleanCheckInterval != null) {
    clearInterval(cleanCheckInterval);
    cleanCheckInterval = null;
  }
  strikes = 0;
  lastStrikeMs = 0;
  lastFailMs = null;
  lastUpgradeMs = null;
  lastBudgetSampleMs = 0;
  enabled = true;
  setGfxPressureLevel('none');
  unsubViolations = subscribeRuntimeBudgetViolations(onRuntimeBudgetViolations);
  cleanCheckInterval = setInterval(() => {
    tryUpgradeAfterCleanBudget(performance.now());
  }, CLEAN_CHECK_INTERVAL_MS);
}

export function unbindAdaptiveQualityBridge(): void {
  unsubViolations?.();
  unsubViolations = null;
  if (cleanCheckInterval != null) {
    clearInterval(cleanCheckInterval);
    cleanCheckInterval = null;
  }
  strikes = 0;
  lastStrikeMs = 0;
  lastFailMs = null;
  lastUpgradeMs = null;
  lastBudgetSampleMs = 0;
  setGfxPressureLevel('none');
}

/** Test hook — reset hysteresis without unsubscribing. */
export function resetAdaptiveQualityBridgeState(): void {
  strikes = 0;
  lastStrikeMs = 0;
  lastFailMs = null;
  lastUpgradeMs = null;
  lastBudgetSampleMs = 0;
}

registerHmrDispose(unbindAdaptiveQualityBridge);
