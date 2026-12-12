import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getGfxPressureLevel,
  resetGfxPressureLevel,
  setGfxPressureLevel,
  subscribeGfxPressureLevel,
} from './gfxPressureState';

describe('session graphics pressure', () => {
  afterEach(() => {
    resetGfxPressureLevel();
  });

  it('notifies subscribers when pressure changes and ignores duplicate values', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeGfxPressureLevel(listener);
    expect(listener).toHaveBeenLastCalledWith('none');

    setGfxPressureLevel('memory');
    setGfxPressureLevel('memory');
    setGfxPressureLevel('critical');

    expect(getGfxPressureLevel()).toBe('critical');
    expect(listener.mock.calls.map(([level]) => level)).toEqual([
      'none',
      'memory',
      'critical',
    ]);

    unsubscribe();
    setGfxPressureLevel('none');
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('resets transient pressure without touching persistent user settings', () => {
    const localStorageSetItem = vi.fn();
    vi.stubGlobal('localStorage', { setItem: localStorageSetItem });

    setGfxPressureLevel('critical');
    resetGfxPressureLevel();

    expect(getGfxPressureLevel()).toBe('none');
    expect(localStorageSetItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
