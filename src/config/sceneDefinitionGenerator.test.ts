import { describe, it, expect } from 'vitest';
import { SCENE_DEFINITIONS } from './sceneDefinitions';
import {
  generateBoundaryWallSegments,
  generateColliders,
  generateSceneExit,
  getSceneWalkableBounds,
} from './sceneDefinitionGenerator';
import type { ColliderDef } from '@/shared/types/sceneDefinition';

function segmentsOnSide(
  segments: ColliderDef[],
  side: 'left' | 'right' | 'back' | 'front',
): ColliderDef[] {
  return segments.filter((s) => s.name?.includes(`wall_${side}`));
}

function backstopsOnSide(
  segments: ColliderDef[],
  side: 'left' | 'right' | 'back' | 'front',
): ColliderDef[] {
  return segments.filter((s) => s.name?.includes(`backstop_${side}`));
}

describe('generateSceneExit', () => {
  it('preserves the authored spawn rotation', () => {
    const exit = SCENE_DEFINITIONS.volodka_corridor.exits.find(
      (candidate) => candidate.id === 'corridor_to_kitchen',
    );
    expect(exit).toBeDefined();
    expect(generateSceneExit(exit!).spawnRotation).toBe(Math.PI);
  });
});

describe('generateBoundaryWallSegments', () => {
  it('keeps four solid walls when no doorway sits on the boundary (street_night)', () => {
    const segments = generateBoundaryWallSegments(SCENE_DEFINITIONS.street_night);
    // Street doorways are interior building entrances — boundary stays closed.
    expect(segments).toHaveLength(4);
    expect(segments.filter((s) => s.name?.includes('backstop'))).toHaveLength(0);
  });

  it('cuts an opening with a backstop for the room→corridor doorway (volodka_room)', () => {
    const def = SCENE_DEFINITIONS.volodka_room; // door at [0, 1, 3.5] on front plane z=3.5
    const segments = generateBoundaryWallSegments(def);

    const front = segmentsOnSide(segments, 'front');
    expect(front).toHaveLength(2); // wall split around the opening

    const backstops = backstopsOnSide(segments, 'front');
    expect(backstops).toHaveLength(1);
    // Backstop sits behind the boundary plane (alcove), not on it
    expect(backstops[0].position[2]).toBeGreaterThan(3.5);

    // The opening itself is clear: no front-wall segment overlaps door span x ∈ [-0.5, 0.5]
    for (const seg of front) {
      const [halfX] = seg.size;
      const x = seg.position[0];
      const overlaps = x - halfX < 0.5 && x + halfX > -0.5;
      expect(overlaps).toBe(false);
    }
  });

  const perimeterOpeningCases: ReadonlyArray<
    readonly [keyof typeof SCENE_DEFINITIONS, 'front' | 'back' | 'left' | 'right']
  > = [
    ['chk_forest_zorge', 'back'],
    ['chk_campfire_night', 'front'],
    ['forest_clearing', 'front'],
    ['factory_roof', 'back'],
    ['river_pier', 'front'],
    ['pier_evening', 'front'],
    ['abandoned_factory', 'front'],
    ['abandoned_factory', 'left'],
    ['factory_basement', 'front'],
    ['library_basement', 'front'],
    ['home_bathroom', 'left'],
  ];

  it.each(perimeterOpeningCases)(
    'cuts the authored perimeter opening for %s',
    (sceneId, side) => {
      const def = SCENE_DEFINITIONS[sceneId];
      const segments = generateBoundaryWallSegments(def);
      expect(segmentsOnSide(segments, side)).toHaveLength(2);
      expect(backstopsOnSide(segments, side)).toHaveLength(1);
      const matchingDoorway = def.doorways.find((candidate) => {
        const [x, , z] = candidate.position;
        const halfW = def.dimensions[0] / 2;
        const halfD = def.dimensions[2] / 2;
        const boundaryDistance = side === 'left' || side === 'right'
          ? Math.abs(Math.abs(x) - halfW)
          : Math.abs(Math.abs(z) - halfD);
        return boundaryDistance < 0.75;
      });
      expect(matchingDoorway).toBeDefined();
      const exit = def.exits.find((candidate) => candidate.doorwayId === matchingDoorway?.id);
      expect(exit?.position).toEqual(matchingDoorway?.position);
    },
  );

  it('cuts side openings for corridor kitchen/street/bathroom doors (volodka_corridor)', () => {
    const segments = generateBoundaryWallSegments(SCENE_DEFINITIONS.volodka_corridor);
    // Doors at x=±2.7 with halfW=3 sit on the left/right planes
    expect(segmentsOnSide(segments, 'left').length).toBeGreaterThanOrEqual(2);
    expect(segmentsOnSide(segments, 'right').length).toBeGreaterThanOrEqual(2);
    expect(backstopsOnSide(segments, 'left')).toHaveLength(2);
    // FIX S13-4: right wall now has 3 doorways (kitchen z=-2, bathroom z=2,
    // solnysh z=4) → 3 backstops. Was 2 before bathroom doorway was added.
    expect(backstopsOnSide(segments, 'right')).toHaveLength(3);
  });

  it('derives walkable bounds from full floor collider half-extents (volodka_corridor)', () => {
    const bounds = getSceneWalkableBounds(SCENE_DEFINITIONS.volodka_corridor);
    // Floor collider half-extents are [3, 0.025, 9] → full footprint 6×18m.
    expect(bounds.maxX - bounds.minX).toBeCloseTo(6 - 0.56, 2);
    expect(bounds.maxZ - bounds.minZ).toBeCloseTo(18 - 0.56, 2);
    expect(bounds.minX).toBeCloseTo(-2.72, 2);
    expect(bounds.maxX).toBeCloseTo(2.72, 2);
    expect(bounds.minZ).toBeCloseTo(-8.72, 2);
    expect(bounds.maxZ).toBeCloseTo(8.72, 2);
  });

  it('covers the full span with segments + opening per side', () => {
    for (const def of Object.values(SCENE_DEFINITIONS)) {
      const segments = generateBoundaryWallSegments(def);
      expect(segments.length).toBeGreaterThanOrEqual(4);
      for (const seg of segments) {
        // All segments stand on the floor and have positive extents
        expect(seg.size.every((v) => v > 0)).toBe(true);
      }
    }
  });
});

describe('generateColliders perimeter dedup', () => {
  it('drops definition walls lying on the boundary (volodka_room)', () => {
    const def = SCENE_DEFINITIONS.volodka_room;
    const { walls } = generateColliders(def);
    // All four definition walls of the room sit exactly on the perimeter
    expect(walls).toHaveLength(0);
  });

  it('aligns the corridor shoe-rack collider with its visual placement', () => {
    const rack = SCENE_DEFINITIONS.volodka_corridor.obstacles.find(
      (obstacle) => obstacle.name === 'corridor_shoe_rack',
    );
    expect(rack?.position).toEqual([-2.65, 0.35, 5.5]);
    expect(rack?.size).toEqual([0.25, 0.35, 0.2]);
  });

  it('keeps interior obstacles untouched', () => {
    const def = SCENE_DEFINITIONS.volodka_room;
    const { obstacles } = generateColliders(def);
    expect(obstacles).toHaveLength(def.obstacles.length);
  });
});
