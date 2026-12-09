/**
 * Runtime for authored prologue voice-over assets.
 *
 * Voice clips share the global audio preferences, use their own gain, and
 * duck (then restore) the procedural music bus without touching SFX/ambience.
 */
import { musicEngine } from '@/engine/MusicEngine';
import { AUDIO_SETTINGS_CHANGED, readAudioSettings } from './AudioSettings';
import { eventBus } from '@/engine/EventBus';
import { devWarn } from '@/shared/utils/devLog';
import { publicAsset } from '@/config/publicAssetPath';
import {
  PROLOGUE_NARRATION_CUES,
  type PrologueNarrationCueId,
} from './prologueNarration';

type CachedNarration = {
  audio: HTMLAudioElement;
  url: string;
};

let activeAudio: HTMLAudioElement | null = null;
let activeNodeId: string | null = null;
let activeCueId: PrologueNarrationCueId | null = null;
let generation = 0;
const audioCache = new Map<PrologueNarrationCueId, CachedNarration>();

function voiceGain(cueId: PrologueNarrationCueId): number {
  const settings = readAudioSettings();
  if (settings.muted) return 0;
  return Math.max(0, Math.min(1, PROLOGUE_NARRATION_CUES[cueId].gain * settings.sfxVolume));
}

function emitStart(nodeId: string, text: string): void {
  eventBus.emit('audio:voice_line_start', {
    nodeId,
    speaker: 'Голос',
    text,
  });
}

function emitEnd(nodeId: string): void {
  eventBus.emit('audio:voice_line_end', { nodeId });
}

function getCachedAudio(cueId: PrologueNarrationCueId): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  const cue = PROLOGUE_NARRATION_CUES[cueId];
  const url = publicAsset(cue.file);
  const existing = audioCache.get(cueId);
  if (existing?.url === url) return existing.audio;

  const audio = new Audio(url);
  audio.preload = 'auto';
  audio.volume = voiceGain(cueId);
  audioCache.set(cueId, { audio, url });
  return audio;
}

export function preloadPrologueNarration(
  cueIds: readonly PrologueNarrationCueId[],
): void {
  for (const cueId of cueIds) {
    const audio = getCachedAudio(cueId);
    if (!audio) continue;
    try {
      audio.load();
    } catch {
      // Preload is opportunistic; playback reports the actionable failure.
    }
  }
}

function finishActivePlayback(restoreMusic: boolean, rampSec = 0.75): void {
  const nodeId = activeNodeId;
  const audio = activeAudio;
  generation += 1;
  activeAudio = null;
  activeNodeId = null;
  activeCueId = null;

  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    try {
      audio.currentTime = 0;
    } catch {
      // Metadata may not have loaded yet.
    }
  }

  if (nodeId) emitEnd(nodeId);
  if (restoreMusic) musicEngine.setVoiceOverDuckFactor(1, rampSec);
}

export function stopPrologueNarration(rampSec = 0.18): void {
  finishActivePlayback(true, rampSec);
}

export function playPrologueNarration(cueId: PrologueNarrationCueId): void {
  const cue = PROLOGUE_NARRATION_CUES[cueId];
  const audio = getCachedAudio(cueId);
  if (!audio) return;

  // A new authored beat owns the voice channel. Never stack two narrators.
  finishActivePlayback(false);
  const playbackGeneration = generation;
  const nodeId = `prologue_narration_${cueId}`;

  activeAudio = audio;
  activeNodeId = nodeId;
  activeCueId = cueId;
  audio.volume = voiceGain(cueId);

  const handleEnd = () => {
    if (generation !== playbackGeneration || activeAudio !== audio) return;
    finishActivePlayback(true, 0.85);
  };

  audio.onended = handleEnd;
  audio.onerror = () => {
    if (generation !== playbackGeneration || activeAudio !== audio) return;
    devWarn(`[PrologueNarration] Audio asset unavailable: ${cue.file}`);
    finishActivePlayback(true, 0.35);
  };

  musicEngine.setVoiceOverDuckFactor(cue.duckFactor, 0.28);
  void audio.play().then(() => {
    if (generation === playbackGeneration && activeAudio === audio) {
      emitStart(nodeId, cue.transcript);
    }
  }).catch((error: unknown) => {
    if (generation !== playbackGeneration || activeAudio !== audio) return;
    devWarn('[PrologueNarration] Playback was blocked by the browser.', error);
    finishActivePlayback(true, 0.35);
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener(AUDIO_SETTINGS_CHANGED, () => {
    if (activeAudio && activeCueId) {
      activeAudio.volume = voiceGain(activeCueId);
    }
  });
}
