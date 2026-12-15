import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  resetSceneWorkSchedulerForTests,
  scheduleSceneIdleTask,
} from './sceneWorkScheduler';

describe('sceneWorkScheduler', () => {
  afterEach(() => {
    resetSceneWorkSchedulerForTests();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('runs one expensive task per throttled fallback slice', () => {
    vi.useFakeTimers();
    const order: string[] = [];

    scheduleSceneIdleTask(() => order.push('first'));
    scheduleSceneIdleTask(() => order.push('second'));
    scheduleSceneIdleTask(() => order.push('third'));

    vi.advanceTimersByTime(95);
    expect(order).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(order).toEqual(['first']);

    vi.advanceTimersByTime(95);
    expect(order).toEqual(['first']);

    vi.advanceTimersByTime(1);
    expect(order).toEqual(['first', 'second']);

    vi.advanceTimersByTime(96);
    expect(order).toEqual(['first', 'second', 'third']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels work that no longer belongs to the mounted scene', () => {
    vi.useFakeTimers();
    const order: string[] = [];

    scheduleSceneIdleTask(() => order.push('active'));
    const cancelStale = scheduleSceneIdleTask(() => order.push('stale'));
    cancelStale();

    vi.advanceTimersByTime(96);
    expect(order).toEqual(['active']);
    expect(vi.getTimerCount()).toBe(0);
  });
});
