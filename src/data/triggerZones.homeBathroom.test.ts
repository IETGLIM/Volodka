import { describe, expect, it } from 'vitest';
import { SCENE_DEFINITIONS } from '@/config/sceneDefinitions';
import { TRIGGER_ZONES } from './triggerZones';

describe('home bathroom gameplay slice', () => {
  it('has a walkable interior and a return exit to the communal corridor', () => {
    const scene = SCENE_DEFINITIONS.home_bathroom;
    expect(scene.dimensions).toEqual([6, 3, 6]);
    expect(scene.floors).toHaveLength(1);
    expect(scene.defaultSpawnRotation).toBe(-Math.PI / 2);
    expect(scene.visualComponent).toBe('HomeBathroomVisual');
    expect(scene.exits).toContainEqual(expect.objectContaining({
      id: 'bathroom_to_corridor',
      targetScene: 'volodka_corridor',
      doorwayId: 'bathroom_to_corridor',
      spawnRotation: Math.PI / 2,
    }));
  });

  it('lets the player stop the tap leak once', () => {
    const tap = TRIGGER_ZONES.find((zone) => zone.id === 'bathroom_tap');
    expect(tap?.sceneId).toBe('home_bathroom');
    expect(tap?.interactionType).toBe('use');
    expect(tap?.isOneTime).toBe(true);
    expect(tap?.hiddenWhenFlag).toBe('bathroom_tap_fixed');
    expect(tap?.effects).toContainEqual({
      type: 'setFlag',
      flag: 'bathroom_tap_fixed',
      flagValue: true,
    });
  });

  it('offers the mirror as a one-time environmental interaction', () => {
    const mirror = TRIGGER_ZONES.find((zone) => zone.id === 'bathroom_mirror');
    expect(mirror?.sceneId).toBe('home_bathroom');
    expect(mirror?.interactionType).toBe('examine');
    expect(mirror?.isOneTime).toBe(true);
    expect(mirror?.effects).toContainEqual({
      type: 'setFlag',
      flag: 'examined_bathroom_mirror',
      flagValue: true,
    });
  });
});
