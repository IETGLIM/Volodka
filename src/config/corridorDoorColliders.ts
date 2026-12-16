import type { ColliderDef } from '@/shared/types/sceneDefinition';
import type { SceneId } from '@/shared/types/game';

type InteractiveObjectStates = Record<string, boolean | undefined>;
type VolodkaDoorSceneId = Extract<SceneId, 'volodka_room' | 'volodka_corridor'>;

interface VolodkaDoorColliderDef extends ColliderDef {
  name: string;
  objectId: string;
  sceneId: VolodkaDoorSceneId;
}

const VOLODKA_DOOR_COLLIDERS: readonly VolodkaDoorColliderDef[] = [
  {
    type: 'cuboidObstacle',
    name: 'room_door_volodka',
    objectId: 'room_door',
    sceneId: 'volodka_room',
    size: [0.6, 1.1, 0.05],
    position: [0, 1.1, 4.14],
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_kitchen',
    objectId: 'corridor_kitchen_door',
    sceneId: 'volodka_corridor',
    size: [0.05, 1.075, 0.45],
    position: [3, 1.1, -2],
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_street',
    objectId: 'corridor_street_door',
    sceneId: 'volodka_corridor',
    size: [0.05, 1.075, 0.45],
    position: [-3, 1.1, -2],
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_volodka_room',
    objectId: 'corridor_room_door',
    sceneId: 'volodka_corridor',
    size: [0.45, 1.075, 0.05],
    position: [0, 1.1, 9],
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_solnysh_room',
    objectId: 'corridor_solnysh_door',
    sceneId: 'volodka_corridor',
    size: [0.05, 1.075, 0.45],
    position: [3, 1.1, 4],
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_zarema_room',
    objectId: 'corridor_zarema_door',
    sceneId: 'volodka_corridor',
    size: [0.05, 1.075, 0.45],
    position: [-3, 1.1, 4],
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_bathroom',
    objectId: 'corridor_bathroom_door',
    sceneId: 'volodka_corridor',
    size: [0.05, 1.0, 0.45],
    position: [3, 1.0, 2],
  },
];

/**
 * Closed animated doors need scene-local physical blockers. A door's collider
 * must never leak into another scene: room_door at z=4.14 would otherwise sit
 * across the communal corridor. Opening the object removes only its own blocker.
 */
export function getClosedVolodkaDoorColliders(
  sceneId: VolodkaDoorSceneId,
  interactiveObjectStates: InteractiveObjectStates,
): VolodkaDoorColliderDef[] {
  return VOLODKA_DOOR_COLLIDERS.filter(
    (door) => door.sceneId === sceneId && !interactiveObjectStates[door.objectId],
  );
}
