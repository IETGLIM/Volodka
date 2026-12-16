/**
 * Procedural audio catalog — scene moods, character leitmotifs, poem motifs,
 * and emotional transitions as synth parameters (intervals, rootMidi, stingers).
 * No bundled audio file paths; playback is procedural via MusicEngine / SfxEngine.
 */

import type { SceneId } from '@/config/sceneDefinitions';
import { resolveDerivedSceneId } from '@/config/sceneInheritance';
import { resolveCanonicalNpcId } from '@/shared/npcIdAliases';

/** Music mood category for procedural layering hints */
export type MusicMood =
  | 'cozy_indoor'
  | 'noir_street'
  | 'tension'
  | 'nature'
  | 'combat'
  | 'dream'
  | 'triumph';

export interface SceneAudioProfile {
  sceneId: SceneId;
  reverbPreset: string;
  musicMood: MusicMood;
  /** Crossfade ms when entering this scene's ambient bed */
  ambientCrossfadeMs?: number;
  /** Optional stinger on first enter (once per session handled by controller) */
  enterStinger?: 'discovery' | 'mystery' | 'tension' | 'emotional';
}

export interface CharacterMotif {
  npcId: string;
  /** Semitone intervals from root for a short leitmotif fragment */
  intervals: number[];
  rootMidi: number;
  /** Stinger type played when motif is triggered */
  stinger: 'discovery' | 'emotional' | 'mystery' | 'tension';
  /** Optional music root override while NPC is focal in dialogue */
  dialogueRootMidi?: number;
}

export interface PoemMotif {
  poemId: string;
  intervals: number[];
  rootMidi: number;
  stinger: 'discovery' | 'emotional';
}

export interface EmotionalTransition {
  from: MusicMood;
  to: MusicMood;
  crossfadeSec: number;
  stinger?: 'tension' | 'discovery' | 'danger' | 'emotional' | 'mystery';
}

/** Per-act mood override — the same scene sounds subtly different as the story darkens.
 *  Key format: `${sceneId}:${actNumber}`. Missing entries fall back to the base
 *  SCENE_AUDIO_PROFILES mood. */
export interface ActMoodOverride {
  /** Overridden mood for this scene in this act */
  mood: MusicMood;
  /** Low-pass filter cutoff (Hz) — lower = darker, muffled */
  filterCutoff: number;
  /** Wet/dry reverb mix (0–1) — higher = more distant, hollow */
  reverbMix: number;
}

