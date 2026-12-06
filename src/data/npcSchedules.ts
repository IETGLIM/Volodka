/* ─── Volodka RPG – NPC daily schedules ─── */
/* Defines where each NPC is at any given hour of the day.
 * Each NPC follows a daily routine with schedule entries that
 * map time ranges to scenes, positions, and activities.
 *
 * Act-conditional schedules override the base schedule when
 * story flags or quest completions change NPC behavior. */

import type { ScheduleEntry } from '@/shared/types/game';
import { CHK_NPC_SCHEDULES } from './chkTolpa/schedules';

/* ─── NPC Schedule Type ─── */

export interface NPCSchedule {
  id: string;
  npcId: string;
  entries: ScheduleEntry[];
}

/** An act-conditional schedule override that replaces the base schedule
 *  when all required flags are set. First matching override wins. */
export interface ActScheduleOverride {
  /** Unique ID for this override */
  id: string;
  /** Which NPC this applies to */
  npcId: string;
  /** Minimum act (1-5) required for this override to activate */
  minAct: number;
  /** Optional last act in which this override may apply. */
  maxAct?: number;
  /** Quest IDs that must be completed for this override to activate */
  requiredCompletedQuests?: string[];
  /** Story flags that must be set for this override to activate */
  requiredFlags?: string[];
  /** Story flags that must NOT be set (e.g. override until rescue completes) */
  excludedFlags?: string[];
  /** The replacement schedule entries */
  entries: ScheduleEntry[];
}

/* ─── Individual NPC Schedules ─── */

/**
 * Albert's daily schedule — philosopher at the café.
 * Cafe during the day, park in the afternoon, home at night.
 */
const ALBERT_SCHEDULE: NPCSchedule = {
  id: 'schedule_albert',
  npcId: 'albert',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'zarema_albert_room', position: [-1.5, 0, 1.0], activity: 'sleep' },
    { startHour: 7, endHour: 8, sceneId: 'street_night', position: [0.5, 0, -1.5], activity: 'walk' },
    { startHour: 8, endHour: 9, sceneId: 'volodka_corridor', position: [0.6, 0, -2.5], activity: 'walk' },
    { startHour: 9, endHour: 14, sceneId: 'cafe_evening', position: [-3.5, 0, -3.15], activity: 'read' },
    { startHour: 14, endHour: 15, sceneId: 'park_day', position: [2.0, 0, -1.0], activity: 'walk' },
    { startHour: 15, endHour: 21, sceneId: 'cafe_evening', position: [-3.5, 0, -3.15], activity: 'talk' },
    { startHour: 21, endHour: 22, sceneId: 'river_pier', position: [0.95, 0, -2.0], activity: 'talk' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [1.0, 0, -2.0], activity: 'walk' },
  ],
};

/**
 * Zarema's daily schedule — caring neighbour.
 * Home in the morning, cafe midday, park afternoon, home evening.
 */
const ZAREMA_SCHEDULE: NPCSchedule = {
  id: 'schedule_zarema',
  npcId: 'zarema',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'zarema_albert_room', position: [1.5, 0, 1.0], activity: 'sleep' },
    { startHour: 6, endHour: 7, sceneId: 'zarema_albert_room', position: [1.5, 0, 1.0], activity: 'rest' },
    { startHour: 7, endHour: 10, sceneId: 'home_evening', position: [1.5, 0, 2.0], activity: 'work' },
    { startHour: 10, endHour: 11, sceneId: 'volodka_corridor', position: [-0.5, 0, 2.5], activity: 'walk' },
    { startHour: 11, endHour: 13, sceneId: 'cafe_evening', position: [1.2, 0, 0.9], activity: 'talk' },
    { startHour: 13, endHour: 16, sceneId: 'park_day', position: [-1.0, 0, 3.0], activity: 'walk' },
    { startHour: 16, endHour: 18, sceneId: 'library_day', position: [2.0, 0, -0.6], activity: 'read' },
    { startHour: 18, endHour: 20, sceneId: 'home_evening', position: [1.5, 0, 2.0], activity: 'work' },
    { startHour: 20, endHour: 21, sceneId: 'street_night', position: [-1.5, 0, 0.5], activity: 'walk' },
    { startHour: 21, endHour: 22, sceneId: 'home_evening', position: [1.5, 0, 2.0], activity: 'work' },
    { startHour: 22, endHour: 24, sceneId: 'zarema_albert_room', position: [1.5, 0, 1.0], activity: 'rest' },
  ],
};

/**
 * Café barista's daily schedule.
 * At the cafe all day — opens early, closes late.
 */
const CAFE_BARISTA_SCHEDULE: NPCSchedule = {
  id: 'schedule_cafe_barista',
  npcId: 'cafe_barista',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'street_night', position: [-1.0, 0, -3.0], activity: 'sleep' },
    { startHour: 7, endHour: 8, sceneId: 'street_night', position: [0, 0, -1.0], activity: 'walk' },
    { startHour: 8, endHour: 13, sceneId: 'cafe_evening', position: [-2.95, 0, -4.0], activity: 'work' },
    { startHour: 13, endHour: 14, sceneId: 'street_night', position: [2.0, 0, -1.0], activity: 'walk' },
    { startHour: 14, endHour: 22, sceneId: 'cafe_evening', position: [-2.95, 0, -4.0], activity: 'work' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [0.5, 0, -2.0], activity: 'walk' },
  ],
};

/**
 * Alexander's daily schedule — IT guild leader.
 * Office during the day, cafe in the evening.
 */
const ALEXANDER_SCHEDULE: NPCSchedule = {
  id: 'schedule_office_alexander',
  npcId: 'office_alexander',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'street_night', position: [2.0, 0, -1.0], activity: 'sleep' },
    { startHour: 6, endHour: 7, sceneId: 'street_night', position: [1.0, 0, -2.0], activity: 'walk' },
    { startHour: 7, endHour: 8, sceneId: 'home_evening', position: [-1.0, 0, 0.5], activity: 'rest' },
    { startHour: 8, endHour: 13, sceneId: 'office_day', position: [3.0, 0, -2.0], activity: 'work' },
    { startHour: 13, endHour: 14, sceneId: 'cafe_evening', position: [1.5, 0, -1.0], activity: 'rest' },
    { startHour: 14, endHour: 17, sceneId: 'office_day', position: [3.5, 0, -1.0], activity: 'work' },
    { startHour: 17, endHour: 18, sceneId: 'park_day', position: [0.0, 0, 1.0], activity: 'walk' },
    { startHour: 18, endHour: 20, sceneId: 'office_day', position: [3.5, 0, -1.0], activity: 'work' },
    { startHour: 20, endHour: 22, sceneId: 'office_day', position: [4.0, 0, -1.5], activity: 'talk' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [1.3, 0, -1.7], activity: 'walk' },
  ],
};

/**
 * Colleague's daily schedule — nervous office worker.
 * Office during the day, occasionally at the cafe or library.
 */
const COLLEAGUE_SCHEDULE: NPCSchedule = {
  id: 'schedule_office_colleague',
  npcId: 'office_colleague',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'volodka_corridor', position: [-0.8, 0, 0.5], activity: 'sleep' },
    { startHour: 7, endHour: 8, sceneId: 'volodka_corridor', position: [-0.6, 0, -2.0], activity: 'walk' },
    { startHour: 8, endHour: 10, sceneId: 'office_day', position: [1.1, 0, 1.0], activity: 'work' },
    { startHour: 10, endHour: 11, sceneId: 'street_night', position: [-1.0, 0, 0.0], activity: 'walk' },
    { startHour: 11, endHour: 12, sceneId: 'office_day', position: [1.1, 0, 1.0], activity: 'work' },
    { startHour: 12, endHour: 13, sceneId: 'cafe_evening', position: [0.3, 0, 0.9], activity: 'rest' },
    { startHour: 13, endHour: 16, sceneId: 'office_day', position: [1.1, 0, 1.0], activity: 'work' },
    { startHour: 16, endHour: 18, sceneId: 'library_day', position: [-1.0, 0, 1.0], activity: 'read' },
    { startHour: 18, endHour: 19, sceneId: 'cafe_evening', position: [0.3, 0, 0.9], activity: 'talk' },
    { startHour: 19, endHour: 21, sceneId: 'street_night', position: [-1.5, 0, -1.0], activity: 'walk' },
    { startHour: 21, endHour: 24, sceneId: 'volodka_corridor', position: [-0.8, 0, -1.0], activity: 'rest' },
  ],
};

