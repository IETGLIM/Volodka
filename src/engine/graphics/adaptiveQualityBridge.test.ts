import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  degradeQualityPresetOneTier,
  upgradeQualityPresetOneTier,
} from './adaptiveQualityDegrade';
import {
  bindAdaptiveQualityBridge,
  resetAdaptiveQualityBridgeState,
  unbindAdaptiveQualityBridge,
} from './adaptiveQualityBridge';
import { clearAllSessionQualityOverrides } from './autoQualitySession';
import { GRAPHICS_SETTINGS_KEY } from './qualityPresets';
import { emitRuntimeBudgetViolations } from '@/engine/performance/runtimeBudgetEvents';
import type { BudgetViolation } from '@/engine/performance/RuntimeBudgetMonitor';

vi.mock('./adaptiveQualityDegrade', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./adaptiveQualityDegrade')>();
  return {
    ...actual,
    degradeQualityPresetOneTier: vi.fn(actual.degradeQualityPresetOneTier),
    upgradeQualityPresetOneTier: vi.fn(actual.upgradeQualityPresetOneTier),
  };
});

function mockLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
    clear: () => { store.clear(); },
  };
}

function fpsFailViolation(): BudgetViolation[] {
  return [{ id: 'fps', severity: 'fail', message: 'FPS low', value: 20, limit: 30 }];
}

function fpsWarnViolation(): BudgetViolation[] {
  return [{ id: 'fps', severity: 'warn', message: 'FPS warn', value: 40, limit: 60 }];
}

function drawCallsFailViolation(): BudgetViolation[] {
  return [{ id: 'drawCalls', severity: 'fail', message: 'Draw calls high', value: 900, limit: 600 }];
}

function gpuMemoryFailViolation(): BudgetViolation[] {
  return [{ id: 'gpuMemory', severity: 'fail', message: 'GPU memory high', value: 1400, limit: 1200 }];
}

describe('adaptiveQualityBridge', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', mockLocalStorage());
    vi.stubGlobal('window', {
      innerWidth: 1920,
      devicePixelRatio: 2,
      dispatchEvent: vi.fn(),
    });
    clearAllSessionQualityOverrides();
    resetAdaptiveQualityBridgeState();
    bindAdaptiveQualityBridge();
    vi.mocked(degradeQualityPresetOneTier).mockClear();
    vi.mocked(upgradeQualityPresetOneTier).mockClear();
  });

  afterEach(() => {
    unbindAdaptiveQualityBridge();
    clearAllSessionQualityOverrides();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('degrades after 15s sustained fps failures', () => {
    for (let i = 0; i < 15; i += 1) {
      emitRuntimeBudgetViolations(fpsFailViolation());
      vi.advanceTimersByTime(1000);
    }
    expect(degradeQualityPresetOneTier).toHaveBeenCalledTimes(1);
  });

  it('degrades after sustained draw-call failures even while FPS is healthy', () => {
    for (let i = 0; i < 31; i += 1) {
      emitRuntimeBudgetViolations(drawCallsFailViolation());
      vi.advanceTimersByTime(1000);
    }
    expect(degradeQualityPresetOneTier).toHaveBeenCalledTimes(1);
  });

  it('does not degrade on draw-call warnings alone', () => {
    const warning: BudgetViolation[] = [
      { id: 'drawCalls', severity: 'warn', message: 'Draw calls near limit', value: 550, limit: 600 },
    ];
    for (let i = 0; i < 30; i += 1) {
      emitRuntimeBudgetViolations(warning);
      vi.advanceTimersByTime(1000);
    }
    expect(degradeQualityPresetOneTier).not.toHaveBeenCalled();
  });

  it('degrades on sustained hard GPU memory pressure', () => {
    for (let i = 0; i < 15; i += 1) {
      emitRuntimeBudgetViolations(gpuMemoryFailViolation());
      vi.advanceTimersByTime(1000);
    }
    expect(degradeQualityPresetOneTier).toHaveBeenCalledTimes(1);
  });

  it('preserves explicit PostFX and particle preferences while adapting quality', () => {
    localStorage.setItem('volodka_postfx', 'false');
    localStorage.setItem('volodka_particles', 'true');

    for (let i = 0; i < 15; i += 1) {
      emitRuntimeBudgetViolations(fpsFailViolation());
      vi.advanceTimersByTime(1000);
    }

    expect(degradeQualityPresetOneTier).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('volodka_postfx')).toBe('false');
    expect(localStorage.getItem('volodka_particles')).toBe('true');
  });

  it('does not degrade on a single fps failure spike', () => {
    emitRuntimeBudgetViolations(fpsFailViolation());
    vi.advanceTimersByTime(4000);
    emitRuntimeBudgetViolations(fpsWarnViolation());
    vi.advanceTimersByTime(4000);
    expect(degradeQualityPresetOneTier).not.toHaveBeenCalled();
  });

  it('upgrades one tier after 30s clean budget since last fps fail', () => {
    emitRuntimeBudgetViolations(fpsFailViolation());
    vi.advanceTimersByTime(30_000);
    emitRuntimeBudgetViolations(fpsWarnViolation());
    expect(upgradeQualityPresetOneTier).toHaveBeenCalledTimes(1);
  });

  it('does not recover while the renderer is idle and no fresh budget samples arrive', () => {
    emitRuntimeBudgetViolations(fpsFailViolation());
    vi.advanceTimersByTime(40_000);

    expect(upgradeQualityPresetOneTier).not.toHaveBeenCalled();
  });

  it('calls degrade at min preset but cannot step lower', () => {
    localStorage.setItem(GRAPHICS_SETTINGS_KEY, 'low');
    for (let i = 0; i < 15; i += 1) {
      emitRuntimeBudgetViolations(fpsFailViolation());
      vi.advanceTimersByTime(1000);
    }
    expect(degradeQualityPresetOneTier).toHaveBeenCalledTimes(1);
    expect(vi.mocked(degradeQualityPresetOneTier).mock.results[0]?.value).toBeNull();
  });

  it('bind is idempotent', () => {
    bindAdaptiveQualityBridge();
    bindAdaptiveQualityBridge();
    for (let i = 0; i < 15; i += 1) {
      emitRuntimeBudgetViolations(fpsFailViolation());
      vi.advanceTimersByTime(1000);
    }
    expect(degradeQualityPresetOneTier).toHaveBeenCalledTimes(1);
  });
});
