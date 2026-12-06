import { afterEach, describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  createCombatCameraState,
} from '../cinematicCamera';
import {
  resetCinematicPresentation,
  setCinematicPresentationMode,
} from '../cinematicPresentation';
import type { CameraModeContext } from '../types';
import { combatStrategy } from './combatStrategy';

function createContext(): CameraModeContext {
  return {
    gameMode: 'combat',
    delta: 1 / 60,
    time: 0,
    sceneId: 'street_night',
    currentNodeId: undefined,
    camera: {} as CameraModeContext['camera'],
    sceneChildren: [],
    playerPos: new Vector3(1, 2, 3),
    playerRotation: 0,
    playerVelocity: new Vector3(),
    spring: { position: new Vector3() } as CameraModeContext['spring'],
    raycaster: {} as CameraModeContext['raycaster'],
    yaw: 0,
    pitch: 0.1,
    distance: 4,
    interactionDistance: 4,
    currentSceneFov: 74,
    dialogueController: null,
    exploration: null,
    combat: createCombatCameraState(),
    transition: null,
    cutscene: null,
    npcCutscene: null,
    cutsceneActive: false,
    npcCutsceneActive: false,
    wasInDialogue: false,
    interactionLocked: false,
    lookAheadOffset: new Vector3(),
    prevVelocitySmooth: new Vector3(),
    moveBlend: 0,
    desiredPos: new Vector3(),
    lookTarget: new Vector3(),
    offset: new Vector3(),
    tempVec: new Vector3(),
    tempVec2: new Vector3(),
    fallbackNpcPos: new Vector3(),
  };
}

describe('combat camera perspective', () => {
  afterEach(() => resetCinematicPresentation());

  it('keeps the eye camera and first-person FOV when first-person is selected', () => {
    setCinematicPresentationMode('first_person');
    const result = combatStrategy.update(createContext());

    expect(result?.kind).toBe('targets');
    if (!result || result.kind !== 'targets') return;
    expect(result.targets.targetPos.x).toBeCloseTo(1);
    expect(result.targets.targetPos.y).toBeCloseTo(3.62);
    expect(result.targets.targetPos.z).toBeCloseTo(3);
    expect(result.targets.targetFov).toBeCloseTo(74);
    expect(result.targets.targetLook.z).toBeGreaterThan(3);
  });

  it('keeps the normal orbit combat camera in third-person mode', () => {
    setCinematicPresentationMode('third_person');
    const result = combatStrategy.update(createContext());

    expect(result?.kind).toBe('targets');
    if (!result || result.kind !== 'targets') return;
    expect(result.targets.targetPos.distanceTo(new Vector3(1, 3.32, 3))).toBeGreaterThan(0.5);
  });
});