/**
 * Maria's daily schedule — mysterious stranger.
 * Appears in the street at night, park during dawn.
 * Rarely in the same spot twice; shadows are her home.
 */
const MARIA_SCHEDULE: NPCSchedule = {
  id: 'schedule_maria',
  npcId: 'maria',
  entries: [
    { startHour: 0, endHour: 4, sceneId: 'rooftop_edge', position: [0.0, 0, -2.0], activity: 'rest' },
    { startHour: 4, endHour: 6, sceneId: 'street_night', position: [-3.0, 0, 2.0], activity: 'walk' },
    { startHour: 6, endHour: 10, sceneId: 'library_day', position: [1.0, 0, 1.5], activity: 'read' },
    { startHour: 10, endHour: 12, sceneId: 'park_day', position: [-2.0, 0, 1.0], activity: 'walk' },
    { startHour: 12, endHour: 15, sceneId: 'street_night', position: [-2.5, 0, -1.5], activity: 'walk' },
    { startHour: 15, endHour: 18, sceneId: 'cafe_evening', position: [-2.85, 0, 2.65], activity: 'rest' },
    { startHour: 18, endHour: 21, sceneId: 'abandoned_factory', position: [1.0, 0, -1.0], activity: 'work' },
    { startHour: 21, endHour: 24, sceneId: 'street_night', position: [-3.0, 0, 2.0], activity: 'walk' },
  ],
};

/* ─── Dmitry's schedule — senior developer (included for completeness) ─── */
const DMITRY_SCHEDULE: NPCSchedule = {
  id: 'schedule_office_dmitry',
  npcId: 'office_dmitry',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'street_night', position: [-2.0, 0, 0.0], activity: 'sleep' },
    { startHour: 6, endHour: 7, sceneId: 'street_night', position: [-1.0, 0, -1.0], activity: 'walk' },
    { startHour: 7, endHour: 9, sceneId: 'cafe_evening', position: [-3.1, 0, 1.5], activity: 'read' },
    { startHour: 9, endHour: 12, sceneId: 'office_day', position: [-2.0, 0, 1.5], activity: 'work' },
    { startHour: 12, endHour: 13, sceneId: 'park_day', position: [0.0, 0, 2.0], activity: 'walk' },
    { startHour: 13, endHour: 18, sceneId: 'office_day', position: [-1.5, 0, 2.0], activity: 'work' },
    { startHour: 18, endHour: 20, sceneId: 'abandoned_factory', position: [0.0, 0, 0.0], activity: 'work' },
    { startHour: 20, endHour: 22, sceneId: 'cafe_evening', position: [-2.0, 0, 0.5], activity: 'talk' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [-2.0, 0, 0.0], activity: 'walk' },
  ],
};

/* ──────────────────────────────────────────────────────────────────────────
   EXPANDED NPC SCHEDULES — Vera, Sergey, Lena, Oleg, Kate
   ────────────────────────────────────────────────────────────────────────── */

/** Солныш — best friend, designer. Corridor mornings, room evenings. */
const SOLNYSH_SCHEDULE: NPCSchedule = {
  id: 'schedule_solnysh',
  npcId: 'solnysh',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'solnysh_room', position: [2.5, 0, 1.5], activity: 'sleep' },
    { startHour: 7, endHour: 10, sceneId: 'volodka_corridor', position: [0, 0, 1.5], activity: 'walk' },
    { startHour: 10, endHour: 14, sceneId: 'solnysh_room', position: [1.2, 0, -1.0], activity: 'work' },
    { startHour: 14, endHour: 18, sceneId: 'library_day', position: [-1.0, 0, 4.25], activity: 'read' },
    { startHour: 18, endHour: 20, sceneId: 'park_day', position: [1.0, 0, 2.0], activity: 'walk' },
    { startHour: 20, endHour: 24, sceneId: 'solnysh_room', position: [-0.15, 0, 0.55], activity: 'rest' },
  ],
};

/** Лёня — barista, coffee roaster. Cafe days, room mornings/evenings. */
const LYONYA_SCHEDULE: NPCSchedule = {
  id: 'schedule_lyonya',
  npcId: 'lyonya',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'solnysh_room', position: [2.5, 0, 0.5], activity: 'sleep' },
    { startHour: 7, endHour: 12, sceneId: 'solnysh_room', position: [-1.75, 0, -1.3], activity: 'work' },
    { startHour: 12, endHour: 19, sceneId: 'cafe_evening', position: [0, 0, 0.5], activity: 'work' },
    { startHour: 19, endHour: 24, sceneId: 'solnysh_room', position: [-2.0, 0, -1.0], activity: 'rest' },
  ],
};

/** Сергей — sysadmin. Night shift in office, sleeps mornings. */
const SERGEY_SCHEDULE: NPCSchedule = {
  id: 'schedule_sergey',
  npcId: 'sergey',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'office_day', position: [2.5, 0, -1.0], activity: 'work' },
    { startHour: 6, endHour: 7, sceneId: 'street_night', position: [0, 0, -1.0], activity: 'walk' },
    { startHour: 7, endHour: 13, sceneId: 'home_evening', position: [1.0, 0, 1.0], activity: 'sleep' },
    { startHour: 13, endHour: 14, sceneId: 'cafe_evening', position: [0.5, 0, 0.5], activity: 'rest' },
    { startHour: 14, endHour: 18, sceneId: 'office_day', position: [2.5, 0, -1.0], activity: 'work' },
    { startHour: 18, endHour: 20, sceneId: 'abandoned_factory', position: [1.5, 0, -0.5], activity: 'work' },
    { startHour: 20, endHour: 22, sceneId: 'cafe_evening', position: [1.0, 0, 0.0], activity: 'talk' },
    { startHour: 22, endHour: 24, sceneId: 'office_day', position: [2.5, 0, -1.0], activity: 'work' },
  ],
};

/** Лена — hacker from the Network. Nocturnal, appears in abandoned factory and streets. */
const LENA_SCHEDULE: NPCSchedule = {
  id: 'schedule_lena',
  npcId: 'lena',
  entries: [
    { startHour: 0, endHour: 5, sceneId: 'abandoned_factory', position: [0, 0, 2.2], activity: 'work' },
    { startHour: 5, endHour: 8, sceneId: 'rooftop_edge', position: [0.5, 0, -1.5], activity: 'rest' },
    { startHour: 8, endHour: 12, sceneId: 'home_evening', position: [0.5, 0, 0.5], activity: 'sleep' },
    { startHour: 12, endHour: 14, sceneId: 'street_night', position: [-1.5, 0, 1.0], activity: 'walk' },
    { startHour: 14, endHour: 18, sceneId: 'library_day', position: [1.5, 0, 0.5], activity: 'read' },
    { startHour: 18, endHour: 20, sceneId: 'cafe_evening', position: [-1.0, 0, 2.4], activity: 'talk' },
    { startHour: 20, endHour: 24, sceneId: 'abandoned_factory', position: [0, 0, 2.2], activity: 'work' },
  ],
};

/** Олег — guild guard. Patrols office and factory. */
const OLEG_SCHEDULE: NPCSchedule = {
  id: 'schedule_oleg',
  npcId: 'oleg',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'office_day', position: [4.0, 0, 0], activity: 'work' },
    { startHour: 6, endHour: 7, sceneId: 'street_night', position: [0, 0, -1.0], activity: 'walk' },
    { startHour: 7, endHour: 8, sceneId: 'home_evening', position: [0.5, 0, 0.5], activity: 'rest' },
    { startHour: 8, endHour: 13, sceneId: 'office_day', position: [4.0, 0, 0], activity: 'work' },
    { startHour: 13, endHour: 14, sceneId: 'cafe_evening', position: [1.0, 0, 0.5], activity: 'rest' },
    { startHour: 14, endHour: 18, sceneId: 'abandoned_factory', position: [2.0, 0, 0.5], activity: 'work' },
    { startHour: 18, endHour: 22, sceneId: 'office_day', position: [4.0, 0, 0], activity: 'work' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [1.0, 0, -1.5], activity: 'walk' },
  ],
};

