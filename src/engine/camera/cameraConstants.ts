/* ─── Follow-camera tuning constants (shared by strategies) ─── */

import type { SceneId } from '@/shared/types/game';
import { getSceneConfig } from '@/config/scenes';

/**
 * Max Payne–style over-the-shoulder chase distance.
 * Slightly tighter than classic orbit so the shoulder bias reads clearly.
 */
export const OTS_DEFAULT_DISTANCE = 2.35;
export const DEFAULT_DISTANCE = OTS_DEFAULT_DISTANCE;
export const MIN_DISTANCE = 1.1;
export const MAX_DISTANCE = 15.0;

/**
 * Lateral shoulder bias (m) along camera-right before collision.
 * Positive = over the character's right shoulder (OTS).
 */
export const SHOULDER_OFFSET_X = 0.45;

/**
 * Soft auto-follow (camera yaw lerps behind body while moving).
 * Enabled for action-adventure locomotion: orbit remains player-controlled,
 * then the camera eases behind the character's travel direction after look
 * input ends. This avoids permanent side-on/back-facing traversal.
 */
export const EXPLORATION_SOFT_AUTO_FOLLOW = true;

/** First-person exploration — disabled; third-person OTS is the default. */
export const FIRST_PERSON_ENABLED = false;
export const FIRST_PERSON_EYE_HEIGHT = 1.62;
export const FIRST_PERSON_FOV = 74;
export const FIRST_PERSON_FOV_MIN = 55;
export const FIRST_PERSON_FOV_MAX = 90;

/** Multiplicative wheel zoom — higher = faster pinch toward the character's back. */
export const ZOOM_WHEEL_EXP = 0.011;
/** Minimum per-tick distance change (m) so trackpads still feel responsive. */
export const ZOOM_WHEEL_MIN_STEP = 0.12;
/** Spring snap strength after wheel input (0–1, applied once per frame until decay). */
export const ZOOM_SPRING_SNAP = 0.74;
/** Smooth zoom interpolation speed (higher = faster settle). */
export const ZOOM_SMOOTH_SPEED = 6.0;
/** Camera lag/interpolation factor (0.05 = heavy lag, 0.15 = responsive). */
export const CAMERA_LAG_FACTOR = 0.08;
/** Camera rotation inertia decay (higher = faster stop). */
export const CAMERA_INERTIA_DECAY = 5.5;
/** Camera rotation inertia gain (how much velocity builds per mouse delta).
 *  FIX v4.48.15: 0.6 → 0.35 — репорт «камера работает странно в связке с
 *  управлением»: после отпускания ЛКМ камера продолжала доворачивать заметно
 *  дольше, чем ожидал игрок (инерция вместо остановки). */
export const CAMERA_INERTIA_GAIN = 0.35;
export const LOOK_HEIGHT = 1.32;
export const WALL_MARGIN = 0.25;

export const AUTO_FOLLOW_SPEED = 4.05;
export const AUTO_FOLLOW_IDLE_THRESHOLD = 0.24;
export const AUTO_FOLLOW_MIN_YAW_DELTA = 0.035;
export const AUTO_FOLLOW_RETURN_SPEED = 2.1;

export const NPC_INTERACTION_DISTANCE = 2.0;
export const DISTANCE_LERP_SPEED = 2.45;
export const DIALOGUE_EXIT_LERP_SPEED = 4.85;
export const BREATHING_BOB_AMPLITUDE = 0.005;
export const BREATHING_BOB_SPEED = Math.PI;
/** FIX v4.48.15: 0.38 → 0.30 — взгляд всё меньше «уплывает» по ходу движения
 *  (look-ahead в тесной комнате 5×7 читался как камера, живущая своей жизнью). */
