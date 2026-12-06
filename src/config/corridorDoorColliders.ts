import type { ColliderDef } from '@/shared/types/sceneDefinition';

type InteractiveObjectStates = Record<string, boolean | undefined>;

interface VolodkaDoorColliderDef extends ColliderDef {
  name: string;
  objectId: string;
}

const VOLODKA_DOOR_COLLIDERS: readonly VolodkaDoorColliderDef[] = [
  {
    type: 'cuboidObstacle',
    name: 'room_door_volodka',
    objectId: 'room_door',
    size: [0.6, 1.1, 0.05],
    position: [0, 1.1, 4.14],
    footstepMaterial: 'wood',
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_kitchen',
    objectId: 'corridor_kitchen_door',
    size: [0.05, 1.075, 0.45],
    position: [3, 1.1, -2],
    footstepMaterial: 'wood',
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_street',
    objectId: 'corridor_street_door',
    size: [0.05, 1.075, 0.45],
    position: [-3, 1.1, -2],
    footstepMaterial: 'wood',
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_volodka_room',
    objectId: 'corridor_room_door',
    size: [0.45, 1.075, 0.05],
    position: [0, 1.1, 9],
    footstepMaterial: 'wood',
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_solnysh_room',
    objectId: 'corridor_solnysh_door',
    size: [0.05, 1.075, 0.45],
    position: [3, 1.1, 4],
    footstepMaterial: 'wood',
  },
  {
    type: 'cuboidObstacle',
    name: 'corridor_door_zarema_room',
    objectId: 'corridor_zarema_door',
    size: [0.05, 1.075, 0.45],
    position: [-3, 1.1, 4],
    footstepMaterial: 'wood',
  },
];

/**
 * Closed animated doors in Volodka's room and communal corridor need physical
 * blockers. Their existing interaction state removes each blocker when open.
 * The locked bathroom door keeps its separate permanent collider in sceneDefinitions.
 */
export function getClosedVolodkaDoorColliders(
  interactiveObjectStates: InteractiveObjectStates,
): VolodkaDoorColliderDef[] {
  return VOLODKA_DOOR_COLLIDERS.filter(
    (door) => !interactiveObjectStates[door.objectId],
  );
}
