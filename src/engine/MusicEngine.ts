/* ─── Volodka RPG – AAA+ Procedural Ambient Music Engine ───
 *  Procedural soundtrack layers: Pad, Bass, Melody, and scene-specific instruments.
 *  All generated with Web Audio API — zero audio files required
 *
 *  Architecture:
 *  - PAD LAYER: Sustained harmony using detuned oscillators
 *  - BASS LAYER: Root-following pulses with a shaped envelope
 *  - MELODY LAYER: Harmonic phrases; the Volodka room voices them as bowed fiddle
 *  - ACOUSTIC LAYER: Scene-specific fingerpicked guitar routed through its own tone bus
 *
 *  All layers shaped by gain envelopes (slow attack/release for smooth transitions)
 */

import type { SceneId } from '@/shared/types/game';
import { resolveDerivedSceneId } from '@/config/sceneInheritance';
import { getSharedAudioContext, safeResume, whenAudioReady } from './SharedAudioContext';
import { registerHmrDispose } from '@/shared/dev/hmrDispose';
import { releaseConvolver } from './audio/AudioEngineCore';
import { tryCreateConvolver } from './audio/audioCapabilities';
import {
  subscribeMusicIntensityLayer,
  type MusicIntensityLayer,
} from './audio/musicIntensityLayers';
import { getGameSnapshot } from '@/engine/GameActionDispatcher';
import type { ActMoodOverride } from '@/config/proceduralAudioCatalog';

/* ──────────────────── Helpers ──────────────────── */

/** Safely stop an OscillatorNode or AudioBufferSourceNode, ignoring InvalidStateError */
function safeStop(node: OscillatorNode | AudioBufferSourceNode, when?: number): void {
  try {
    if (when !== undefined) {
      node.stop(when);
    } else {
      node.stop();
    }
  } catch {
    // Node already stopped — ignore InvalidStateError
  }
}

/** Convert a MIDI note number to frequency in Hz */
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Pick a random element from an array */
function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/* ──────────────────── Scale Definitions ──────────────────── */

/**
 * Scales defined as arrays of MIDI semitone offsets from the root.
 * The root is specified per scene config.
 */
interface ScaleDef {
  /** Human-readable name */
  name: string;
  /** Semitone intervals from root (0 = root, always included) */
  intervals: number[];
}

const SCALES: Record<string, ScaleDef> = {
  // C minor pentatonic: C, Eb, F, G, Bb
  minor_pentatonic: {
    name: 'Minor Pentatonic',
    intervals: [0, 3, 5, 7, 10],
  },
  // D natural minor: D, E, F, G, A, Bb, C
  natural_minor: {
    name: 'Natural Minor',
    intervals: [0, 2, 3, 5, 7, 8, 10],
  },
  // E phrygian: E, F, G, A, B, C, D
  phrygian: {
    name: 'Phrygian',
    intervals: [0, 1, 3, 5, 7, 8, 10],
  },
  // F lydian: F, G, A, B, C, D, E
  lydian: {
    name: 'Lydian',
    intervals: [0, 2, 4, 6, 7, 9, 11],
  },
  // G minor: G, A, Bb, C, D, Eb, F (harmonic minor variant: Db instead of Eb)
  g_minor_exotic: {
    name: 'G Minor Exotic',
    intervals: [0, 2, 3, 5, 7, 8, 10],
  },
  // Bb major: Bb, C, D, Eb, F, G, A
  major: {
    name: 'Major',
    intervals: [0, 2, 4, 5, 7, 9, 11],
  },
};

/** Presentation duck profiles — dialogue keeps more bed than cinematic overlays. */
export type PresentationDuckProfile = 'none' | 'dialogue' | 'cinematic';

const PRESENTATION_DUCK_GAIN: Record<PresentationDuckProfile, number> = {
  none: 1,
  dialogue: 0.72,
  cinematic: 0.58,
};

/* ──────────────────── v4.38.0: Восстановление слышимости музыкальной шины ────────────────────
 * Дефект №1 (критический, с v3.1.0): padGain создавался в 0 и никогда не
 * поднимался — пэд-слой (аккорды, основная масса музыки) выдавал тишину.
 * git log -S «padGain.gain.linearRampToValueAtTime» — ни одного совпадения
 * за всю историю файла: ramp не существовал никогда.
 *
 * Дефект №2: уровни шины — на −30…−48 дБ. Даже «живые» слои при дефолтных
 * 70% громкости: бас = bassGain 0.012–0.025 × 0.7 (−42…−35 дБ), мелодия =
 * melodyGain 0.004–0.008 × 0.7 (−48…−41 дБ). Для сравнения SFX-пресеты
 * 0.15–0.22 × 0.8 (−17…−13 дБ) — в 20–30 раз громче по амплитуде.
 * Итог для игрока: «музыка отсутствует» — слышны только SFX.
 *
 * Фикс: (а) padGain взводится ramp 0→1 за 2 с; (б) единый makeup-gain
 * применяется к мастер-шине и регулятору громкости; (в) лимитер перед
 * destination удерживает суммарные пики при сложении инструментов. */

/** Makeup-усиление музыкальной шины (линейно; ×30 ≈ +29.5 дБ).
 *
 * v4.39.0 НОРМАЛИЗАЦИЯ СЛЫШИМОСТИ (runtime-замер, audio-tap мастер-шины):
 * при ×6 (v4.38.0) пики пэда = −23 дБFS, бас −41 дБ, мелодия −47 дБ —
 * «музыка отсутствует» на слух. ×30 даёт пики пэда ≈ −9 дБFS (слышимый
 * эмбиент-бэд); выбросы сверх −6 дБ гасит лимитер шины (12:1). */
const MUSIC_BUS_MAKEUP_GAIN = 30;

/** Stem trims calibrated at the 70% reference setting; user volume is applied
 * once by the shared master bus so every instrument follows the same slider. */
// Music volume is applied once at the shared master bus; these trims preserve
// the previous 70% reference balance without attenuating individual stems twice.
const BASS_GAIN_BOOST = 8.4;
const MELODY_GAIN_BOOST = 7;
const MELODY_CHANCE_BOOST = 3;

const INTENSITY_TEMPO_MULTIPLIER: Record<MusicIntensityLayer, number> = {
  exploration: 1,
  tension: 1.14,
  combat: 1.28,
};

/* ──────────────────── v4.47.0: Музыкальная вариативность ────────────────────
 * Полевой отчёт владельца: «нормальная музыка практически отсутствует —
 * однообразная». Диагноз по коду: (1) гармония — пьяное блуждание по
 * ступеням ОДНОГО лада без каденций и прогрессий, все аккорды одного
 * диатонического качества; (2) мелодия — одиночная случайная нота раз в
 * 10–30 с, без фраз и мотивов — как музыки не существует; (3) бас гудит
 * ОДНУ ноту всю сцену (создаётся при старте, частота не меняется) и не
 * следует за аккордами; (4) три слоя играют всегда одинаково — нет пауз
 * («дыхания»), нет смены плотности от интенсивности.
 *
 * Фикс — четыре независимых улучшения: пул прогрессий с качествами
 * аккордов (sus/add9/септимы), генератор мелодических ФРАЗ с повторами
 * мотива, бас за корнем текущего аккорда с движением на квинту/октаву,
 * «дыхание» пэда и плотность мелодии от слоя интенсивности. */

/** Стартовый множитель вероятности фразы по слою интенсивности. */
const PHRASE_START_MULT: Record<MusicIntensityLayer, number> = {
  exploration: 1,
  tension: 1.6,
  combat: 2.2,
};

/** Пул гармонических прогрессий в ступенях лада (0 = тоника).
 * Замена блужданию: реальные гармонические ходы с каденциями. */
const PROGRESSION_LIBRARY: readonly (readonly number[])[] = [
  [0, 5, 2, 6], // i – VI – III – VII (cinematic minor)
  [0, 3, 6, 4], // i – iv – VII – V (rock ballad)
  [0, 6, 5, 6], // i – VII – VI – VII
  [0, 3, 0, 4], // i – iv – i – V
  [5, 4, 0, 3], // VI – V – i – iv
  [0, 2, 5, 3], // i – III – VI – iv
  [0, 4, 5, 3], // i – V – VI – iv
  [3, 0, 6, 0], // iv – i – VII – i
];

/** Open, familiar major-key cadences for acoustic folk arrangements. */
const MAJOR_PROGRESSION_LIBRARY: readonly (readonly number[])[] = [
  [0, 3, 4, 0], // I – IV – V – I
  [0, 5, 3, 4], // I – vi – IV – V
  [0, 4, 5, 3], // I – V – vi – IV
  [0, 3, 1, 4], // I – IV – ii – V
  [5, 3, 0, 4], // vi – IV – I – V
];

/** Выбрать следующую прогрессию из пула (не равную текущей).
 * Повтор текущей допускается снаружи — для узнаваемости мотива. */
function pickNextProgression(
  current: readonly number[],
  library: readonly (readonly number[])[] = PROGRESSION_LIBRARY,
): readonly number[] {
  if (library.length <= 1) return current;
  let next = current;
  let guard = 0;
  while (next === current && guard++ < 8) {
    next = pickRandom(library);
  }
  return next;
}

/** Качество созвучия — от ступени лада (взвешенный выбор). */
export type ChordQuality = 'triad' | 'seventh' | 'sus2' | 'sus4' | 'add9' | 'open5';

const CHORD_QUALITY_WEIGHTS: Readonly<Record<number, ReadonlyArray<[ChordQuality, number]>>> = {
  // Тоника: чистое трезвучие + краски add9/sus2
  0: [['triad', 6], ['add9', 2], ['sus2', 2]],
  // Субдоминанта и доминанта — напряжение: септимы и sus4
  3: [['triad', 4], ['seventh', 3], ['sus4', 3]],
  4: [['triad', 4], ['seventh', 3], ['sus4', 3]],
  5: [['triad', 5], ['add9', 2], ['seventh', 3]],
  6: [['triad', 4], ['seventh', 4], ['open5', 2]],
};

const DEFAULT_CHORD_QUALITY_WEIGHTS: ReadonlyArray<[ChordQuality, number]> = [
  ['triad', 7],
  ['seventh', 3],
];

/** Взвешенный выбор качества аккорда по ступени лада. */
export function pickWeightedQualityForDegree(degree: number): ChordQuality {
  const scaleDegree = ((degree % 7) + 7) % 7;
  const weights = CHORD_QUALITY_WEIGHTS[scaleDegree] ?? DEFAULT_CHORD_QUALITY_WEIGHTS;
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  let roll = Math.random() * total;
  for (const [quality, w] of weights) {
    roll -= w;
    if (roll <= 0) return quality;
  }
  return weights[weights.length - 1][0];
}

/** Сгенерировать мотив мелодии (MIDI-ноты): контур + привязка к аккорду.
 * Первая нота — аккордовая (консонанс гарантирован), далее шаги по ладу
 * в пределах квинты–октавы. Возвращает 3–6 нот. */
export function generateMelodyMotif(
  scale: ScaleDef,
  rootMidi: number,
  chordMidi: readonly number[],
  intensity: MusicIntensityLayer = 'exploration',
): number[] {
  const numNotes = intensity === 'combat'
    ? 4 + Math.floor(Math.random() * 3) // 4–6: плотнее
    : 3 + Math.floor(Math.random() * 4); // 3–6
  const octaveShift = Math.random() < 0.6 ? 12 : 24; // средний/верхний регистр

  // Старт — случайная аккордовая нота в выбранном регистре
  const chordStart = pickRandom(chordMidi.length > 0 ? chordMidi : [rootMidi]) + octaveShift;
  // Приводим к диапазону root+12…root+36 (C4…C6 при root C3)
  const clampedStart = Math.min(Math.max(chordStart, rootMidi + 12), rootMidi + 36);

  const notes: number[] = [clampedStart];
  let current = clampedStart;
  // v4.55.0: жёсткое октавное окно мотива (min–max ≤ 12) — раньше гарантировались
  // только ±12 от старта (разброс до 24), и тест «в пределах октавы» флакал.
  let minSoFar = clampedStart;
  let maxSoFar = clampedStart;
  const numScaleSteps = scale.intervals.length;

  // Контур: арка / спуск / подъём / волна — мелодия «дышит» направлением
  const contour = pickRandom(['arch', 'descend', 'ascend', 'wave'] as const);

  for (let i = 1; i < numNotes; i++) {
    // Направление по контуру
    let dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    if (contour === 'descend') dir = -1;
    else if (contour === 'ascend') dir = 1;
    else if (contour === 'arch') dir = i < numNotes / 2 ? 1 : -1;
    else if (contour === 'wave') dir = i % 2 === 0 ? 1 : -1;

    // v4.47.0: шаг на 1–2 СТУПЕНИ лада (не полутона!) — ноты всегда
    // принадлежат ладу, консонанс с пэдом гарантирован
    const rel = ((current - rootMidi) % 12 + 12) % 12;
    let degreeIdx = 0;
    scale.intervals.forEach((iv, idx) => { if (iv <= rel) degreeIdx = idx; });
    const octaveBase = current - rel; // нота «корня» октавы текущей ноты
    const step = Math.random() < 0.7 ? 1 : 2;
    const newIdx = degreeIdx + dir * step;

    let candidate: number;
    if (newIdx < 0) {
      candidate = octaveBase - 12 + scale.intervals[newIdx + numScaleSteps];
    } else if (newIdx >= numScaleSteps) {
      candidate = octaveBase + 12 + scale.intervals[newIdx - numScaleSteps];
    } else {
      candidate = octaveBase + scale.intervals[newIdx];
    }

    // Держимся в октавном окне мотива; выход — повтор ноты
    // (повтор — тоже музыкальный ход, «настойчивость»)
    const nextMin = Math.min(minSoFar, candidate);
    const nextMax = Math.max(maxSoFar, candidate);
    if (nextMax - nextMin > 12) {
      candidate = current;
    } else {
      minSoFar = nextMin;
      maxSoFar = nextMax;
    }
    notes.push(candidate);
    current = candidate;
  }

  // Диапазонная страховка — не выходим за пределы лада ± октава от корня
  const inRange = notes.every((n) => n >= rootMidi && n <= rootMidi + 48);
  if (!inRange) return [clampedStart];
  return notes;
}

