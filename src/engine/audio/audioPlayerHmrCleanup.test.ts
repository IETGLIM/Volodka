import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hmr = vi.hoisted(() => ({
  cleanups: [] as Array<() => void>,
}));

vi.mock('@/shared/dev/hmrDispose', () => ({
  registerHmrDispose: (cleanup: () => void) => {
    hmr.cleanups.push(cleanup);
  },
}));

vi.mock('./AudioSettings', () => ({
  AUDIO_SETTINGS_CHANGED: 'volodka:audio-settings-changed',
  readAudioSettings: () => ({ muted: false, sfxVolume: 1 }),
}));

vi.mock('./voiceOverSettings', () => ({
  readVoiceOverEnabled: () => false,
}));

vi.mock('./VoiceLineRegistry', () => ({
  getVoiceLine: vi.fn(),
  registerVoiceLine: vi.fn(),
}));

vi.mock('@/engine/EventBus', () => ({
  eventBus: { emit: vi.fn(), on: vi.fn() },
}));

vi.mock('@/engine/MusicEngine', () => ({
  musicEngine: { setVoiceOverDuckFactor: vi.fn() },
}));

vi.mock('@/engine/SharedAudioContext', () => ({
  getSharedAudioContext: vi.fn(() => null),
  safeResume: vi.fn(() => Promise.resolve()),
  whenAudioReady: vi.fn(),
}));

vi.mock('@/shared/utils/devLog', () => ({
  devWarn: vi.fn(),
}));

vi.mock('@/config/publicAssetPath', () => ({
  publicAsset: (path: string) => path,
}));

describe('audio player HMR cleanup', () => {
  const addEventListener = vi.fn();
  const removeEventListener = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    hmr.cleanups = [];
    addEventListener.mockClear();
    removeEventListener.mockClear();
    vi.stubGlobal('window', { addEventListener, removeEventListener });
  });

  afterEach(() => {
    for (const cleanup of hmr.cleanups) cleanup();
    hmr.cleanups = [];
    vi.unstubAllGlobals();
  });

  it('removes the voice-line settings listener when its module is replaced', async () => {
    await import('./voiceLinePlayer');

    const registration = addEventListener.mock.calls.find(
      ([event]) => event === 'volodka:audio-settings-changed',
    );
    expect(registration).toBeDefined();
    expect(hmr.cleanups).toHaveLength(1);

    hmr.cleanups[0]?.();

    expect(removeEventListener).toHaveBeenCalledWith(
      'volodka:audio-settings-changed',
      registration?.[1],
    );
  });

  it('removes the prologue narration settings listener when its module is replaced', async () => {
    await import('./prologueNarrationPlayer');

    const registration = addEventListener.mock.calls.find(
      ([event]) => event === 'volodka:audio-settings-changed',
    );
    expect(registration).toBeDefined();
    expect(hmr.cleanups).toHaveLength(1);

    hmr.cleanups[0]?.();

    expect(removeEventListener).toHaveBeenCalledWith(
      'volodka:audio-settings-changed',
      registration?.[1],
    );
  });
});
