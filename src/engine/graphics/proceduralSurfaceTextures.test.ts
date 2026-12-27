import { describe, expect, it, afterEach } from 'vitest';
import * as THREE from 'three';
import { resetGfxPressureLevel, setGfxPressureLevel } from './gfxPressureState';
import {
  applySurfaceDetailMaps,
  clearSurfaceDetailCache,
  getCachedSurfaceDetailMaps,
  resolveSurfaceTextureSize,
  sampleTiledValueNoise,
} from './proceduralSurfaceTextures';

describe('proceduralSurfaceTextures', () => {
  afterEach(() => {
    clearSurfaceDetailCache();
  });

  it('resolves texture size from quality scale', () => {
    expect(resolveSurfaceTextureSize(0.25)).toBe(64);
    expect(resolveSurfaceTextureSize(0.5)).toBe(128);
    expect(resolveSurfaceTextureSize(1)).toBe(512);
  });

  it('caches asphalt detail maps and applies them to a material', () => {
    const a = getCachedSurfaceDetailMaps('asphalt', 0.5);
    const b = getCachedSurfaceDetailMaps('asphalt', 0.5);
    expect(a).toBe(b);
    expect(a.map).toBeInstanceOf(THREE.DataTexture);
    expect(a.normalMap).toBeInstanceOf(THREE.DataTexture);
    expect(a.roughnessMap).toBeInstanceOf(THREE.DataTexture);
    expect(a.metalnessMap).toBeInstanceOf(THREE.DataTexture);

    const roughness = a.roughnessMap.image.data as Uint8Array;
    const metalness = a.metalnessMap!.image.data as Uint8Array;
    let minRoughness = 255;
    let maxRoughness = 0;
    let minMetalness = 255;
    let maxMetalness = 0;
    for (let index = 0; index < roughness.length; index += 4) {
      minRoughness = Math.min(minRoughness, roughness[index]!);
      maxRoughness = Math.max(maxRoughness, roughness[index]!);
      minMetalness = Math.min(minMetalness, metalness[index]!);
      maxMetalness = Math.max(maxMetalness, metalness[index]!);
    }
    expect(minRoughness).toBeLessThan(100);
    expect(maxRoughness).toBeGreaterThan(190);
    expect(minMetalness).toBeLessThan(40);
    expect(maxMetalness).toBeGreaterThan(180);

    const mat = new THREE.MeshStandardMaterial();
    applySurfaceDetailMaps(mat, 'asphalt', 0.5, 1);
    expect(mat.map).toBeTruthy();
    expect(mat.normalMap).toBeTruthy();
    expect(mat.roughnessMap).toBeTruthy();
    expect(mat.metalnessMap).toBeTruthy();
    applySurfaceDetailMaps(mat, 'concrete', 0.5, 1);
    expect(mat.metalnessMap).toBeNull();
    mat.dispose();
  });

  it('evicts old shared detail maps when the adaptive texture tier changes', () => {
    const high = getCachedSurfaceDetailMaps('wood', 1);
    expect(high.map.image.width).toBe(512);

    setGfxPressureLevel('memory');

    const reduced = getCachedSurfaceDetailMaps('wood', 0.5);
    expect(reduced).not.toBe(high);
    expect(reduced.map.image.width).toBe(128);
    expect(high.map.image.width).toBe(512);

    resetGfxPressureLevel();
  });

  it('uses a deterministic noise field that repeats without a tile seam', () => {
    const sample = (x: number, y: number, cells: number, seed: number) =>
      sampleTiledValueNoise(x, y, cells, seed);
    expect(sample(0.213, 0.417, 7, 62002)).toBeCloseTo(sample(1.213, 0.417, 7, 62002), 12);
    expect(sample(0.213, 0.417, 7, 62002)).toBeCloseTo(sample(0.213, 1.417, 7, 62002), 12);

    const asphalt = getCachedSurfaceDetailMaps('asphalt', 0.25);
    expect(asphalt.roughnessMap.wrapS).toBe(THREE.RepeatWrapping);
    expect(asphalt.roughnessMap.wrapT).toBe(THREE.RepeatWrapping);
  });

  it('builds sidewalk tile maps', () => {
    const maps = getCachedSurfaceDetailMaps('sidewalk', 0.25);
    expect(maps.repeat).toBeGreaterThan(0);
    expect((maps.map.image.data as Uint8Array).byteLength).toBeGreaterThan(0);
  });
});
