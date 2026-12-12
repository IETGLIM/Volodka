import { describe, expect, it } from 'vitest';
import { SCENE_DEFINITIONS } from '@/config/sceneDefinitions';
import { PLAYER_RADIUS } from '@/engine/player/playerConstants';
import {
  CHAIR_FACING_DESK_YAW,
  CHAIR_POSITION,
  WORKSTATION_EXPLORATION_POSITION,
} from '@/engine/wakeup/wakeUpCinematic';
import { INTRO_FILM_CAMERA_START, INTRO_WAKE_TIMELINE } from './introWakeTimeline';

describe('introWakeTimeline — cinematic workstation handoff', () => {
  it('keeps the opening at the workstation and exits the chair only during handoff', () => {
    expect(INTRO_WAKE_TIMELINE.phases.map((phase) => phase.id)).toEqual([
      'signal',
      'response',
      'handoff',
    ]);
  });

  it('places the retargeted pelvis on the chair while the feet anchor stays on the floor', () => {
    expect(CHAIR_POSITION.y).toBeCloseTo(0.01, 3);
    expect(CHAIR_POSITION.z).toBeCloseTo(-2.03, 2);
    // Sitting.glb Hips offset after source Root conversion is +0.33m in world Z.
    expect(CHAIR_POSITION.z + 0.33).toBeCloseTo(-1.7, 2);
  });

  it('holds the seated workstation pose until the final authored chair exit', () => {
    for (const phase of INTRO_WAKE_TIMELINE.phases.slice(0, 2)) {
      expect(phase.actor.mode).toBe('in_place');
      if (phase.actor.mode !== 'in_place') continue;
      expect(phase.actor.clip).toBe('sitting');
      expect(phase.actor.keyframes).toHaveLength(2);
      for (const key of phase.actor.keyframes) {
        expect(key.position).toEqual([CHAIR_POSITION.x, CHAIR_POSITION.y, CHAIR_POSITION.z]);
        expect(key.facingY).toBeCloseTo(CHAIR_FACING_DESK_YAW, 5);
      }
    }

    const handoff = INTRO_WAKE_TIMELINE.phases.find((phase) => phase.id === 'handoff');
    expect(handoff?.actor.mode).toBe('in_place');
    if (handoff?.actor.mode !== 'in_place') return;
    expect(handoff.actor.clip).toBe('walking');
    expect(handoff.actor.keyframes[0].position).toEqual([
      CHAIR_POSITION.x,
      CHAIR_POSITION.y,
      CHAIR_POSITION.z,
    ]);
    expect(handoff.actor.keyframes.at(-1)?.position).toEqual([
      WORKSTATION_EXPLORATION_POSITION.x,
      WORKSTATION_EXPLORATION_POSITION.y,
      WORKSTATION_EXPLORATION_POSITION.z,
    ]);
    expect(handoff.actor.keyframes.at(-1)?.facingY).toBeCloseTo(CHAIR_FACING_DESK_YAW, 5);
  });

  it('places the playable root outside every room furniture collider with capsule clearance', () => {
    const spawn = WORKSTATION_EXPLORATION_POSITION;
    const room = SCENE_DEFINITIONS.volodka_room;
    const clearance = PLAYER_RADIUS + 0.1;

    for (const obstacle of room.obstacles ?? []) {
      if (obstacle.type !== 'cuboidObstacle') continue;
      const dx = Math.max(Math.abs(spawn.x - obstacle.position[0]) - obstacle.size[0], 0);
      const dz = Math.max(Math.abs(spawn.z - obstacle.position[2]) - obstacle.size[2], 0);
      expect(
        Math.hypot(dx, dz),
        `Workstation spawn must clear obstacle at ${obstacle.position.join(',')}`,
      ).toBeGreaterThan(clearance);
    }
  });

  it('starts the camera on the seated hero rather than the bed', () => {
    expect(INTRO_FILM_CAMERA_START.position.y).toBeGreaterThan(1);
    expect(INTRO_FILM_CAMERA_START.lookAt.z).toBeCloseTo(-1.7, 1);
    expect(INTRO_FILM_CAMERA_START.lookAt.x).toBeCloseTo(CHAIR_POSITION.x, 2);
  });

  it('uses a short 7.8-second handoff instead of a 25-second domestic sequence', () => {
    const total = INTRO_WAKE_TIMELINE.phases.reduce((sum, phase) => sum + phase.duration, 0);
    expect(total).toBeCloseTo(7.8, 5);
    expect(INTRO_WAKE_TIMELINE.fallbackMs).toBeLessThan(12_000);
  });

  it('preserves the stable orchestration ID for one-time intro completion', () => {
    expect(INTRO_WAKE_TIMELINE.id).toBe('intro_wakeup');
  });
});
