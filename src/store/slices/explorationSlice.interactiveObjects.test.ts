import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useExplorationStore } from '../stores/explorationStore';
import { clearAutoCloseTimers } from '@/shared/explorationAutoCloseTimers';
import { getClosedVolodkaDoorColliders } from '@/config/corridorDoorColliders';
import { TRIGGER_ZONES, isTriggerZoneAvailable } from '@/data/triggerZones';

describe('explorationSlice interactive object lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearAutoCloseTimers();
    useExplorationStore.setState({ interactiveObjectStates: {} });
  });

  afterEach(() => {
    clearAutoCloseTimers();
    vi.useRealTimers();
  });

  it('keeps one-time passage doors open beyond the cabinet auto-close window', () => {
    useExplorationStore.getState().toggleInteractiveObject('corridor_kitchen_door');

    expect(useExplorationStore.getState().interactiveObjectStates.corridor_kitchen_door).toBe(true);

    vi.advanceTimersByTime(5_001);

    expect(useExplorationStore.getState().interactiveObjectStates.corridor_kitchen_door).toBe(true);
    expect(
      getClosedVolodkaDoorColliders(
        'volodka_corridor',
        useExplorationStore.getState().interactiveObjectStates,
      ).some((collider) => collider.objectId === 'corridor_kitchen_door'),
    ).toBe(false);
    const kitchenDoorZone = TRIGGER_ZONES.find((zone) => zone.id === 'corridor_kitchen_door');
    expect(kitchenDoorZone).toBeDefined();
    expect(
      isTriggerZoneAvailable(
        kitchenDoorZone!,
        {},
        1,
        {},
        useExplorationStore.getState().interactiveObjectStates,
      ),
    ).toBe(false);
  });

  it('continues to auto-close ordinary cabinets after five seconds', () => {
    useExplorationStore.getState().toggleInteractiveObject('room_wardrobe');

    expect(useExplorationStore.getState().interactiveObjectStates.room_wardrobe).toBe(true);

    vi.advanceTimersByTime(5_001);

    expect(useExplorationStore.getState().interactiveObjectStates.room_wardrobe).toBe(false);
  });
});
