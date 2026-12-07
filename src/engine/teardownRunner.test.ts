import { afterEach, describe, expect, it, vi } from 'vitest';
import { runEngineLifecycleSteps, runEngineReviveSteps } from './teardownRunner';

describe('runEngineTeardownSteps', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('continues releasing later systems when one teardown action throws', () => {
    const calls: string[] = [];
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    runEngineLifecycleSteps([
      { label: 'first', run: () => { calls.push('first'); throw new Error('simulated failure'); } },
      { label: 'second', run: () => { calls.push('second'); } },
      { label: 'event bus', run: () => { calls.push('event bus'); } },
    ]);

    expect(calls).toEqual(['first', 'second', 'event bus']);
    expect(console.error).toHaveBeenCalledWith(
      '[disposeGameEngine] first lifecycle step failed:',
      expect.any(Error),
    );
  });

  it('continues re-arming later subsystems when one revive step fails', () => {
    const calls: string[] = [];
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    runEngineReviveSteps([
      { label: 'broken binder', run: () => { calls.push('broken'); throw new Error('simulated failure'); } },
      { label: 'quest tracker', run: () => { calls.push('quest tracker'); } },
      { label: 'audio engine', run: () => { calls.push('audio engine'); } },
    ]);

    expect(calls).toEqual(['broken', 'quest tracker', 'audio engine']);
    expect(console.error).toHaveBeenCalledWith(
      '[reviveGameEngine] broken binder lifecycle step failed:',
      expect.any(Error),
    );
  });

  it('continues cleanup even if error logging itself throws', () => {
    const calls: string[] = [];
    vi.spyOn(console, 'error').mockImplementation(() => { throw new Error('logger failure'); });

    expect(() => runEngineLifecycleSteps([
      { label: 'broken', run: () => { throw new Error('cleanup failure'); } },
      { label: 'last', run: () => { calls.push('last'); } },
    ])).not.toThrow();

    expect(calls).toEqual(['last']);
  });
});