/* ──────────────────── v4.8.4: Lookahead-планировщик («A Tale of Two Clocks») ────────────────────
 * Раньше бас/мелодия шли через setInterval(beatMs), а аккорды — через цепочку setTimeout.
 * Проблемы: (1) дрожание таймера ±4мс+ размывало ритм; (2) в скрытом табе Chrome троттлит
 * setInterval до ≥1000мс — пульсы баса срывались, слои рассинхронизировались; (3) огибающие
 * стартовали «сейчас по колбэку», а не на точной сетке AudioContext.
 *
 * Решение: стенные часы тикают раз в LOOKAHEAD_TICK_MS и расписывают все события (пульсы
 * баса, ноты мелодии, смены аккордов) вперёд по точной сетке ctx.currentTime. В скрытом
 * табе горизонт расширяется (троттлинг 1с < LOOKAHEAD_AHEAD_HIDDEN), а «протухшая» сетка
 * реанкорится без взрывного доигрывания пропущенных событий. */
/** Частота тика планировщика (стенные часы). */
const LOOKAHEAD_TICK_MS = 100;
/** Горизонт планирования в видимом табе (сек). */
const LOOKAHEAD_AHEAD_VISIBLE = 0.4;
/** Горизонт в скрытом табе — должен покрывать троттлинг таймеров (≥1с) с запасом. */
const LOOKAHEAD_AHEAD_HIDDEN = 2.6;
/** Допуск «сетка протухла» — за ним включается реанкоринг (fast-forward без доигрывания). */
const GRID_STARVATION_EPSILON = 0.05;
/** Предохранитель циклов планирования от бесконечности при аномальных интервалах. */
const SCHEDULE_LOOP_GUARD_BEATS = 64;
const SCHEDULE_LOOP_GUARD_CHORDS = 8;

interface SceneMusicConfig {
  /** Scale to use for melody and chord generation */
  scale: ScaleDef;
  /** Root MIDI note (e.g., 48 = C3, 50 = D3) */
  rootMidi: number;
  /** Pad oscillator type */
  padType: OscillatorType;
  /** Pad filter cutoff frequency in Hz */
  padFilterFreq: number;
  /** Pad filter Q */
  padFilterQ: number;
  /** Pad LFO frequency (Hz) for filter modulation */
  padLfoFreq: number;
  /** Pad LFO depth (Hz) for filter modulation */
  padLfoDepth: number;
  /** Pad reverb wet mix (0-1) */
  padReverbMix: number;
  /** Pad reverb decay in seconds */
  padReverbDecay: number;
  /** Chord change interval in seconds */
  chordChangeInterval: number;
  /** Number of voices per chord (3=triad, 4=7th, etc.) */
  chordVoices: number;
  /** Whether to use 7th chords (adds 4th voice) */
  useSeventhChords: boolean;
  /** Whether to use open fifths instead of full chords */
  useOpenFifths: boolean;
  /** Bass oscillator type */
  bassType: OscillatorType;
  /** Bass gain (0-1) */
  bassGain: number;
  /** Melody oscillator type */
  melodyType: OscillatorType;
  /** Melody gain (0-1) */
  melodyGain: number;
  /** Chance per beat to play a melody note (0-1) */
  melodyChance: number;
  /** Optional authored motif vocabulary. Each number is a diatonic degree from root (7 = next octave). */
  melodyMotifs?: readonly (readonly number[])[];
  /** Optional scene-specific chance to reuse the previous melodic motif. */
  melodyRepeatChance?: number;
  /** Optional scene-specific rest range after a complete melodic phrase. */
  melodyRestMinSteps?: number;
  melodyRestMaxSteps?: number;
  /** Optional distorted rhythm-guitar identity for rock-oriented scenes. */
  guitarStyle?: 'grunge' | 'metal' | 'alternative';
  guitarRootMidi?: number;
  guitarDrive?: number;
  guitarGain?: number;
  /** Optional low-level evolving tonic/fifth drone for intimate ambient scenes. */
  ambientDroneGain?: number;
  ambientDroneLfoFreq?: number;
  /** Warm fingerpicked acoustic guitar for intimate folk-oriented scene beds. */
  acousticGuitar?: boolean;
  /** Bowed fiddle timbre for the scene's melodic phrase layer. */
  fiddle?: boolean;
  /** Scene-local pad trim to balance sustained chords against featured instruments. */
  padGainScale?: number;
  /** Tempo in BPM (controls beat timing for bass and melody) */
  tempo: number;
  /** Master gain for the entire music layer, before the ×30 bus makeup */
  masterGain: number;
}

/** Per-act harmonic/tempo identity — AAA mood tables (free, no paid stems) */
import { AAA_ACT_MOODS, SCENE_MOOD_OVERRIDE } from './audio/aaaProceduralMood';

const ACT_MUSIC_TINT: Record<number, { rootMidiDelta: number; tempoMult: number }> = {
  1: { rootMidiDelta: 0, tempoMult: 1 },
  2: { rootMidiDelta: 2, tempoMult: 1.02 },
  3: { rootMidiDelta: -1, tempoMult: 0.96 },
  4: { rootMidiDelta: 3, tempoMult: 1.05 },
  5: { rootMidiDelta: -2, tempoMult: 0.92 },
  6: { rootMidiDelta: 4, tempoMult: 1.08 },
  7: { rootMidiDelta: 1, tempoMult: 0.9 },
};

function applyActMusicTint(config: SceneMusicConfig, sceneId?: string | SceneId): SceneMusicConfig {
  let act = 1;
  try {
    act = getGameSnapshot().playerState.progression.currentAct ?? 1;
  } catch { /* snapshot may be unavailable during early boot */ }
  const legacyTint = ACT_MUSIC_TINT[act] ?? ACT_MUSIC_TINT[1];
  const mood = AAA_ACT_MOODS[act] ?? AAA_ACT_MOODS[1];
  const sid = sceneId as SceneId | undefined;
  const sceneOverride = sid ? SCENE_MOOD_OVERRIDE[sid] : undefined;

  const rootDelta = sceneOverride?.rootSemitoneDelta ?? mood.rootSemitoneDelta ?? legacyTint.rootMidiDelta;
  const tempoM = (sceneOverride?.tempoMult ?? mood.tempoMult ?? legacyTint.tempoMult);
  const filterM = sceneOverride?.padFilterMult ?? mood.padFilterMult ?? 1;
  const reverbM = sceneOverride?.reverbMult ?? mood.reverbMult ?? 1;
  const lfoM = sceneOverride?.lfoMult ?? mood.lfoMult ?? 1;

  return {
    ...config,
    rootMidi: config.rootMidi + rootDelta,
    tempo: Math.max(28, Math.round(config.tempo * tempoM)),
    padFilterFreq: Math.max(180, Math.round(config.padFilterFreq * filterM)),
    padReverbMix: Math.min(0.92, Math.max(0.15, config.padReverbMix * reverbM)),
    padReverbDecay: Math.max(1.2, config.padReverbDecay * reverbM),
    padLfoFreq: Math.max(0.02, config.padLfoFreq * lfoM),
    padLfoDepth: Math.max(18, Math.round(config.padLfoDepth * lfoM)),
  };
}

/**
 * Scene → music config mapping.
 * All 14 scenes are covered across 6 mood categories.
 */
