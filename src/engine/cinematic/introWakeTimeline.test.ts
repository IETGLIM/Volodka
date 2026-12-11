import { describe, expect, it } from 'vitest';
import { CHAIR_FACING_DESK_YAW, CHAIR_POSITION } from '@/engine/wakeup/wakeUpCinematic';
import { INTRO_FILM_CAMERA_START, INTRO_WAKE_TIMELINE } from './introWakeTimeline';

describe('introWakeTimeline — cinematic workstation handoff', () => {
  it('contains no bed, rise, dismount, standing or walking phases', () => {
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

  it('keeps the actor at the canonical workstation anchor in every keyframe', () => {
    for (const phase of INTRO_WAKE_TIMELINE.phases) {
      expect(phase.actor.mode).toBe('in_place');
      if (phase.actor.mode !== 'in_place') continue;
      expect(phase.actor.clip).toBe('sitting');
      expect(phase.actor.keyframes).toHaveLength(2);
      for (const key of phase.actor.keyframes) {
        expect(key.position[0]).toBeCloseTo(CHAIR_POSITION.x, 5);
        expect(key.position[1]).toBeCloseTo(CHAIR_POSITION.y, 5);
        expect(key.position[2]).toBeCloseTo(CHAIR_POSITION.z, 5);
        expect(key.facingY).toBeCloseTo(CHAIR_FACING_DESK_YAW, 5);
        expect(key.rotation ?? [0, 0, 0]).toEqual([0, 0, 0]);
      }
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