/** Катя — librarian. Library all day, cafe evenings. */
const KATE_SCHEDULE: NPCSchedule = {
  id: 'schedule_kate',
  npcId: 'kate',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'home_evening', position: [-2.0, 0, -2.0], activity: 'sleep' },
    { startHour: 7, endHour: 8, sceneId: 'volodka_corridor', position: [0.3, 0, 1.8], activity: 'walk' },
    { startHour: 8, endHour: 13, sceneId: 'library_day', position: [-2.0, 0, -2.0], activity: 'work' },
    { startHour: 13, endHour: 14, sceneId: 'park_day', position: [0.5, 0, 1.5], activity: 'walk' },
    { startHour: 14, endHour: 18, sceneId: 'library_day', position: [-2.0, 0, -2.0], activity: 'read' },
    { startHour: 18, endHour: 20, sceneId: 'cafe_evening', position: [0.35, 0, 0.85], activity: 'talk' },
    { startHour: 20, endHour: 24, sceneId: 'home_evening', position: [-2.0, 0, -2.0], activity: 'rest' },
  ],
};

/** Максим — лидер сопротивления. Ночные улицы и операции на заводе. */
const MAXIM_SCHEDULE: NPCSchedule = {
  id: 'schedule_maxim',
  npcId: 'maxim',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'abandoned_factory', position: [-2.0, 0, -1.5], activity: 'work' },
    { startHour: 6, endHour: 12, sceneId: 'home_evening', position: [0.5, 0, 0.5], activity: 'sleep' },
    { startHour: 12, endHour: 18, sceneId: 'abandoned_factory', position: [-1.5, 0, -1.0], activity: 'work' },
    { startHour: 18, endHour: 20, sceneId: 'cafe_evening', position: [-0.75, 0, 0.6], activity: 'talk' },
    { startHour: 20, endHour: 24, sceneId: 'street_night', position: [-2.0, 0, -1.5], activity: 'walk' },
  ],
};

/** Жека — старый хакер завода. Почти живёт на заброшенной фабрике. */
const ZEKA_SCHEDULE: NPCSchedule = {
  id: 'schedule_zeka',
  npcId: 'zeka',
  entries: [
    { startHour: 0, endHour: 8, sceneId: 'abandoned_factory', position: [1.0, 0, -1.0], activity: 'work' },
    { startHour: 8, endHour: 12, sceneId: 'street_night', position: [0.5, 0, -1.0], activity: 'walk' },
    { startHour: 12, endHour: 14, sceneId: 'cafe_evening', position: [1.5, 0, 0.5], activity: 'rest' },
    { startHour: 14, endHour: 20, sceneId: 'abandoned_factory', position: [1.0, 0, -1.0], activity: 'work' },
    { startHour: 20, endHour: 24, sceneId: 'abandoned_factory', position: [0.5, 0, 0.0], activity: 'work' },
  ],
};

/** Аня — хакер сопротивления. Координирует операции из кафе и с улицы. */
const ANYA_SCHEDULE: NPCSchedule = {
  id: 'schedule_anya',
  npcId: 'anya',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'street_night', position: [0.5, 0, 2.0], activity: 'work' },
    { startHour: 6, endHour: 10, sceneId: 'home_evening', position: [0.0, 0, 0.5], activity: 'sleep' },
    { startHour: 10, endHour: 14, sceneId: 'cafe_evening', position: [-0.1, 0, 2.0], activity: 'work' },
    { startHour: 14, endHour: 18, sceneId: 'office_day', position: [2.0, 0, 1.0], activity: 'work' },
    { startHour: 18, endHour: 22, sceneId: 'cafe_evening', position: [-2.0, 0, 0.6], activity: 'talk' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [0.5, 0, 2.0], activity: 'walk' },
  ],
};

/**
 * Viktor's daily schedule — old hacker, nocturnal.
 * Sleeps during day, active at night in abandoned factory.
 */
const VIKTOR_SCHEDULE: NPCSchedule = {
  id: 'schedule_viktor',
  npcId: 'viktor',
  entries: [
    { startHour: 0, endHour: 4, sceneId: 'abandoned_factory', position: [-5.3, 0, 1.5], activity: 'work' },
    // FIX S12-A4: was [-3.0, 0, 3.0] — room half-width is 2.5, so X=-3.0 was
    // 0.5m THROUGH the left wall (NPC spawned invisible/stuck outside the room).
    // Moved to [-1.5, 0, 2.5] — inside the room (X∈[-2.5, 2.5], Z∈[-3.5, 3.5]),
    // clear of the player spawn [1.78, 0.35, 2.05] (~3.3m away), clear of the
    // visual wardrobe at [-1.7, 0, -2.45] (~5m away in Z), clear of the
    // armchair at [0.35, 0.4, 2.55] (X-gap >1.5m).
    { startHour: 4, endHour: 8, sceneId: 'volodka_room', position: [-1.5, 0, 2.5], activity: 'sleep' },
    { startHour: 8, endHour: 16, sceneId: 'abandoned_factory', position: [-5.3, 0, 1.5], activity: 'work' },
    { startHour: 16, endHour: 20, sceneId: 'street_night', position: [-2.0, 0, -1.0], activity: 'walk' },
    { startHour: 20, endHour: 22, sceneId: 'cafe_evening', position: [-0.35, 0, 2.95], activity: 'talk' },
    { startHour: 22, endHour: 24, sceneId: 'abandoned_factory', position: [-5.3, 0, 1.5], activity: 'work' },
  ],
};

/**
 * Kira's daily schedule — street informant.
 * Flits between street, cafe, and office gathering intel.
 */
const KIRA_SCHEDULE: NPCSchedule = {
  id: 'schedule_kira',
  npcId: 'kira',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'street_winter', position: [3.0, 0, -4.0], activity: 'rest' },
    { startHour: 6, endHour: 9, sceneId: 'street_night', position: [3.0, 0, -4.0], activity: 'walk' },
    { startHour: 9, endHour: 13, sceneId: 'office_day', position: [1.0, 0, -2.0], activity: 'work' },
    { startHour: 13, endHour: 17, sceneId: 'cafe_evening', position: [2.5, 0, 1.05], activity: 'talk' },
    { startHour: 17, endHour: 21, sceneId: 'street_night', position: [3.0, 0, -4.0], activity: 'walk' },
    { startHour: 21, endHour: 24, sceneId: 'cafe_evening', position: [2.5, 0, 1.05], activity: 'talk' },
  ],
};

/**
 * Boris's daily schedule — factory worker.
 * Day shifts at the factory, evening wanderings.
 */
const BORIS_SCHEDULE: NPCSchedule = {
  id: 'schedule_boris',
  npcId: 'boris',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'home_evening', position: [0.0, 0, -5.0], activity: 'sleep' },
    { startHour: 6, endHour: 8, sceneId: 'volodka_corridor', position: [0.7, 0, -0.5], activity: 'walk' },
    { startHour: 8, endHour: 16, sceneId: 'abandoned_factory', position: [0.0, 0, -5.0], activity: 'work' },
    { startHour: 16, endHour: 19, sceneId: 'street_winter', position: [0.0, 0, -3.0], activity: 'walk' },
    { startHour: 19, endHour: 22, sceneId: 'cafe_evening', position: [0.0, 0, -1.0], activity: 'talk' },
    { startHour: 22, endHour: 24, sceneId: 'park_day', position: [-2.0, 0, 2.0], activity: 'read' },
  ],
};

/**
 * Tamara's daily schedule — librarian.
 * Guarding the library by day, researching by night.
 */
