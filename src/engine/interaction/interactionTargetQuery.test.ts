import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import {
  getInteractionTargetYaw,
  sharedCameraFirstPersonRef,
  sharedCameraYawRef,
  sharedPlayerRotationRef,
} from '@/engine/PlayerRotationState';
import {
  beginInteractionQueryFrame,
  pickPrimaryInteractionTarget,
  queryInteractionTargets,
  scoreInteractionTarget,
  hasInteractionLineOfSight,
  clearInteractionLineOfSightCache,
} from './interactionTargetQuery';
import {
  registerInteractionQueryContext,
  unregisterInteractionQueryContext,
} from './interactionQueryContext';

describe('scoreInteractionTarget', () => {
  const playerPos = new THREE.Vector3(0, 0, 0);

  it('returns null when out of range', () => {
    const target = new THREE.Vector3(0, 0, 10);
    expect(scoreInteractionTarget(playerPos, 0, target, 3)).toBeNull();
  });

  it('prefers targets the player faces', () => {
    const ahead = new THREE.Vector3(0, 0, 2);
    const behind = new THREE.Vector3(0, 0, -2);

    const facing = scoreInteractionTarget(playerPos, 0, ahead, 5)!;
    const back = scoreInteractionTarget(playerPos, 0, behind, 5)!;

    expect(facing.score).toBeLessThan(back.score);
  });
});

describe('queryInteractionTargets', () => {
  const playerPos = new THREE.Vector3(0, 0, 0);

  it('ranks closer zone ahead of farther zone', () => {
    const hits = queryInteractionTargets({
      playerPos,
      playerYaw: 0,
      checkLineOfSight: false,
      zones: [
        {
          id: 'near',
          sceneId: 'cafe_evening',
          position: [0, 0, 1.5],
          size: [2, 1, 2],
          interactionLabel: 'Near',
        },
        {
          id: 'far',
          sceneId: 'cafe_evening',
          position: [0, 0, 2],
          size: [2, 1, 2],
          interactionLabel: 'Far',
        },
      ],
      npcs: [],
    });

    expect(hits[0]?.id).toBe('near');
    expect(hits).toHaveLength(2);
  });

  it('pickPrimaryInteractionTarget returns best hit', () => {
    const primary = pickPrimaryInteractionTarget({
      playerPos,
      playerYaw: 0,
      checkLineOfSight: false,
      zones: [
        {
          id: 'only',
          sceneId: 'cafe_evening',
          position: [0, 0, 1],
          size: [2, 1, 2],
          interactionLabel: 'Only',
        },
      ],
      npcs: [],
    });

    expect(primary?.id).toBe('only');
  });
});


