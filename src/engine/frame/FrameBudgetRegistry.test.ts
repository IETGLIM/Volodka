import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FRAME_BUDGET_MS,
  getLastSkippedTickCount,
  registerFrameTick,
  setFrameTickEnabled,
  resetFrameBudgetRegistryForTests,
  runFrameBudget,
  runPostFrameBudget,
  unregisterFrameTick,
} from './FrameBudgetRegistry';
import { resetFrameVisibilityForTests } from './frameVisibility';
import { DEFAULT_FRAME_GAME_SNAPSHOT } from './frameGameSnapshot';
import type { FrameTickContext } from './types';

function fakeCtx(): FrameTickContext {
  return {
    state: {} as FrameTickContext['state'],
    delta: 1 / 60,
    game: DEFAULT_FRAME_GAME_SNAPSHOT,
  };
}

describe('FrameBudgetRegistry soft-skip', () => {
  let now = 0;

  beforeEach(() => {
    resetFrameVisibilityForTests();
    resetFrameBudgetRegistryForTests();
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetFrameBudgetRegistryForTests();
  });

  /** Advance simulated clock inside a tick so elapsed contributes to the budget. */
  function burn(ms: number): () => void {
    return () => {
      now += ms;
    };
  }

  it('lets an opted-in physics tick catch up while default ticks keep the shared 50ms clamp', () => {
    const deltas: Record<string, number> = {};

    registerFrameTick('player', ({ delta }) => {
      deltas.physics = delta;
    }, { label: 'physics', phase: 'pre_physics', maxDelta: 0.2 });
    registerFrameTick('player', ({ delta }) => {
      deltas.animation = delta;
    }, { label: 'animation', phase: 'post_physics', maxDelta: 0.2 });
    registerFrameTick('camera', ({ delta }) => {
      deltas.camera = delta;
    }, { label: 'camera', phase: 'pre_physics' });

    runFrameBudget({
      ...fakeCtx(),
      delta: 0.05,
      rawDelta: 0.18,
    });

    expect(deltas.physics).toBeCloseTo(0.18, 10);
    expect(deltas.animation).toBeCloseTo(0.18, 10);
    expect(deltas.camera).toBe(0.05);
  });

  it('caps an opted-in physics tick at its declared sub-step budget', () => {
    let physicsDelta = 0;

    registerFrameTick('player', ({ delta }) => {
      physicsDelta = delta;
    }, { label: 'physics', phase: 'pre_physics', maxDelta: 0.2 });

    runFrameBudget({
      ...fakeCtx(),
      delta: 0.05,
      rawDelta: 0.65,
    });

    expect(physicsDelta).toBe(0.2);
  });

  it('runs all ticks when under budget', () => {
    const order: string[] = [];
    registerFrameTick('player', () => order.push('player'), { label: 'p' });
    registerFrameTick('weather', () => order.push('weather'), { label: 'w' });
    registerFrameTick('misc', () => order.push('misc'), { label: 'm' });

    runFrameBudget(fakeCtx());

    expect(order).toEqual(['player', 'weather', 'misc']);
    expect(getLastSkippedTickCount()).toBe(0);
  });

  it('skips non-critical ticks after cumulative work exceeds FRAME_BUDGET_MS', () => {
    const order: string[] = [];
    // Critical work alone exceeds the 16.67ms budget.
    registerFrameTick(
      'player',
      () => {
        order.push('player');
        now += FRAME_BUDGET_MS + 1;
      },
      { label: 'physics' },
    );
    registerFrameTick('weather', () => order.push('weather'), { label: 'rain' });
    registerFrameTick('postfx', () => order.push('postfx'), { label: 'godrays' });
    registerFrameTick('misc', () => order.push('misc'), { label: 'props' });

    runFrameBudget(fakeCtx());

    expect(order).toEqual(['player']);
    expect(getLastSkippedTickCount()).toBe(3);
  });

  it('always runs later critical ticks even when already over budget', () => {
    const order: string[] = [];
    registerFrameTick('interaction', burn(FRAME_BUDGET_MS + 1), { label: 'input' });
    registerFrameTick('player', () => order.push('player'), { label: 'physics' });
    registerFrameTick('npc', () => order.push('npc'), { label: 'ai' });
    registerFrameTick('camera', () => order.push('camera'), { label: 'follow' });
    registerFrameTick('weather', () => order.push('weather'), { label: 'fx' });

    runFrameBudget(fakeCtx());

    expect(order).toEqual(['player', 'npc', 'camera']);
    expect(getLastSkippedTickCount()).toBe(1);
  });

  it('respects critical: true override on a normally skippable system', () => {
    const order: string[] = [];
    registerFrameTick('player', burn(FRAME_BUDGET_MS + 1), { label: 'physics' });
    registerFrameTick('weather', () => order.push('weather-critical'), {
      label: 'must-run',
      critical: true,
    });
    registerFrameTick('misc', () => order.push('misc'), { label: 'skip-me' });

    runFrameBudget(fakeCtx());

    expect(order).toEqual(['weather-critical']);
    expect(getLastSkippedTickCount()).toBe(1);
  });

  it('respects critical: false override on a normally critical system', () => {
    const order: string[] = [];
    registerFrameTick('interaction', burn(FRAME_BUDGET_MS + 1), { label: 'input' });
    registerFrameTick('player', () => order.push('player-soft'), {
      label: 'cosmetic-anim',
      critical: false,
    });
    registerFrameTick('camera', () => order.push('camera'), { label: 'follow' });

    runFrameBudget(fakeCtx());

    expect(order).toEqual(['camera']);
    expect(getLastSkippedTickCount()).toBe(1);
  });

  it('never soft-skips post-render ticks', () => {
    const order: string[] = [];
    registerFrameTick('player', burn(FRAME_BUDGET_MS + 1), { label: 'physics' });
    registerFrameTick('misc', () => order.push('post-misc'), {
      label: 'guard',
      phase: 'post_render',
    });

    runFrameBudget(fakeCtx());
    expect(getLastSkippedTickCount()).toBe(0);

    runPostFrameBudget(fakeCtx());
    expect(order).toEqual(['post-misc']);
  });

  it('isolates a throwing tick so later gameplay systems still run', () => {
    const order: string[] = [];
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    registerFrameTick('interaction', () => { throw new Error('simulated tick failure'); }, {
      label: 'broken-interaction',
    });
    registerFrameTick('player', () => order.push('player'), { label: 'player' });
    registerFrameTick('camera', () => order.push('camera'), { label: 'camera' });

    expect(() => runFrameBudget(fakeCtx())).not.toThrow();
    expect(order).toEqual(['player', 'camera']);
    expect(console.error).toHaveBeenCalledWith(
      '[FrameBudgetRegistry] interaction/broken-interaction tick failed:',
      expect.any(Error),
    );
  });

  it('quarantines a tick after three consecutive failures without stopping the frame loop', () => {
    const order: string[] = [];
    const broken = vi.fn(() => { throw new Error('persistent tick failure'); });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    registerFrameTick('interaction', broken, { label: 'persistent-failure' });
    registerFrameTick('player', () => order.push('player'), { label: 'player' });

    runFrameBudget(fakeCtx());
    runFrameBudget(fakeCtx());
    runFrameBudget(fakeCtx());
    runFrameBudget(fakeCtx());

    expect(broken).toHaveBeenCalledTimes(3);
    expect(order).toHaveLength(4);
    expect(console.error).toHaveBeenCalledWith(
      '[FrameBudgetRegistry] Disabled interaction/persistent-failure after 3 consecutive failures.',
    );
  });

  it('resets the failure streak when a quarantined tick is explicitly re-enabled', () => {
    const broken = vi.fn(() => { throw new Error('recoverable tick failure'); });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const id = registerFrameTick('interaction', broken, { label: 'recoverable' });

    runFrameBudget(fakeCtx());
    runFrameBudget(fakeCtx());
    setFrameTickEnabled(id, false);
    setFrameTickEnabled(id, true);
    runFrameBudget(fakeCtx());
    runFrameBudget(fakeCtx());

    expect(broken).toHaveBeenCalledTimes(4);
    runFrameBudget(fakeCtx());
    expect(broken).toHaveBeenCalledTimes(5);
    runFrameBudget(fakeCtx());
    expect(broken).toHaveBeenCalledTimes(5);
  });

  it('unregister removes ticks from subsequent frames', () => {
    const fn = vi.fn();
    const id = registerFrameTick('misc', fn, { label: 'tmp' });
    unregisterFrameTick(id);
    runFrameBudget(fakeCtx());
    expect(fn).not.toHaveBeenCalled();
  });
});
