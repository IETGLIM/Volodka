import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  reduceCameraState,
  initialCameraState,
  cleanupInFlightCameraTransitions,
  applyExplorationSnap,
  type CameraRuntimeRefs,
  type CameraState,
} from './cameraStateMachine';
import { sharedCameraYawRef } from '@/engine/PlayerRotationState';
import { createCutsceneController, createSceneTransitionState, startSceneTransition } from './cinematicCamera';

describe('cameraStateMachine', () => {
  it('starts in exploration mode', () => {
    expect(initialCameraState().mode).toBe('exploration');
  });

  it('transitions cinematic fadeOut to freeze and fadeIn back to exploration', () => {
    let state: CameraState = initialCameraState();
    state = reduceCameraState(state, {
      type: 'cinematic_fade_out',
      time: 1,
      params: { sceneId: 'home_evening', forceThirdPerson: true },
    });
    expect(state.mode).toBe('cinematic_freeze');
    state = reduceCameraState(state, { type: 'cinematic_fade_in' });
    expect(state.mode).toBe('exploration');
    if (state.mode === 'exploration') {
      expect(state.params.sceneId).toBe('home_evening');
    }
  });

  it('uses fallback sceneId when leaving transition mode', () => {
    const from = new THREE.Vector3(0, 1, 0);
    const to = new THREE.Vector3(1, 2, 3);
    let state = reduceCameraState(initialCameraState(), {
      type: 'scene_transition_start',
      from,
      to,
    });
    expect(state.mode).toBe('transition');
    state = reduceCameraState(state, { type: 'scene_transition_complete' }, 'street_night');
    expect(state.mode).toBe('exploration');
    if (state.mode === 'exploration') {
      expect(state.params.sceneId).toBe('street_night');
    }
  });

  it('tracks cutscene and transition modes', () => {
    const controller = createCutsceneController([]);
    let state = reduceCameraState(initialCameraState(), {
      type: 'cutscene_start',
      controller,
      kind: 'story',
    });
    expect(state.mode).toBe('cutscene');

    const from = new THREE.Vector3(0, 1, 0);
    const to = new THREE.Vector3(1, 2, 3);
    state = reduceCameraState(state, { type: 'scene_transition_start', from, to });
    expect(state.mode).toBe('transition');
  });

  it('recenter override replaces a stale cinematic player yaw before locomotion resumes', () => {
    const previousSharedYaw = sharedCameraYawRef.current;
    const runtime = {
      livePlayerRotation: { current: Math.PI },
      livePlayerPosition: { current: new THREE.Vector3(0, 0, -1.15) },
      orbit: {
        yaw: { current: 0 },
        pitch: { current: 0 },
        distance: { current: 0 },
        interactionDistance: { current: 0 },
        currentSceneFov: { current: 0 },
        initialized: { current: true },
      },
      subsystems: {
        spring: { current: null },
      },
    } as unknown as CameraRuntimeRefs;

    try {
      applyExplorationSnap(runtime, 'volodka_room', undefined, false, false, false, 0);

      expect(runtime.livePlayerRotation.current).toBe(0);
      // Third-person orbit is behind a player facing +Z, so forward input
      // resolves toward the room door rather than back toward the desk.
      expect(runtime.orbit.yaw.current).toBeCloseTo(Math.PI);
      expect(sharedCameraYawRef.current).toBeCloseTo(Math.PI);
    } finally {
      sharedCameraYawRef.current = previousSharedYaw;
    }
  });

  it('cleanupInFlightCameraTransitions cancels active scene transition', () => {
    const transition = createSceneTransitionState();
    startSceneTransition(
      transition,
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(1, 1, 1),
      new THREE.Vector3(1, 2, 1),
    );

    const runtime = {
      subsystems: {
        transition: { current: transition },
        cutscene: { current: null },
        npcCutscene: { current: null },
        cutsceneActive: { current: false },
        npcCutsceneActive: { current: false },
      },
      cameraState: {
        current: {
          mode: 'transition',
          from: new THREE.Vector3(),
          to: new THREE.Vector3(),
        },
      },
      prevSceneId: { current: 'volodka_room' as const },
    } as unknown as CameraRuntimeRefs;

    cleanupInFlightCameraTransitions(runtime, 'volodka_room');

    expect(transition.active).toBe(false);
    expect(runtime.cameraState.current.mode).toBe('exploration');
  });
});
