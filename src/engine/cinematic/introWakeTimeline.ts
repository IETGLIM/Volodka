/**
 * Opening handoff after the authored trailer.
 *
 * Volodka is already at the workstation. The old bed → rise → dismount →
 * walk → sit sequence is intentionally gone: it contradicted the film and
 * delayed player agency with an unrelated domestic animation.
 */
import { Vector3 } from 'three';
import { CHAIR_FACING_DESK_YAW, CHAIR_POSITION, DESK_EXPLORATION_CAM } from '@/engine/wakeup/wakeUpCinematic';
import type { CinematicTimelineDef } from './cinematicTimelineTypes';

const HERO_POSITION: [number, number, number] = [
  CHAIR_POSITION.x,
  CHAIR_POSITION.y,
  CHAIR_POSITION.z,
];

const WIDE_CAMERA = {
  position: [1.28, 1.62, 0.24] as [number, number, number],
  lookAt: [0, 1.22, -1.15] as [number, number, number],
  fov: 47,
  duration: 2.6,
};

const CLOSE_CAMERA = {
  position: [0.68, 1.56, 0.18] as [number, number, number],
  lookAt: [0, 1.42, -1.15] as [number, number, number],
  fov: 34,
  duration: 3.0,
};

/** First frame of the handoff; aligned with the seated workstation actor. */
export const INTRO_FILM_CAMERA_START = {
  position: new Vector3(...WIDE_CAMERA.position),
  lookAt: new Vector3(...WIDE_CAMERA.lookAt),
  fov: WIDE_CAMERA.fov,
};

function seatedWorkPhase(
  id: string,
  duration: number,
  headRotation: [number, number, number],
  camera: CinematicTimelineDef['phases'][number]['camera'],
  overlayText: string,
  audioCue?: 'notify' | 'mystery',
) {
  return {
    id,
    duration,
    actor: {
      mode: 'in_place' as const,
      clip: 'working',
      keyframes: [
        { t: 0, position: [...HERO_POSITION] as [number, number, number], facingY: CHAIR_FACING_DESK_YAW, headRotation },
        { t: 1, position: [...HERO_POSITION] as [number, number, number], facingY: CHAIR_FACING_DESK_YAW, headRotation: [0, 0, 0] as [number, number, number] },
      ],
    },
    camera,
    overlay: {
      text: overlayText,
      type: 'story_moment' as const,
      letterboxStyle: 'thin' as const,
      fadeInMs: 320,
    },
    ...(audioCue ? { audioCue } : {}),
  };
}

export const INTRO_WAKE_TIMELINE: CinematicTimelineDef = {
  // Keep the stable event ID so existing gameplay orchestration and saves
  // continue to receive the same one-time intro completion signal.
  id: 'intro_wakeup',
  fallbackMs: 11_000,
  phases: [
    seatedWorkPhase(
      'signal',
      2.6,
      [0.02, -0.04, 0],
      { mode: 'hold', at: WIDE_CAMERA },
      'Стук оборвался. Монитор остался включён.',
      'mystery',
    ),
    seatedWorkPhase(
      'response',
      3.0,
      [0.04, 0.12, 0],
      { mode: 'waypoint', from: WIDE_CAMERA, to: CLOSE_CAMERA },
      '«Ты успел». И больше ни слова.',
      'notify',
    ),
    seatedWorkPhase(
      'handoff',
      2.2,
      [0, -0.08, 0],
      {
        mode: 'handoff',
        target: {
          position: [DESK_EXPLORATION_CAM.position.x, DESK_EXPLORATION_CAM.position.y, DESK_EXPLORATION_CAM.position.z],
          lookAt: [DESK_EXPLORATION_CAM.lookAt.x, DESK_EXPLORATION_CAM.lookAt.y, DESK_EXPLORATION_CAM.lookAt.z],
          fov: DESK_EXPLORATION_CAM.fov,
          duration: 2.2,
        },
      },
      'Теперь решаешь ты.',
    ),
  ],
};
