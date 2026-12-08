import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createCinematicTimelineState,
  getCinematicTimelineTotalDuration,
  startCinematicTimelineState,
  updateCinematicTimelineState,
} from './cinematicTimelineController';
import { splashPresetToTimeline } from './splashToTimeline';
import { cutsceneDefToTimeline } from './cutsceneToTimeline';
import { SPLASH_NPC_ORBIT } from '@/data/interactionSplashes';
import { CUTSCENES } from '@/data/cutscenes';
import { INTRO_WAKE_TIMELINE } from './introWakeTimeline';

describe('cinematicTimelineController', () => {
  it('computes total duration from phase durations', () => {
    expect(getCinematicTimelineTotalDuration(INTRO_WAKE_TIMELINE)).toBeGreaterThan(10);
  });

  it('applies the camera easing curve exactly once', () => {
    const state = createCinematicTimelineState({
      id: 'camera-easing-test',
      phases: [{
        id: 'push-in',
        duration: 4,
        actor: { mode: 'none' },
        camera: {
          mode: 'waypoint',
          to: { position: [10, 1, 0], lookAt: [0, 1, 0], fov: 54, duration: 4 },
        },
      }],
    });
    startCinematicTimelineState(state);
    const camera = new THREE.PerspectiveCamera();
    for (let i = 0; i < 20; i++) updateCinematicTimelineState(state, 0.05, camera);

    // At 25% of the shot, cubic ease-in-out is 0.0625.
    // A second accidental easing would reduce this to ~0.00098.
    expect(camera.position.x).toBeCloseTo(0.625, 5);
  });

  it('turns the actor through the shortest yaw arc across the -PI/PI boundary', () => {
    const state = createCinematicTimelineState({
      id: 'shortest-facing-arc-test',
      phases: [{
        id: 'turn',
        duration: 1,
        actor: {
          mode: 'in_place',
          clip: 'idle',
          keyframes: [
            { t: 0, position: [0, 0, 0], facingY: 3.1 },
            { t: 1, position: [0, 0, 0], facingY: -3.1 },
          ],
        },
        camera: { mode: 'hold', at: { position: [0, 1, 3], lookAt: [0, 1, 0], fov: 54, duration: 1 } },
      }],
    });
    startCinematicTimelineState(state);
    const camera = new THREE.PerspectiveCamera();
    const result = updateCinematicTimelineState(state, 0.5, camera);
    expect(Math.abs(result!.actor!.facingY)).toBeCloseTo(Math.PI, 1);
  });

  it('interpolates head pose independently during a cinematic phase', () => {
    const state = createCinematicTimelineState({
      id: 'head-pose-test',
      phases: [{
        id: 'look',
        duration: 1,
        actor: {
          mode: 'in_place',
          clip: 'idle',
          keyframes: [
            { t: 0, position: [0, 0, 0], headRotation: [0, 0, 0] },
            { t: 1, position: [0, 0, 0], headRotation: [0.3, -0.2, 0.1] },
          ],
        },
        camera: { mode: 'hold', at: { position: [0, 1, 3], lookAt: [0, 1, 0], fov: 54, duration: 1 } },
      }],
    });
    startCinematicTimelineState(state);
    const camera = new THREE.PerspectiveCamera();
    let result: ReturnType<typeof updateCinematicTimelineState> = null;
    for (let i = 0; i < 10; i++) result = updateCinematicTimelineState(state, 0.05, camera);
    expect(result?.actor?.headRotation.x).toBeCloseTo(0.15, 5);
    expect(result?.actor?.headRotation.y).toBeCloseTo(-0.1, 5);
    expect(result?.actor?.headRotation.z).toBeCloseTo(0.05, 5);
  });

  it('interpolates elbow bends and marks forearm-only poses as active', () => {
    const state = createCinematicTimelineState({
      id: 'forearm-pose-test',
      phases: [{
        id: 'stretch',
        duration: 1,
        actor: {
          mode: 'in_place',
          clip: 'sitting',
          keyframes: [
            { t: 0, position: [0, 0, 0], leftForearmRotation: [0, 0, 0], rightForearmRotation: [0, 0, 0] },
            { t: 1, position: [0, 0, 0], leftForearmRotation: [0.8, 0, 0], rightForearmRotation: [0.8, 0, 0] },
          ],
        },
        camera: { mode: 'hold', at: { position: [0, 1, 3], lookAt: [0, 1, 0], fov: 54, duration: 1 } },
      }],
    });
    startCinematicTimelineState(state);
    const camera = new THREE.PerspectiveCamera();
    let result: ReturnType<typeof updateCinematicTimelineState> = null;
    // The controller caps frame delta at 50ms; advance ten stable frames to
    // sample the authored pose at 50% rather than asking one frame to jump.
    for (let i = 0; i < 10; i++) result = updateCinematicTimelineState(state, 0.05, camera);
    expect(result?.actor?.hasBodyPose).toBe(true);
    expect(result?.actor?.hasLeftForearmPose).toBe(true);
    expect(result?.actor?.hasRightForearmPose).toBe(true);
    expect(result?.actor?.hasLeftArmPose).toBe(false);
    expect(result?.actor?.hasRightArmPose).toBe(false);
    expect(result?.actor?.leftForearmRotation.x).toBeCloseTo(0.4, 5);
    expect(result?.actor?.rightForearmRotation.x).toBeCloseTo(0.4, 5);
  });

  it('plays splash timeline to completion', () => {
    const def = splashPresetToTimeline(SPLASH_NPC_ORBIT);
    const state = createCinematicTimelineState(def);
    startCinematicTimelineState(state);

    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 2, 5);

    let frames = 0;
    let complete = false;
    while (!complete && frames < 500) {
      const result = updateCinematicTimelineState(state, 1 / 60, camera);
      if (result?.isComplete) complete = true;
      frames++;
    }

    expect(complete).toBe(true);
    expect(state.phaseIndex).toBe(def.phases.length - 1);
  });
});