/** Scene → reverb + mood (extends inline map from useAudioOrchestrator) */
export const SCENE_AUDIO_PROFILES: Partial<Record<SceneId, SceneAudioProfile>> = {
  solnysh_room: { sceneId: 'solnysh_room', reverbPreset: 'small_room', musicMood: 'cozy_indoor' },
  factory_basement: { sceneId: 'factory_basement', reverbPreset: 'large_space', musicMood: 'tension', enterStinger: 'tension' },
  river_pier: { sceneId: 'river_pier', reverbPreset: 'large_space', musicMood: 'noir_street', enterStinger: 'mystery', ambientCrossfadeMs: 2800 },
  volodka_room: { sceneId: 'volodka_room', reverbPreset: 'small_room', musicMood: 'cozy_indoor' },
  zarema_albert_room: { sceneId: 'zarema_albert_room', reverbPreset: 'small_room', musicMood: 'cozy_indoor' },
  home_evening: { sceneId: 'home_evening', reverbPreset: 'small_room', musicMood: 'cozy_indoor' },
  volodka_corridor: { sceneId: 'volodka_corridor', reverbPreset: 'corridor', musicMood: 'noir_street' },
  home_bathroom: { sceneId: 'home_bathroom', reverbPreset: 'small_room', musicMood: 'cozy_indoor' },
  office_day: { sceneId: 'office_day', reverbPreset: 'corridor', musicMood: 'tension' },
  cafe_evening: { sceneId: 'cafe_evening', reverbPreset: 'corridor', musicMood: 'cozy_indoor', enterStinger: 'discovery' },
  library_day: { sceneId: 'library_day', reverbPreset: 'corridor', musicMood: 'cozy_indoor' },
  street_night: { sceneId: 'street_night', reverbPreset: 'large_space', musicMood: 'noir_street', enterStinger: 'mystery' },
  park_day: { sceneId: 'park_day', reverbPreset: 'large_space', musicMood: 'nature' },
  street_winter: { sceneId: 'street_winter', reverbPreset: 'large_space', musicMood: 'noir_street' },
  rooftop_edge: { sceneId: 'rooftop_edge', reverbPreset: 'large_space', musicMood: 'tension', enterStinger: 'tension' },
  abandoned_factory: { sceneId: 'abandoned_factory', reverbPreset: 'corridor', musicMood: 'tension', enterStinger: 'tension' },
  battle: { sceneId: 'battle', reverbPreset: 'corridor', musicMood: 'combat' },
  sleep_dream: { sceneId: 'sleep_dream', reverbPreset: 'dream', musicMood: 'dream' },
  chk_forest_zorge: { sceneId: 'chk_forest_zorge', reverbPreset: 'nature', musicMood: 'nature', enterStinger: 'mystery' },
  // Extension scenes — mood/reverb aligned with SCENE_DERIVED_FROM parent + scene ambience
  chk_campfire_night: { sceneId: 'chk_campfire_night', reverbPreset: 'nature', musicMood: 'nature', enterStinger: 'mystery' },
  pier_evening: { sceneId: 'pier_evening', reverbPreset: 'large_space', musicMood: 'noir_street', enterStinger: 'mystery' },
  factory_roof: { sceneId: 'factory_roof', reverbPreset: 'large_space', musicMood: 'tension', enterStinger: 'tension' },
  library_basement: { sceneId: 'library_basement', reverbPreset: 'corridor', musicMood: 'cozy_indoor' },
  city_square: { sceneId: 'city_square', reverbPreset: 'large_space', musicMood: 'noir_street', enterStinger: 'mystery' },
  underground_bunker: { sceneId: 'underground_bunker', reverbPreset: 'large_space', musicMood: 'tension', enterStinger: 'tension' },
  guild_mainframe: { sceneId: 'guild_mainframe', reverbPreset: 'corridor', musicMood: 'tension' },
  zarema_room: { sceneId: 'zarema_room', reverbPreset: 'small_room', musicMood: 'cozy_indoor' },
  albert_backroom: { sceneId: 'albert_backroom', reverbPreset: 'corridor', musicMood: 'cozy_indoor', enterStinger: 'discovery' },
  /** Procedural AAA showcase — street-adjacent noir bed for dev / hero scene */
  procedural_aaa: { sceneId: 'procedural_aaa', reverbPreset: 'large_space', musicMood: 'noir_street', enterStinger: 'mystery' },
};

const MOTIF_STUB = (
  npcId: string,
  intervals: number[],
  rootMidi: number,
  stinger: CharacterMotif['stinger'],
  dialogueRootMidi?: number,
): CharacterMotif => ({
  npcId,
  intervals,
  rootMidi,
  stinger,
  ...(dialogueRootMidi !== undefined ? { dialogueRootMidi } : {}),
});

/**
 * Hand-authored procedural leitmotifs. Golden-path NPCs are prioritized;
 * ambient / side characters fall back to {@link deriveCharacterMotifFromNpcId}.
 */
