import { describe, expect, it } from 'vitest';
import { TRIGGER_ZONES, isTriggerZoneAvailable } from './triggerZones';

describe('Volodka communal corridor trigger placement', () => {
  it('keeps the bathroom door as a locked examine-only prop', () => {
    const bathroomDoor = TRIGGER_ZONES.find((zone) => zone.id === 'corridor_bathroom_door');

    expect(bathroomDoor?.interactionType).toBe('examine');
    expect(bathroomDoor?.linkedStoryNodeId).toBeUndefined();
  });

  it('releases the Zarema room exit after the door is opened once', () => {
    const zaremaDoor = TRIGGER_ZONES.find((zone) => zone.id === 'corridor_zarema_door');

    expect(zaremaDoor?.interactionType).toBe('open');
    expect(zaremaDoor?.isOneTime).toBe(true);
    expect(isTriggerZoneAvailable(zaremaDoor!, {}, 1, undefined, {
      corridor_zarema_door: false,
    })).toBe(true);
    expect(isTriggerZoneAvailable(zaremaDoor!, {}, 1, undefined, {
      corridor_zarema_door: true,
    })).toBe(false);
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
