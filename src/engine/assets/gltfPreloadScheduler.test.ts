import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GltfPreloadPriority,
  isGltfPreloadPaused,
  pauseGltfPreloadForUiOverlay,
  resetGltfPreloadSchedulerForTests,
  resumeGltfPreloadForUiOverlay,
  scheduleGltfPreload,
  setGltfPreloadPaused,
} from './gltfPreloadScheduler';

describe('gltfPreloadScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetGltfPreloadSchedulerForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetGltfPreloadSchedulerForTests();
  });

  it('runs one preload per idle slice in priority order', () => {
    const order: string[] = [];

    scheduleGltfPreload('b.glb', () => order.push('b'), GltfPreloadPriority.Normal);
    scheduleGltfPreload('a.glb', () => order.push('a'), GltfPreloadPriority.Critical);
    scheduleGltfPreload('c.glb', () => order.push('c'), GltfPreloadPriority.Low);

    vi.runOnlyPendingTimers();
    expect(order).toEqual(['a']);

    vi.runOnlyPendingTimers();
    expect(order).toEqual(['a', 'b']);

    vi.runOnlyPendingTimers();
    expect(order).toEqual(['a', 'b', 'c']);
  });

  it('yields between fallback preload kicks instead of chaining 0ms tasks', () => {
    const order: string[] = [];

    scheduleGltfPreload('a.glb', () => order.push('a'), GltfPreloadPriority.Critical);
    scheduleGltfPreload('b.glb', () => order.push('b'), GltfPreloadPriority.Normal);

    vi.advanceTimersByTime(95);
    expect(order).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(order).toEqual(['a']);

    vi.advanceTimersByTime(95);
    expect(order).toEqual(['a']);

    vi.advanceTimersByTime(1);
    expect(order).toEqual(['a', 'b']);
  });

  it('coalesces duplicate URLs to the highest priority runner', () => {
    const runs: string[] = [];

    scheduleGltfPreload('x.glb', () => runs.push('low'), GltfPreloadPriority.Low);
    scheduleGltfPreload('x.glb', () => runs.push('critical'), GltfPreloadPriority.Critical);

    vi.runOnlyPendingTimers();
    expect(runs).toEqual(['critical']);
  });

  it('holds the queue while paused and resumes in priority order', () => {
    const order: string[] = [];

    scheduleGltfPreload('a.glb', () => order.push('a'), GltfPreloadPriority.Critical);
    setGltfPreloadPaused(true);
    vi.runOnlyPendingTimers();
    expect(order).toEqual([]);
    expect(isGltfPreloadPaused()).toBe(true);

    setGltfPreloadPaused(false);
    vi.runOnlyPendingTimers();
    expect(order).toEqual(['a']);
  });

  it('stays paused while UI overlay hold is active even after manual resume', () => {
    const order: string[] = [];

    scheduleGltfPreload('a.glb', () => order.push('a'), GltfPreloadPriority.Critical);
    pauseGltfPreloadForUiOverlay();
    setGltfPreloadPaused(true);
    setGltfPreloadPaused(false);
    vi.runOnlyPendingTimers();
    expect(order).toEqual([]);
    expect(isGltfPreloadPaused()).toBe(true);

    resumeGltfPreloadForUiOverlay();
    vi.runOnlyPendingTimers();
    expect(order).toEqual(['a']);
  });
});