const SCENE_MUSIC_CONFIGS: Partial<Record<SceneId, SceneMusicConfig>> = {
  /* ─── 1. INDOOR/COZY ─── */
  volodka_room: {
    // Warm country-folk in D major: fingerpicked acoustic guitar + bowed fiddle.
    scale: SCALES.major,
    rootMidi: 50, // D3 — fixed tonic, shared by every instrumental layer
    padType: 'triangle',
    padFilterFreq: 760,
    padFilterQ: 0.62,
    padLfoFreq: 0.045,
    padLfoDepth: 22,
    padReverbMix: 0.24,
    padReverbDecay: 2.4,
    chordChangeInterval: 5.2,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: false,
    bassType: 'triangle',
    bassGain: 0.012,
    melodyType: 'sawtooth',
    melodyGain: 0.0072,
    melodyChance: 0.22,
    // A repeating D-major folk theme, voiced in the fiddle's singing register.
    melodyMotifs: [
      [4, 2, 0, 2, 4, 7, 5, 4, 2, 4, 5, 7, 9, 7, 5, 4],
      [2, 4, 5, 7, 9, 7, 5, 4, 2, 4, 5, 4, 2, 0, 0, 0],
      [4, 5, 7, 9, 7, 5, 4, 2, 0, 2, 4, 5, 4, 2, 0, 0],
    ],
    melodyRepeatChance: 0.52,
    melodyRestMinSteps: 2,
    melodyRestMaxSteps: 4,
    tempo: 90,
    masterGain: 0.026,
    ambientDroneGain: 0.012,
    ambientDroneLfoFreq: 0.032,
    acousticGuitar: true,
    fiddle: true,
    padGainScale: 0.14,
  },
  home_evening: {
    scale: SCALES.minor_pentatonic,
    rootMidi: 48, // C3
    padType: 'triangle',
    padFilterFreq: 550,
    padFilterQ: 0.7,
    padLfoFreq: 0.07,
    padLfoDepth: 30,
    padReverbMix: 0.35,
    padReverbDecay: 2.5,
    chordChangeInterval: 8,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: false,
    bassType: 'sine',
    bassGain: 0.012,
    melodyType: 'sine',
    melodyGain: 0.006,
    melodyChance: 0.04,
    tempo: 60,
    masterGain: 0.035,
  },
  zarema_albert_room: {
    scale: SCALES.minor_pentatonic,
    rootMidi: 48, // C3
    padType: 'triangle',
    padFilterFreq: 520,
    padFilterQ: 0.6,
    padLfoFreq: 0.09,
    padLfoDepth: 35,
    padReverbMix: 0.3,
    padReverbDecay: 2,
    chordChangeInterval: 8,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: false,
    bassType: 'sine',
    bassGain: 0.012,
    melodyType: 'sine',
    melodyGain: 0.007,
    melodyChance: 0.04,
    tempo: 60,
    masterGain: 0.035,
  },
  solnysh_room: {
    scale: SCALES.minor_pentatonic,
    rootMidi: 48,
    padType: 'triangle',
    padFilterFreq: 520,
    padFilterQ: 0.6,
    padLfoFreq: 0.09,
    padLfoDepth: 35,
    padReverbMix: 0.3,
    padReverbDecay: 2,
    chordChangeInterval: 8,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: false,
    bassType: 'sine',
    bassGain: 0.012,
    melodyType: 'sine',
    melodyGain: 0.007,
    melodyChance: 0.04,
    tempo: 60,
    masterGain: 0.035,
  },

  /* ─── 2. NOIR/STREET ─── */
  street_night: {
    scale: SCALES.natural_minor,
    rootMidi: 50, // D3
    padType: 'triangle',
    padFilterFreq: 430,
    padFilterQ: 0.95,
    padLfoFreq: 0.055,
    padLfoDepth: 42,
    padReverbMix: 0.44,
    padReverbDecay: 3.8,
    chordChangeInterval: 4.8,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: false,
    bassType: 'triangle',
    bassGain: 0.014,
    melodyType: 'triangle',
    melodyGain: 0.0072,
    melodyChance: 0.14,
    melodyRepeatChance: 0.58,
    // D-minor nocturne: sparse descending answers between rain and city ambience.
    melodyMotifs: [
      [4, 2, 0, 2, 3, 4, 5, 4, 2, 0, 3, 4, 2, 0],
      [7, 5, 4, 2, 0, 2, 3, 4, 2, 0, 0, 0],
    ],
    melodyRestMinSteps: 3,
    melodyRestMaxSteps: 6,
    tempo: 76,
    masterGain: 0.03,
    guitarStyle: 'alternative',
    guitarRootMidi: 38, // D2 — restrained rhythmic pulse under the rain
    guitarDrive: 36,
    guitarGain: 0.066,
  },
  street_winter: {
    scale: SCALES.natural_minor,
    rootMidi: 50, // D3
    padType: 'sawtooth',
    padFilterFreq: 280,
    padFilterQ: 1.5,
    padLfoFreq: 0.05,
    padLfoDepth: 50,
    padReverbMix: 0.55,
    padReverbDecay: 5,
    chordChangeInterval: 6,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: false,
    bassType: 'sawtooth',
    bassGain: 0.015,
    melodyType: 'triangle',
    melodyGain: 0.004,
    melodyChance: 0.03,
    tempo: 50,
    masterGain: 0.028,
    guitarStyle: 'alternative',
    guitarRootMidi: 38,
    guitarDrive: 42,
    guitarGain: 0.075,
  },

  /* ─── 3. TENSE/ACTION ─── */
  battle: {
    scale: SCALES.phrygian,
    rootMidi: 40, // E2
    padType: 'square',
    padFilterFreq: 500,
    padFilterQ: 4.0,
    padLfoFreq: 0.25,
    padLfoDepth: 150,
    padReverbMix: 0.3,
    padReverbDecay: 1.5,
    chordChangeInterval: 4,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: true,
    bassType: 'sawtooth',
    bassGain: 0.025,
    melodyType: 'square',
    melodyGain: 0.008,
    melodyChance: 0.06,
    tempo: 80,
    masterGain: 0.05,
    guitarStyle: 'metal',
    guitarRootMidi: 40, // E2 — palm-muted low-string riff
    guitarDrive: 88,
    guitarGain: 0.11,
  },
  office_day: {
    scale: SCALES.phrygian,
    rootMidi: 40, // E2
    padType: 'sawtooth',
    padFilterFreq: 300,
    padFilterQ: 3.0,
    padLfoFreq: 0.15,
    padLfoDepth: 80,
    padReverbMix: 0.2,
    padReverbDecay: 1.5,
    chordChangeInterval: 4,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: false,
    bassType: 'sawtooth',
    bassGain: 0.015,
    melodyType: 'sine',
    melodyGain: 0.004,
    melodyChance: 0.03,
    tempo: 80,
    masterGain: 0.025,
  },

  /* ─── 4. DREAMY ─── */
  sleep_dream: {
    scale: SCALES.lydian,
    rootMidi: 53, // F3
    padType: 'triangle',
    padFilterFreq: 620,
    padFilterQ: 0.55,
    padLfoFreq: 0.045,
    padLfoDepth: 44,
    padReverbMix: 0.58,
    padReverbDecay: 5.2,
    chordChangeInterval: 7.2,
    chordVoices: 4,
    useSeventhChords: true,
    useOpenFifths: false,
    bassType: 'sine',
    bassGain: 0.011,
    melodyType: 'triangle',
    melodyGain: 0.008,
    melodyChance: 0.13,
    // F-Lydian dream motif rises through the sharpened fourth before resolving.
    melodyMotifs: [
      [4, 3, 2, 4, 6, 7, 6, 4, 2, 0, 2, 4, 6, 8, 7, 6, 4],
      [0, 2, 4, 6, 8, 9, 8, 6, 4, 2, 0, 0, 0],
    ],
    melodyRepeatChance: 0.48,
    melodyRestMinSteps: 2,
    melodyRestMaxSteps: 4,
    tempo: 68,
    masterGain: 0.032,
    fiddle: true,
  },
  library_day: {
    scale: SCALES.lydian,
    rootMidi: 53, // F3
    padType: 'sine',
    padFilterFreq: 400,
    padFilterQ: 0.4,
    padLfoFreq: 0.02,
    padLfoDepth: 30,
    padReverbMix: 0.7,
    padReverbDecay: 6,
    chordChangeInterval: 12,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: false,
    bassType: 'sine',
    bassGain: 0.006,
    melodyType: 'sine',
    melodyGain: 0.003,
    melodyChance: 0.02,
    tempo: 40,
    masterGain: 0.02,
  },

  /* ─── 5. OUTDOOR ─── */
  park_day: {
    scale: SCALES.g_minor_exotic,
    rootMidi: 55, // G3
    padType: 'triangle',
    padFilterFreq: 600,
    padFilterQ: 0.5,
    padLfoFreq: 0.05,
    padLfoDepth: 40,
    padReverbMix: 0.5,
    padReverbDecay: 4,
    chordChangeInterval: 8,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: true,
    bassType: 'sine',
    bassGain: 0.01,
    melodyType: 'sine',
    melodyGain: 0.006,
    melodyChance: 0.05,
    tempo: 55,
    masterGain: 0.03,
  },
  rooftop_edge: {
    scale: SCALES.g_minor_exotic,
    rootMidi: 55, // G3
    padType: 'sawtooth',
    padFilterFreq: 350,
    padFilterQ: 1.2,
    padLfoFreq: 0.08,
    padLfoDepth: 50,
    padReverbMix: 0.6,
    padReverbDecay: 6,
    chordChangeInterval: 8,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: true,
    bassType: 'sawtooth',
    bassGain: 0.012,
    melodyType: 'sine',
    melodyGain: 0.005,
    melodyChance: 0.04,
    tempo: 55,
    masterGain: 0.025,
  },
  abandoned_factory: {
    scale: SCALES.g_minor_exotic,
    rootMidi: 55, // G3
    padType: 'sawtooth',
    padFilterFreq: 250,
    padFilterQ: 2.0,
    padLfoFreq: 0.1,
    padLfoDepth: 40,
    padReverbMix: 0.4,
    padReverbDecay: 3,
    chordChangeInterval: 8,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: true,
    bassType: 'sawtooth',
    bassGain: 0.018,
    melodyType: 'triangle',
    melodyGain: 0.005,
    melodyChance: 0.04,
    tempo: 55,
    masterGain: 0.035,
  },

  /* ─── 6. CAFE ─── */
  cafe_evening: {
    scale: SCALES.major,
    rootMidi: 58, // Bb3 (A#3)
    padType: 'triangle',
    padFilterFreq: 600,
    padFilterQ: 0.8,
    padLfoFreq: 0.1,
    padLfoDepth: 30,
    padReverbMix: 0.35,
    padReverbDecay: 2.5,
    chordChangeInterval: 6,
    chordVoices: 4,
    useSeventhChords: true,
    useOpenFifths: false,
    bassType: 'triangle',
    bassGain: 0.015,
    melodyType: 'sine',
    melodyGain: 0.007,
    melodyChance: 0.05,
    tempo: 65,
    masterGain: 0.035,
  },
  volodka_corridor: {
    // D1 (S12-D): the corridor keeps D as its tonal center but shifts to D natural
    // minor, creating a deliberate darker modal handoff from the room's D major
    // folk bed toward the noir street score. Its quieter master gain keeps the
    // transitional corridor bed behind both destination scenes.
    scale: SCALES.natural_minor,
    rootMidi: 50, // D3 — same key as street_night
    padType: 'triangle',
    padFilterFreq: 450,
    padFilterQ: 1.0,
    padLfoFreq: 0.06,
    padLfoDepth: 30,
    padReverbMix: 0.42,
    padReverbDecay: 3.2,
    chordChangeInterval: 4.8,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: false,
    bassType: 'sine',
    bassGain: 0.011,
    melodyType: 'sawtooth',
    melodyGain: 0.0068,
    melodyChance: 0.12,
    // The corridor theme descends from the doorway into a restrained suspense cadence.
    melodyMotifs: [
      [0, 4, 3, 2, 0, 2, 3, 4, 6, 5, 4, 2, 0],
      [7, 6, 5, 4, 2, 3, 2, 0, 4, 2, 0, 0],
    ],
    melodyRepeatChance: 0.44,
    melodyRestMinSteps: 2,
    melodyRestMaxSteps: 4,
    tempo: 78,
    masterGain: 0.024,
    fiddle: true,
  },
  chk_forest_zorge: {
    scale: SCALES.g_minor_exotic,
    rootMidi: 50,
    padType: 'triangle',
    padFilterFreq: 450,
    padFilterQ: 0.7,
    padLfoFreq: 0.04,
    padLfoDepth: 35,
    padReverbMix: 0.55,
    padReverbDecay: 5,
    chordChangeInterval: 10,
    chordVoices: 3,
    useSeventhChords: false,
    useOpenFifths: true,
    bassType: 'sine',
    bassGain: 0.008,
    melodyType: 'sine',
    melodyGain: 0.004,
    melodyChance: 0.03,
    tempo: 48,
    masterGain: 0.028,
  },
  // Подвал завода — низкий фригийский дрон, редкие холодные ноты «Зари-М»
  factory_basement: {
    scale: SCALES.phrygian,
    rootMidi: 40, // E2 — sub-bass dread
    padType: 'sawtooth',
    padFilterFreq: 220,
    padFilterQ: 1.4,
    padLfoFreq: 0.03,
    padLfoDepth: 25,
    padReverbMix: 0.65,
    padReverbDecay: 7,
    chordChangeInterval: 14,
    chordVoices: 2,
    useSeventhChords: false,
    useOpenFifths: true,
    bassType: 'sine',
    bassGain: 0.014,
    melodyType: 'square',
    melodyGain: 0.003,
    melodyChance: 0.02,
    tempo: 40,
    masterGain: 0.03,
  },
  // Пирс у реки — тёплая пентатоника, неторопливые «гитарные» ноты у воды
  river_pier: {
    scale: SCALES.minor_pentatonic,
    rootMidi: 48, // C3
    padType: 'triangle',
    padFilterFreq: 520,
    padFilterQ: 0.8,
    padLfoFreq: 0.05,
    padLfoDepth: 40,
    padReverbMix: 0.5,
    padReverbDecay: 4.5,
    chordChangeInterval: 9,
    chordVoices: 3,
    useSeventhChords: true,
    useOpenFifths: false,
    bassType: 'triangle',
    bassGain: 0.01,
    melodyType: 'triangle',
    melodyGain: 0.006,
    melodyChance: 0.06,
    tempo: 56,
    masterGain: 0.03,
  },
};

/* ──────────────────── Menu Music ──────────────────── */

// Menu: warm country-blues fingerpicking over a restrained, woody harmonic bed.
const MENU_MUSIC_CONFIG: SceneMusicConfig = {
  scale: SCALES.minor_pentatonic,
  rootMidi: 45, // A2 — open, guitar-friendly register
  padType: 'triangle',
  padFilterFreq: 680,
  padFilterQ: 0.65,
  padLfoFreq: 0.045,
  padLfoDepth: 22,
  padReverbMix: 0.24,
  padReverbDecay: 2.4,
  chordChangeInterval: 8,
  chordVoices: 2,
  useSeventhChords: false,
  useOpenFifths: true,
  bassType: 'sine',
  bassGain: 0.009,
  melodyType: 'triangle',
  melodyGain: 0.003,
  melodyChance: 0.012,
  tempo: 78,
  masterGain: 0.035,
  acousticGuitar: true,
};

/** Four alternating fingerpicked patterns; cycle every two-bar phrase for a living acoustic bed. */
const ACOUSTIC_FINGERPICK_PATTERNS: ReadonlyArray<ReadonlyArray<number | null>> = [
  [0, 2, 4, 2, 1, 4, 2, null, 0, 2, 5, 2, 1, 4, 3, null],
  [0, 4, 2, 4, 1, 2, 4, null, 0, 2, 4, 5, 2, 1, 4, null],
  [0, 2, 5, 2, 1, 4, 2, 3, 0, 4, 2, 4, 1, 2, 5, null],
  [0, null, 4, 2, 1, 4, 2, 5, 0, 2, 4, null, 1, 3, 4, 2],
];

const MENU_MUSIC_SCENE_ID = '__menu__';

/* ──────────────────── Chord Generation ──────────────────── */

/**
 * Build a chord from a scale by stacking thirds.
 * Returns an array of MIDI note numbers.
 */
function buildChord(
  scale: ScaleDef,
  rootMidi: number,
  degree: number, // 0-based scale degree
  voices: number,
  useSeventh: boolean,
  useOpenFifths: boolean,
  quality?: ChordQuality,
): number[] {
  const notes: number[] = [];
  const numScaleNotes = scale.intervals.length;

  /** Ступень лада → MIDI-нота (с октавным переносом). */
  const degreeMidi = (deg: number): number => {
    const octaveShift = Math.floor(deg / numScaleNotes);
    const intervalIndex = ((deg % numScaleNotes) + numScaleNotes) % numScaleNotes;
    return rootMidi + scale.intervals[intervalIndex] + octaveShift * 12;
  };

  if (useOpenFifths || quality === 'open5') {
    // Root and fifth only
    notes.push(degreeMidi(degree));
    notes.push(degreeMidi(degree + 4));
    return notes;
  }

  // v4.47.0: фактурные качества созвучий (взвешенно по ступени)
  if (quality === 'sus2') {
    // 1 – 2 – 5 (сус2: «подвешенное» неопределённое звучание)
    notes.push(degreeMidi(degree), degreeMidi(degree + 1), degreeMidi(degree + 4));
    return notes;
  }
  if (quality === 'sus4') {
    // 1 – 4 – 5 (сус4: напряжение перед разрешением)
    notes.push(degreeMidi(degree), degreeMidi(degree + 3), degreeMidi(degree + 4));
    return notes;
  }
  if (quality === 'add9') {
    // 1 – 3 – 5 – 9 (расширенное трезвучие, «мерцающая» краска)
    notes.push(
      degreeMidi(degree), degreeMidi(degree + 2),
      degreeMidi(degree + 4), degreeMidi(degree + 7),
    );
    return notes;
  }

  // Stack thirds: root (degree), 3rd (degree+2), 5th (degree+4), 7th (degree+6)
  const useSeventhChord = useSeventh || quality === 'seventh';
  const totalVoices = useSeventhChord ? Math.max(voices, 4) : voices;

  for (let v = 0; v < totalVoices; v++) {
    notes.push(degreeMidi(degree + v * 2)); // Stack in thirds
  }

  return notes;
}

/* ──────────────────── Music Engine Class ──────────────────── */

/**
 * AAA+ procedural ambient music engine.
 * Generates three-layer ambient music (pad, bass, melody) using Web Audio API.
 * Each scene type has its own scale, mood, and tempo configuration.
 */
class MusicEngine {
  private ctx: AudioContext | null = null;
  private masterGainNode: GainNode | null = null;
  /** v4.38.0: лимитер музыкальной шины (master → limiter → destination). */
  private busLimiter: DynamicsCompressorNode | null = null;
  private musicVolume = 0.5; // 0-1 user-facing volume
  private presentationDuckProfile: PresentationDuckProfile = 'none';
  /** Additional duck factor from cinematic timelines (1 = no duck, 0.3 = ducked to 30%). */
  private cinematicTimelineDuckFactor = 1;
  /** Independent voice-over ducking; multiplied with presentation/timeline ducking. */
  private voiceOverDuckFactor = 1;
  private intensityLayer: MusicIntensityLayer = 'exploration';
  private disposed = false;
  private sceneGeneration = 0;
  /** Latest requested bed; invalidates stale autoplay-queue callbacks. */
  private musicRequestGeneration = 0;
  /** Most recently applied ActMoodOverride mood (or null when no override is layered). */
  private actMoodOverrideActive: string | null = null;
  /**
   * Most recently requested act-mood override. Stored so it can be re-applied
   * when the next scene bed finishes starting (playSceneMusic defers bed start
   * by ~1.1s for crossfade — applyActMoodOverride may fire on the dying bed).
   * Cleared in stopMusic so a new scene starts with a clean slate unless the
   * controller re-applies an override on enter.
   */
  private pendingActMoodOverride: ActMoodOverride | null = null;

  // Current state
  private currentScene: string | null = null;
  private currentConfig: SceneMusicConfig | null = null;