describe('splashToTimeline', () => {
  it('creates one phase per camera segment', () => {
    const def = splashPresetToTimeline(SPLASH_NPC_ORBIT);
    expect(def.phases.length).toBe(SPLASH_NPC_ORBIT.waypoints.length - 1);
    expect(def.phases.every((p) => p.actor.mode === 'none')).toBe(true);
  });
});

describe('cutsceneToTimeline', () => {
  it('maps story cutscene waypoints onto the same timeline descriptor shape', () => {
    const cutscene = CUTSCENES.act1_prologue;
    const def = cutsceneDefToTimeline(cutscene);
    expect(def.id).toBe('cutscene_act1_prologue');
    expect(def.phases.length).toBe(cutscene.waypoints.length - 1);
    expect(def.phases.every((p) => p.actor.mode === 'none')).toBe(true);
  });

  it('FIX (v4.17.1): overlay закреплён на ПЕРВОЙ фазе — текст виден весь полёт камеры', () => {
    const cutscene = CUTSCENES.act1_prologue;
    const def = cutsceneDefToTimeline(cutscene);
    expect(def.phases[0]?.overlay?.text).toBe(cutscene.textOverlay);
    expect(def.phases[0]?.overlay?.subtitle).toBe(cutscene.subtitle);
    // Остальные фазы overlay не несут (эмится однократно).
    expect(def.phases.slice(1).every((p) => p.overlay === undefined)).toBe(true);
  });

  it('FIX (v4.20): type кат-сцены пробрасывается в overlay — типографика актов/откровений', () => {
    // Раньше runner хардкодил 'character_intro': стили act_transition
    // (FilmGrain, ярлык «volodka rpg», 8xl-типографика) и revelation
    // никогда не срабатывали.
    expect(cutsceneDefToTimeline(CUTSCENES.act1_prologue).phases[0]?.overlay?.type)
      .toBe('act_transition');
    expect(cutsceneDefToTimeline(CUTSCENES.poem_revelation).phases[0]?.overlay?.type)
      .toBe('revelation');
    expect(cutsceneDefToTimeline(CUTSCENES.act1_corridor_solnysh).phases[0]?.overlay?.type)
      .toBe('character_intro');
    expect(cutsceneDefToTimeline(CUTSCENES.solnysh_roof_toast).phases[0]?.overlay?.type)
      .toBe('story_moment');
    // Данные v4.20: у всех 14 кат-сцен type указан явно.
    for (const cutscene of Object.values(CUTSCENES)) {
      expect(cutsceneDefToTimeline(cutscene).phases[0]?.overlay?.type).toBe(cutscene.type);
    }
  });
});
