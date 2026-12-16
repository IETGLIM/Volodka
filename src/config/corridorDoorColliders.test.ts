import { describe, expect, it } from 'vitest';
import { getClosedVolodkaDoorColliders } from './corridorDoorColliders';

describe('getClosedVolodkaDoorColliders', () => {
  it('keeps the bedroom door blocker inside the bedroom scene only', () => {
    const colliders = getClosedVolodkaDoorColliders('volodka_room', {});

    expect(colliders).toHaveLength(1);
    expect(colliders.map((collider) => collider.name)).toEqual(['room_door_volodka']);
    expect(colliders[0].position).toEqual([0, 1.1, 4.14]);
  });

  it('keeps all six communal-corridor door blockers inside the corridor scene', () => {
    const colliders = getClosedVolodkaDoorColliders('volodka_corridor', {});

    expect(colliders).toHaveLength(6);
    expect(colliders.map((collider) => collider.name)).toEqual([
      'corridor_door_kitchen',
      'corridor_door_street',
      'corridor_door_volodka_room',
      'corridor_door_solnysh_room',
      'corridor_door_zarema_room',
      'corridor_door_bathroom',
    ]);
    expect(colliders.map(({ position, size }) => ({ position, size }))).toEqual([
      { position: [3, 1.1, -2], size: [0.05, 1.075, 0.45] },
      { position: [-3, 1.1, -2], size: [0.05, 1.075, 0.45] },
      { position: [0, 1.1, 9], size: [0.45, 1.075, 0.05] },
      { position: [3, 1.1, 4], size: [0.05, 1.075, 0.45] },
      { position: [-3, 1.1, 4], size: [0.05, 1.075, 0.45] },
      { position: [3, 1.0, 2], size: [0.05, 1.0, 0.45] },
    ]);
    expect(colliders.some((collider) => collider.name === 'room_door_volodka')).toBe(false);
  });

  it('removes only the blockers belonging to opened doors in the active scene', () => {
    const corridorColliders = getClosedVolodkaDoorColliders('volodka_corridor', {
      room_door: true,
      corridor_kitchen_door: true,
      corridor_zarema_door: true,
    });

    expect(corridorColliders).toHaveLength(4);
    expect(corridorColliders.some((collider) => collider.name === 'corridor_door_kitchen')).toBe(false);
    expect(corridorColliders.some((collider) => collider.name === 'corridor_door_zarema_room')).toBe(false);
    expect(corridorColliders.some((collider) => collider.name === 'corridor_door_street')).toBe(true);
    expect(corridorColliders.some((collider) => collider.name === 'corridor_door_bathroom')).toBe(true);

    const roomColliders = getClosedVolodkaDoorColliders('volodka_room', {
      corridor_kitchen_door: true,
    });
    expect(roomColliders.map((collider) => collider.name)).toEqual(['room_door_volodka']);
  });

  it('removes every scene-local blocker after its corresponding door is opened', () => {
    expect(getClosedVolodkaDoorColliders('volodka_room', { room_door: true })).toHaveLength(0);
    expect(getClosedVolodkaDoorColliders('volodka_corridor', {
      corridor_kitchen_door: true,
      corridor_street_door: true,
      corridor_room_door: true,
      corridor_solnysh_door: true,
      corridor_zarema_door: true,
      corridor_bathroom_door: true,
    })).toHaveLength(0);
  });
});
