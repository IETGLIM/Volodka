import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockGetSharedAudioContext } = vi.hoisted(() => ({
  mockGetSharedAudioContext: vi.fn(),
}));

vi.mock('../SharedAudioContext', () => ({
  getSharedAudioContext: mockGetSharedAudioContext,
  safeResume: vi.fn(() => Promise.resolve()),
  whenAudioReady: (callback: () => void) => callback(),
  isSharedAudioContextReady: vi.fn(() => true),
}));

vi.mock('./audioCapabilities', () => ({
  connectSpatialSource: vi.fn(),
  connectWithStereoPan: vi.fn(),
  tryCreateConvolver: vi.fn(() => null),
}));

vi.mock('@/shared/dev/hmrDispose', () => ({
  registerHmrDispose: vi.fn(),
}));

import { disposeAudioEngine, audioEngine, reviveAudioEngine } from './AudioEngine';
import { clearReverbImpulseCacheForTests } from './AudioEngineCore';

type MockAudioParam = {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
};

function createParam(value = 0): MockAudioParam {
  return {
    value,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

function buildMockAudioContext() {
  const gainNodes: Array<{
    gain: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  const filters: Array<{
    type: BiquadFilterType;
    frequency: MockAudioParam;
    Q: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  const oscillators: Array<{
    type: OscillatorType;
    frequency: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];
  const bufferSources: Array<{
    buffer: AudioBuffer | null;
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];

  const context = {
    state: 'running' as AudioContextState,
    currentTime: 12,
    sampleRate: 48_000,
    destination: {},
    createGain: () => {
      const node = {
        gain: createParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gainNodes.push(node);
      return node;
    },
    createBiquadFilter: () => {
      const node = {
        type: 'lowpass' as BiquadFilterType,
        frequency: createParam(1000),
        Q: createParam(0.7),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      filters.push(node);
      return node;
    },
    createOscillator: () => {
      const node = {
        type: 'sine' as OscillatorType,
        frequency: createParam(440),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        disconnect: vi.fn(),
        onended: null as (() => void) | null,
      };
      oscillators.push(node);
      return node;
    },
    createBuffer: (_channels: number, length: number, _sampleRate: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => {
      const node = {
        buffer: null as AudioBuffer | null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        disconnect: vi.fn(),
        onended: null as (() => void) | null,
      };
      bufferSources.push(node);
      return node;
    },
  } as unknown as AudioContext;

  return { context, gainNodes, filters, oscillators, bufferSources };
}

describe('AudioEngine.playDoorKnock', () => {
  let audio: ReturnType<typeof buildMockAudioContext>;

  beforeEach(() => {
    audio = buildMockAudioContext();
    mockGetSharedAudioContext.mockReturnValue(audio.context);
    clearReverbImpulseCacheForTests();
    reviveAudioEngine();
  });

  afterEach(() => {
    disposeAudioEngine();
    reviveAudioEngine();
    vi.clearAllMocks();
  });

  it('layers contact noise, hollow wood resonance and articulation through the shared SFX bus', () => {
    audioEngine.playDoorKnock(0.62);
    audioEngine.playDoorKnock(0.78);
    audioEngine.playDoorKnock(10);

    expect(audio.bufferSources).toHaveLength(3);
    expect(audio.oscillators).toHaveLength(6);
    expect(audio.filters).toHaveLength(3);

    const dryBus = audio.gainNodes[2];
    const hitGains = audio.gainNodes.slice(4);
    expect(hitGains).toHaveLength(9);
    for (const gain of hitGains) {
      expect(gain.connect).toHaveBeenCalledWith(dryBus);
    }

    const attackPeaks = hitGains.map((gain) =>
      gain.gain.exponentialRampToValueAtTime.mock.calls[0]?.[0],
    );
    expect(attackPeaks).toEqual([
      0.13 * 0.62, 0.105 * 0.62, 0.022 * 0.62,
      0.13 * 0.78, 0.105 * 0.78, 0.022 * 0.78,
      0.13 * 1.2, 0.105 * 1.2, 0.022 * 1.2,
    ]);

    expect(audio.filters[0].type).toBe('bandpass');
    expect(audio.filters[0].frequency.setValueAtTime).toHaveBeenCalledWith(760, 12);
    expect(audio.oscillators.map((oscillator) => oscillator.frequency.setValueAtTime.mock.calls[0]?.[0]))
      .toEqual([138, 620, 138, 620, 138, 620]);

    const source = audio.bufferSources[0];
    expect(source.buffer).not.toBeNull();
    source.onended?.();
    expect(source.buffer).toBeNull();
    expect(source.disconnect).toHaveBeenCalled();
  });

  it('releases an orphaned running context before rebuilding the SFX bus', () => {
    const oldAudio = buildMockAudioContext();
    const freshAudio = buildMockAudioContext();
    const internal = audioEngine as unknown as {
      initContext: () => void;
      ctx: AudioContext | null;
    };

    mockGetSharedAudioContext.mockReturnValue(oldAudio.context);
    internal.initContext();
    expect(internal.ctx).toBe(oldAudio.context);
    const oldMasterGain = oldAudio.gainNodes[0];

    // The shared owner can clear its singleton before the old context reports closed.
    mockGetSharedAudioContext.mockReturnValue(null);
    internal.initContext();

    expect(internal.ctx).toBeNull();
    expect(oldAudio.context.state).toBe('running');
    expect(oldMasterGain?.disconnect).toHaveBeenCalled();

    mockGetSharedAudioContext.mockReturnValue(freshAudio.context);
    internal.initContext();

    expect(internal.ctx).toBe(freshAudio.context);
  });

  it('uses full strength for a non-finite intensity instead of creating a silent hit', () => {
    audioEngine.playDoorKnock(Number.NaN);

    const hitGains = audio.gainNodes.slice(4);
    const peaks = hitGains.map((gain) => gain.gain.exponentialRampToValueAtTime.mock.calls[0]?.[0]);
    expect(peaks).toEqual([0.13, 0.105, 0.022]);
  });
});
