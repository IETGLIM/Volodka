/**
 * Runtime for authored prologue voice-over assets.
 *
 * Uses the shared, user-gesture-unlocked AudioContext. Voice has its own
 * compressed bus, honours the global mute/SFX level, and ducks only music.
 */
import { musicEngine } from '@/engine/MusicEngine';
import { AUDIO_SETTINGS_CHANGED, readAudioSettings } from './AudioSettings';
import { eventBus } from '@/engine/EventBus';
import { devWarn } from '@/shared/utils/devLog';
import { registerHmrDispose } from '@/shared/dev/hmrDispose';
import { publicAsset } from '@/config/publicAssetPath';
import {
  getSharedAudioContext,
  safeResume,
  whenAudioReady,
} from '@/engine/SharedAudioContext';
import {
  PROLOGUE_NARRATION_CUES,
  type PrologueNarrationCueId,
} from './prologueNarration';

type DecodedCue = {
  context: AudioContext;
  buffer?: AudioBuffer;
  promise?: Promise<AudioBuffer>;
};

let activeSource: AudioBufferSourceNode | null = null;
let activeClipGain: GainNode | null = null;
let activeNodeId: string | null = null;
let generation = 0;

let voiceBusContext: AudioContext | null = null;
let voiceBusGain: GainNode | null = null;
let voiceCompressor: DynamicsCompressorNode | null = null;

const decodedCues = new Map<PrologueNarrationCueId, DecodedCue>();

