import { describe, expect, it } from 'vitest';
import { buildCameraCollisionProxyDefs } from './cameraCollisionProxyDefs';

describe('buildCameraCollisionProxyDefs', () => {
  it('includes the closed bedroom door in the camera raycast geometry', () => {
    const defs = buildCameraCollisionProxyDefs('volodka_room', {});
    const door = defs.filter((def) => def.name === 'room_door_volodka');

    expect(door).toHaveLength(1);
    expect(door[0]).toMatchObject({
      type: 'cuboidObstacle',
      size: [0.6, 1.1, 0.05],
      position: [0, 1.1, 4.14],
    });
  });

  it('removes the bedroom door proxy as soon as the door is opened', () => {
    const defs = buildCameraCollisionProxyDefs('volodka_room', { room_door: true });

    expect(defs.some((def) => def.name === 'room_door_volodka')).toBe(false);
  });

  it('includes all six closed corridor doors and removes only opened leaves', () => {
    const closed = buildCameraCollisionProxyDefs('volodka_corridor', {});
    expect(closed.filter((def) => def.name?.startsWith('corridor_door_'))).toHaveLength(6);

    const opened = buildCameraCollisionProxyDefs('volodka_corridor', {
      corridor_kitchen_door: true,
      corridor_zarema_door: true,
    });
    const doorNames = opened
      .filter((def) => def.name?.startsWith('corridor_door_'))
      .map((def) => def.name);

    expect(doorNames).toHaveLength(4);
    expect(doorNames).not.toContain('corridor_door_kitchen');
    expect(doorNames).not.toContain('corridor_door_zarema_room');
    expect(doorNames).toContain('corridor_door_street');
    expect(doorNames).toContain('corridor_door_volodka_room');
  });

  it('does not inject Volodka apartment door blockers into unrelated scenes', () => {
    const defs = buildCameraCollisionProxyDefs('home_evening', {});
    expect(defs.some((def) => def.name?.startsWith('corridor_door_'))).toBe(false);
    expect(defs.some((def) => def.name === 'room_door_volodka')).toBe(false);
  });
});
