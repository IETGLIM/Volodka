import type { ColliderDef } from '@/shared/types/sceneDefinition';

type InteractiveObjectStates = Record<string, boolean | undefined>;

interface CorridorDoorColliderDef extends ColliderDef {
  name: string;
}

const CORRIDOR_DOOR_COLLIDERS: readonly CorridorDoorColliderDef[] = [
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_kitchen',
    size: [0.05, 1.075, 0.45],
    position: [3, 1.1, -2],
    footstepMaterial: 'wood',
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_street',
    size: [0.05, 1.075, 0.45],
    position: [-3, 1.1, -2],
    footstepMaterial: 'wood',
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_volodka_room',
    size: [0.45, 1.075, 0.05],
    position: [0, 1.1, 9],
    footstepMaterial: 'wood',
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_solnysh_room',
    size: [0.05, 1.075, 0.45],
    position: [3, 1.1, 4],
    footstepMaterial: 'wood',
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_zarema_room',
    size: [0.05, 1.075, 0.45],
    position: [-3, 1.1, 4],
    footstepMaterial: 'wood',
  },
];

/**
 * Closed corridor door panels need a physical blocker. Once the corresponding
 * interaction opens a door, remove its blocker so the player can pass through.
 * The bathroom door keeps its separate permanent collider in sceneDefinitions.
 */
export function getClosedCorridorDoorColliders(
  interactiveObjectStates: InteractiveObjectStates,
): CorridorDoorColliderDef[] {
  return CORRIDOR_DOOR_COLLIDERS.filter((door) => {
    const objectId = door.name.replace('corridor_door_', 'corridor_') + '_door';
    return !interactiveObjectStates[objectId];
  });
}