export const LOOK_AHEAD_STRENGTH = 0.30;
export const LOOK_AHEAD_LERP_SPEED = 5.15;
/** Crouch camera height offset (m) — camera lowers when crouching. */
export const CROUCH_CAMERA_HEIGHT_OFFSET = -0.55;
/** Block camera height offset (m) — camera lowers slightly when blocking. */
export const BLOCK_CAMERA_HEIGHT_OFFSET = -0.15;
export const INDOOR_FOV = 52;
export const OUTDOOR_FOV = 73;
export const FOV_TRANSITION_SPEED = 3.25;

export const CINEMATIC_FREEZE_TIMEOUT = 2.0;

export const INTRO_WAKE_DURATION = 3.0;
export const INTRO_WAKE_START_DISTANCE = 1.2;
export const INTRO_WAKE_END_DISTANCE = DEFAULT_DISTANCE;

/** Poem-reading ritual — slow dolly toward Volodka (third-person hold). */
export const POEM_READING_DURATION = 4.0;
export const POEM_READING_START_DISTANCE = 2.4;
export const POEM_READING_END_DISTANCE = 0.85;
export const POEM_READING_START_PITCH = 0.22;
export const POEM_READING_END_PITCH = 0.12;

const INDOOR_SCENES: Set<SceneId> = new Set([
  'volodka_room',
  'volodka_corridor',
  'home_evening',
  'cafe_evening',
  'office_day',
  'library_day',
  'library_basement',
  'abandoned_factory',
  'factory_basement',
  'guild_mainframe',
  'zarema_albert_room',
  'zarema_room',
  'albert_backroom',
  'underground_bunker',
  'solnysh_room',
]);

function getViewportCameraProfile(): { isTouch: boolean; isPortrait: boolean; isCompact: boolean } {
  if (typeof window === 'undefined') {
    return { isTouch: false, isPortrait: false, isCompact: false };
  }
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const isTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return {
    isTouch,
    isPortrait: width / height < 0.82,
    isCompact: Math.min(width, height) < 520,
  };
}

/** Scene-size-aware follow distance, with a modest portrait/touch framing allowance. */
export function getSceneDefaultDistance(sceneId: SceneId): number {
  const config = getSceneConfig(sceneId);
  const [width, depth] = config.size;
  const area = width * depth;
  // Keep the hero and nearby interactables legible in compact interiors;
  // widen progressively only when the playable footprint can support it.
  const baseDistance = area <= 16 ? 2.35 : area <= 36 ? 2.5 : area <= 64 ? 3.8 : 5.2;
  const viewport = getViewportCameraProfile();
  const framingScale = viewport.isTouch
    ? (viewport.isPortrait ? 1.1 : viewport.isCompact ? 1.04 : 1.0)
    : 1.0;
  return Math.max(MIN_DISTANCE, Math.min(MAX_DISTANCE, baseDistance * framingScale));
}

/** Shoulder framing adapts to available room: a wide OTS offset in open areas
 * clips against nearby walls and hides usable floor space in compact interiors. */
export function getSceneShoulderOffset(sceneId: SceneId): number {
  const [width, , depth] = getSceneConfig(sceneId).size;
  const area = width * depth;
  if (area <= 36) return 0.18;
  if (area <= 64) return 0.28;
  return SHOULDER_OFFSET_X;
}

/** Scene FOV adapts to portrait touch screens without changing desktop framing. */
export function getSceneSpecificFov(sceneId: SceneId): number {
  const baseFov = INDOOR_SCENES.has(sceneId) ? INDOOR_FOV : OUTDOOR_FOV;
  const viewport = getViewportCameraProfile();
  if (!viewport.isTouch) return baseFov;
  return Math.min(82, baseFov + (viewport.isPortrait ? 7 : viewport.isCompact ? 3 : 1.5));
}

/** Camera drag sensitivity tuned for touch screens, especially compact portrait phones. */
export function getTouchCameraSensitivityScale(): number {
  const viewport = getViewportCameraProfile();
  if (!viewport.isTouch) return 1.5;
  if (viewport.isPortrait && viewport.isCompact) return 1.8;
  return viewport.isPortrait ? 1.65 : 1.5;
}
