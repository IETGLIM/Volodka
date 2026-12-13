import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  applyPhotoPbrMapSetToRoot,
  classifyShellSurfaceRole,
  polyHavenIdForEnvironmentMood,
  polyHavenIdsForMood,
} from './applyPhotoPbrMaps';

function mkTex() {
  const t = new THREE.Texture();
  t.needsUpdate = true;
  return t;
}

function mkMaps() {
  return {
    map: mkTex(),
    normalMap: mkTex(),
    roughnessMap: mkTex(),
    aoMap: mkTex(),
    repeat: 2.5,
  };
}

describe('applyPhotoPbrMaps', () => {
  it('maps environment moods to shipped Poly Haven ids', () => {
    expect(polyHavenIdForEnvironmentMood('street')).toBe('asphalt_02');
    expect(polyHavenIdForEnvironmentMood('plaza')).toBe('concrete_floor_painted');
    expect(polyHavenIdForEnvironmentMood('interior')).toBe('plastered_wall');
    expect(polyHavenIdForEnvironmentMood('prop')).toBe('wood_floor');
  });

  it('splits floor/wall/ceiling material ids per mood', () => {
    const interior = polyHavenIdsForMood('interior');
    expect(interior.floor).toBe('wood_floor');
    expect(interior.wall).toBe('plastered_wall');
    expect(interior.ceiling).toBe('plastered_wall');

    const street = polyHavenIdsForMood('street');
    expect(street.floor).toBe('asphalt_02');
    expect(street.wall).toBe('concrete_floor_painted');
    expect(street.ceiling).toBe('metal_plate');
  });

  it('classifies mesh roles by name', () => {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 4));
    floor.name = 'Floor_01';
    expect(classifyShellSurfaceRole(floor)).toBe('floor');

    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 4));
    wall.name = 'Wall_Shell';
    expect(classifyShellSurfaceRole(wall)).toBe('wall');

    const ceil = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 4));
    ceil.name = 'Ceiling';
    expect(classifyShellSurfaceRole(ceil)).toBe('ceiling');
  });

  it('does not treat a volumetric combined room mesh named floor as a floor surface', () => {
    const root = new THREE.Group();
    const combinedRoom = new THREE.Mesh(
      new THREE.BoxGeometry(5, 3, 7),
      new THREE.MeshStandardMaterial(),
    );
    combinedRoom.name = 'floor';
    root.add(combinedRoom);

    applyPhotoPbrMapSetToRoot(root, {
      floor: mkMaps(),
      wall: mkMaps(),
      ceiling: mkMaps(),
    });

    expect((combinedRoom.material as THREE.MeshStandardMaterial).map).toBeNull();
    expect((combinedRoom.material as THREE.MeshStandardMaterial).normalMap).toBeNull();
  });

  it('does not apply large-surface photo maps to decorative room trim', () => {
    const root = new THREE.Group();
    const baseboard = new THREE.Mesh(
      new THREE.BoxGeometry(4.7, 0.09, 0.04),
      new THREE.MeshStandardMaterial(),
    );
    baseboard.name = 'floor_baseboard_back';
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(4.7, 0.045, 0.04),
      new THREE.MeshStandardMaterial(),
    );
    crown.name = 'ceiling_crown_back';
    const jamb = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 2.15, 0.07),
      new THREE.MeshStandardMaterial(),
    );
    jamb.name = 'wall_door_jamb_left';
    root.add(baseboard, crown, jamb);

    const maps = { floor: mkMaps(), wall: mkMaps(), ceiling: mkMaps() };
    applyPhotoPbrMapSetToRoot(root, maps);

    for (const mesh of [baseboard, crown, jamb]) {
      expect((mesh.material as THREE.MeshStandardMaterial).map).toBeNull();
      expect((mesh.material as THREE.MeshStandardMaterial).normalMap).toBeNull();
    }
  });

  it('applies distinct photo maps by surface role', () => {
    const root = new THREE.Group();
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(4, 3, 0.2),
      new THREE.MeshStandardMaterial({ color: '#ffffff' }),
    );
    wall.name = 'Wall_Shell';
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(4, 0.1, 4),
      new THREE.MeshStandardMaterial({ color: '#ffffff' }),
    );
    floor.name = 'Floor';
    root.add(wall, floor);

    const wallMaps = mkMaps();
    const floorMaps = mkMaps();
    applyPhotoPbrMapSetToRoot(root, {
      wall: wallMaps,
      floor: floorMaps,
      ceiling: mkMaps(),
    }, 1);

    expect((wall.material as THREE.MeshStandardMaterial).map).toBeTruthy();
    expect((floor.material as THREE.MeshStandardMaterial).map).toBeTruthy();
    expect((wall.material as THREE.MeshStandardMaterial).map).not.toBe(
      (floor.material as THREE.MeshStandardMaterial).map,
    );
  });
});
