import { afterEach, describe, expect, it } from 'vitest';
import { setGfxPressureLevel, resetGfxPressureLevel } from '@/engine/graphics/gfxPressureState';
import { clearAllSessionQualityOverrides, setSessionAutoResolvedTier } from '@/engine/graphics/autoQualitySession';
import { clearSurfaceDetailCache } from '@/engine/graphics/proceduralSurfaceTextures';
import * as THREE from 'three';
import { weatherEnvironmentMaterials } from './weatherEnvironmentMaterials';

describe('weatherEnvironmentMaterials', () => {
  afterEach(() => {
    resetGfxPressureLevel();
    clearAllSessionQualityOverrides();
    clearSurfaceDetailCache();
  });
  it('pulls plaza kits away from mirror IBL', () => {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        roughness: 0.35,
        metalness: 0.9,
        envMapIntensity: 1.2,
      }),
    );
    root.add(mesh);

    weatherEnvironmentMaterials(root, 'plaza', { applyMaps: true });
    const mat = mesh.material as THREE.MeshStandardMaterial;
    expect(mat.envMapIntensity).toBeLessThanOrEqual(0.52);
    expect(mat.roughness).toBeGreaterThanOrEqual(0.62);
    expect(mat.metalness).toBeLessThanOrEqual(0.4);
    expect(mat.map).toBeTruthy();
    expect(mat.normalMap).toBeTruthy();
    expect(mat.roughnessMap).toBeTruthy();
  });

  it('uses the reduced procedural map tier for GLTF environment materials under critical pressure', () => {
    clearSurfaceDetailCache();
    setSessionAutoResolvedTier('high');
    setGfxPressureLevel('critical');

    const root = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshStandardMaterial({ roughness: 0.7, envMapIntensity: 1 }),
    );
    root.add(mesh);

    weatherEnvironmentMaterials(root, 'street', { applyMaps: true });

    const mat = mesh.material as THREE.MeshStandardMaterial;
    expect((mat.map?.image as { width?: number } | undefined)?.width).toBe(128);
    expect((mat.normalMap?.image as { width?: number } | undefined)?.width).toBe(128);
  });

  it('skips wear maps on small props when applyMaps is false', () => {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.2),
      new THREE.MeshStandardMaterial({ roughness: 0.4, envMapIntensity: 1 }),
    );
    root.add(mesh);
    weatherEnvironmentMaterials(root, 'prop', { applyMaps: false });
    const mat = mesh.material as THREE.MeshStandardMaterial;
    expect(mat.map).toBeNull();
    expect(mat.envMapIntensity).toBeLessThanOrEqual(0.5);
  });
});