const TAMARA_SCHEDULE: NPCSchedule = {
  id: 'schedule_tamara',
  npcId: 'tamara',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'home_evening', position: [2.0, 0, 3.0], activity: 'sleep' },
    { startHour: 7, endHour: 8, sceneId: 'volodka_corridor', position: [-0.3, 0, -1.8], activity: 'walk' },
    { startHour: 8, endHour: 14, sceneId: 'library_day', position: [2.0, 0, 3.0], activity: 'work' },
    { startHour: 14, endHour: 18, sceneId: 'library_day', position: [-2.0, 0, -2.0], activity: 'read' },
    { startHour: 18, endHour: 20, sceneId: 'cafe_evening', position: [0.5, 0, 0.5], activity: 'talk' },
    { startHour: 20, endHour: 24, sceneId: 'home_evening', position: [2.0, 0, 3.0], activity: 'rest' },
  ],
};

/**
 * Grisha's daily schedule — rooftop dweller.
 * Always on rooftops, watching the city below.
 */
const GRISHA_SCHEDULE: NPCSchedule = {
  id: 'schedule_grisha',
  npcId: 'grisha',
  entries: [
    { startHour: 0, endHour: 5, sceneId: 'rooftop_edge', position: [-3.0, 0, -3.2], activity: 'sleep' },
    { startHour: 5, endHour: 8, sceneId: 'rooftop_edge', position: [-3.0, 0, 1.0], activity: 'rest' },
    { startHour: 8, endHour: 16, sceneId: 'rooftop_edge', position: [2.0, 0, -3.0], activity: 'walk' },
    { startHour: 16, endHour: 20, sceneId: 'rooftop_edge', position: [-3.0, 0, -3.2], activity: 'talk' },
    { startHour: 20, endHour: 22, sceneId: 'rooftop_edge', position: [3.0, 0, -4.0], activity: 'rest' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [2.0, 0, -3.0], activity: 'walk' },
  ],
};

/**
 * Trofim's daily schedule — old fisherman, former factory watchman.
 * Practically lives on the pier: fishing by day, by the barrel fire at night.
 */
const TROFIM_SCHEDULE: NPCSchedule = {
  id: 'schedule_fisherman_trofim',
  npcId: 'fisherman_trofim',
  entries: [
    { startHour: 0, endHour: 5, sceneId: 'river_pier', position: [-5.6, 0, 4.2], activity: 'sleep' },
    { startHour: 5, endHour: 6, sceneId: 'cafe_evening', position: [-1.0, 0, 1.0], activity: 'rest' },
    { startHour: 6, endHour: 12, sceneId: 'river_pier', position: [4.0, 0, -7.2], activity: 'work' },
    { startHour: 12, endHour: 14, sceneId: 'park_day', position: [4.0, 0, 3.0], activity: 'walk' },
    { startHour: 14, endHour: 19, sceneId: 'river_pier', position: [4.0, 0, -7.2], activity: 'work' },
    { startHour: 19, endHour: 24, sceneId: 'river_pier', position: [1.0, 0, -3.0], activity: 'rest' },
  ],
};

/** Баба Зина — паяльщица у станции в заброшенном цехе. */
const BABA_ZINA_SCHEDULE: NPCSchedule = {
  id: 'schedule_baba_zina',
  npcId: 'baba_zina',
  entries: [
    { startHour: 0, endHour: 24, sceneId: 'abandoned_factory', position: [-2.0, 0, -4.0], activity: 'work' },
  ],
};

/** Уличный поэт на центральной площади. */
const STREET_POET_SCHEDULE: NPCSchedule = {
  id: 'schedule_street_poet',
  npcId: 'street_poet',
  entries: [
    { startHour: 0, endHour: 24, sceneId: 'city_square', position: [0, 0, 0], activity: 'talk' },
  ],
};

/** Перебежчик из гильдии — прячется в бункере сопротивления. */
const GUILD_DEFECTOR_SCHEDULE: NPCSchedule = {
  id: 'schedule_guild_defector',
  npcId: 'guild_defector',
  entries: [
    { startHour: 0, endHour: 24, sceneId: 'underground_bunker', position: [-1.0, 0, 1.0], activity: 'rest' },
  ],
};

/**
 * Марина — женщина из дома за мостом (пак «Голоса Пирса»).
 * Практически живёт на пирсе: у воды утром и вечером, в доме — ночью.
 * FIX (reachability): без расписания NPC не появлялся в сценах и цель
 * npc_talked квеста pv_zina_tin_box была невыполнима.
 */
const MARINA_SCHEDULE: NPCSchedule = {
  id: 'schedule_marina',
  npcId: 'marina',
  entries: [
    { startHour: 0, endHour: 8, sceneId: 'river_pier', position: [0, 0, 1.0], activity: 'rest' },
    { startHour: 8, endHour: 14, sceneId: 'river_pier', position: [0, 0, 1.0], activity: 'talk' },
    { startHour: 14, endHour: 22, sceneId: 'river_pier', position: [-1.0, 0, -1.5], activity: 'rest' },
    { startHour: 22, endHour: 24, sceneId: 'river_pier', position: [0, 0, 1.0], activity: 'rest' },
  ],
};

/**
 * Мастер завода «Прогресс-7» (пак «Уличные легенды» + ночной сдвиг).
 * FIX (reachability): без расписания и dialogueNodeId NPC не появлялся
 * в сценах — квесты night_shift и sl_rat_race были недостижимы.
 */
const FACTORY_FOREMAN_SCHEDULE: NPCSchedule = {
  id: 'schedule_factory_foreman',
  npcId: 'factory_foreman',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'abandoned_factory', position: [-2.5, 0, -2.0], activity: 'sleep' },
    { startHour: 7, endHour: 9, sceneId: 'abandoned_factory', position: [-1.5, 0, -1.0], activity: 'rest' },
    { startHour: 9, endHour: 18, sceneId: 'abandoned_factory', position: [-1.5, 0, -1.0], activity: 'work' },
    { startHour: 18, endHour: 21, sceneId: 'abandoned_factory', position: [-1.5, 0, -1.0], activity: 'talk' },
    { startHour: 21, endHour: 24, sceneId: 'abandoned_factory', position: [-2.5, 0, -2.0], activity: 'rest' },
  ],
};

/**
 * Марат-эхо — цифровой след в отражениях воды (пак «Голоса Пирса» + библиотека).
 * FIX (reachability): без расписания NPC не появлялся в сценах — цель
 * npc_talked квеста pv_drowned_server была невыполнима.
 */
const MARAT_ECHO_SCHEDULE: NPCSchedule = {
  id: 'schedule_marat_echo',
  npcId: 'marat_echo',
  entries: [
    { startHour: 0, endHour: 10, sceneId: 'river_pier', position: [2.5, 0, -5.0], activity: 'rest' },
    { startHour: 10, endHour: 16, sceneId: 'library_day', position: [1.0, 0, 1.5], activity: 'read' },
    { startHour: 16, endHour: 24, sceneId: 'river_pier', position: [2.5, 0, -5.0], activity: 'rest' },
  ],
};

/** Старик на скамье в парке (расширенный акт 3 — «Ржавые Ключи»). */
const PARK_OLD_MAN_SCHEDULE: NPCSchedule = {
  id: 'schedule_park_old_man',
  npcId: 'park_old_man',
  entries: [
    { startHour: 8, endHour: 22, sceneId: 'park_day', position: [0, 0, 0], activity: 'rest' },
  ],
};

/** Умирающий поэт — читальный зал библиотеки, за последним стеллажом. */
const DYING_POET_SCHEDULE: NPCSchedule = {
  id: 'schedule_dying_poet',
  npcId: 'dying_poet',
  entries: [
    { startHour: 9, endHour: 21, sceneId: 'library_day', position: [-1.0, 0, -3.8], activity: 'read' },
  ],
};

/** FIX (достижимость квеста dying_poet_last_letter): Елена — адресат
 *  последнего стиха поэта — существовала в реестре NPC, но без расписания
 *  и dialogueNodeId не появлялась в мире: цели find_poem_recipient /
 *  deliver_poem_to_recipient (npc_talked → poem_recipient_elena) были
 *  невыполнимы. Поэт направляет на «Болотную улицу» — улица ночью. */
