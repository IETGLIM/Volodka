import { describe, expect, it } from 'vitest';
import { getClosedCorridorDoorColliders } from './corridorDoorColliders';

describe('getClosedCorridorDoorColliders', () => {
  it('blocks all five corridor doors before they are opened', () => {
    const colliders = getClosedCorridorDoorColliders({});

    expect(colliders).toHaveLength(5);
    expect(colliders.map((collider) => collider.name)).toEqual([
      'corridor_door_kitchen',
      'corridor_door_street',
      'corridor_door_volodka_room',
      'corridor_door_solnysh_room',
      'corridor_door_zarema_room',
    ]);

    expect(colliders.map(({ position, size }) => ({ position, size }))).toEqual([
      { position: [3, 1.1, -2], size: [0.05, 1.075, 0.45] },
      { position: [-3, 1.1, -2], size: [0.05, 1.075, 0.45] },
      { position: [0, 1.1, 9], size: [0.45, 1.075, 0.05] },
      { position: [3, 1.1, 4], size: [0.05, 1.075, 0.45] },
      { position: [-3, 1.1, 4], size: [0.05, 1.075, 0.45] },
    ]);
  });

  it('removes only the blocker belonging to an opened door', () => {
    const colliders = getClosedCorridorDoorColliders({
      corridor_kitchen_door: true,
      corridor_zarema_door: true,
    });

    expect(colliders).toHaveLength(3);
    expect(colliders.some((collider) => collider.name === 'corridor_door_kitchen')).toBe(false);
    expect(colliders.some((collider) => collider.name === 'corridor_door_zarema_room')).toBe(false);
    expect(colliders.some((collider) => collider.name === 'corridor_door_street')).toBe(true);
  });

  it('removes all door blockers after all doors are opened', () => {
    const colliders = getClosedCorridorDoorColliders({
      corridor_kitchen_door: true,
      corridor_street_door: true,
      corridor_room_door: true,
      corridor_solnysh_door: true,
      corridor_zarema_door: true,
    });

    expect(colliders).toHaveLength(0);
  });
});
