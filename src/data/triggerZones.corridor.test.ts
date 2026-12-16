import { describe, expect, it } from 'vitest';
import { TRIGGER_ZONES, isTriggerZoneAvailable } from './triggerZones';
import { SCENE_DEFINITIONS } from '@/config/sceneDefinitions';

describe('Volodka communal corridor trigger placement', () => {
  it('opens the bathroom door and releases the real scene exit', () => {
    const bathroomDoor = TRIGGER_ZONES.find((zone) => zone.id === 'corridor_bathroom_door');
    const bathroomExit = SCENE_DEFINITIONS.volodka_corridor.exits.find(
      (exit) => exit.id === 'corridor_to_bathroom',
    );
    expect(bathroomDoor?.interactionType).toBe('open');
    expect(bathroomDoor?.isOneTime).toBe(true);
    expect(bathroomDoor?.effects).toContainEqual({
      type: 'setFlag', flag: 'bathroom_door_open', flagValue: true,
    });
    expect(bathroomExit?.targetScene).toBe('home_bathroom');
    expect(bathroomExit?.position).toEqual([2.7, 1.0, 2.0]);
    expect(bathroomExit?.spawnPosition).toEqual([-1.9, 0.01, 0]);
    expect(bathroomExit?.spawnRotation).toBe(-Math.PI / 2);
    expect(bathroomExit?.requiredFlag).toBe('bathroom_door_open');
    expect(bathroomExit?.doorwayId).toBe('corridor_to_bathroom');
  });

  it('releases every corridor scene exit after its door is opened once', () => {
    const doorIds = [
      'corridor_kitchen_door',
      'corridor_street_door',
      'corridor_room_door',
      'corridor_solnysh_door',
      'corridor_zarema_door',
      'corridor_bathroom_door',
    ];

    for (const id of doorIds) {
      const door = TRIGGER_ZONES.find((zone) => zone.id === id);
      expect(door?.interactionType).toBe('open');
      expect(door?.isOneTime).toBe(true);
      expect(isTriggerZoneAvailable(door!, {}, 1, undefined, {
        [id]: false,
      })).toBe(true);
      expect(isTriggerZoneAvailable(door!, {}, 1, undefined, {
        [id]: true,
      })).toBe(false);
    }
  });

  it('keeps the corridor-entry story beat on the clear room-door approach', () => {
    const entry = TRIGGER_ZONES.find((zone) => zone.id === 'corridor_entry_ambient');
    const mailboxes = TRIGGER_ZONES.find((zone) => zone.id === 'corridor_mailboxes');
    const solnysh = TRIGGER_ZONES.find((zone) => zone.id === 'corridor_solnysh');

    expect(entry?.sceneId).toBe('volodka_corridor');
    expect(entry?.position).toEqual([0, 0.5, 7.2]);
    expect(entry?.size).toEqual([1.4, 1.5, 0.8]);
    expect(entry?.position[2]).toBeGreaterThan(mailboxes!.position[2]);
    expect(entry?.position[2]).toBeGreaterThan(solnysh!.position[2]);
    expect(entry?.enterToast).not.toContain('Солныш');
  });
});