const POEM_RECIPIENT_ELENA_SCHEDULE: NPCSchedule = {
  id: 'schedule_poem_recipient_elena',
  npcId: 'poem_recipient_elena',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'street_night', position: [-2.0, 0, 2.5], activity: 'rest' },
    { startHour: 6, endHour: 10, sceneId: 'street_night', position: [-2.0, 0, 2.5], activity: 'talk' },
    { startHour: 10, endHour: 16, sceneId: 'street_night', position: [-2.0, 0, 2.5], activity: 'work' },
    { startHour: 16, endHour: 22, sceneId: 'street_night', position: [-2.0, 0, 2.5], activity: 'talk' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [-2.0, 0, 2.5], activity: 'rest' },
  ],
};

/** FIX (аудит, этап 95): Виктория — хранительница ключей Хранилища гильдии.
 *  NPC существовала в реестре (EXPANSION_NPC_STUBS) со сплешем, диалогами и
 *  npcChange-эффектами из story, но без расписания не спавнилась НИ В ОДНОЙ
 *  сцене. Пост — серверная гильдии: стойка ключ-карт у левого стеллажа
 *  [-1.5,-2.5]; днём — обход вдоль стоек [0,1.5]; ночью — на посту.
 *  Координаты в границах пола 16×14 и вне капсул стоек-шкафов [±3,-1]. */
const VICTORIA_SCHEDULE: NPCSchedule = {
  id: 'schedule_victoria',
  npcId: 'victoria',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'guild_mainframe', position: [-1.5, 0, -2.5], activity: 'work' },
    { startHour: 6, endHour: 9, sceneId: 'guild_mainframe', position: [-1.5, 0, -2.5], activity: 'rest' },
    { startHour: 9, endHour: 13, sceneId: 'guild_mainframe', position: [0, 0, 1.5], activity: 'walk' },
    { startHour: 13, endHour: 14, sceneId: 'guild_mainframe', position: [-1.5, 0, -2.5], activity: 'rest' },
    { startHour: 14, endHour: 22, sceneId: 'guild_mainframe', position: [0, 0, 1.5], activity: 'work' },
    { startHour: 22, endHour: 24, sceneId: 'guild_mainframe', position: [-1.5, 0, -2.5], activity: 'work' },
  ],
};

/* ──────────────────────────────────────────────────────────────────────────
   EXPANSION STUB SCHEDULES — гиверы одиночных квестов (акт 3–4).
   FIX (reachability): NPC-заглушки существовали в реестре, но без расписаний
   не появлялись в сценах — их квесты (lost_shipment, blacksmith_special,
   guard_bribe_evidence, last_wish, watchers_shadow, poetry_duelist,
   forgotten_archive, bunker_signal, trade_route) были недостижимы.
   ────────────────────────────────────────────────────────────────────────── */

/** Торговец Борис — бродячий торговец: днём у парка, вечером в кафе. */
const MERCHANT_BORIS_SCHEDULE: NPCSchedule = {
  id: 'schedule_merchant_boris',
  npcId: 'merchant_boris',
  entries: [
    { startHour: 0, endHour: 8, sceneId: 'street_night', position: [2.0, 0, 1.5], activity: 'sleep' },
    { startHour: 8, endHour: 14, sceneId: 'park_day', position: [2.5, 0, -1.0], activity: 'talk' },
    { startHour: 14, endHour: 19, sceneId: 'street_night', position: [2.0, 0, 1.5], activity: 'work' },
    { startHour: 19, endHour: 24, sceneId: 'cafe_evening', position: [2.0, 0, -1.0], activity: 'rest' },
  ],
};

/** Информант Серёжа — осведомитель: тени рынка и ночной улицы. */
const INFORMANT_SERYOZHA_SCHEDULE: NPCSchedule = {
  id: 'schedule_informant_seryozha',
  npcId: 'informant_seryozha',
  entries: [
    { startHour: 0, endHour: 9, sceneId: 'street_night', position: [1.0, 0, -1.5], activity: 'rest' },
    { startHour: 9, endHour: 14, sceneId: 'cafe_evening', position: [1.65, 0, 0.75], activity: 'talk' },
    { startHour: 14, endHour: 18, sceneId: 'park_day', position: [-2.5, 0, 0.5], activity: 'walk' },
    { startHour: 18, endHour: 24, sceneId: 'street_night', position: [1.0, 0, -1.5], activity: 'talk' },
  ],
};

/** Капитан Гарольд — ночные обходы города, дневная служба при казарме. */
const CAPTAIN_GAROLD_SCHEDULE: NPCSchedule = {
  id: 'schedule_captain_garold',
  npcId: 'captain_garold',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'street_night', position: [-1.0, 0, 2.5], activity: 'walk' },
    { startHour: 7, endHour: 12, sceneId: 'office_day', position: [2.0, 0, -1.0], activity: 'work' },
    { startHour: 12, endHour: 16, sceneId: 'street_night', position: [0.0, 0, -2.0], activity: 'walk' },
    { startHour: 16, endHour: 22, sceneId: 'office_day', position: [2.0, 0, -1.0], activity: 'work' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [-1.0, 0, 2.5], activity: 'walk' },
  ],
};

/** Кузнец Игнат — горн у заброшенного завода, вечерами — улица. */
const BLACKSMITH_IGNAT_SCHEDULE: NPCSchedule = {
  id: 'schedule_blacksmith_ignat',
  npcId: 'blacksmith_ignat',
  entries: [
    { startHour: 0, endHour: 8, sceneId: 'abandoned_factory', position: [-1.0, 0, 1.0], activity: 'sleep' },
    { startHour: 8, endHour: 18, sceneId: 'abandoned_factory', position: [-1.0, 0, 1.0], activity: 'work' },
    { startHour: 18, endHour: 22, sceneId: 'street_night', position: [1.5, 0, -0.5], activity: 'rest' },
    { startHour: 22, endHour: 24, sceneId: 'abandoned_factory', position: [-1.0, 0, 1.0], activity: 'rest' },
  ],
};

/** Умирающий старик — перекрёсток на окраине; сил ходить нет. */
const DYING_OLD_MAN_SCHEDULE: NPCSchedule = {
  id: 'schedule_dying_old_man',
  npcId: 'dying_old_man',
  entries: [
    { startHour: 0, endHour: 10, sceneId: 'street_night', position: [-2.0, 0, -3.0], activity: 'sleep' },
    { startHour: 10, endHour: 20, sceneId: 'street_night', position: [-2.0, 0, -3.0], activity: 'rest' },
    { startHour: 20, endHour: 24, sceneId: 'street_night', position: [-2.0, 0, -3.0], activity: 'sleep' },
  ],
};

/** Контакт из Сети — не показывается днём; шёпот в ночном переулке. */
const SURVEILLANCE_CONTACT_SCHEDULE: NPCSchedule = {
  id: 'schedule_surveillance_contact',
  npcId: 'surveillance_contact',
  entries: [
    { startHour: 0, endHour: 5, sceneId: 'street_night', position: [1.3, 0, -2.6], activity: 'talk' },
    { startHour: 5, endHour: 20, sceneId: 'street_night', position: [3.0, 0, -3.5], activity: 'sleep' },
    { startHour: 20, endHour: 24, sceneId: 'street_night', position: [1.3, 0, -2.6], activity: 'talk' },
  ],
};

/** Поэт Макс — площадь его сцена: толпа днём в парке, вечером на улице. */
const RIVAL_POET_MAX_SCHEDULE: NPCSchedule = {
  id: 'schedule_rival_poet_max',
  npcId: 'rival_poet_max',
  entries: [
    { startHour: 0, endHour: 9, sceneId: 'cafe_evening', position: [-2.35, 0, -2.0], activity: 'rest' },
    { startHour: 9, endHour: 15, sceneId: 'park_day', position: [1.2, 0, -2.0], activity: 'talk' },
    { startHour: 15, endHour: 20, sceneId: 'street_night', position: [0.0, 0, 2.0], activity: 'talk' },
    { startHour: 20, endHour: 24, sceneId: 'cafe_evening', position: [-2.35, 0, -2.0], activity: 'rest' },
  ],
};