  // Pad layer state
  // v4.8.4: голос хранит параметры своей атаки — при lookahead-планировании смены
  // аккорда фейд retiring-голоса считается по ТАЙМЛАЙНУ (а не по мгновенному
  // .gain.value в момент планирования, когда атака ещё не доиграна).
  private padOscillators: Array<{
    osc: OscillatorNode;
    gain: GainNode;
    /** Абсолютное время старта голоса (ctx). */
    start: number;
    /** Целевой уровень после атаки. */
    level: number;
    /** Абсолютное время конца атаки (ctx). */
    attackEnd: number;
  }> = [];
  private padGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padLfo: OscillatorNode | null = null;
  private padLfoGain: GainNode | null = null;
  private padConvolver: ConvolverNode | null = null;
  private padConvolverGain: GainNode | null = null;
  private padDryGain: GainNode | null = null;
  private ambientDroneOscillators: OscillatorNode[] = [];
  private ambientDroneFilter: BiquadFilterNode | null = null;
  private ambientDroneGainNode: GainNode | null = null;
  private ambientDroneLfo: OscillatorNode | null = null;
  private ambientDroneLfoGain: GainNode | null = null;
  private acousticGuitarBus: GainNode | null = null;
  private acousticGuitarFilter: BiquadFilterNode | null = null;
  /** Current chord degree (index into scale) */
  private currentChordDegree = 0;
  /** v4.47.0: текущая прогрессия (ступени лада) и позиция в ней. */
  private chordProgression: readonly number[] = PROGRESSION_LIBRARY[0];
  private progressionPos = 0;
  /** v4.47.0: счётчик смен до следующего «дыхания» пэда. */
  private padRestCountdown = 4 + Math.floor(Math.random() * 4);
  /** v4.47.0: очередь нот мелодической фразы (MIDI). */
  private melodyQueue: number[] = [];
  /** v4.47.0: пауза между фразами (в шагах мелодической сетки). */
  private phraseRestSteps = 0;
  /** v4.47.0: отложенная пауза — активируется, когда текущая фраза доиграна. */
  private phraseRestStepsPending = 0;
  /** v4.47.0: последний мотив — для повтора с вариацией. */
  private lastPhrase: number[] | null = null;
  /** Advances through authored scene phrases; reset for every new music bed. */
  private authoredMotifIndex = 0;
  /** Pad voices scheduled for crossfade retirement (each batch keeps its own timer) */
  private pendingPadRetirements: Array<{
    voices: Array<{ osc: OscillatorNode; gain: GainNode }>;
    timer: ReturnType<typeof setTimeout>;
  }> = [];

  // Bass layer state
  private bassOsc: OscillatorNode | null = null;
  private bassGain: GainNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;

  // Melody layer state
  // v4.8.4: melodyTimer удалён — мелодия живёт в lookahead-планировщике

  // Timers
  // v4.8.4: chordTimer/bassTimer удалены — единый lookahead-планировщик ведёт
  // бас, мелодию и смены аккордов на точной сетке AudioContext.currentTime.
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  /** Абсолютное время (ctx) следующего басового бита. */
  private nextBeatTime = 0;
  /** Счётчик басовых битов (позиция в такте — пульс на 1-й и 3-й доле). */
  private beatCounter = 0;
  /** Абсолютное время (ctx) следующего шанса мелодии (без множителя интенсивности — как раньше). */
  private nextMelodyTime = 0;
  /** Абсолютное время (ctx) следующей смены аккорда. */
  private nextChordTime = 0;
  /** Eighth-note grid for scene-specific guitar riffs. */
  private nextGuitarTime = 0;
  private guitarStep = 0;
  private guitarSeed = 1;
  private guitarPatternIndex = 0;
  private guitarShaper: WaveShaperNode | null = null;
  private guitarFilter: BiquadFilterNode | null = null;
  private guitarGainNode: GainNode | null = null;
  private metalDrumNoise: AudioBuffer | null = null;
  /** visibilitychange-обработчик планировщика (расширяет горизонт в скрытом табе). */
  private schedulerVisibilityHandler: (() => void) | null = null;
  private schedulerDocHidden = false;
  private pendingStopCleanupTimer: ReturnType<typeof setTimeout> | null = null;

  // Blur/focus handlers for audio context suspend/resume
  // (P1-3.5 FIX: individual handlers removed — managed centrally by SharedAudioContext.
  // Fields intentionally omitted to avoid dead state.)

  constructor() {
    // P1-3.5 FIX: No longer creating a separate AudioContext.
    // SharedAudioContext module manages the singleton context + blur/focus.
    // Individual blur/focus handlers removed — managed centrally.
  }

  /** Lazily get the shared AudioContext (P1-3.5 FIX) */
  private initContext(): void {
    // The shared audio owner may replace its context without the old instance
    // reporting "closed" (for example after an autoplay/HMR recovery). Always
    // compare identities before reusing this engine's graph; otherwise new
    // scene requests can keep scheduling into an orphaned, still-running ctx.
    const sharedContext = getSharedAudioContext();
    if (this.ctx && (this.ctx.state === 'closed' || (sharedContext && this.ctx !== sharedContext))) {
      // The old graph cannot be resumed. Invalidate pending transitions and
      // release every node before attaching the engine to a fresh shared ctx.
      this.musicRequestGeneration++;
      this.sceneGeneration++;
      this.stopScheduler();
      if (this.pendingStopCleanupTimer) {
        clearTimeout(this.pendingStopCleanupTimer);
        this.pendingStopCleanupTimer = null;
      }
      this.cleanupAllNodes();
      this.currentScene = null;
      this.currentConfig = null;
      this.actMoodOverrideActive = null;
      try { this.masterGainNode?.disconnect(); } catch { /* old context is closed */ }
      this.ctx = null;
      this.masterGainNode = null;
      // The limiter belongs to the closed context and must not be reused.
      if (this.busLimiter) {
        try { this.busLimiter.disconnect(); } catch { /* ignore */ }
        this.busLimiter = null;
      }
    }
    if (this.ctx) return;
    this.ctx = sharedContext;
    if (this.ctx) {
      this.masterGainNode = this.ctx.createGain();
      this.masterGainNode.gain.value = 0; // Start silent, fade in
      // Лимитер музыкальной шины контролирует сумму всех инструментов.
      try {
        this.busLimiter = this.ctx.createDynamicsCompressor();
        this.busLimiter.threshold.value = -6;
        this.busLimiter.knee.value = 6;
        this.busLimiter.ratio.value = 12;
        this.busLimiter.attack.value = 0.003;
        this.busLimiter.release.value = 0.25;
        this.masterGainNode.connect(this.busLimiter);
        this.busLimiter.connect(this.ctx.destination);
      } catch {
        // Лимитер недоступен (экзотический браузер) — прямое подключение.
        this.masterGainNode.connect(this.ctx.destination);
        this.busLimiter = null;
      }
    }
  }

  /** Ensure context is running (browsers require user gesture) */
  private resume(): void {
    void safeResume();
  }

  /** Lower music during VN overlays without stopping the bed. */
  setPresentationDucked(ducked: boolean, profile: PresentationDuckProfile = 'cinematic'): void {
    this.presentationDuckProfile = ducked ? profile : 'none';
    this.applyVolume();
  }

