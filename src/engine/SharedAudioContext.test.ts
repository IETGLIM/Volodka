import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hmr = vi.hoisted(() => ({ cleanup: null as (() => void) | null }));

vi.mock('@/shared/dev/hmrDispose', () => ({
  registerHmrDispose: (cleanup: () => void) => {
    hmr.cleanup = cleanup;
  },
}));

describe('SharedAudioContext gesture handlers', () => {
  const addEventListener = vi.fn();
  const removeEventListener = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('window', {
      addEventListener,
      removeEventListener,
    });
    addEventListener.mockClear();
    removeEventListener.mockClear();
    hmr.cleanup = null;
  });

  afterEach(() => {
    // Ensure no handler from this isolated module instance leaks into the next test.
    hmr.cleanup?.();
    hmr.cleanup = null;
    vi.unstubAllGlobals();
  });

  function gestureHandlerCalls() {
    return addEventListener.mock.calls.filter(
      ([event]) => event === 'click' || event === 'keydown' || event === 'touchstart',
    );
  }

  it('registers gesture handlers on load and re-registers after dispose', async () => {
    const { disposeSharedAudioContext } = await import('./SharedAudioContext');

    const initial = gestureHandlerCalls();
    expect(initial).toHaveLength(3);
    expect(initial.every(([, , opts]) => opts?.once === true)).toBe(true);

    addEventListener.mockClear();

    disposeSharedAudioContext();

    const reRegistered = gestureHandlerCalls();
    expect(reRegistered).toHaveLength(3);
    expect(reRegistered.every(([, , opts]) => opts?.once === true)).toBe(true);
  });

  it('removes the unused gesture listeners after the first gesture unlocks audio', async () => {
    await import('./SharedAudioContext');
    vi.stubGlobal('AudioContext', undefined);

    const clickHandler = gestureHandlerCalls().find(([event]) => event === 'click')?.[1] as (() => void) | undefined;
    expect(clickHandler).toBeTypeOf('function');

    clickHandler?.();

    expect(removeEventListener.mock.calls.map(([event]) => event)).toEqual([
      'click',
      'keydown',
      'touchstart',
    ]);
  });

  it('does not re-arm listeners from the old module during HMR teardown', async () => {
    await import('./SharedAudioContext');
    expect(hmr.cleanup).toBeTypeOf('function');

    addEventListener.mockClear();
    hmr.cleanup?.();

    expect(gestureHandlerCalls()).toHaveLength(0);
    expect(removeEventListener.mock.calls.map(([event]) => event)).toEqual([
      'click',
      'keydown',
      'touchstart',
      'blur',
      'focus',
    ]);
  });

  it('registers tab blur/focus handlers and re-registers after dispose/revive', async () => {
    const { disposeSharedAudioContext, reviveSharedAudioContext } = await import('./SharedAudioContext');

    const tabHandlers = () =>
      addEventListener.mock.calls.filter(([event]) => event === 'blur' || event === 'focus');
    expect(tabHandlers()).toHaveLength(2);

    disposeSharedAudioContext();

    addEventListener.mockClear();
    reviveSharedAudioContext();

    const revived = tabHandlers();
    expect(revived).toHaveLength(2);
    expect(revived.map(([event]) => event)).toEqual(['blur', 'focus']);
  });
});