/** Библиотекарь Фёдор — хранитель запрета: смена в библиотеке, ужин в кафе. */
const OLD_LIBRARIAN_FYODOR_SCHEDULE: NPCSchedule = {
  id: 'schedule_old_librarian_fyodor',
  npcId: 'old_librarian_fyodor',
  entries: [
    { startHour: 0, endHour: 9, sceneId: 'cafe_evening', position: [2.6, 0, 0.4], activity: 'sleep' },
    { startHour: 9, endHour: 19, sceneId: 'library_day', position: [1.5, 0, 1.0], activity: 'work' },
    { startHour: 19, endHour: 24, sceneId: 'cafe_evening', position: [2.6, 0, 0.4], activity: 'rest' },
  ],
};

/** Радист Катя — приёмник не выключается: вахта у кафе, прогулки у пирса. */
const RADIO_OPERATOR_KATYA_SCHEDULE: NPCSchedule = {
  id: 'schedule_radio_operator_katya',
  npcId: 'radio_operator_katya',
  entries: [
    { startHour: 0, endHour: 7, sceneId: 'river_pier', position: [-1.5, 0, -2.0], activity: 'rest' },
    { startHour: 7, endHour: 13, sceneId: 'cafe_evening', position: [-0.85, 0, 2.5], activity: 'talk' },
    { startHour: 13, endHour: 18, sceneId: 'river_pier', position: [-1.5, 0, -2.0], activity: 'work' },
    { startHour: 18, endHour: 24, sceneId: 'cafe_evening', position: [-0.85, 0, 2.5], activity: 'talk' },
  ],
};

/** Контрабандист Гриша — тропы живут ночью: улица после заката, завод днём. */
const SMUGGLER_GRISHA_SCHEDULE: NPCSchedule = {
  id: 'schedule_smuggler_grisha',
  npcId: 'smuggler_grisha',
  entries: [
    { startHour: 0, endHour: 6, sceneId: 'street_night', position: [2.0, 0, -1.0], activity: 'walk' },
    { startHour: 6, endHour: 12, sceneId: 'abandoned_factory', position: [2.5, 0, 1.0], activity: 'sleep' },
    { startHour: 12, endHour: 18, sceneId: 'abandoned_factory', position: [2.5, 0, 1.0], activity: 'work' },
    { startHour: 18, endHour: 22, sceneId: 'street_night', position: [2.0, 0, -1.0], activity: 'talk' },
    { startHour: 22, endHour: 24, sceneId: 'street_night', position: [3.0, 0, 1.0], activity: 'walk' },
  ],
};

/** Снабженец Общины — обмен у завода: медикаменты, запчасти, недоверие. */
const COMMUNITY_BUYER_SCHEDULE: NPCSchedule = {
  id: 'schedule_community_buyer',
  npcId: 'community_buyer',
  entries: [
    { startHour: 0, endHour: 9, sceneId: 'abandoned_factory', position: [-2.0, 0, 1.0], activity: 'sleep' },
    { startHour: 9, endHour: 17, sceneId: 'abandoned_factory', position: [-2.0, 0, 1.0], activity: 'talk' },
    { startHour: 17, endHour: 24, sceneId: 'cafe_evening', position: [2.6, 0, 0.2], activity: 'rest' },
  ],
};

/** Поставщик Союза — грузы на офисной стороне: контракты и гордость. */
const UNION_SUPPLIER_SCHEDULE: NPCSchedule = {
  id: 'schedule_union_supplier',
  npcId: 'union_supplier',
  entries: [
    { startHour: 0, endHour: 8, sceneId: 'office_day', position: [-1.5, 0, -1.0], activity: 'sleep' },
    { startHour: 8, endHour: 18, sceneId: 'office_day', position: [-1.5, 0, -1.0], activity: 'work' },
    { startHour: 18, endHour: 24, sceneId: 'street_night', position: [0.5, 0, 1.5], activity: 'rest' },
  ],
};

/* ─── All schedules (core 7 + expanded 5 + new 5 + stub givers 12) ─── */

export const NPC_SCHEDULES: NPCSchedule[] = [
  ALBERT_SCHEDULE,
  ZAREMA_SCHEDULE,
  CAFE_BARISTA_SCHEDULE,
  ALEXANDER_SCHEDULE,
  COLLEAGUE_SCHEDULE,
  MARIA_SCHEDULE,
  DMITRY_SCHEDULE,
  SOLNYSH_SCHEDULE,
  LYONYA_SCHEDULE,
  SERGEY_SCHEDULE,
  LENA_SCHEDULE,
  OLEG_SCHEDULE,
  KATE_SCHEDULE,
  MAXIM_SCHEDULE,
  ZEKA_SCHEDULE,
  ANYA_SCHEDULE,
  VIKTOR_SCHEDULE,
  KIRA_SCHEDULE,
  BORIS_SCHEDULE,
  TAMARA_SCHEDULE,
  GRISHA_SCHEDULE,
  TROFIM_SCHEDULE,
  BABA_ZINA_SCHEDULE,
  STREET_POET_SCHEDULE,
  GUILD_DEFECTOR_SCHEDULE,
  MARINA_SCHEDULE,
  FACTORY_FOREMAN_SCHEDULE,
  MARAT_ECHO_SCHEDULE,
  PARK_OLD_MAN_SCHEDULE,
  DYING_POET_SCHEDULE,
  POEM_RECIPIENT_ELENA_SCHEDULE,
  VICTORIA_SCHEDULE,
  MERCHANT_BORIS_SCHEDULE,
  INFORMANT_SERYOZHA_SCHEDULE,
  CAPTAIN_GAROLD_SCHEDULE,
  BLACKSMITH_IGNAT_SCHEDULE,
  DYING_OLD_MAN_SCHEDULE,
  SURVEILLANCE_CONTACT_SCHEDULE,
  RIVAL_POET_MAX_SCHEDULE,
  OLD_LIBRARIAN_FYODOR_SCHEDULE,
  RADIO_OPERATOR_KATYA_SCHEDULE,
  SMUGGLER_GRISHA_SCHEDULE,
  COMMUNITY_BUYER_SCHEDULE,
  UNION_SUPPLIER_SCHEDULE,
  ...CHK_NPC_SCHEDULES,
];

/**
 * All NPC schedules keyed by NPC ID.
 * Convenience lookup for quick access.
 */
export const NPC_SCHEDULES_MAP: Record<string, NPCSchedule> = Object.fromEntries(
  NPC_SCHEDULES.map((s) => [s.npcId, s]),
);

/* ─── Act-conditional schedule overrides ─── */
/* These replace the base schedule when story conditions are met.
 * The ScheduleEngine checks these overrides before falling back to base. */

