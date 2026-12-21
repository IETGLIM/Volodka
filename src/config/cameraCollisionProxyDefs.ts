import { getSceneConfig } from '@/config/scenes';
import { SCENE_DEFINITIONS } from '@/config/sceneDefinitions';
import {
  generateColliders,
  generateBoundaryWallSegments,
  STRUCTURAL_FLOOR_HALF_HEIGHT,
} from '@/config/sceneDefinitionGenerator';
import { getClosedVolodkaDoorColliders } from '@/config/corridorDoorColliders';
import type { ColliderDef } from '@/shared/types/sceneDefinition';
import type { SceneId } from '@/shared/types/game';

type InteractiveObjectStates = Record<string, boolean | undefined>;

function buildStructuralCollisionDefs(sceneId: SceneId): ColliderDef[] {
  const config = getSceneConfig(sceneId);
  const [w, d] = config.size;
  const wallHeight = 4;
  const defs: ColliderDef[] = [...generateBoundaryWallSegments(SCENE_DEFINITIONS[sceneId])];

  if (config.hasCeiling) {
    defs.push({
      type: 'cuboidObstacle',
      size: [w / 2, 0.1, d / 2],
      position: [0, wallHeight + 0.1, 0],
      name: 'structural_ceiling',
    });
  }

  const floorCenterY = config.floorY - STRUCTURAL_FLOOR_HALF_HEIGHT;
  defs.push({
    type: 'cuboid',
    size: [w / 2, STRUCTURAL_FLOOR_HALF_HEIGHT, d / 2],
    position: [0, floorCenterY, 0],
    name: 'structural_floor',
  });

  return defs;
}

/**
 * Camera raycasts must use the same dynamic door state as Rapier.
 * Otherwise the player collides with a closed leaf while the follow camera
 * can raycast straight through it and end up behind the wall/door surface.
 */
export function buildCameraCollisionProxyDefs(
  sceneId: SceneId,
  interactiveObjectStates: InteractiveObjectStates,
): ColliderDef[] {
  const generated = generateColliders(SCENE_DEFINITIONS[sceneId]);
  const closedDoorDefs = sceneId === 'volodka_room' || sceneId === 'volodka_corridor'
    ? getClosedVolodkaDoorColliders(sceneId, interactiveObjectStates)
    : [];

  return [
    ...generated.walls,
    ...generated.obstacles,
    ...generated.ceilings,
    ...buildStructuralCollisionDefs(sceneId),
    ...closedDoorDefs,
  ];
}