export const CHARACTER_MOTIFS: Record<string, CharacterMotif> = {
  volodka: MOTIF_STUB('volodka', [0, 4, 7, 11], 48, 'discovery', 48),
  zarema: MOTIF_STUB('zarema', [0, 3, 7, 10], 55, 'emotional', 53),
  albert: MOTIF_STUB('albert', [0, 5, 7], 50, 'mystery'),
  // Legacy id — canonical CHK elder is chk_ru
  chk_tolpa_elder: MOTIF_STUB('chk_tolpa_elder', [0, 2, 7, 9], 45, 'mystery'),
  chk_ru: MOTIF_STUB('chk_ru', [0, 2, 7, 9], 45, 'mystery'),
  solnysh: MOTIF_STUB('solnysh', [0, 4, 7], 58, 'emotional', 56),
  lyonya: MOTIF_STUB('lyonya', [0, 4, 7, 10], 52, 'discovery'),
  maria: MOTIF_STUB('maria', [0, 3, 6, 9], 52, 'mystery', 50),
  cafe_barista: MOTIF_STUB('cafe_barista', [0, 5, 7, 10], 47, 'discovery'),
  office_alexander: MOTIF_STUB('office_alexander', [0, 2, 5, 7], 44, 'tension'),
  office_colleague: MOTIF_STUB('office_colleague', [0, 4, 7], 51, 'mystery'),
  office_dmitry: MOTIF_STUB('office_dmitry', [0, 1, 6, 8], 43, 'tension'),
  chk_based: MOTIF_STUB('chk_based', [0, 5, 7], 46, 'discovery'),
  chk_elis: MOTIF_STUB('chk_elis', [0, 3, 7, 12], 54, 'emotional'),
  chk_stalker: MOTIF_STUB('chk_stalker', [0, 2, 7], 42, 'tension'),
  anya: MOTIF_STUB('anya', [0, 4, 7, 11], 56, 'discovery'),
  maxim: MOTIF_STUB('maxim', [0, 5, 7, 10], 49, 'tension'),
  zeka: MOTIF_STUB('zeka', [0, 3, 7], 41, 'mystery'),
  sergey: MOTIF_STUB('sergey', [0, 4, 7], 50, 'discovery'),
  kate: MOTIF_STUB('kate', [0, 2, 5, 9], 57, 'emotional'),
  /* v4.53.0 «Музыка не однообразная»: 7 сюжетных NPC получили
   * рукописные лейтмотивы вместо безличных hash-заглушек. Характер
   * в интервалах: Смерть — тритон, уличный поэт — романтическая минорная
   * секста, перебежчик — «сломанная» секунда, эхо Марата — октавные
   * отражения. */
  chk_smert: MOTIF_STUB('chk_smert', [0, 6, 13, 6], 38, 'tension'),
  chk_ritka: MOTIF_STUB('chk_ritka', [0, 3, 7, 10], 52, 'discovery'),
  fisherman_trofim: MOTIF_STUB('fisherman_trofim', [0, 7, 12, 7], 45, 'mystery'),
  baba_zina: MOTIF_STUB('baba_zina', [0, 4, 9, 7], 53, 'emotional'),
  guild_defector: MOTIF_STUB('guild_defector', [0, 1, 6, 5], 44, 'tension'),
  marat_echo: MOTIF_STUB('marat_echo', [0, 12, 7, 19], 48, 'mystery'),
  street_poet: MOTIF_STUB('street_poet', [0, 3, 8, 12], 50, 'emotional'),
};

/**
 * Story NPC registry ids without a dedicated entry in {@link CHARACTER_MOTIFS}.
 * v4.53.0: список опустел — все сюжетные NPC получили рукописные лейтмотивы.
 * Механизм hash-заглушек (deriveCharacterMotifFromNpcId) остаётся страховкой
 * для будущих NPC.
 */
export const STORY_NPCS_WITHOUT_DEDICATED_MOTIFS = [] as const satisfies readonly string[];

export type StoryNpcWithoutDedicatedMotif = (typeof STORY_NPCS_WITHOUT_DEDICATED_MOTIFS)[number];

/** Poem collection motifs */
export const POEM_MOTIFS: Record<string, PoemMotif> = {
  default: {
    poemId: 'default',
    intervals: [0, 4, 7, 12],
    rootMidi: 60,
    stinger: 'discovery',
  },
  karma_dark: {
    poemId: 'karma_dark',
    intervals: [0, 3, 6, 9],
    rootMidi: 48,
    stinger: 'emotional',
  },
  karma_light: {
    poemId: 'karma_light',
    intervals: [0, 4, 7, 16],
    rootMidi: 62,
    stinger: 'discovery',
  },
};

/** Mood-to-mood transition cues */
export const EMOTIONAL_TRANSITIONS: EmotionalTransition[] = [
  { from: 'cozy_indoor', to: 'noir_street', crossfadeSec: 3, stinger: 'mystery' },
  { from: 'noir_street', to: 'tension', crossfadeSec: 2, stinger: 'tension' },
  { from: 'tension', to: 'combat', crossfadeSec: 1, stinger: 'danger' },
  { from: 'combat', to: 'triumph', crossfadeSec: 2.5, stinger: 'discovery' },
  { from: 'nature', to: 'dream', crossfadeSec: 4, stinger: 'emotional' },
  { from: 'cozy_indoor', to: 'dream', crossfadeSec: 5, stinger: 'emotional' },
];

const NEUTRAL_CHARACTER_MOTIF: CharacterMotif = {
  npcId: '_neutral',
  intervals: [0, 4, 7],
  rootMidi: 50,
  stinger: 'discovery',
};

const DERIVED_INTERVAL_SETS: readonly (readonly number[])[] = [
  [0, 4, 7],
  [0, 3, 7],
  [0, 5, 7],
  [0, 2, 7, 9],
];