export const ACT_SCHEDULE_OVERRIDES: ActScheduleOverride[] = [
  /* ── Act 1: keep the cafe staffed while the player returns with Victoria's chip ──
   * The main story reaches the cafe at 21:00, but exploration time continues to
   * advance. Once Victoria has handed over the chip, the barista remains available
   * through the late-night story window instead of leaving at 22:00.
   */
  {
    id: 'override_barista_act1_chip_return',
    npcId: 'cafe_barista',
    minAct: 1,
    maxAct: 1,
    requiredFlags: ['accepted_maria_chip'],
    // Once the chip is accepted, keep the barista reachable regardless of
    // how long the player explores before returning to the cafe.
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'cafe_evening', position: [-2.95, 0, -4.0], activity: 'work' },
    ],
  },

  /* ── Act 1: Alexander stays for the summoned guild briefing ──
   * The summons is the story gate, not a real-world closing time. Keep the
   * main quest giver in the office until midnight if the player takes longer.
   */
  {
    id: 'override_alexander_act1_guild_summons',
    npcId: 'office_alexander',
    minAct: 1,
    maxAct: 1,
    requiredFlags: ['guild_summons_received'],
    // The summons suspends Alexander's ordinary timetable until Act 1 ends.
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'office_day', position: [4.0, 0, -1.5], activity: 'talk' },
    ],
  },

  /* ── Act 1: Albert waits at the cafe for the Friday-to-Network bridge ──
   * Once the Friday poem is written, the cafe scene must remain reachable even
   * if the player spends several in-game hours exploring first.
   */
  {
    id: 'override_albert_act1_friday_bridge',
    npcId: 'albert',
    minAct: 1,
    maxAct: 1,
    requiredFlags: ['friday_spleen_written'],
    excludedFlags: ['friday_albert_bridge_heard'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'cafe_evening', position: [-3.5, 0, -3.15], activity: 'talk' },
    ],
  },

  /* ── Act 1: Maria remains on the night street until the chip conversation is complete ──
   * The evening transition starts the night-city chapter; keep its key encounter
   * reachable even if the player explores for several in-game hours first.
   */
  {
    id: 'override_maria_act1_night_city_call',
    npcId: 'maria',
    minAct: 1,
    maxAct: 1,
    requiredFlags: ['night_city_call_started'],
    excludedFlags: ['maria_connection_done'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'street_night', position: [-3.0, 0, 2.0], activity: 'walk' },
    ],
  },

  /* ── Act 2: Albert remains at the cafe for the opening Network briefing ──
   * The transition routes through the cafe before the player searches for Maria.
   * Keep Albert physically present even if the player reaches Act 2 after midnight.
   */
  {
    id: 'override_albert_act2_opening_briefing',
    npcId: 'albert',
    minAct: 2,
    requiredFlags: ['act2_started'],
    excludedFlags: ['act2_maria_search_active'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'cafe_evening', position: [-3.5, 0, -3.15], activity: 'talk' },
    ],
  },

  /* ── Act 2: Maria remains reachable during the Network introduction ──
   * Act 1's chip conversation may already be complete, so its night-street
   * override no longer applies. Keep Maria on the street until initiation ends.
   */
  {
    id: 'override_maria_act2_network_introduction',
    npcId: 'maria',
    minAct: 2,
    requiredFlags: ['act2_started'],
    excludedFlags: ['network_member'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'street_night', position: [-3.0, 0, 2.0], activity: 'walk' },
    ],
  },

  /* ── Act 3: Zarema arrested → held in guild detention (until rescued) ── */
  {
    id: 'override_zarema_act3_captured',
    npcId: 'zarema',
    minAct: 3,
    requiredFlags: ['zarema_arrested'],
    excludedFlags: ['zarema_rescued'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'office_day', position: [4.5, 0, -4.0], activity: 'rest' },
    ],
  },

  /* ── Act 3: Maria is more active in the streets, less hiding ── */
  {
    id: 'override_maria_act3',
    npcId: 'maria',
    minAct: 3,
    entries: [
      { startHour: 0, endHour: 6, sceneId: 'street_night', position: [-2.0, 0, 1.0], activity: 'walk' },
      { startHour: 6, endHour: 10, sceneId: 'cafe_evening', position: [-2.85, 0, 2.65], activity: 'talk' },
      { startHour: 10, endHour: 14, sceneId: 'office_day', position: [2.0, 0, 1.0], activity: 'work' },
      { startHour: 14, endHour: 18, sceneId: 'abandoned_factory', position: [1.0, 0, -1.0], activity: 'work' },
      { startHour: 18, endHour: 22, sceneId: 'street_night', position: [-3.0, 0, 2.0], activity: 'walk' },
      { startHour: 22, endHour: 24, sceneId: 'rooftop_edge', position: [0.0, 0, -2.0], activity: 'rest' },
    ],
  },

  /* ── Act 3: Dmitry defected → hangs out in the factory with the resistance ── */
  {
    id: 'override_dmitry_act3_defected',
    npcId: 'office_dmitry',
    minAct: 3,
    requiredCompletedQuests: ['dmitry_defection'],
    entries: [
      { startHour: 0, endHour: 6, sceneId: 'abandoned_factory', position: [-1.0, 0, 2.0], activity: 'sleep' },
      { startHour: 6, endHour: 8, sceneId: 'abandoned_factory', position: [0.5, 0, 1.5], activity: 'work' },
      { startHour: 8, endHour: 12, sceneId: 'cafe_evening', position: [-2.0, 0, 0.5], activity: 'talk' },
      { startHour: 12, endHour: 18, sceneId: 'abandoned_factory', position: [0.5, 0, 1.0], activity: 'work' },
      { startHour: 18, endHour: 22, sceneId: 'street_night', position: [-2.0, 0, 0.0], activity: 'walk' },
      { startHour: 22, endHour: 24, sceneId: 'abandoned_factory', position: [-1.0, 0, 2.0], activity: 'rest' },
    ],
  },

  /* ── Act 4: Alexander is under pressure → stays late at office ── */
  {
    id: 'override_alexander_act4',
    npcId: 'office_alexander',
    minAct: 4,
    entries: [
      { startHour: 0, endHour: 4, sceneId: 'office_day', position: [3.5, 0, -1.0], activity: 'work' },
      { startHour: 4, endHour: 7, sceneId: 'street_night', position: [2.0, 0, -1.0], activity: 'walk' },
      { startHour: 7, endHour: 8, sceneId: 'home_evening', position: [-1.0, 0, 0.5], activity: 'rest' },
      { startHour: 8, endHour: 22, sceneId: 'office_day', position: [3.5, 0, -1.0], activity: 'work' },
      { startHour: 22, endHour: 24, sceneId: 'cafe_evening', position: [1.5, 0, -1.0], activity: 'talk' },
    ],
  },

  /* ── Act 4: Lena goes full resistance → rarely at home ── */
  {
    id: 'override_lena_act4',
    npcId: 'lena',
    minAct: 4,
    entries: [
      { startHour: 0, endHour: 6, sceneId: 'abandoned_factory', position: [0, 0, 2.2], activity: 'work' },
      { startHour: 6, endHour: 8, sceneId: 'street_night', position: [-1.5, 0, 1.0], activity: 'walk' },
      { startHour: 8, endHour: 12, sceneId: 'abandoned_factory', position: [1.0, 0, 2.0], activity: 'work' },
      { startHour: 12, endHour: 14, sceneId: 'cafe_evening', position: [-1.0, 0, 2.4], activity: 'talk' },
      { startHour: 14, endHour: 18, sceneId: 'office_day', position: [2.5, 0, 1.0], activity: 'work' },
      { startHour: 18, endHour: 24, sceneId: 'abandoned_factory', position: [0, 0, 2.2], activity: 'work' },
    ],
  },

  /* ── Act 4: Albert joins the resistance meetings ── */
  {
    id: 'override_albert_act4',
    npcId: 'albert',
    minAct: 4,
    entries: [
      { startHour: 0, endHour: 7, sceneId: 'zarema_albert_room', position: [-1.5, 0, 1.0], activity: 'sleep' },
      { startHour: 7, endHour: 9, sceneId: 'cafe_evening', position: [-3.5, 0, -3.15], activity: 'read' },
      { startHour: 9, endHour: 14, sceneId: 'abandoned_factory', position: [-1.0, 0, 2.2], activity: 'talk' },
      { startHour: 14, endHour: 18, sceneId: 'library_day', position: [1.5, 0, -0.55], activity: 'read' },
      { startHour: 18, endHour: 22, sceneId: 'abandoned_factory', position: [-1.0, 0, 2.2], activity: 'talk' },
      { startHour: 22, endHour: 24, sceneId: 'street_night', position: [1.0, 0, -2.0], activity: 'walk' },
    ],
  },

  /* ── Act 2: Sergey winter night patrol on street_winter (full schedule replacement) ── */
  {
    id: 'override_sergey_act2_winter_patrol',
    npcId: 'sergey',
    minAct: 2,
    excludedFlags: ['act2_complete'],
    entries: [
      { startHour: 0, endHour: 6, sceneId: 'street_winter', position: [1.8, 0, -2.0], activity: 'walk' },
      { startHour: 6, endHour: 7, sceneId: 'street_night', position: [0, 0, -1.0], activity: 'walk' },
      { startHour: 7, endHour: 13, sceneId: 'home_evening', position: [1.0, 0, 1.0], activity: 'sleep' },
      { startHour: 13, endHour: 14, sceneId: 'cafe_evening', position: [0.5, 0, 0.5], activity: 'rest' },
      { startHour: 14, endHour: 18, sceneId: 'office_day', position: [2.5, 0, -1.0], activity: 'work' },
      { startHour: 18, endHour: 20, sceneId: 'abandoned_factory', position: [1.5, 0, -0.5], activity: 'work' },
      { startHour: 20, endHour: 24, sceneId: 'street_winter', position: [1.8, 0, -2.0], activity: 'walk' },
    ],
  },

  /* ── Act 5: Sergey defends the vault → always at office ── */
  {
    id: 'override_sergey_act5',
    npcId: 'sergey',
    minAct: 5,
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'office_day', position: [2.5, 0, -1.0], activity: 'work' },
    ],
  },

  /* ── Act 3+: CHK on crisis duty — forest sanctuary 24/7 ── */
  {
    id: 'override_chk_ru_sanctuary',
    npcId: 'chk_ru',
    minAct: 3,
    requiredFlags: ['tolpa_sanctuary_active'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'chk_forest_zorge', position: [-1.8, 0, 0.5], activity: 'talk' },
    ],
  },
  {
    id: 'override_chk_based_sanctuary',
    npcId: 'chk_based',
    minAct: 3,
    requiredFlags: ['tolpa_sanctuary_active'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'chk_forest_zorge', position: [1.5, 0, 1.2], activity: 'talk' },
    ],
  },
  {
    id: 'override_chk_smert_sanctuary',
    npcId: 'chk_smert',
    minAct: 3,
    requiredFlags: ['tolpa_sanctuary_active'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'chk_forest_zorge', position: [0.3, 0, -1.8], activity: 'read' },
    ],
  },
  {
    id: 'override_chk_stalker_sanctuary',
    npcId: 'chk_stalker',
    minAct: 3,
    requiredFlags: ['tolpa_sanctuary_active'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'chk_forest_zorge', position: [-2.5, 0, -2.0], activity: 'walk' },
    ],
  },
  {
    id: 'override_chk_elis_sanctuary',
    npcId: 'chk_elis',
    minAct: 3,
    requiredFlags: ['tolpa_sanctuary_active'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'chk_forest_zorge', position: [-1.4, 0, -1.0], activity: 'talk' },
    ],
  },

  /* ── Act 6: Жека на крыше завода — разведка перед штурмом ── */
  {
    id: 'override_zeka_act6_factory_roof',
    npcId: 'zeka',
    minAct: 6,
    requiredFlags: ['zeka_trusted'],
    excludedFlags: ['factory_roof_scouted'],
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'factory_roof', position: [0, 0, -2.0], activity: 'rest' },
    ],
  },

  /* ── Act 2: Zarema waits at street bench for samizdat handoff ── */
  {
    id: 'override_zarema_samizdat_offer',
    npcId: 'zarema',
    minAct: 2,
    excludedFlags: ['street_samizdat_received'],
    entries: [
      { startHour: 0, endHour: 6, sceneId: 'zarema_albert_room', position: [1.5, 0, 1.0], activity: 'sleep' },
      { startHour: 6, endHour: 7, sceneId: 'zarema_albert_room', position: [1.5, 0, 1.0], activity: 'rest' },
      { startHour: 7, endHour: 10, sceneId: 'home_evening', position: [1.5, 0, 2.0], activity: 'work' },
      { startHour: 10, endHour: 11, sceneId: 'volodka_corridor', position: [-0.5, 0, 2.5], activity: 'walk' },
      { startHour: 11, endHour: 13, sceneId: 'cafe_evening', position: [1.2, 0, 0.9], activity: 'talk' },
      { startHour: 13, endHour: 16, sceneId: 'park_day', position: [-1.0, 0, 3.0], activity: 'walk' },
      { startHour: 16, endHour: 18, sceneId: 'library_day', position: [2.0, 0, -0.6], activity: 'read' },
      { startHour: 18, endHour: 20, sceneId: 'home_evening', position: [1.5, 0, 2.0], activity: 'work' },
      { startHour: 20, endHour: 23, sceneId: 'street_night', position: [-1.5, 0, 0.5], activity: 'walk' },
      { startHour: 23, endHour: 24, sceneId: 'zarema_albert_room', position: [1.5, 0, 1.0], activity: 'rest' },
    ],
  },

  /* ── Act 1: colleague stays at the guild lobby for the incident briefing ──
   * The night-city route reaches the guild after 21:00. Keep the colleague
   * at the office turnstile for that story beat instead of sending him home.
   */
  {
    id: 'override_colleague_act1_guild_summons',
    npcId: 'office_colleague',
    minAct: 1,
    maxAct: 1,
    requiredFlags: ['guild_summons_received'],
    // Keep the colleague at the turnstile for the full summoned briefing window.
    entries: [
      { startHour: 0, endHour: 24, sceneId: 'office_day', position: [1.1, 0, 1.0], activity: 'talk' },
    ],
  },

  /* ── Act 2: Colleague on relay duty near server room ── */
  {
    id: 'override_colleague_relay_waiting',
    npcId: 'office_colleague',
    minAct: 2,
    requiredFlags: ['cafe_relay_envelope_taken'],
    excludedFlags: ['cafe_relay_envelope_delivered'],
    entries: [
      { startHour: 0, endHour: 7, sceneId: 'volodka_corridor', position: [-0.8, 0, 0.5], activity: 'sleep' },
      { startHour: 7, endHour: 8, sceneId: 'volodka_corridor', position: [-0.6, 0, -2.0], activity: 'walk' },
      { startHour: 8, endHour: 20, sceneId: 'office_day', position: [2.5, 0, -1.5], activity: 'work' },
      { startHour: 20, endHour: 22, sceneId: 'cafe_evening', position: [0.3, 0, 0.9], activity: 'talk' },
      { startHour: 22, endHour: 24, sceneId: 'volodka_corridor', position: [-0.8, 0, -1.0], activity: 'rest' },
    ],
  },

  /* ── Act 2: Albert on night watch relay — holds cafe for debrief ── */
  {
    id: 'override_albert_night_watch',
    npcId: 'albert',
    minAct: 2,
    requiredFlags: ['act2_night_city_watch_active'],
    excludedFlags: ['night_city_watch_reported'],
    entries: [
      { startHour: 0, endHour: 7, sceneId: 'zarema_albert_room', position: [-1.5, 0, 1.0], activity: 'sleep' },
      { startHour: 7, endHour: 9, sceneId: 'cafe_evening', position: [-3.5, 0, -3.15], activity: 'read' },
      { startHour: 9, endHour: 18, sceneId: 'cafe_evening', position: [-3.5, 0, -3.15], activity: 'talk' },
      { startHour: 18, endHour: 24, sceneId: 'cafe_evening', position: [-3.5, 0, -3.15], activity: 'talk' },
    ],
  },

  /* ── Act 4: Виктория перед уходом под прикрытие — вечера у дверей кафе ──.
   * FIX (аудит, этап 95): зеркало story-узла act4_exp_victoria_sacrifice_prep
   * (sceneId: cafe_evening — «Виктория стоит в дверях кафе»). До получения
   * пароля (victoria_password_received из act4_exp_victoria_last_words) она
   * по вечерам появляется в кафе — с 19:00 до 23:00, у двери [-1.2, 3.2].
   * После — только серверная гильдии (базовое расписание). */
  {
    id: 'override_victoria_act4_cafe_farewell',
    npcId: 'victoria',
    minAct: 4,
    excludedFlags: ['victoria_password_received'],
    entries: [
      { startHour: 0, endHour: 12, sceneId: 'guild_mainframe', position: [-1.5, 0, -2.5], activity: 'work' },
      { startHour: 12, endHour: 16, sceneId: 'guild_mainframe', position: [0, 0, 1.5], activity: 'work' },
      { startHour: 16, endHour: 19, sceneId: 'guild_mainframe', position: [-1.5, 0, -2.5], activity: 'rest' },
      { startHour: 19, endHour: 23, sceneId: 'cafe_evening', position: [-1.2, 0, 3.2], activity: 'talk' },
      { startHour: 23, endHour: 24, sceneId: 'guild_mainframe', position: [-1.5, 0, -2.5], activity: 'work' },
    ],
  },
];
