// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

const buses = vi.hoisted(() => ({
  sfx: vi.fn(),
  music: vi.fn(),
  ambient: vi.fn(),
}));

vi.mock('./AudioEngine', () => ({
  audioEngine: { setVolume: buses.sfx },
}));
vi.mock('../MusicEngine', () => ({
  musicEngine: { setVolume: buses.music },
}));
vi.mock('./AmbientEngine', () => ({
  ambientEngine: { setVolume: buses.ambient },
}));

import {
  AUDIO_SETTINGS_CHANGED,
  persistAndApplyVolume,
  readAudioSettings,
} from './AudioSettings';

describe('AudioSettings voice bus', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('has a voice level independent from sound effects', () => {
    const settings = readAudioSettings();
    expect(settings.voiceVolume).toBe(0.9);
    expect(settings.sfxVolume).toBe(0.8);
  });

  it('persists and broadcasts voice level without changing SFX level', () => {
    const events: CustomEvent[] = [];
    const listener = (event: Event) => events.push(event as CustomEvent);
    window.addEventListener(AUDIO_SETTINGS_CHANGED, listener);

    persistAndApplyVolume('voice', 42);

    expect(localStorage.getItem('volodka_voice_volume')).toBe('42');
    expect(readAudioSettings().voiceVolume).toBeCloseTo(0.42);
    expect(readAudioSettings().sfxVolume).toBe(0.8);
    expect(events).toHaveLength(1);
    expect(events[0].detail.voiceVolume).toBeCloseTo(0.42);
    expect(buses.sfx).toHaveBeenCalledWith(0.8);

    window.removeEventListener(AUDIO_SETTINGS_CHANGED, listener);
  });
});