function resolveVoiceBusGain(): number {
  const settings = readAudioSettings();
  if (settings.muted) return 0;
  return Math.max(0, Math.min(1, settings.voiceVolume));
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

function ensureVoiceBus(context: AudioContext): GainNode {
  if (
    voiceBusContext === context
    && voiceBusGain
    && voiceCompressor
  ) {
    return voiceBusGain;
  }

  try { voiceBusGain?.disconnect(); } catch { /* old context */ }
  try { voiceCompressor?.disconnect(); } catch { /* old context */ }

  voiceBusContext = context;
  voiceBusGain = context.createGain();
  voiceBusGain.gain.setValueAtTime(resolveVoiceBusGain(), context.currentTime);

  voiceCompressor = context.createDynamicsCompressor();
  voiceCompressor.threshold.setValueAtTime(-20, context.currentTime);
  voiceCompressor.knee.setValueAtTime(12, context.currentTime);
  voiceCompressor.ratio.setValueAtTime(2.2, context.currentTime);
  voiceCompressor.attack.setValueAtTime(0.006, context.currentTime);
  voiceCompressor.release.setValueAtTime(0.16, context.currentTime);

  voiceBusGain.connect(voiceCompressor);
  voiceCompressor.connect(context.destination);
  return voiceBusGain;
}

async function loadDecodedCue(
  cueId: PrologueNarrationCueId,
  context: AudioContext,
): Promise<AudioBuffer> {
  const cached = decodedCues.get(cueId);
  if (cached?.context === context) {
    if (cached.buffer) return cached.buffer;
    if (cached.promise) return cached.promise;
  }

  const url = publicAsset(PROLOGUE_NARRATION_CUES[cueId].file);
  const promise = (async () => {
    const response = await fetch(url, { cache: 'force-cache' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while loading ${url}`);
    }
    const encoded = await response.arrayBuffer();
    const decoded = await context.decodeAudioData(encoded);
    decodedCues.set(cueId, { context, buffer: decoded });
    return decoded;
  })();

  decodedCues.set(cueId, { context, promise });
  try {
    return await promise;
  } catch (error) {
    const latest = decodedCues.get(cueId);
    if (latest?.context === context) decodedCues.delete(cueId);
    throw error;
  }
}

export function preloadPrologueNarration(
  cueIds: readonly PrologueNarrationCueId[],
): void {
  const context = getSharedAudioContext();
  if (!context) {
    whenAudioReady(() => preloadPrologueNarration(cueIds));
    return;
  }

  for (const cueId of cueIds) {
    void loadDecodedCue(cueId, context).catch((error: unknown) => {
      devWarn(`[PrologueNarration] Could not preload ${cueId}`, error);
    });
  }
}

function finishActivePlayback(restoreMusic: boolean, rampSec = 0.75): void {
  const nodeId = activeNodeId;
  const source = activeSource;
  const clipGain = activeClipGain;
  generation += 1;
  activeSource = null;
  activeClipGain = null;
  activeNodeId = null;

  if (source) {
    source.onended = null;
    try { source.stop(); } catch { /* already stopped or not started */ }
    try { source.disconnect(); } catch { /* ignore */ }
  }
  try { clipGain?.disconnect(); } catch { /* ignore */ }

  if (nodeId) emitEnd(nodeId);
  if (restoreMusic && (nodeId || source)) {
    musicEngine.setVoiceOverDuckFactor(1, rampSec);
  }
}

export function stopPrologueNarration(rampSec = 0.18): void {
  finishActivePlayback(true, rampSec);
}

export function playPrologueNarration(cueId: PrologueNarrationCueId): void {
  finishActivePlayback(true, 0.18);
  const requestGeneration = generation;
  const cue = PROLOGUE_NARRATION_CUES[cueId];

  const start = async () => {
    try {
      const context = getSharedAudioContext();
      if (!context) return;
      await safeResume();
      if (context.state !== 'running') {
        throw new Error('Shared AudioContext is not running');
      }

      const buffer = await loadDecodedCue(cueId, context);
      if (generation !== requestGeneration) return;

      const bus = ensureVoiceBus(context);
      const source = context.createBufferSource();
      const clipGain = context.createGain();
      source.buffer = buffer;
      clipGain.gain.setValueAtTime(cue.gain, context.currentTime);
      source.connect(clipGain);
      clipGain.connect(bus);

      const nodeId = `prologue_narration_${cueId}`;
      activeSource = source;
      activeClipGain = clipGain;
      activeNodeId = nodeId;

      source.onended = () => {
        if (generation !== requestGeneration || activeSource !== source) return;
        finishActivePlayback(true, 0.85);
      };

      musicEngine.setVoiceOverDuckFactor(cue.duckFactor, 0.28);
      source.start();
      emitStart(nodeId, cue.transcript);
    } catch (error) {
      if (generation !== requestGeneration) return;
      devWarn(`[PrologueNarration] Playback failed for ${cueId}`, error);
      finishActivePlayback(true, 0.35);
    }
  };

  if (!getSharedAudioContext()) {
    whenAudioReady(() => {
      if (generation === requestGeneration) void start();
    });
    return;
  }

  void start();
}

const handleAudioSettingsChanged = (): void => {
  if (!voiceBusGain || !voiceBusContext) return;
  const now = voiceBusContext.currentTime;
  voiceBusGain.gain.cancelScheduledValues(now);
  voiceBusGain.gain.setTargetAtTime(resolveVoiceBusGain(), now, 0.035);
};

if (typeof window !== 'undefined') {
  window.addEventListener(AUDIO_SETTINGS_CHANGED, handleAudioSettingsChanged);
}

/** Stop active narration and release its bus when Vite replaces this module. */
function disposePrologueNarrationPlayer(): void {
  if (typeof window !== 'undefined') {
    window.removeEventListener(AUDIO_SETTINGS_CHANGED, handleAudioSettingsChanged);
  }
  finishActivePlayback(true, 0.18);
  try { voiceBusGain?.disconnect(); } catch { /* old context */ }
  try { voiceCompressor?.disconnect(); } catch { /* old context */ }
  voiceBusContext = null;
  voiceBusGain = null;
  voiceCompressor = null;
  decodedCues.clear();
}

registerHmrDispose(disposePrologueNarrationPlayer);