  /**
   * Explicit cinematic-timeline duck factor (0–1).
   *
   * Multiplied on top of the presentation-duck gain. Use 1.0 to restore.
   * The ramp duration is configurable so cinematic starts can duck fast
   * (0.5s) and completions can restore slowly (1.0s) for a smooth handoff.
   *
   * Default ramp is 0.45s to match applyVolume's historical behavior.
   */
  setMusicDuckFactor(factor: number, rampSec = 0.45): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 1));
    if (clamped === this.cinematicTimelineDuckFactor) return;
    this.cinematicTimelineDuckFactor = clamped;
    this.applyVolume(Math.max(0.05, rampSec));
  }

  /** Duck only the music bus while authored voice-over is speaking. */
  setVoiceOverDuckFactor(factor: number, rampSec = 0.35): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(factor) ? factor : 1));
    if (clamped === this.voiceOverDuckFactor) return;
    this.voiceOverDuckFactor = clamped;
    this.applyVolume(Math.max(0.05, rampSec));
  }

  /** Adaptive tempo / chord pacing from exploration → tension → combat. */
  getIntensityLayer(): MusicIntensityLayer {
    return this.intensityLayer;
  }

  setIntensityLayer(layer: MusicIntensityLayer): void {
    if (this.intensityLayer === layer) return;
    this.intensityLayer = layer;
    // v4.8.4: сетку не перестраиваем — планировщик читает актуальный темп
    // (beat/chordDurationSec) на каждом тике, поэтому смена интенсивности
    // подхватывается со следующего планируемого события без рассинхрона.
  }

  /**
   * Apply a per-act mood override on top of the currently playing scene bed.
   * Smoothly ramps the pad low-pass filter cutoff and reverb wet/dry mix over
   * ~1.5s so the same scene sounds subtly different as the story darkens.
   *
   * Stores the override on `pendingActMoodOverride` so it can be re-applied
   * when the next scene bed finishes starting (playSceneMusic defers bed start
   * by ~1.1s for crossfade — this call may land on the dying previous bed).
   *
   * No-op when the AudioContext is unavailable. Safe to call repeatedly.
   */
  applyActMoodOverride(override: ActMoodOverride): void {
    if (this.disposed) return;
    // Always remember the latest override so the next bed start re-applies it.
    this.pendingActMoodOverride = override;
    this.actMoodOverrideActive = override.mood ?? null;

    const ctx = this.ctx;
    const filter = this.padFilter;
    const convolverGain = this.padConvolverGain;
    const dryGain = this.padDryGain;
    if (!ctx || !filter || !convolverGain || !dryGain) return;

    const now = ctx.currentTime;
    // setTargetAtTime reaches ~63% of the delta in one timeConstant.
    // 0.5s timeConstant ≈ 1.5s to settle within ~5% of target — matches the
    // 1.5s ramp duration used by other mood transitions in this engine.
    const RAMP_TAU = 0.5;

    try {
      // Clamp to a safe positive cutoff (BiquadFilter frequency must be > 0).
      const targetCutoff = Number.isFinite(override.filterCutoff) && override.filterCutoff > 0
        ? override.filterCutoff
        : filter.frequency.value;
      filter.frequency.setTargetAtTime(targetCutoff, now, RAMP_TAU);
    } catch {
      /* AudioParam may be invalidated mid-stop */
    }

    const clampedMix = Math.max(0, Math.min(1,
      Number.isFinite(override.reverbMix) ? override.reverbMix : convolverGain.gain.value));
    try {
      convolverGain.gain.setTargetAtTime(clampedMix, now, RAMP_TAU);
    } catch { /* ignore */ }
    try {
      dryGain.gain.setTargetAtTime(1 - clampedMix, now, RAMP_TAU);
    } catch { /* ignore */ }
  }

  /** Returns the most recently applied act-mood override mood, if any. */
  getActMoodOverrideMood(): string | null {
    return this.actMoodOverrideActive;
  }

  /* ═══════════════════ PUBLIC API ═══════════════════ */

  /**
   * Play procedural ambient music for a scene.
   * Creates evolving pad chords, bass pulses, and sparse melody.
   * Smoothly transitions if changing scenes.
   */
  playSceneMusic(sceneId: string): void {
    if (this.disposed) return;
    const requestGeneration = ++this.musicRequestGeneration;
    this.initContext();
    this.resume();

    // Chrome autoplay policy: AudioContext can't start without a user gesture.
    // If the context isn't ready yet (playSceneMusic is called from a scene
    // transition triggered by a React click handler — which fires BEFORE the
    // window-level resumeOnce gesture handler), defer via whenAudioReady so the
    // scene's music bed starts once the context is actually running. Without
    // this, startMusicForScene would early-return on null ctx → silent music.
    if (!this.ctx) {
      whenAudioReady(() => {
        if (this.disposed || this.musicRequestGeneration !== requestGeneration) return;
        // Only the most recently requested scene may survive the autoplay queue.
        this.playSceneMusic(sceneId);
      });
      return;
    }

    // Same scene — no change needed
    if (this.currentScene === sceneId) return;

    const config = SCENE_MUSIC_CONFIGS[resolveDerivedSceneId(sceneId as SceneId)];
    if (!config) {
      // No music config for this scene — stop current music
      this.stopMusic();
      this.currentScene = sceneId;
      return;
    }

    // FIX (критический, v4.17.1): фиксируем наличие активного бэда ДО
    // stopMusic() — stopMusic() обнуляет currentScene, поэтому старый код
    // всегда читал здесь null и кроссфейд (startDelay=900) никогда не
    // срабатывал.
    const hadActiveBed = this.currentScene !== null;

    // Stop current music (with fade out). Также инкрементирует
    // sceneGeneration, инвалидируя незавершённые колбэки прошлой сцены.
    this.stopMusic(1);

    // FIX (критический, v4.17.1): токен поколения берём ПОСЛЕ stopMusic().
    // Раньше `++this.sceneGeneration` выполнялся ДО stopMusic(), который
    // сам делал sceneGeneration++, из-за чего guard в setTimeout ниже был
    // истинен ВСЕГДА → startMusicForScene был недостижим и музыка сцен
    // не играла вовсе.
    const myGeneration = this.sceneGeneration;

    // Small delay to let fade-out complete, then start new.
    // D5 (S12-D): startDelay = fadeOutMs - 100 = 1000 - 100 = 900ms. The new
    // bed starts fading in 100ms BEFORE the old bed's 1s fade-out reaches zero,
    // creating a true 100ms crossfade overlap instead of a 100ms silence gap
    // (previous value was 1100ms = 100ms AFTER fade-out completed).
    const startDelay = hadActiveBed ? 900 : 0;

    setTimeout(() => {
      // Guard: if another scene change happened since we started, abort
      if (this.disposed || this.sceneGeneration !== myGeneration) return;
      this.startMusicForScene(sceneId, applyActMusicTint(config, sceneId));
    }, startDelay);
  }

  /**
   * Play the dedicated warm A-minor country-blues menu bed. Deferred via
   * whenAudioReady so it starts
   * after the first user gesture (Chrome autoplay policy: AudioContext can't
   * start without a gesture). When the user clicks anywhere on the menu, the
   * gesture handler in SharedAudioContext creates + resumes the context, then
   * flushes the pending queue — this callback fires and music starts.
   */
  playMenuMusic(): void {
    if (this.disposed) return;
    const requestGeneration = ++this.musicRequestGeneration;
    this.initContext();
    this.resume();

    // Already playing menu music — no change
    if (this.currentScene === MENU_MUSIC_SCENE_ID) return;

    // If AudioContext isn't ready yet (no user gesture), defer via whenAudioReady.
    // The queue flushes on the first click/keydown/touchstart (resumeOnce handler).
    if (!this.ctx) {
      whenAudioReady(() => {
        if (this.disposed || this.musicRequestGeneration !== requestGeneration) return;
        // A later gameplay/menu request supersedes this deferred start.
        this.playMenuMusic();
      });
      return;
    }

    // FIX (v4.17.1): см. playSceneMusic — токен поколения после stopMusic(),
    // наличие бэда — до (иначе кроссфейд мёртв, а guard убивал старт).
    const hadActiveBed = this.currentScene !== null;

    // Stop current music (with fade out)
    this.stopMusic(1);

    const myGeneration = this.sceneGeneration;

    const startDelay = hadActiveBed ? 900 : 0;

    setTimeout(() => {
      if (this.disposed || this.sceneGeneration !== myGeneration) return;
      this.startMusicForScene(MENU_MUSIC_SCENE_ID, MENU_MUSIC_CONFIG);
    }, startDelay);
  }

  /**
   * Ensure scene bed is audible after same-scene phase changes (e.g. cutscene → exploration).
   * Restarts the bed when it was stopped; otherwise restores duck/volume only.
   */
  resumeSceneMusic(sceneId: string): void {
    if (this.disposed) return;
    this.initContext();
    this.resume();
    this.setPresentationDucked(false);

    const config = SCENE_MUSIC_CONFIGS[resolveDerivedSceneId(sceneId as SceneId)];
    if (!config) {
      this.stopMusic();
      this.currentScene = sceneId;
      return;
    }

    const hasActiveBed =
      this.currentScene === sceneId &&
      this.currentConfig != null &&
      this.padOscillators.length > 0;

    if (hasActiveBed) {
      this.applyVolume();
      return;
    }

    this.playSceneMusic(sceneId);
  }

  /**
   * Stop all music with optional fade duration.
   * @param fadeDuration — seconds to fade out (default 2)
   */
  stopMusic(fadeDuration = 2): void {
    this.musicRequestGeneration++; // Invalidate deferred autoplay requests
    this.sceneGeneration++; // Invalidate scheduled scene-start callbacks

    if (this.pendingStopCleanupTimer) {
      clearTimeout(this.pendingStopCleanupTimer);
      this.pendingStopCleanupTimer = null;
    }
    // v4.8.4: единый планировщик вместо трёх независимых таймеров
    this.stopScheduler();

    const ctx = this.ctx;
    const shouldFade =
      !this.disposed &&
      fadeDuration > 0 &&
      ctx &&
      this.masterGainNode &&
      this.currentScene !== null;

    if (shouldFade) {
      const now = ctx.currentTime;
      // Fade out master gain
      this.masterGainNode!.gain.setValueAtTime(this.masterGainNode!.gain.value, now);
      this.masterGainNode!.gain.linearRampToValueAtTime(0, now + fadeDuration);

      // Schedule cleanup after fade
      this.pendingStopCleanupTimer = setTimeout(() => {
        this.pendingStopCleanupTimer = null;
        if (this.disposed) return;
        this.cleanupAllNodes();
      }, (fadeDuration + 0.5) * 1000);
    } else {
      this.cleanupAllNodes();
    }

    this.currentScene = null;
    this.currentConfig = null;
    this.currentChordDegree = 0;
    // v4.47.0: сброс прогрессии и мелодических фраз — новый бэд начинает чисто
    this.progressionPos = 0;
    this.melodyQueue = [];
    this.phraseRestSteps = 0;
    this.phraseRestStepsPending = 0;
    this.lastPhrase = null;
    this.authoredMotifIndex = 0;
    // Clear any act-mood override so the next scene bed starts un-tinted.
    // SceneAudioController.onSceneEnter re-applies the appropriate override.
    this.actMoodOverrideActive = null;
    this.pendingActMoodOverride = null;
  }

  /**
   * Set the music volume (0-1).
   * This is the user-facing volume control.
   */
  setVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    this.applyVolume();
  }

  /** Get the current music volume */
  getVolume(): number {
    return this.musicVolume;
  }

  /** Get the currently playing scene ID */
  getCurrentScene(): string | null {
    return this.currentScene;
  }

  /** Dispose of all resources — P1-3.5: does NOT close shared AudioContext */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopMusic(0);

    // P1-3.5 FIX: No longer removing blur/focus handlers — managed by SharedAudioContext
    // No longer closing AudioContext — it's shared with AudioEngine

    // Disconnect master gain from shared context destination
    if (this.masterGainNode) {
      try { this.masterGainNode.disconnect(); } catch { /* ignore */ }
      this.masterGainNode = null;
    }
    // v4.38.0: лимитер шины — часть initContext-инфраструктуры, рвём при dispose
    if (this.busLimiter) {
      try { this.busLimiter.disconnect(); } catch { /* ignore */ }
      this.busLimiter = null;
    }
    this.ctx = null; // Release reference to shared context (don't close it)
  }

  /** Re-arm after orchestrator remount (React StrictMode). */
  revive(): void {
    this.disposed = false;
  }

  /* ═══════════════════ PRIVATE: MUSIC START ═══════════════════ */

  private startMusicForScene(sceneId: string, config: SceneMusicConfig): void {
    const ctx = this.ctx;
    const dest = this.masterGainNode;
    if (!ctx || !dest) return;

    // FIX (v4.17.1): отложенная очистка старого бэда (pendingStopCleanupTimer
    // из stopMusic(1)) сработала бы через ~1.5s ПОСЛЕ старта нового бэда —
    // уже на новых узлах — и заглушила бы только что начавшуюся музыку.
    // Отменяем таймер и синхронно завершаем старый бэд до построения графа.
    if (this.pendingStopCleanupTimer) {
      clearTimeout(this.pendingStopCleanupTimer);
      this.pendingStopCleanupTimer = null;
    }
    this.cleanupAllNodes();

    this.currentConfig = config;
    this.guitarStep = 0;
    this.guitarSeed = this.seedFromScene(sceneId);
    this.guitarPatternIndex = this.guitarSeed % 4;
    this.createGuitarBus(config, ctx.currentTime);
    this.createAcousticGuitarBus(config, ctx.currentTime);
    // v4.47.0: старт со случайной прогрессии из пула — с первой же смены
    // аккорды идут гармоническим ходом, а не блужданием
    const progressionLibrary = config.scale.name === 'Major'
      ? MAJOR_PROGRESSION_LIBRARY
      : PROGRESSION_LIBRARY;
    this.chordProgression = pickRandom(progressionLibrary);
    this.progressionPos = 0;
    this.currentChordDegree = this.chordProgression[0] % config.scale.intervals.length;
    this.padRestCountdown = 2 + Math.floor(Math.random() * 3);
    this.melodyQueue = [];
    this.phraseRestSteps = 0;
    this.phraseRestStepsPending = 0;
    this.lastPhrase = null;
    this.authoredMotifIndex = 0;

    const now = ctx.currentTime;

    // ── Reverb convolver (dry-only fallback when unsupported) ──
    this.padConvolver = tryCreateConvolver(ctx, this.createReverbImpulse(ctx, config.padReverbDecay));

    this.padConvolverGain = ctx.createGain();
    this.padDryGain = ctx.createGain();

    if (this.padConvolver) {
      this.padConvolverGain.gain.value = config.padReverbMix;
      this.padDryGain.gain.value = 1 - config.padReverbMix;
      this.padConvolver.connect(this.padConvolverGain);
    } else {
      this.padConvolverGain.gain.value = 0;
      this.padDryGain.gain.value = 1;
    }

    // ── Pad filter ──
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = config.padFilterFreq;
    this.padFilter.Q.value = config.padFilterQ;

    // ── Re-apply any pending act-mood override on the fresh nodes ──
    // (SceneAudioController.onSceneEnter calls applyActMoodOverride immediately
    // after playSceneMusic, but playSceneMusic defers bed start by ~1.1s for
    // crossfade. The override is stored on `pendingActMoodOverride` and applied
    // here once the new bed's filter + gains exist. Initial config values
    // become the from-value of the 1.5s setTargetAtTime ramp — inaudible
    // because the master gain is simultaneously fading in from 0.)
    if (this.pendingActMoodOverride) {
      const o = this.pendingActMoodOverride;
      try {
        const cutoff = Number.isFinite(o.filterCutoff) && o.filterCutoff > 0
          ? o.filterCutoff
          : config.padFilterFreq;
        this.padFilter.frequency.setTargetAtTime(cutoff, now, 0.5);
      } catch { /* ignore */ }
      const mix = Math.max(0, Math.min(1,
        Number.isFinite(o.reverbMix) ? o.reverbMix : config.padReverbMix));
      try { this.padConvolverGain.gain.setTargetAtTime(mix, now, 0.5); } catch { /* ignore */ }
      try { this.padDryGain.gain.setTargetAtTime(1 - mix, now, 0.5); } catch { /* ignore */ }
    }

    // ── Pad LFO on filter ──
    this.padLfo = ctx.createOscillator();
    this.padLfo.type = 'sine';
    this.padLfo.frequency.setValueAtTime(config.padLfoFreq, now);

    this.padLfoGain = ctx.createGain();
    this.padLfoGain.gain.setValueAtTime(config.padLfoDepth, now);

    this.padLfo.connect(this.padLfoGain);
    this.padLfoGain.connect(this.padFilter.frequency);

    // ── Pad gain ──
    this.padGain = ctx.createGain();
    // v4.38.0 FIX (критический): раньше padGain создавался в 0 и НИКОГДА не
    // поднимался — пэд-аккорды не звучали вовсе (ramp отсутствовал во всей
    // истории файла). Взводим шину пэда: атаки голосов (2 с) и мастер-фейд
    // (2 с) дают плавный вход без щелчка.
    this.padGain.gain.setValueAtTime(0, now);
    this.padGain.gain.linearRampToValueAtTime(1, now + 2);

    // ── Routing: pad oscs → pad filter → pad gain → (dry [+ wet]) → master ──
    this.padFilter.connect(this.padGain);
    this.padGain.connect(this.padDryGain);
    if (this.padConvolver) {
      this.padGain.connect(this.padConvolver);
    }
    this.padDryGain.connect(dest);
    if (this.padConvolver) {
      this.padConvolverGain.connect(dest);
    }

    this.padLfo.start(now);

    // ── Optional evolving room-tone drone: tonic + fifth, independently filtered ──
    // Kept deliberately quiet; it adds a slow-moving harmonic floor without
    // competing with the chord, bass, or melody layers.
    if ((config.ambientDroneGain ?? 0) > 0) {
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'bandpass';
      droneFilter.frequency.setValueAtTime(190, now);
      droneFilter.Q.value = 0.42;

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.0001, now);
      droneGain.gain.linearRampToValueAtTime(config.ambientDroneGain ?? 0, now + 5);
      droneFilter.connect(droneGain);
      droneGain.connect(this.padDryGain);

      const droneNotes = [config.rootMidi - 24, config.rootMidi - 17];
      for (const [index, midi] of droneNotes.entries()) {
        const osc = ctx.createOscillator();
        const voiceGain = ctx.createGain();
        osc.type = index === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), now);
        osc.detune.setValueAtTime(index === 0 ? -3 : 4, now);
        voiceGain.gain.value = index === 0 ? 0.72 : 0.2;
        osc.connect(voiceGain);
        voiceGain.connect(droneFilter);
        osc.start(now);
        this.ambientDroneOscillators.push(osc);
      }

      const droneLfo = ctx.createOscillator();
      const droneLfoGain = ctx.createGain();
      droneLfo.type = 'sine';
      droneLfo.frequency.setValueAtTime(config.ambientDroneLfoFreq ?? 0.035, now);
      droneLfoGain.gain.setValueAtTime(48, now);
      droneLfo.connect(droneLfoGain);
      droneLfoGain.connect(droneFilter.frequency);
      droneLfo.start(now);

      this.ambientDroneFilter = droneFilter;
      this.ambientDroneGainNode = droneGain;
      this.ambientDroneLfo = droneLfo;
      this.ambientDroneLfoGain = droneLfoGain;
    }

    // ── Fade in master gain over 2 seconds ──
    // v4.39.0: makeup ×30 выводит калиброванные стемы в слышимый диапазон;
    // компрессор общей шины ограничивает пики выше порога −6 дБ.
    const effectiveGain =
      config.masterGain * MUSIC_BUS_MAKEUP_GAIN * this.musicVolume * PRESENTATION_DUCK_GAIN[this.presentationDuckProfile] * this.cinematicTimelineDuckFactor * this.voiceOverDuckFactor;
    dest.gain.setValueAtTime(0, now);
    dest.gain.linearRampToValueAtTime(effectiveGain, now + 2);

    // Прод-маркер для диагностики «музыки нет»: подтверждает реальный старт
    // бэда и итоговый целевой гейн (виден в консоли прод-деплоя).
    try {
      // eslint-disable-next-line no-console -- санкционированный прод-маркер диагностики аудио (этап 139)
      console.info(`[audio:music] bed '${sceneId}' → gain ${effectiveGain.toFixed(3)} (makeup ×${MUSIC_BUS_MAKEUP_GAIN}, pad on)`);
    } catch { /* консоль недоступна — не критично */ }

    // ── Start pad layer ──
    this.playPadChord(config, now);

    // ── Start bass layer (цепочка осцилляторов; пульсы ведёт планировщик) ──
    this.startBassLayer(config, now);

    // ── v4.8.4: единый lookahead-планировщик баса/мелодии/аккордов ──
    this.startScheduler(config, now);

    this.currentScene = sceneId;
  }

  /* ═══════════════════ PAD LAYER ═══════════════════ */

  /** Play a pad chord using the current chord degree */
  private playPadChord(config: SceneMusicConfig, startTime: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.padFilter) return;

    const now = startTime;

    const outgoing = this.padOscillators;
    this.padOscillators = [];
    if (outgoing.length > 0) {
      this.retirePadVoices(outgoing, now, 2);
    }
    // Build chord from scale
    // v4.47.0: качество созвучия — взвешенно по ступени (sus/add9/септимы)
    const quality = config.useOpenFifths
      ? 'open5'
      : pickWeightedQualityForDegree(this.currentChordDegree);
    const chordMidi = buildChord(
      config.scale,
      config.rootMidi,
      this.currentChordDegree,
      config.chordVoices,
      config.useSeventhChords,
      config.useOpenFifths,
      quality,
    );

    // Create oscillators for each chord voice
    for (const midiNote of chordMidi) {
      const freq = midiToFreq(midiNote);

      // Main voice
      const osc = ctx.createOscillator();
      osc.type = config.padType;
      osc.frequency.setValueAtTime(freq, now);
      // Slight detune for warmth (±5 cents per voice)
      osc.detune.setValueAtTime((Math.random() - 0.5) * 10, now);

      const voiceGain = ctx.createGain();
      // Slow attack for pad smoothness
      voiceGain.gain.setValueAtTime(0.001, now);
      const padScale = Math.max(0, Math.min(1, config.padGainScale ?? 1));
      voiceGain.gain.linearRampToValueAtTime(
        (0.5 * padScale) / chordMidi.length,
        now + 2,
      );

      osc.connect(voiceGain);
      voiceGain.connect(this.padFilter);

      osc.start(now);
      this.padOscillators.push({ osc, gain: voiceGain, start: now, level: (0.5 * padScale) / chordMidi.length, attackEnd: now + 2 });

      // Detuned chorus voice (+7 cents for richness)
      const chorusOsc = ctx.createOscillator();
      chorusOsc.type = config.padType;
      chorusOsc.frequency.setValueAtTime(freq, now);
      chorusOsc.detune.setValueAtTime(7 + (Math.random() - 0.5) * 4, now);

      const chorusGain = ctx.createGain();
      chorusGain.gain.setValueAtTime(0.001, now);
      chorusGain.gain.linearRampToValueAtTime(
        (0.25 * padScale) / chordMidi.length,
        now + 2.5,
      );

      chorusOsc.connect(chorusGain);
      chorusGain.connect(this.padFilter);

      chorusOsc.start(now);
      this.padOscillators.push({ osc: chorusOsc, gain: chorusGain, start: now, level: (0.25 * padScale) / chordMidi.length, attackEnd: now + 2.5 });
    }
  }

  /** Fade out and stop a batch of pad voices — each call owns its voice list (no shared prev slot). */
  private retirePadVoices(
    voices: Array<{
      osc: OscillatorNode;
      gain: GainNode;
      start?: number;
      level?: number;
      attackEnd?: number;
    }>,
    startTime: number,
    durationSec: number,
  ): void {
    if (voices.length === 0) return;

    for (const voice of voices) {
      try {
        // v4.8.4: значение на момент startTime берём из ТАЙМЛАЙНА атаки голоса,
        // а не из мгновенного .gain.value (при lookahead-планировании фейд
        // может быть расписан раньше, чем доиграется атака уходящего аккорда).
        const attackSpan = voice.attackEnd !== undefined && voice.start !== undefined
          ? Math.max(0.001, voice.attackEnd - voice.start)
          : 0;
        const target = voice.level ?? voice.gain.gain.value;
        const progress = attackSpan > 0 && voice.start !== undefined
          ? Math.min(1, Math.max(0, (startTime - voice.start) / attackSpan))
          : 1;
        const valueAtStart = 0.001 + (target - 0.001) * progress;
        voice.gain.gain.setValueAtTime(valueAtStart, startTime);
        voice.gain.gain.linearRampToValueAtTime(0.001, startTime + durationSec);
      } catch {
        // node may already be stopping
      }
    }

    const timer = setTimeout(() => {
      if (this.disposed) {
        for (const voice of voices) {
          try { voice.osc.stop(); } catch { /* already stopped */ }
          try { voice.gain.disconnect(); } catch { /* ignore */ }
        }
        return;
      }

      const idx = this.pendingPadRetirements.findIndex((entry) => entry.timer === timer);
      if (idx !== -1) this.pendingPadRetirements.splice(idx, 1);

      for (const voice of voices) {
        try { voice.osc.stop(); } catch { /* already stopped */ }
        try { voice.gain.disconnect(); } catch { /* ignore */ }
      }
    }, (durationSec + 0.5) * 1000);

    this.pendingPadRetirements.push({ voices, timer });
  }

  private cancelPendingPadRetirements(): void {
    for (const entry of this.pendingPadRetirements) {
      clearTimeout(entry.timer);
      for (const voice of entry.voices) {
        try { voice.osc.stop(); } catch { /* already stopped */ }
        try { voice.gain.disconnect(); } catch { /* ignore */ }
      }
    }
    this.pendingPadRetirements = [];
  }

  /* ═══════════════════ LOOKAHEAD SCHEDULER (v4.8.4) ═══════════════════ */

  /** Длительность басового бита (сек) — с множителем интенсивности, как раньше. */
  private beatDurationSec(config: SceneMusicConfig): number {
    return 60 / (config.tempo * INTENSITY_TEMPO_MULTIPLIER[this.intensityLayer]);
  }

  /** Длительность шага мелодии (сек) — БЕЗ множителя интенсивности (сохранено прежнее поведение). */
  private melodyStepSec(config: SceneMusicConfig): number {
    return 60 / config.tempo;
  }

  /** Интервал смены аккорда (сек) — с множителем интенсивности. */
  private chordIntervalSec(config: SceneMusicConfig): number {
    return config.chordChangeInterval / INTENSITY_TEMPO_MULTIPLIER[this.intensityLayer];
  }

  /**
   * Запустить lookahead-планировщик для новой сцены. Первый аккорд уже
   * сыгран startMusicForScene → следующая смена аккорда через один интервал.
   */
  private startScheduler(config: SceneMusicConfig, startTime: number): void {
    this.stopScheduler();

    this.nextBeatTime = startTime;
    this.nextGuitarTime = startTime;
    this.guitarStep = 0;
    this.beatCounter = 0;
    this.nextMelodyTime = startTime;
    this.nextChordTime = startTime + this.chordIntervalSec(config);
    this.schedulerDocHidden = typeof document !== 'undefined' ? document.hidden : false;

    if (typeof document !== 'undefined') {
      this.schedulerVisibilityHandler = () => {
        this.schedulerDocHidden = document.hidden;
      };
      document.addEventListener('visibilitychange', this.schedulerVisibilityHandler);
    }

    this.schedulerTimer = setInterval(() => this.schedulerTick(), LOOKAHEAD_TICK_MS);
  }

  /** Полностью остановить планировщик (таймер + visibility-обработчик). */
  private stopScheduler(): void {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer as unknown as number);
      this.schedulerTimer = null;
    }
    if (this.schedulerVisibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.schedulerVisibilityHandler);
    }
    this.schedulerVisibilityHandler = null;
  }

  /**
   * Тик планировщика: расписать все события баса/мелодии/аккордов в пределах
   * горизонта вперёд по точной сетке ctx.currentTime.
   */
  private schedulerTick(): void {
    const ctx = this.ctx;
    const config = this.currentConfig;
    if (!ctx || !config || this.disposed || this.currentScene === null) return;

    const now = ctx.currentTime;
    const ahead = this.schedulerDocHidden ? LOOKAHEAD_AHEAD_HIDDEN : LOOKAHEAD_AHEAD_VISIBLE;

    // Скрытый таб троттлит тики — если сетка «протухла», реанкорим её
    // (fast-forward без взрывного доигрывания пропущенных событий).
    if (this.nextBeatTime < now - GRID_STARVATION_EPSILON) {
      this.reanchorBeatGrid(config, now);
    }
    if (this.nextMelodyTime < now - GRID_STARVATION_EPSILON) {
      this.reanchorMelodyGrid(config, now);
    }
    if (this.nextChordTime < now - GRID_STARVATION_EPSILON) {
      this.reanchorChordGrid(config, now);
    }
    if ((config.guitarStyle || config.acousticGuitar) && this.nextGuitarTime < now - GRID_STARVATION_EPSILON) {
      const halfBeat = this.beatDurationSec(config) * 0.5;
      const missedSteps = Math.max(1, Math.ceil((now - this.nextGuitarTime) / halfBeat));
      this.nextGuitarTime += missedSteps * halfBeat;
      this.guitarStep += missedSteps;
    }

    let guard = 0;
    while (this.nextBeatTime < now + ahead && guard++ < SCHEDULE_LOOP_GUARD_BEATS) {
      this.scheduleBassPulse(config, this.nextBeatTime, this.beatCounter);
      this.beatCounter++;
      this.nextBeatTime += this.beatDurationSec(config);
    }

    guard = 0;
    while ((config.guitarStyle || config.acousticGuitar) && this.nextGuitarTime < now + ahead && guard++ < SCHEDULE_LOOP_GUARD_BEATS * 2) {
      if (config.acousticGuitar) this.scheduleAcousticGuitarStep(config, this.nextGuitarTime, this.guitarStep);
      if (config.guitarStyle) {
        this.scheduleGuitarStep(config, this.nextGuitarTime, this.guitarStep);
        if (config.guitarStyle === 'metal') this.scheduleMetalDrumStep(this.nextGuitarTime, this.guitarStep);
      }
      this.guitarStep++;
      this.nextGuitarTime += this.beatDurationSec(config) * 0.5;
    }

    guard = 0;
    while (this.nextMelodyTime < now + ahead && guard++ < SCHEDULE_LOOP_GUARD_BEATS) {
      // v4.47.0: мелодия — фразы с паузами и повторами мотива вместо
      // одиноких случайных нот. Решение принимается в момент планирования,
      // огибающая стартует точно на сетке.
      this.scheduleMelodyPhraseNote(config, this.nextMelodyTime);
      this.nextMelodyTime += this.melodyStepSec(config);
    }

    guard = 0;
    while (this.nextChordTime < now + ahead && guard++ < SCHEDULE_LOOP_GUARD_CHORDS) {
      const degree = this.advanceChordProgression(config);
      if (degree !== null) {
        this.playPadChord(config, this.nextChordTime);
      } else {
        // «Дыхание»: один интервал без пэда — бас и мелодия продолжают
        this.restPadChord(this.nextChordTime);
      }
      this.nextChordTime += this.chordIntervalSec(config);
    }
  }

  private seedFromScene(sceneId: string): number {
    let seed = 2166136261;
    for (let i = 0; i < sceneId.length; i++) seed = Math.imul(seed ^ sceneId.charCodeAt(i), 16777619);
    return seed >>> 0 || 1;
  }

  private nextGuitarRandom(): number {
    let x = this.guitarSeed >>> 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.guitarSeed = x >>> 0;
    return this.guitarSeed / 4294967296;
  }

  /** Warm, clean guitar bus kept separate from the distorted rock signal path. */
  private createAcousticGuitarBus(config: SceneMusicConfig, now: number): void {
    const ctx = this.ctx;
    const dest = this.masterGainNode;
    if (!ctx || !dest || !config.acousticGuitar) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(4200, now);
    filter.Q.value = 0.55;
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 210;
    body.Q.value = 0.8;
    body.gain.value = 2.5;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, now);
    bus.gain.linearRampToValueAtTime(0.19, now + 2.8);
    filter.connect(body);
    body.connect(bus);
    bus.connect(dest);
    this.acousticGuitarFilter = filter;
    this.acousticGuitarBus = bus;
  }

  /** Fingerpicked country-folk arpeggio with a soft pick transient and decaying string partials. */
  private scheduleAcousticGuitarStep(config: SceneMusicConfig, time: number, step: number): void {
    const ctx = this.ctx;
    const bus = this.acousticGuitarBus;
    if (!ctx || !bus || !this.acousticGuitarFilter) return;
    // Rotate four bass/treble fingerpicking phrases instead of looping one
    // 16-step figure; the seed gives each scene a stable but distinct entry.
    const bar = Math.floor(step / 16);
    const pattern = ACOUSTIC_FINGERPICK_PATTERNS[(this.guitarPatternIndex + bar) % ACOUSTIC_FINGERPICK_PATTERNS.length]!;
    const degree = pattern[step % pattern.length];
    if (degree === null) return;
    const scale = config.scale.intervals;
    const chordRoot = this.currentChordDegree;
    const scaleIndex = (chordRoot + degree) % scale.length;
    const octave = step % 4 === 0 ? -12 : 0;
    const midi = config.rootMidi + scale[scaleIndex] + (chordRoot + degree >= scale.length ? 12 : 0) + octave + (step % 8 === 4 ? 12 : 0);
    // A restrained off-beat delay gives the thumb-and-finger part a country shuffle.
    const shuffle = step % 2 === 1 ? 0.016 : 0;
    const humanize = (this.nextGuitarRandom() - 0.5) * 0.006;
    const start = Math.max(ctx.currentTime + 0.008, time + shuffle + humanize);
    const fundamental = midiToFreq(midi);
    const velocity = 0.78 + this.nextGuitarRandom() * 0.2;
    const voice = ctx.createGain();
    voice.gain.setValueAtTime(0.0001, start);
    voice.gain.exponentialRampToValueAtTime(0.22 * velocity, start + 0.009);
    voice.gain.exponentialRampToValueAtTime(0.0001, start + (step % 4 === 0 ? 0.72 : 0.48));
    const stringFilter = ctx.createBiquadFilter();
    stringFilter.type = 'lowpass';
    stringFilter.frequency.setValueAtTime(3600 - (step % 3) * 260, start);
    stringFilter.Q.value = 0.65;
    stringFilter.connect(voice);
    voice.connect(this.acousticGuitarFilter);
    // Fundamental plus quiet inharmonic upper partials gives a plucked, woody string colour.
    const partials = [1, 2.006, 3.01];
    const levels = [0.72, 0.22, 0.06];
    let remainingPartials = partials.length;
    partials.forEach((partial, index) => {
      const osc = ctx.createOscillator();
      const partialGain = ctx.createGain();
      osc.type = index === 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(fundamental * partial, start);
      osc.detune.setValueAtTime((this.nextGuitarRandom() - 0.5) * 5, start);
      partialGain.gain.value = levels[index];
      osc.connect(partialGain);
      partialGain.connect(stringFilter);
      osc.start(start);
      safeStop(osc, start + 0.82);
      osc.onended = () => {
        try { osc.disconnect(); partialGain.disconnect(); } catch { /* released */ }
        remainingPartials--;
        if (remainingPartials === 0) {
          try { stringFilter.disconnect(); voice.disconnect(); } catch { /* released */ }
        }
      };
    });
    // Tiny broadband pick transient, filtered so it reads as string attack rather than noise.
    const pick = ctx.createBufferSource();
    const pickBuffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.018), ctx.sampleRate);
    const data = pickBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (this.nextGuitarRandom() * 2 - 1) * (1 - i / data.length);
    pick.buffer = pickBuffer;
    const pickFilter = ctx.createBiquadFilter();
    pickFilter.type = 'bandpass';
    pickFilter.frequency.value = 2400;
    pickFilter.Q.value = 0.8;
    const pickGain = ctx.createGain();
    pickGain.gain.setValueAtTime(0.0001, start);
    pickGain.gain.exponentialRampToValueAtTime(0.026 * velocity, start + 0.001);
    pickGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.025);
    pick.connect(pickFilter);
    pickFilter.connect(pickGain);
    pickGain.connect(bus);
    pick.start(start);
    safeStop(pick, start + 0.03);
    pick.onended = () => { try { pick.disconnect(); pickFilter.disconnect(); pickGain.disconnect(); } catch { /* released */ } };
  }

  /** Build a distorted guitar bus only for scenes that explicitly request one. */
  private createGuitarBus(config: SceneMusicConfig, now: number): void {
    const ctx = this.ctx;
    const dest = this.masterGainNode;
    if (!ctx || !dest || !config.guitarStyle) return;
    const shaper = ctx.createWaveShaper();
    const drive = Math.max(0, Math.min(100, config.guitarDrive ?? 50));
    const k = drive * 2.2;
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) {
      const x = (i * 2) / (curve.length - 1) - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    shaper.curve = curve;
    shaper.oversample = config.guitarStyle === 'grunge' ? 'none' : '2x';
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = config.guitarStyle === 'metal' ? 1050 : 780;
    filter.Q.value = config.guitarStyle === 'grunge' ? 0.8 : 1.15;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = config.guitarStyle === 'metal' ? 4200 : 3200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(config.guitarGain ?? 0.01, now + 1.4);
    shaper.connect(filter);
    filter.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(dest);
    this.guitarShaper = shaper;
    this.guitarFilter = filter;
    if (config.guitarStyle === 'metal') {
      const noiseLength = Math.ceil(ctx.sampleRate * 0.22);
      this.metalDrumNoise = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
      const noise = this.metalDrumNoise.getChannelData(0);
      for (let i = 0; i < noise.length; i++) noise[i] = (Math.random() * 2 - 1) * (1 - i / noise.length);
    }
    this.guitarGainNode = gain;
  }

  /** Seeded 16-step riff vocabulary; palm-muted low notes alternate with open accents. */
  private scheduleGuitarStep(config: SceneMusicConfig, time: number, step: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.guitarShaper || !this.guitarFilter || !this.guitarGainNode) return;
    const metal = config.guitarStyle === 'metal';
    const patterns: ReadonlyArray<ReadonlyArray<number | null>> = metal
      ? [
          [0, null, 0, 7, 0, null, 3, 0, 0, null, 0, 10, 7, null, 3, 0],
          [0, 0, null, 5, 0, null, 3, 0, 0, 7, null, 10, 7, 5, 3, null],
          [0, null, 0, 0, 7, null, 0, 3, 0, null, 10, 7, 5, 3, 0, null],
          [0, 0, 0, null, 3, 0, 5, null, 0, 7, 0, null, 10, 7, 3, 0],
        ]
      : [
          [0, null, 0, 7, null, 3, 0, null, 0, null, 5, 3, null, 7, 5, 0],
          [0, null, 3, null, 5, 3, null, 0, 0, 7, null, 5, 3, null, 0, null],
          [0, null, 0, 5, null, 7, 5, null, 3, null, 0, 3, 5, null, 7, null],
          [0, 3, null, 5, 7, null, 5, 3, 0, null, 3, 5, null, 7, 5, 0],
        ];
    // Each two-bar phrase can move to another riff; the seeded sequence is repeatable.
    if (step > 0 && step % 16 === 0) {
      const next = Math.floor(this.nextGuitarRandom() * (patterns.length - 1));
      this.guitarPatternIndex = (this.guitarPatternIndex + 1 + next) % patterns.length;
    }
    const pattern = patterns[this.guitarPatternIndex % patterns.length];
    const offset = pattern[step % pattern.length];
    if (offset === null) return;
    const root = config.guitarRootMidi ?? config.rootMidi - 12;
    const midi = root + offset + (step % 16 === 7 && !metal ? 12 : 0);
    const start = Math.max(ctx.currentTime + 0.006, time);
    const duration = metal ? 0.115 : config.guitarStyle === 'grunge' ? 0.19 : 0.26;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToFreq(midi), start);
    const envelope = ctx.createGain();
    const velocity = 0.72 + this.nextGuitarRandom() * 0.28;
    const peak = velocity * (offset === 0 ? 0.82 : 0.64);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + (metal ? 0.004 : 0.012));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(envelope);
    envelope.connect(this.guitarShaper);
    osc.start(start);
    safeStop(osc, start + duration + 0.015);
    osc.onended = () => { try { osc.disconnect(); envelope.disconnect(); } catch { /* already released */ } };
  }

  /** Tight kick/snare alternation becomes blast-beat density only during combat intensity. */
  private scheduleMetalDrumStep(time: number, step: number): void {
    const ctx = this.ctx;
    const dest = this.masterGainNode;
    const noiseBuffer = this.metalDrumNoise;
    if (!ctx || !dest || !noiseBuffer) return;
    const blast = this.intensityLayer === 'combat';
    const kick = blast ? step % 2 === 0 : step % 8 === 0 || step % 8 === 4;
    const snare = blast ? step % 2 === 1 : step % 8 === 2 || step % 8 === 6;
    const start = Math.max(ctx.currentTime + 0.006, time);

    if (kick) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(112, start);
      osc.frequency.exponentialRampToValueAtTime(43, start + 0.105);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(blast ? 0.24 : 0.19, start + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(gain); gain.connect(dest);
      osc.start(start); safeStop(osc, start + 0.18);
      osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch { /* released */ } };
    }

    const playNoiseHit = (filterType: BiquadFilterType, cutoff: number, peak: number, duration: number): void => {
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = noiseBuffer;
      filter.type = filterType;
      filter.frequency.value = cutoff;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter); filter.connect(gain); gain.connect(dest);
      source.start(start); safeStop(source, start + duration + 0.01);
      source.onended = () => { try { source.disconnect(); filter.disconnect(); gain.disconnect(); } catch { /* released */ } };
    };

    if (snare) playNoiseHit('highpass', 1450, blast ? 0.095 : 0.075, 0.11);
    if (step % 2 === 0) playNoiseHit('highpass', 7600, 0.018, 0.035);
  }

  /** v4.47.0: планирование мелодии по фразам.
   * Пока очередь нот не пуста — играем её; иначе с вероятностью
   * melodyChance×буст×множитель интенсивности начинаем новую фразу
   * (новый мотив или повтор прошлого с вариацией). */
  private scheduleMelodyPhraseNote(config: SceneMusicConfig, time: number): void {
    if (!this.masterGainNode) return;

    // Пауза между фразами — тикаем молча
    if (this.phraseRestSteps > 0) {
      this.phraseRestSteps--;
      return;
    }

    // Играем очередь текущей фразы
    if (this.melodyQueue.length > 0) {
      const midiNote = this.melodyQueue.shift();
      if (midiNote !== undefined) {
        this.playMelodyNote(config, time, midiNote);
        // Микропауза внутри фразы (25%): воздух между нотами мотива
        if (Math.random() < 0.25) this.phraseRestSteps = 1;
      }
      return;
    }

    // Фраза доиграна — активируем отложенную паузу и тикаем молча
    if (this.phraseRestStepsPending > 0) {
      this.phraseRestSteps = this.phraseRestStepsPending;
      this.phraseRestStepsPending = 0;
      this.phraseRestSteps--;
      return;
    }

    // Очередь пуста — шанс начать новую фразу
    const startChance = Math.min(
      0.9,
      config.melodyChance * MELODY_CHANCE_BOOST * PHRASE_START_MULT[this.intensityLayer],
    );
    if (Math.random() > startChance) return;

    const chordMidi = buildChord(
      config.scale,
      config.rootMidi,
      this.currentChordDegree,
      config.chordVoices,
      config.useSeventhChords,
      config.useOpenFifths,
    );

    // Scene-specific motif reuse keeps a recognizable theme without a two-phrase loop.
    const repeatChance = config.melodyRepeatChance ?? 0.5;
    if (this.lastPhrase && this.lastPhrase.length > 0 && Math.random() < repeatChance) {
      let phrase = [...this.lastPhrase];
      const variant = Math.random();
      if (variant < 0.35) {
        if (config.melodyMotifs?.length) {
          // Authored themes move by a scale degree, never by an out-of-key semitone.
          const scaleLength = config.scale.intervals.length;
          const degreeShift = Math.random() < 0.5 ? 1 : -1;
          phrase = phrase.map((note) => {
            const relative = note - config.rootMidi - 12;
            const octave = Math.floor(relative / 12);
            const pitchClass = ((relative % 12) + 12) % 12;
            const degree = config.scale.intervals.indexOf(pitchClass);
            if (degree < 0) return note;
            const shiftedDegree = octave * scaleLength + degree + degreeShift;
            const targetOctave = Math.floor(shiftedDegree / scaleLength);
            const targetDegree = ((shiftedDegree % scaleLength) + scaleLength) % scaleLength;
            return config.rootMidi + 12 + targetOctave * 12 + config.scale.intervals[targetDegree]!;
          });
        } else {
          // Generated motifs retain a small semitone variation.
          const shift = Math.random() < 0.5 ? 2 : -2;
          phrase = phrase.map((n) => Math.max(config.rootMidi, Math.min(config.rootMidi + 36, n + shift)));
        }
      } else if (variant < 0.65) {
        // Ретроград — те же ноты в обратном порядке
        phrase = phrase.reverse();
      } // иначе — точный повтор
      this.melodyQueue = phrase;
    } else if (config.melodyMotifs && config.melodyMotifs.length > 0) {
      // Scene-written motifs give each location a recognizable theme. Degrees
      // are mapped through the active scale, so repeats and chord changes stay in-key.
      const motif = config.melodyMotifs[this.authoredMotifIndex % config.melodyMotifs.length]!;
      this.authoredMotifIndex++;
      const scaleLength = config.scale.intervals.length;
      this.melodyQueue = motif.map((degree) => {
        const safeDegree = Math.max(0, Math.floor(degree));
        const octave = Math.floor(safeDegree / scaleLength);
        const scaleInterval = config.scale.intervals[safeDegree % scaleLength]!;
        return config.rootMidi + 12 + octave * 12 + scaleInterval;
      });
      this.lastPhrase = [...this.melodyQueue];
    } else {
      this.melodyQueue = generateMelodyMotif(
        config.scale,
        config.rootMidi,
        chordMidi,
        this.intensityLayer,
      );
      this.lastPhrase = [...this.melodyQueue];
    }

    // Scene-specific breathing room after a phrase; default preserves other scene beds.
    const restMin = Math.max(0, config.melodyRestMinSteps ?? 4);
    const restMax = Math.max(restMin, config.melodyRestMaxSteps ?? 14);
    const extraRest = restMin + Math.floor(Math.random() * (restMax - restMin + 1));
    this.phraseRestStepsPending = extraRest;
  }

  /** Пульс баса на точной сетке: атака 0.1с → спад до 30% → релиз к концу бита.
   * v4.47.0: бас следует за корнем ТЕКУЩЕГО аккорда (раньше — одна нота
   * на всю сцену), с движением на квинту/октаву и плотностью от интенсивности. */
  private scheduleBassPulse(config: SceneMusicConfig, t: number, beatIndex: number): void {
    const bassGain = this.bassGain;
    if (!bassGain) return;

    // Пульс на 1-й и 3-й доле такта (как в прежнем setInterval-варианте);
    // tension добавляет синкопу на 3-ю долю, combat — пульс на каждую долю
    const beatInBar = beatIndex % 4;
    const layer = this.intensityLayer;
    const playsThisBeat =
      layer === 'combat'
        ? true
        : layer === 'tension'
          ? (beatInBar === 0 || beatInBar === 2 || (beatInBar === 3 && Math.random() < 0.3))
          : (beatInBar === 0 || beatInBar === 2);
    if (!playsThisBeat) return;

    // v4.47.0: частота баса — корень текущего аккорда (ступень лада),
    // на 3-й доле с шансом 25% — ход на квинту или октаву (движение!)
    if (this.bassOsc) {
      const numDegrees = config.scale.intervals.length;
      const degreeInterval = config.scale.intervals[
        ((this.currentChordDegree % numDegrees) + numDegrees) % numDegrees
      ];
      const rootMidi = config.rootMidi + degreeInterval - 12; // октавой ниже пэда
      let bassMidi = rootMidi;
      if (beatInBar === 2 && Math.random() < 0.25) {
        bassMidi = Math.random() < 0.6 ? rootMidi + 7 : rootMidi + 12; // квинта или октава
      }
      try {
        this.bassOsc.frequency.setValueAtTime(midiToFreq(bassMidi), t);
      } catch { /* узел мог быть остановлен — пульс пропускаем */ }
    }

    const beatDur = this.beatDurationSec(config);
    // The shared master bus owns user volume; do not multiply this stem twice.
    const bassLevel = config.bassGain * BASS_GAIN_BOOST;
    try {
      bassGain.gain.setValueAtTime(0.001, t);
      bassGain.gain.linearRampToValueAtTime(bassLevel, t + 0.1);
      bassGain.gain.linearRampToValueAtTime(bassLevel * 0.3, t + beatDur / 2);
      bassGain.gain.linearRampToValueAtTime(0.001, t + beatDur);
    } catch {
      /* узел мог быть остановлен — пропуск пульса безопасен */
    }
  }

  /** v4.47.0: продвинуть гармонию по пулу прогрессий.
   * Возвращает степень лада нового аккорда или null — интервал «дыхания»
   * (пэд молчит один интервал, бас/мелодия продолжают — воздух в фактуре). */
  private advanceChordProgression(config: SceneMusicConfig): number | null {
    this.progressionPos++;
    if (this.progressionPos >= this.chordProgression.length) {
      this.progressionPos = 0;
      // 30% — та же прогрессия (узнаваемость), иначе новая из пула
      if (Math.random() >= 0.3) {
        const library = config.scale.name === 'Major'
          ? MAJOR_PROGRESSION_LIBRARY
          : PROGRESSION_LIBRARY;
        this.chordProgression = pickNextProgression(this.chordProgression, library);
      }
      // «Дыхание» приурочено к границе прогрессий — структурно, а не случайно
      this.padRestCountdown--;
      if (this.padRestCountdown <= 0) {
        this.padRestCountdown = 2 + Math.floor(Math.random() * 3); // дыхание каждые ~2–4 цикла
        return null;
      }
    }
    const numDegrees = config.scale.intervals.length;
    this.currentChordDegree = this.chordProgression[this.progressionPos] % numDegrees;
    return this.currentChordDegree;
  }

  /** v4.47.0: мягкий фейд текущего пэда без запуска нового («дыхание»). */
  private restPadChord(startTime: number): void {
    const outgoing = this.padOscillators;
    this.padOscillators = [];
    if (outgoing.length > 0) {
      this.retirePadVoices(outgoing, startTime, 3);
    }
  }

  /** Реанкоринг басовой сетки: fast-forward на целое число битов без доигрывания. */
  private reanchorBeatGrid(config: SceneMusicConfig, now: number): void {
    const beatDur = this.beatDurationSec(config);
    const missed = Math.max(1, Math.ceil((now - this.nextBeatTime) / beatDur));
    this.beatCounter += missed;
    this.nextBeatTime += missed * beatDur;
  }

  /** Реанкоринг мелодической сетки (без множителя интенсивности). */
  private reanchorMelodyGrid(config: SceneMusicConfig, now: number): void {
    const step = this.melodyStepSec(config);
    const missed = Math.max(1, Math.ceil((now - this.nextMelodyTime) / step));
    this.nextMelodyTime += missed * step;
  }

  /** Реанкоринг аккордовой сетки: пропущенные интервалы проходят тем же блужданием. */
  private reanchorChordGrid(config: SceneMusicConfig, now: number): void {
    const interval = this.chordIntervalSec(config);
    let missed = 0;
    while (this.nextChordTime < now - GRID_STARVATION_EPSILON && missed < SCHEDULE_LOOP_GUARD_CHORDS) {
      this.nextChordTime += interval;
      missed++;
    }
    for (let i = 0; i < missed; i++) {
      this.advanceChordProgression(config);
    }
  }

  /* ═══════════════════ BASS LAYER ═══════════════════ */

  /** Start the bass layer — root note pulses */
  private startBassLayer(config: SceneMusicConfig, startTime: number): void {
    const ctx = this.ctx;
    const dest = this.masterGainNode;
    if (!ctx || !dest) return;

    const now = startTime;

    // Bass oscillator — root note
    const rootFreq = midiToFreq(config.rootMidi);

    this.bassOsc = ctx.createOscillator();
    this.bassOsc.type = config.bassType;
    this.bassOsc.frequency.setValueAtTime(rootFreq, now);

    // Bass filter (lowpass to keep it sub-bass)
    this.bassFilter = ctx.createBiquadFilter();
    this.bassFilter.type = 'lowpass';
    this.bassFilter.frequency.value = 200;
    this.bassFilter.Q.value = 0.7;

    // Bass gain with pulse envelope
    this.bassGain = ctx.createGain();
    this.bassGain.gain.setValueAtTime(0, now);

    this.bassOsc.connect(this.bassFilter);
    this.bassFilter.connect(this.bassGain);
    this.bassGain.connect(dest);

    this.bassOsc.start(now);

    // Start bass pulse pattern
    // v4.8.4: пульсы ведёт lookahead-планировщик (startScheduler),
    // setInterval-вариант удалён — ритм больше не зависит от дрожания таймеров.
  }

  /* ═══════════════════ MELODY LAYER ═══════════════════ */

  /** Play a single melody note from the scale */
  private playMelodyNote(config: SceneMusicConfig, startTime?: number, phraseNote?: number): void {
    const ctx = this.ctx;
    const dest = this.masterGainNode;
    if (!ctx || !dest) return;

    const myGeneration = this.sceneGeneration;
    // v4.8.4: startTime — точная сетка планировщика; фолбэк «сейчас» сохранён
    // для прямых вызовов (тесты), где горизонт планирования не задан.
    const now = typeof startTime === 'number' && Number.isFinite(startTime) ? startTime : ctx.currentTime;

    // v4.47.0: нота фразы приходит готовой (консонанс к аккорду заложен
    // генератором мотива); фолбэк — прежняя случайная ступень лада
    let midiNote: number;
    if (typeof phraseNote === 'number' && Number.isFinite(phraseNote)) {
      midiNote = phraseNote;
    } else {
      const degree = Math.floor(Math.random() * config.scale.intervals.length);
      const interval = config.scale.intervals[degree];
      const octaveRange = [0, 12, 24];
      const octaveShift = pickRandom(octaveRange);
      midiNote = config.rootMidi + interval + octaveShift;
    }
    const freq = midiToFreq(midiNote);

    // The room's melody is a soft bowed fiddle; other scenes retain their original lead voice.
    const osc = ctx.createOscillator();
    osc.type = config.fiddle ? 'sawtooth' : config.melodyType;
    osc.frequency.setValueAtTime(freq, now);
    osc.detune.setValueAtTime((Math.random() - 0.5) * (config.fiddle ? 3 : 8), now);

    const noteDuration = config.fiddle
      ? 0.68 + Math.random() * 0.18
      : 1.5 + Math.random() * 2;
    // The shared master bus owns user volume; keep the fiddle/lead stem linear with it.
    const melodyLevel = config.melodyGain * MELODY_GAIN_BOOST;

    const envGain = ctx.createGain();
    const attack = config.fiddle ? 0.12 : 0.3;
    envGain.gain.setValueAtTime(0.001, now);
    envGain.gain.linearRampToValueAtTime(melodyLevel, now + attack);
    envGain.gain.setValueAtTime(melodyLevel, now + noteDuration - (config.fiddle ? 0.16 : 0.8));
    envGain.gain.linearRampToValueAtTime(0.001, now + noteDuration);

    const melodyFilter = ctx.createBiquadFilter();
    melodyFilter.type = 'lowpass';
    melodyFilter.frequency.value = config.fiddle ? 2850 : 2000;
    melodyFilter.Q.value = config.fiddle ? 0.85 : 0.5;

    // A restrained 5.2 Hz bow vibrato gives the lead a violin/fiddle character.
    let vibrato: OscillatorNode | null = null;
    let vibratoDepth: GainNode | null = null;
    if (config.fiddle) {
      vibrato = ctx.createOscillator();
      vibratoDepth = ctx.createGain();
      vibrato.frequency.setValueAtTime(5.2, now);
      vibratoDepth.gain.setValueAtTime(9, now);
      vibrato.connect(vibratoDepth);
      vibratoDepth.connect(osc.detune);
      vibrato.start(now);
      safeStop(vibrato, now + noteDuration + 0.12);
    }

    osc.connect(melodyFilter);
    melodyFilter.connect(envGain);
    envGain.connect(dest);

    osc.start(now);
    safeStop(osc, now + noteDuration + 0.1);

    // Clean up filter/gain after note ends.
    // v4.8.4: с lookahead нота может стартовать позже «сейчас» — отсчитываем
    // очистку от реального времени старта ноты, а не от момента планирования,
    // иначе узлы отключаются до того, как нота доиграет.
    const startDelaySec = Math.max(0, now - ctx.currentTime);
    setTimeout(() => {
      if (this.disposed || this.sceneGeneration !== myGeneration) {
        try { melodyFilter.disconnect(); } catch { /* ignore */ }
        try { envGain.disconnect(); } catch { /* ignore */ }
        try { vibrato?.disconnect(); vibratoDepth?.disconnect(); } catch { /* ignore */ }
        return;
      }
      try { melodyFilter.disconnect(); } catch { /* ignore */ }
      try { envGain.disconnect(); } catch { /* ignore */ }
      try { vibrato?.disconnect(); vibratoDepth?.disconnect(); } catch { /* ignore */ }
    }, (startDelaySec + noteDuration + 0.5) * 1000);
  }

  /* ═══════════════════ UTILITIES ═══════════════════ */

  /** Create an artificial reverb impulse response */
  private createReverbImpulse(ctx: AudioContext, decaySeconds: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.ceil(sampleRate * decaySeconds);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Exponential decay with random noise, stereo variation
        const stereoVar = channel === 0 ? 1.0 : 0.95;
        data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 4 / decaySeconds) * stereoVar;
      }
    }

    return buffer;
  }

  /** Apply the current volume setting to the master gain */
  private applyVolume(rampSec = 0.45): void {
    if (!this.masterGainNode || !this.ctx) return;

    const duckMul = PRESENTATION_DUCK_GAIN[this.presentationDuckProfile]
      * this.cinematicTimelineDuckFactor
      * this.voiceOverDuckFactor;
    // Та же формула, что и при старте: регулятор не меняет относительный баланс слоёв.
    const effectiveGain = (this.currentConfig?.masterGain ?? 0.04) * MUSIC_BUS_MAKEUP_GAIN * this.musicVolume * duckMul;
    const now = this.ctx.currentTime;
    const safeRamp = Number.isFinite(rampSec) && rampSec > 0 ? rampSec : 0.45;
    this.masterGainNode.gain.setValueAtTime(this.masterGainNode.gain.value, now);
    this.masterGainNode.gain.linearRampToValueAtTime(effectiveGain, now + safeRamp);
  }

  /** Clean up all audio nodes */
  private cleanupAllNodes(): void {
    this.cancelPendingPadRetirements();

    // Pad oscillators
    for (const node of this.padOscillators) {
      try { node.osc.stop(); } catch { /* already stopped */ }
      try { node.gain.disconnect(); } catch { /* ignore */ }
    }
    this.padOscillators = [];

    // Pad infrastructure
    try { this.padLfo?.stop(); } catch { /* already stopped */ }
    try { this.padLfoGain?.disconnect(); } catch { /* ignore */ }
    try { this.padLfo?.disconnect(); } catch { /* ignore */ }
    this.padLfo = null;
    this.padLfoGain = null;

    try { this.padGain?.disconnect(); } catch { /* ignore */ }
    this.padGain = null;

    try { this.padFilter?.disconnect(); } catch { /* ignore */ }
    this.padFilter = null;

    if (this.padConvolver) releaseConvolver(this.padConvolver);
    this.padConvolver = null;

    try { this.padConvolverGain?.disconnect(); } catch { /* ignore */ }
    this.padConvolverGain = null;

    try { this.padDryGain?.disconnect(); } catch { /* ignore */ }
    this.padDryGain = null;

    // Clean acoustic guitar bus
    try { this.acousticGuitarFilter?.disconnect(); } catch { /* ignore */ }
    this.acousticGuitarFilter = null;
    try { this.acousticGuitarBus?.disconnect(); } catch { /* ignore */ }
    this.acousticGuitarBus = null;

    // Optional ambient drone
    for (const osc of this.ambientDroneOscillators) {
      try { osc.stop(); } catch { /* already stopped */ }
      try { osc.disconnect(); } catch { /* ignore */ }
    }
    this.ambientDroneOscillators = [];
    try { this.ambientDroneLfo?.stop(); } catch { /* already stopped */ }
    try { this.ambientDroneLfo?.disconnect(); } catch { /* ignore */ }
    this.ambientDroneLfo = null;
    try { this.ambientDroneLfoGain?.disconnect(); } catch { /* ignore */ }
    this.ambientDroneLfoGain = null;
    try { this.ambientDroneFilter?.disconnect(); } catch { /* ignore */ }
    this.ambientDroneFilter = null;
    try { this.ambientDroneGainNode?.disconnect(); } catch { /* ignore */ }
    this.ambientDroneGainNode = null;

    // Distorted guitar bus
    try { this.guitarShaper?.disconnect(); } catch { /* ignore */ }
    this.guitarShaper = null;
    try { this.guitarFilter?.disconnect(); } catch { /* ignore */ }
    this.guitarFilter = null;
    try { this.guitarGainNode?.disconnect(); } catch { /* ignore */ }
    this.guitarGainNode = null;
    this.metalDrumNoise = null;

    // Bass
    try { this.bassOsc?.stop(); } catch { /* already stopped */ }
    this.bassOsc = null;
    try { this.bassGain?.disconnect(); } catch { /* ignore */ }
    this.bassGain = null;
    try { this.bassFilter?.disconnect(); } catch { /* ignore */ }
    this.bassFilter = null;
  }
}

/** Singleton music engine instance */
export const musicEngine = new MusicEngine();
export default musicEngine;

subscribeMusicIntensityLayer((layer) => musicEngine.setIntensityLayer(layer));

export function disposeMusicEngine(): void {
  musicEngine.dispose();
}

export function reviveMusicEngine(): void {
  musicEngine.revive();
}

registerHmrDispose(disposeMusicEngine);
