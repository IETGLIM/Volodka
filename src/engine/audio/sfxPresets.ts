/* ─── Volodka RPG – Sound effect presets ─── */

import type { SfxConfig, FootstepConfig } from './types';

export const SFX_PRESETS: Record<string, SfxConfig> = {
  click: { type: 'square', frequency: 800, duration: 0.04, gain: 0.15 },
  confirm: { type: 'sine', frequency: 600, duration: 0.08, gain: 0.2 },
  cancel: { type: 'sawtooth', frequency: 300, duration: 0.06, gain: 0.12 },
  notify: { type: 'sine', frequency: 1000, duration: 0.1, gain: 0.18 },
  quest_complete: { type: 'sine', frequency: 520, duration: 0.25, gain: 0.2 },
  error: { type: 'square', frequency: 200, duration: 0.15, gain: 0.15 },
  combat_start: { type: 'sawtooth', frequency: 140, duration: 0.22, gain: 0.2 },
  combat_engage: { type: 'square', frequency: 95, duration: 0.18, gain: 0.22 },
  combat_hit: { type: 'square', frequency: 320, duration: 0.07, gain: 0.14 },
  // ─── Differentiated combat impact SFX (Task 3.3-b1) ───
  // combat_hit stays the player→enemy baseline; the presets below separate
  // the remaining impact flavors so every hit doesn't sound identical.
  /** Player takes a basic-attack hit — lower pitch, duller thud. */
  combat_hit_player: { type: 'sawtooth', frequency: 180, duration: 0.11, gain: 0.17 },
  /** Player takes a special attack — heavy low slam, longer tail. */
  combat_special_hit: { type: 'sawtooth', frequency: 120, duration: 0.18, gain: 0.2 },
  /** Player lands a critical hit — brighter, higher pitch, extra bite. */
  combat_crit: { type: 'square', frequency: 520, duration: 0.12, gain: 0.19 },
  /** Super-effective affinity hit (×2) — bright rising ping. */
  combat_super: { type: 'triangle', frequency: 660, duration: 0.14, gain: 0.2 },
  // Contextual interaction sounds share the master SFX bus, settings volume and scene reverb.
  interaction_examine: { type: 'sine', frequency: 760, duration: 0.14, gain: 0.18 },
  interaction_pickup: { type: 'triangle', frequency: 880, duration: 0.22, gain: 0.22 },
  interaction_door: { type: 'triangle', frequency: 105, duration: 0.28, gain: 0.28 },
  interaction_ui: { type: 'square', frequency: 1450, duration: 0.045, gain: 0.12 },
  interaction_notification: { type: 'sine', frequency: 1046, duration: 0.16, gain: 0.2 },
  ui_open: { type: 'sine', frequency: 440, duration: 0.05, gain: 0.1 },
  ui_close: { type: 'sine', frequency: 330, duration: 0.05, gain: 0.1 },
  item_use: { type: 'sine', frequency: 520, duration: 0.06, gain: 0.14 },
  screenshot: { type: 'square', frequency: 1200, duration: 0.04, gain: 0.1 },
  // AAA Phase B cinematic sprint launch whoosh (procedural air rush) — GOD x∞ x∞ x∞ x∞ APOCALYPSE RAMP "Продолжим" — heavier cosmic whoosh + infinite black hole rush + multiversal wind
  sprint_whoosh: { type: 'sawtooth', frequency: 115, duration: 0.92, gain: 0.32 },
  // v4.54.1: кувырок (Q) — короткий мягкий свист воздуха, ниже и тише спринтового
  roll_whoosh: { type: 'sawtooth', frequency: 82, duration: 0.38, gain: 0.2 },
  // AAA Phase B: hard brake / stop — gritty slide + heavy thud (cinematic weight) — even heavier apocalypse + black hole thud + eternal void slam
  brake: { type: 'sawtooth', frequency: 55, duration: 0.62, gain: 0.52 },
  brake_thud: { type: 'sine', frequency: 22, duration: 0.72, gain: 0.68 },
  // ─── Spatial impact SFX (used by playSpatialSfx for diegetic world objects) ──
  // These mirror the FOOTSTEP_PRESETS material names so DynamicProps / PatrollingCreeps
  // can switch from non-spatial playFootstep(material) to spatial playSpatialSfx(material, pos)
  // without losing per-material timbre. Short transients — match the footstep character.
  metal: { type: 'square', frequency: 400, duration: 0.08, gain: 0.14 },
  tile: { type: 'sine', frequency: 250, duration: 0.06, gain: 0.12 },
  wood: { type: 'triangle', frequency: 180, duration: 0.07, gain: 0.13 },
  // ─── Hazard zone SFX (EnvironmentalHazardSystem: вход в зону + тик урона) ──
  // Ключи соответствуют HAZARD_KIND_SFX (environmentalHazards.ts).
  // Процедурные осцилляторы: до v4.20 у зон вообще не было звука —
  // игрок узнавал об уроне только по тосту/виньетке.
  hazard_electric: { type: 'sawtooth', frequency: 1100, duration: 0.16, gain: 0.16 },
  hazard_fire: { type: 'square', frequency: 90, duration: 0.3, gain: 0.13 },
  hazard_toxic: { type: 'sine', frequency: 160, duration: 0.4, gain: 0.12 },
  hazard_fall: { type: 'sawtooth', frequency: 70, duration: 0.5, gain: 0.2 },
  hazard_drown: { type: 'sine', frequency: 240, duration: 0.35, gain: 0.12 },
  hazard_static: { type: 'sawtooth', frequency: 90, duration: 0.28, gain: 0.14 },
  // ─── QTE (QuickTimeEventHost: маппинг SOUNDS из QuickTimeEventOverlay) ──
  // Отдельные пресеты вместо деградации в «click» — у события свой ритм:
  // старт (вход), нажатие (метроном), near-miss (звон), успех/провал (каденция).
  qte_start: { type: 'triangle', frequency: 520, duration: 0.12, gain: 0.18 },
  qte_press: { type: 'square', frequency: 900, duration: 0.035, gain: 0.12 },
  qte_near_miss: { type: 'sine', frequency: 1200, duration: 0.08, gain: 0.15 },
  qte_success: { type: 'sine', frequency: 780, duration: 0.18, gain: 0.2 },
  qte_failure: { type: 'sawtooth', frequency: 160, duration: 0.25, gain: 0.18 },
  qte_complete: { type: 'sine', frequency: 640, duration: 0.22, gain: 0.18 },
};