const DERIVED_STINGERS: readonly CharacterMotif['stinger'][] = [
  'discovery',
  'emotional',
  'mystery',
  'tension',
];

function hashNpcId(npcId: string): number {
  let hash = 0;
  for (let i = 0; i < npcId.length; i++) {
    hash = (hash * 31 + npcId.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/** Deterministic procedural stub when no hand-authored motif exists. */
export function deriveCharacterMotifFromNpcId(npcId: string): CharacterMotif {
  const hash = hashNpcId(npcId);
  return {
    npcId,
    intervals: [...DERIVED_INTERVAL_SETS[hash % DERIVED_INTERVAL_SETS.length]],
    rootMidi: NEUTRAL_CHARACTER_MOTIF.rootMidi + (hash % 18),
    stinger: DERIVED_STINGERS[hash % DERIVED_STINGERS.length],
  };
}

/** Direct catalog entry, or inherited profile from {@link resolveDerivedSceneId}. */
export function getSceneAudioProfile(sceneId: string): SceneAudioProfile | undefined {
  const id = sceneId as SceneId;
  const direct = SCENE_AUDIO_PROFILES[id];
  if (direct) return direct;

  const parentId = resolveDerivedSceneId(id);
  if (parentId === id) return undefined;

  const parent = SCENE_AUDIO_PROFILES[parentId];
  if (!parent) return undefined;

  return { ...parent, sceneId: id };
}

export function getSceneReverbPreset(sceneId: string): string | undefined {
  return getSceneAudioProfile(sceneId)?.reverbPreset;
}

export function getSceneMusicMood(sceneId: string): MusicMood | undefined {
  return getSceneAudioProfile(sceneId)?.musicMood;
}

/** Dedicated motif when authored; otherwise a stable hash-derived procedural stub. */
export function getCharacterMotif(npcId: string): CharacterMotif {
  const canonicalId = resolveCanonicalNpcId(npcId);
  return CHARACTER_MOTIFS[canonicalId] ?? CHARACTER_MOTIFS[npcId] ?? deriveCharacterMotifFromNpcId(canonicalId);
}

export function hasDedicatedCharacterMotif(npcId: string): boolean {
  const canonicalId = resolveCanonicalNpcId(npcId);
  return canonicalId in CHARACTER_MOTIFS || npcId in CHARACTER_MOTIFS;
}

export function getPoemMotif(poemId: string): PoemMotif {
  return POEM_MOTIFS[poemId] ?? POEM_MOTIFS.default;
}

export function findEmotionalTransition(
  from: MusicMood,
  to: MusicMood,
): EmotionalTransition | undefined {
  return EMOTIONAL_TRANSITIONS.find((t) => t.from === from && t.to === to);
}

/* ── Per-act mood overrides ──
 *
 * v4.53.0 «Музыка не однообразная»: покрытие расширено с 20 записей
 * (5 сцен × акты 1–5) до ~55 — добавлены акты 6–7 («Взлом системы»,
 * «Апокалипсис и поэзия») для пяти ключевых сцен плюс семь сцен,
 * ранее получавших только глобальный act-tint: cafe_evening, park_day,
 * rooftop_edge, city_square, river_pier, sleep_dream, chk_forest_zorge.
 * Акт 7 — «Тишина после»: повсюду dream-оттенки и широкая реверберация,
 * поэзия возвращает свет. */

/** Per-act mood overrides — the same scene sounds subtly different as the story darkens.
 *  Key: `${sceneId}:${actNumber}` → overrides for that scene in that act.
 *  Missing entries fall back to the base SCENE_AUDIO_PROFILES mood.
 *
 *  Act 1 typically falls back to the base profile, except volodka_room which
 *  has an explicit act-1 nudge (D6: slightly warmer/drier for the opening
 *  morning). Acts 2–7 progressively darken; act 7 opens the 'dream' palette
 *  (v4.53.0 — «Тишина после»: поэзия возвращает свет). */
export const ACT_MOOD_OVERRIDES: Record<string, ActMoodOverride> = {
  // ── volodka_room ──
  // D6 (S12-D): Act 1 — the opening morning. Slightly brighter (filterCutoff
  // 600 vs MusicEngine base padFilterFreq 500) and drier (reverbMix 0.3 vs
  // base padReverbMix 0.4) so the room feels intimate and safe before the
  // story darkens. Acts 2-5 progressively darken as before.
  'volodka_room:1': { mood: 'cozy_indoor', filterCutoff: 600, reverbMix: 0.3 },
  // Act 2: Growing unease
  'volodka_room:2': { mood: 'cozy_indoor', filterCutoff: 1500, reverbMix: 0.2 },
  // Act 3: Betrayal, tension
  'volodka_room:3': { mood: 'tension', filterCutoff: 1200, reverbMix: 0.25 },
  // Act 4: Dark revelations
  'volodka_room:4': { mood: 'tension', filterCutoff: 1000, reverbMix: 0.3 },
  // Act 5: Climax
  'volodka_room:5': { mood: 'noir_street', filterCutoff: 900, reverbMix: 0.35 },

  // ── street_night ──
  // Act 2: Unsettling
  'street_night:2': { mood: 'noir_street', filterCutoff: 1800, reverbMix: 0.2 },
  // Act 3: Danger
  'street_night:3': { mood: 'tension', filterCutoff: 1400, reverbMix: 0.25 },
  // Act 4: Hostile
  'street_night:4': { mood: 'tension', filterCutoff: 1100, reverbMix: 0.3 },
  // Act 5: Desperate
  'street_night:5': { mood: 'tension', filterCutoff: 850, reverbMix: 0.35 },

  // ── home_evening ──
  // Act 2: Comfort fading
  'home_evening:2': { mood: 'cozy_indoor', filterCutoff: 1600, reverbMix: 0.18 },
  // Act 3: Unease at home
  'home_evening:3': { mood: 'cozy_indoor', filterCutoff: 1200, reverbMix: 0.25 },
  // Act 4: Home no longer safe
  'home_evening:4': { mood: 'tension', filterCutoff: 1000, reverbMix: 0.3 },
  // Act 5: Cold comfort
  'home_evening:5': { mood: 'noir_street', filterCutoff: 900, reverbMix: 0.35 },

  // ── factory_basement ──
  // Act 2: Industrial hum
  'factory_basement:2': { mood: 'tension', filterCutoff: 1400, reverbMix: 0.2 },
  // Act 3: Ominous
  'factory_basement:3': { mood: 'tension', filterCutoff: 1100, reverbMix: 0.28 },
  // Act 4: Dread
  'factory_basement:4': { mood: 'tension', filterCutoff: 850, reverbMix: 0.35 },
  // Act 5: Confrontation
  'factory_basement:5': { mood: 'combat', filterCutoff: 700, reverbMix: 0.4 },

  // ── library_day ──
  // Act 2: Quiet knowledge
  'library_day:2': { mood: 'cozy_indoor', filterCutoff: 1800, reverbMix: 0.15 },
  // Act 3: Unsettling truths
  'library_day:3': { mood: 'cozy_indoor', filterCutoff: 1400, reverbMix: 0.22 },
  // Act 4: Forbidden archives
  'library_day:4': { mood: 'tension', filterCutoff: 1100, reverbMix: 0.3 },
  // Act 5: Final revelation
  'library_day:5': { mood: 'tension', filterCutoff: 900, reverbMix: 0.38 },
  // v4.53.0: акты 6–7 — «Взлом системы» / «Тишина после»
  // Act 6: Архивы под надзором
  'library_day:6': { mood: 'tension', filterCutoff: 1000, reverbMix: 0.35 },
  // Act 7: Поэзия возвращает свет — строки снова читаются вслух
  'library_day:7': { mood: 'dream', filterCutoff: 1100, reverbMix: 0.45 },

  /* ═══ v4.53.0: акты 6–7 для ключевых сцен ═══ */

  // ── volodka_room 6–7 ──
  // Act 6: Комната под наблюдением — та же комната, но чужая
  'volodka_room:6': { mood: 'tension', filterCutoff: 800, reverbMix: 0.4 },
  // Act 7: Комната-приют: тёплая мечта, широкий воздух
  'volodka_room:7': { mood: 'dream', filterCutoff: 950, reverbMix: 0.5 },

  // ── street_night 6–7 ──
  // Act 6: Улица на боевых
  'street_night:6': { mood: 'combat', filterCutoff: 750, reverbMix: 0.35 },
  // Act 7: Тишина после — пустая улица, эхо стихов
  'street_night:7': { mood: 'dream', filterCutoff: 1000, reverbMix: 0.55 },

  // ── home_evening 6–7 ──
  // Act 6: Дом под угрозой
  'home_evening:6': { mood: 'tension', filterCutoff: 850, reverbMix: 0.35 },
  // Act 7: Дом как память — свет сквозь тишину
  'home_evening:7': { mood: 'dream', filterCutoff: 950, reverbMix: 0.45 },

  // ── factory_basement 6–7 ──
  // Act 6: Последний штурм подвала
  'factory_basement:6': { mood: 'combat', filterCutoff: 650, reverbMix: 0.45 },
  // Act 7: Подвал затоплен тишиной
  'factory_basement:7': { mood: 'tension', filterCutoff: 600, reverbMix: 0.5 },

  /* ═══ v4.53.0: семь сцен, ранее без act-раскраски ═══ */

  // ── cafe_evening: тепло, которое гаснет и возвращается ──
  'cafe_evening:2': { mood: 'cozy_indoor', filterCutoff: 1800, reverbMix: 0.15 },
  'cafe_evening:3': { mood: 'cozy_indoor', filterCutoff: 1400, reverbMix: 0.2 },
  'cafe_evening:4': { mood: 'tension', filterCutoff: 1100, reverbMix: 0.3 },
  'cafe_evening:5': { mood: 'noir_street', filterCutoff: 900, reverbMix: 0.35 },
  'cafe_evening:6': { mood: 'tension', filterCutoff: 850, reverbMix: 0.35 },
  'cafe_evening:7': { mood: 'cozy_indoor', filterCutoff: 1300, reverbMix: 0.3 },

  // ── park_day: природа держится дольше города ──
  'park_day:2': { mood: 'nature', filterCutoff: 2000, reverbMix: 0.12 },
  'park_day:4': { mood: 'tension', filterCutoff: 1300, reverbMix: 0.25 },
  'park_day:6': { mood: 'tension', filterCutoff: 1000, reverbMix: 0.3 },
  'park_day:7': { mood: 'nature', filterCutoff: 1600, reverbMix: 0.25 },

  // ── rooftop_edge: высота — сцена сопротивления и финала ──
  'rooftop_edge:3': { mood: 'tension', filterCutoff: 1200, reverbMix: 0.3 },
  'rooftop_edge:4': { mood: 'tension', filterCutoff: 1100, reverbMix: 0.3 },
  'rooftop_edge:5': { mood: 'combat', filterCutoff: 900, reverbMix: 0.4 },
  'rooftop_edge:6': { mood: 'combat', filterCutoff: 850, reverbMix: 0.4 },
  'rooftop_edge:7': { mood: 'dream', filterCutoff: 1200, reverbMix: 0.5 },

  // ── city_square: городская площадь — надзор и митинги ──
  'city_square:2': { mood: 'noir_street', filterCutoff: 1600, reverbMix: 0.2 },
  'city_square:4': { mood: 'tension', filterCutoff: 1100, reverbMix: 0.3 },
  'city_square:6': { mood: 'combat', filterCutoff: 900, reverbMix: 0.4 },
  'city_square:7': { mood: 'dream', filterCutoff: 1100, reverbMix: 0.5 },

  // ── river_pier: причал — отражения и прощания ──
  'river_pier:3': { mood: 'noir_street', filterCutoff: 1500, reverbMix: 0.25 },
  'river_pier:5': { mood: 'tension', filterCutoff: 1000, reverbMix: 0.35 },
  'river_pier:7': { mood: 'dream', filterCutoff: 1300, reverbMix: 0.5 },

  // ── sleep_dream: сны темнеют к финалу ──
  'sleep_dream:5': { mood: 'dream', filterCutoff: 700, reverbMix: 0.55 },
  'sleep_dream:7': { mood: 'dream', filterCutoff: 900, reverbMix: 0.6 },

  // ── chk_forest_zorge: ЧК-лес — древний и молчаливый ──
  'chk_forest_zorge:5': { mood: 'tension', filterCutoff: 900, reverbMix: 0.4 },
  'chk_forest_zorge:7': { mood: 'nature', filterCutoff: 1300, reverbMix: 0.35 },
};

/** Resolve the per-act mood override for a given scene + act.
 *  Returns `null` when no override exists (caller should fall back to base profile). */
export function resolveActMoodOverride(
  sceneId: string,
  act: number,
): ActMoodOverride | null {
  const key = `${sceneId}:${act}`;
  return ACT_MOOD_OVERRIDES[key] ?? null;
}