describe('interaction target yaw', () => {
  it('uses body facing in third person rather than the orbit camera yaw', () => {
    const previous = {
      firstPerson: sharedCameraFirstPersonRef.current,
      cameraYaw: sharedCameraYawRef.current,
      playerYaw: sharedPlayerRotationRef.current,
    };

    try {
      sharedCameraFirstPersonRef.current = false;
      sharedCameraYawRef.current = Math.PI;
      sharedPlayerRotationRef.current = 0;
      expect(getInteractionTargetYaw()).toBe(0);

      const hits = queryInteractionTargets({
        playerPos: new THREE.Vector3(0, 0, 0),
        playerYaw: getInteractionTargetYaw(),
        zones: [
          {
            id: 'target_in_front',
            sceneId: 'volodka_room',
            position: [0, 0, 1.1],
            size: [0.8, 1.4, 0.4],
          },
          {
            id: 'target_behind',
            sceneId: 'volodka_room',
            position: [0, 0, -1.1],
            size: [0.8, 1.4, 0.4],
          },
        ],
        npcs: [],
        checkLineOfSight: false,
      });

      expect(hits[0]?.id).toBe('target_in_front');
    } finally {
      sharedCameraFirstPersonRef.current = previous.firstPerson;
      sharedCameraYawRef.current = previous.cameraYaw;
      sharedPlayerRotationRef.current = previous.playerYaw;
    }
  });

  it('prioritizes a story-linked door over a closer optional inspection zone', () => {
    const playerPos = new THREE.Vector3(0, 0.13, 2.91);
    const hits = queryInteractionTargets({
      playerPos,
      playerYaw: 0,
      zones: [
        {
          id: 'room_door',
          sceneId: 'volodka_room',
          position: [0, 0, 4.128],
          size: [1.4, 2.2, 0.5],
          interactionType: 'open',
          linkedStoryNodeId: 'corridor_door',
        },
        {
          id: 'room_door_deep',
          sceneId: 'volodka_room',
          position: [0, 0, 2.0],
          size: [0.8, 1.4, 0.4],
          interactionType: 'examine',
          linkedStoryNodeId: 'examine_door',
        },
      ],
      npcs: [],
      checkLineOfSight: false,
    });

    expect(hits[0]?.id).toBe('room_door');
    expect(hits[1]?.id).toBe('room_door_deep');

    const withNearbyNpc = queryInteractionTargets({
      playerPos,
      playerYaw: 0,
      zones: [
        {
          id: 'room_door',
          sceneId: 'volodka_room',
          position: [0, 0, 4.128],
          size: [1.4, 2.2, 0.5],
          interactionType: 'open',
          linkedStoryNodeId: 'corridor_door',
        },
        {
          id: 'room_door_deep',
          sceneId: 'volodka_room',
          position: [0, 0, 2.0],
          size: [0.8, 1.4, 0.4],
          interactionType: 'examine',
          linkedStoryNodeId: 'examine_door',
        },
      ],
      npcs: [{
        id: 'npc_albert',
        npcId: 'albert',
        position: [0, 0, 3.8],
        label: 'Поговорить с Альбертом',
      }],
      checkLineOfSight: false,
    });
    expect(withNearbyNpc[0]?.kind).toBe('npc');
    expect(withNearbyNpc[0]?.id).toBe('npc_albert');
  });

  it('keeps camera look as the interaction direction in first person', () => {
    const previous = {
      firstPerson: sharedCameraFirstPersonRef.current,
      cameraYaw: sharedCameraYawRef.current,
      playerYaw: sharedPlayerRotationRef.current,
    };

    try {
      sharedCameraFirstPersonRef.current = true;
      sharedCameraYawRef.current = 1.25;
      sharedPlayerRotationRef.current = -0.75;
      expect(getInteractionTargetYaw()).toBe(1.25);
    } finally {
      sharedCameraFirstPersonRef.current = previous.firstPerson;
      sharedCameraYawRef.current = previous.cameraYaw;
      sharedPlayerRotationRef.current = previous.playerYaw;
    }
  });
});

describe('hasInteractionLineOfSight', () => {
  beforeEach(() => {
    clearInteractionLineOfSightCache();
  });

  afterEach(() => {
    clearInteractionLineOfSightCache();
  });

  it('mutates rapier Ray.dir (not .direction) without throwing', () => {
    class FakeRay {
      origin: { x: number; y: number; z: number };
      dir: { x: number; y: number; z: number };
      constructor(
        origin: { x: number; y: number; z: number },
        dir: { x: number; y: number; z: number },
      ) {
        this.origin = { ...origin };
        this.dir = { ...dir };
      }
    }

    const castRay = vi.fn(() => null);
    const ctx = {
      world: { castRay },
      rapier: { Ray: FakeRay },
    };
    registerInteractionQueryContext(ctx);

    const player = new THREE.Vector3(0, 0, 0);
    const target = new THREE.Vector3(0, 0, 3);
    let clear = true;
    for (let i = 0; i < 6; i++) {
      beginInteractionQueryFrame();
      // Dual query in one frame (prompts + E-key) must not advance the throttle twice.
      queryInteractionTargets({
        playerPos: player,
        playerYaw: 0,
        zones: [],
        npcs: [{ id: 'n', npcId: 'npc', position: [0, 0, 3], label: 'N' }],
        checkLineOfSight: true,
      });
      queryInteractionTargets({
        playerPos: player,
        playerYaw: 0,
        zones: [],
        npcs: [{ id: 'n', npcId: 'npc', position: [0, 0, 3], label: 'N' }],
        checkLineOfSight: true,
      });
      clear = hasInteractionLineOfSight(player, target);
    }

    expect(clear).toBe(true);
    expect(castRay).toHaveBeenCalled();
    unregisterInteractionQueryContext(ctx);
  });
});