export const FOOTSTEP_PRESETS: Record<string, FootstepConfig> = {
  default: { baseFreq: 100, noiseDuration: 0.08, gain: 0.12, filterQ: 1.0, filterType: 'bandpass', clickFreq: 0, clickGain: 0 },
  wood: { baseFreq: 180, noiseDuration: 0.06, gain: 0.14, filterQ: 1.5, filterType: 'bandpass', clickFreq: 800, clickGain: 0.03 },
  concrete: { baseFreq: 80, noiseDuration: 0.07, gain: 0.1, filterQ: 1.0, filterType: 'bandpass', clickFreq: 0, clickGain: 0 },
  metal: { baseFreq: 400, noiseDuration: 0.1, gain: 0.08, filterQ: 2.0, filterType: 'bandpass', clickFreq: 1200, clickGain: 0.04 },
  carpet: { baseFreq: 60, noiseDuration: 0.12, gain: 0.05, filterQ: 0.8, filterType: 'lowpass', clickFreq: 0, clickGain: 0 },
  snow: { baseFreq: 50, noiseDuration: 0.15, gain: 0.06, filterQ: 0.6, filterType: 'lowpass', clickFreq: 0, clickGain: 0 },
  // ─── New material types ───
  tile: { baseFreq: 250, noiseDuration: 0.05, gain: 0.11, filterQ: 2.5, filterType: 'bandpass', clickFreq: 1500, clickGain: 0.05 },
  gravel: { baseFreq: 120, noiseDuration: 0.1, gain: 0.13, filterQ: 0.7, filterType: 'bandpass', clickFreq: 600, clickGain: 0.02 },
  grass: { baseFreq: 70, noiseDuration: 0.14, gain: 0.05, filterQ: 0.5, filterType: 'lowpass', clickFreq: 0, clickGain: 0 },
  metal_grate: { baseFreq: 500, noiseDuration: 0.12, gain: 0.09, filterQ: 3.0, filterType: 'bandpass', clickFreq: 2000, clickGain: 0.06 },
  // ─── FloorMaterial union closers (sceneDefinition.ts already lists these) ──
  // stone: concrete/stone step — bandpass ~180Hz Q=1.2, short ~0.08s decay, click ~700Hz
  stone: { baseFreq: 180, noiseDuration: 0.08, gain: 0.11, filterQ: 1.2, filterType: 'bandpass', clickFreq: 700, clickGain: 0.04 },
  // dream: ethereal dream step — lowpass ~200Hz Q=0.4, longer ~0.18s decay, no click
  // (subtle vibrato is shaped by the music engine's pad LFO bed; the step itself stays clean)
  dream: { baseFreq: 200, noiseDuration: 0.18, gain: 0.07, filterQ: 0.4, filterType: 'lowpass', clickFreq: 0, clickGain: 0 },
};
