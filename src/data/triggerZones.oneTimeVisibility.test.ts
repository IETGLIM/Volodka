import { describe, expect, it } from 'vitest';
import { isTriggerZoneAvailable } from '@/data/triggerZones';

describe('one-time trigger zone visibility', () => {
  const zone = {
    id: 'room_window_once',
    sceneId: 'volodka_room' as const,
    position: [0, 0, 0] as [number, number, number],
    size: [1, 1, 1] as [number, number, number],
    isOneTime: true,
  };

  it('keeps an unused one-time zone available', () => {
    expect(isTriggerZoneAvailable(zone, {}, 1, {}, {})).toBe(true);
  });

  it('hides an already used one-time zone from the interaction list', () => {
    expect(isTriggerZoneAvailable(zone, {}, 1, {}, { room_window_once: true })).toBe(false);
  });

  it('does not hide reusable zones after interaction state is set', () => {
    expect(isTriggerZoneAvailable({ ...zone, isOneTime: false }, {}, 1, {}, { room_window_once: true })).toBe(true);
  });

  it('preserves required-flag gating for one-time zones', () => {
    expect(isTriggerZoneAvailable({ ...zone, requiredFlag: 'desk_examined' }, {}, 1, {}, {})).toBe(false);
    expect(isTriggerZoneAvailable({ ...zone, requiredFlag: 'desk_examined' }, { desk_examined: true }, 1, {}, {})).toBe(true);
  });
});
