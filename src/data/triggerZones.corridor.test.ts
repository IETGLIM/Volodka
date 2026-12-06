import { describe, expect, it } from 'vitest';
import { TRIGGER_ZONES, isTriggerZoneAvailable } from './triggerZones';

describe('Volodka communal corridor trigger placement', () => {
  it('keeps the bathroom door as a locked examine-only prop', () => {
    const bathroomDoor = TRIGGER_ZONES.find((zone) => zone.id === 'corridor_bathroom_door');

    expect(bathroomDoor?.interactionType).toBe('examine');
    expect(bathroomDoor?.linkedStoryNodeId).toBeUndefined();
  });

  it('releases every corridor scene exit after its door is opened once', () => {
    const doorIds = [
      'corridor_kitchen_door',
      'corridor_street_door',
      'corridor_room_door',
      'corridor_solnysh_door',
      'corridor_zarema_door',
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
