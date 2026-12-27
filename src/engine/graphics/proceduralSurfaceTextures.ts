/**
 * Cached procedural surface detail maps (albedo micro-variation, normal, roughness).
 * Built as DataTextures so unit tests and headless boots do not need a full Canvas2D.
 */

import { ColorSpace, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture, Vector2 } from 'three';
import { seededRand } from '@/shared/utils/seededRand';
import { subscribeGfxPressureLevel } from './gfxPressureState';
import { registerHmrDispose } from '@/shared/dev/hmrDispose';

export type SurfaceDetailKind = 'asphalt' | 'concrete' | 'plaster' | 'wood' | 'sidewalk';

export interface SurfaceDetailMaps {
  map: DataTexture;
  normalMap: DataTexture;
  roughnessMap: DataTexture;
  /** Optional per-pixel metallic response; currently authored for wet asphalt puddles. */
  metalnessMap?: DataTexture;
  /** Water coverage mask used by the PBR puddle overlay. White = pooled water. */
  puddleMaskMap?: DataTexture;
  /** Two seamless ripple layers: one tangent-space normal, one bump-height field. */
  rippleNormalMap?: DataTexture;
  rippleHeightMap?: DataTexture;
  /** Suggested tile repeat for a ~10m surface. */
  repeat: number;
}

const cache = new Map<string, SurfaceDetailMaps>();

function makeDataTexture(
  data: Uint8Array,
  size: number,
  colorSpace: ColorSpace,
): DataTexture {
  const tex = new DataTexture(data, size, size);
  tex.colorSpace = colorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function alloc(size: number): Uint8Array {
  return new Uint8Array(size * size * 4);
}

function writeNoise(
  out: Uint8Array,
  size: number,
  seed: number,
  amp: number,
  base: number,
): void {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n =
        seededRand(seed + x * 73856093 + y * 19349663) * amp
        + seededRand(seed + x * 83492791 + y * 297121507) * (amp * 0.45);
      const v = Math.max(0, Math.min(255, Math.round(base + n)));
      out[i] = v;
      out[i + 1] = v;
      out[i + 2] = v;
      out[i + 3] = 255;
    }
  }
}

function heightToNormal(height: Uint8Array, size: number, strength: number): Uint8Array {
  const out = alloc(size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const hL = height[((y * size + ((x - 1 + size) % size)) * 4)]!;
      const hR = height[((y * size + ((x + 1) % size)) * 4)]!;
      const hD = height[((((y - 1 + size) % size) * size + x) * 4)]!;
      const hU = height[((((y + 1) % size) * size + x) * 4)]!;
      const dx = ((hL - hR) / 255) * strength;
      const dy = ((hD - hU) / 255) * strength;
      out[i] = Math.round((dx + 1) * 0.5 * 255);
      out[i + 1] = Math.round((dy + 1) * 0.5 * 255);
      out[i + 2] = 255;
      out[i + 3] = 255;
    }
  }
  return out;
}

/**
 * Seamless multi-scale value noise. Integer lattice periods keep opposite
 * texture edges continuous when the asphalt tile repeats across the street.
 * Exported for a direct periodicity regression test.
 */
export function sampleTiledValueNoise(
  x: number,
  y: number,
  cells: number,
  seed: number,
): number {
  const gx = x * cells;
  const gy = y * cells;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const tx = gx - ix;
  const ty = gy - iy;
  const fade = (value: number) => value * value * (3 - 2 * value);
  const sx = fade(tx);
  const sy = fade(ty);
  const lattice = (dx: number, dy: number) => {
    const cellX = (ix + dx + cells) % cells;
    const cellY = (iy + dy + cells) % cells;
    return seededRand(seed + cellX * 73856093 + cellY * 19349663);
  };
  const top = lattice(0, 0) * (1 - sx) + lattice(1, 0) * sx;
  const bottom = lattice(0, 1) * (1 - sx) + lattice(1, 1) * sx;
  return top * (1 - sy) + bottom * sy;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Asphalt keeps a subtle dry aggregate response, while nested seamless noise
 * draws broad, irregular puddles. applyWetness() scales the base material with
 * live rainfall, so the same mask becomes much more reflective in a storm.
 */
function buildAsphalt(size: number): SurfaceDetailMaps {
  const albedo = alloc(size);
  const height = alloc(size);
  const rough = alloc(size);
  const metal = alloc(size);
  const puddleMask = alloc(size);
  const rippleNormalHeight = alloc(size);
  const rippleBumpHeight = alloc(size);
  writeNoise(height, size, 51001, 90, 128);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;
      const broad = sampleTiledValueNoise(u, v, 3, 62001);
      const medium = sampleTiledValueNoise(u, v, 7, 62002);
      const edgeDetail = sampleTiledValueNoise(u, v, 15, 62003);
      const puddleField = broad * 0.62 + medium * 0.28 + edgeDetail * 0.1;
      const puddle = smoothstep(0.51, 0.67, puddleField);
      const aggregate = seededRand(45000 + i);
      const n = height[i]! - 128;

      const dampenedAlbedo = 1 - puddle * 0.2;
      const baseRed = 40 + n * 0.22;
      const baseGreen = 42 + n * 0.2;
      const baseBlue = 58 + n * 0.28;
      albedo[i] = Math.max(16, Math.min(70, baseRed * dampenedAlbedo));
      albedo[i + 1] = Math.max(16, Math.min(72, baseGreen * dampenedAlbedo));
      albedo[i + 2] = Math.max(22, Math.min(90, baseBlue * dampenedAlbedo));
      albedo[i + 3] = 255;

      // Small mineral chips stay visible outside the smooth water pockets.
      if (aggregate > 0.985 && puddle < 0.25) {
        const chip = 90 + seededRand(46000 + i) * 40;
        albedo[i] = chip;
        albedo[i + 1] = chip * 0.95;
        albedo[i + 2] = chip * 1.05;
      }

      // White = rough/dry, black = smooth/puddled. The map multiplies the
      // material roughness, whose base value is animated by live rain.
      const roughness = Math.round(232 - puddle * 174 + (aggregate - 0.5) * 8);
      rough[i] = roughness;
      rough[i + 1] = roughness;
      rough[i + 2] = roughness;
      rough[i + 3] = 255;

      // White mask drives the separate clear-coated puddle layer on the real
      // Poly Haven PBR ground. It shares the same world tiling as the asphalt.
      const puddleByte = Math.round(puddle * 255);
      puddleMask[i] = puddleByte;
      puddleMask[i + 1] = puddleByte;
      puddleMask[i + 2] = puddleByte;
      puddleMask[i + 3] = 255;

      // Two seamless wave fields are authored at different spatial scales.
      // Their UVs scroll independently at runtime to create cross-moving ripples.
      const tau = Math.PI * 2;
      const rippleA =
        Math.sin(tau * (u * 11 + v * 3))
        + 0.48 * Math.sin(tau * (u * 5 - v * 13));
      const rippleB =
        0.68 * Math.sin(tau * (u * 23 - v * 7))
        + 0.32 * Math.sin(tau * (u * 17 + v * 19));
      const normalHeight = Math.round(128 + puddle * rippleA * 10);
      const bumpHeight = Math.round(128 + puddle * rippleB * 15);
      for (let channel = 0; channel < 3; channel += 1) {
        rippleNormalHeight[i + channel] = normalHeight;
        rippleBumpHeight[i + channel] = bumpHeight;
      }
      rippleNormalHeight[i + 3] = 255;
      rippleBumpHeight[i + 3] = 255;

      // Wet pockets catch more environment reflection than coarse asphalt.
      const metalness = Math.round(22 + puddle * 208);
      metal[i] = metalness;
      metal[i + 1] = metalness;
      metal[i + 2] = metalness;
      metal[i + 3] = 255;

      // Water smooths the smallest aggregate relief without erasing road grain.
      const flattenedHeight = Math.round(128 + n * (1 - puddle * 0.7));
      height[i] = flattenedHeight;
      height[i + 1] = flattenedHeight;
      height[i + 2] = flattenedHeight;
    }
  }

  return {
    map: makeDataTexture(albedo, size, SRGBColorSpace),
    normalMap: makeDataTexture(heightToNormal(height, size, 0.55), size, NoColorSpace),
    roughnessMap: makeDataTexture(rough, size, NoColorSpace),
    metalnessMap: makeDataTexture(metal, size, NoColorSpace),
    puddleMaskMap: makeDataTexture(puddleMask, size, NoColorSpace),
    rippleNormalMap: makeDataTexture(
      heightToNormal(rippleNormalHeight, size, 1.8),
      size,
      NoColorSpace,
    ),
    rippleHeightMap: makeDataTexture(rippleBumpHeight, size, NoColorSpace),
    repeat: 8,
  };
}

function buildConcrete(size: number): SurfaceDetailMaps {
  const albedo = alloc(size);
  const height = alloc(size);
  const rough = alloc(size);
  writeNoise(height, size, 73001, 70, 128);
  writeNoise(rough, size, 74001, 40, 200);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n = height[i]! - 128;
      albedo[i] = Math.max(55, Math.min(120, 78 + n * 0.3));
      albedo[i + 1] = Math.max(55, Math.min(118, 76 + n * 0.28));
      albedo[i + 2] = Math.max(60, Math.min(130, 88 + n * 0.32));
      albedo[i + 3] = 255;
      rough[i + 3] = 255;
    }
  }

  // Hairline cracks
  for (let c = 0; c < 7; c++) {
    let x = Math.floor(seededRand(72200 + c) * size);
    let y = Math.floor(seededRand(72300 + c) * size);
    for (let s = 0; s < 40; s++) {
      x = (x + Math.floor((seededRand(72400 + c * 40 + s) - 0.5) * 6) + size) % size;
      y = (y + Math.floor((seededRand(72500 + c * 40 + s) - 0.5) * 6) + size) % size;
      const i = (y * size + x) * 4;
      albedo[i] = 30;
      albedo[i + 1] = 30;
      albedo[i + 2] = 40;
    }
  }

  return {
    map: makeDataTexture(albedo, size, SRGBColorSpace),
    normalMap: makeDataTexture(heightToNormal(height, size, 0.4), size, NoColorSpace),
    roughnessMap: makeDataTexture(rough, size, NoColorSpace),
    // FIX v4.36.0 (тайлинг-прыжок): было 6 — при смене процедурного фолбэка на
    // PBR-набор concrete_floor_painted (DEFAULT_REPEAT 5) плотность тайлов
    // прыгала на 20%. Выравнено на PBR-значение.
    repeat: 5,
  };
}

function buildPlaster(size: number): SurfaceDetailMaps {
  const albedo = alloc(size);
  const height = alloc(size);
  const rough = alloc(size);
  writeNoise(height, size, 82001, 58, 128);
  writeNoise(rough, size, 83001, 42, 195);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n = height[i]! - 128;
      // Cooler, dirtier plaster — less candy Kenney beige.
      albedo[i] = Math.max(72, Math.min(132, 102 + n * 0.24));
      albedo[i + 1] = Math.max(70, Math.min(128, 98 + n * 0.22));
      albedo[i + 2] = Math.max(66, Math.min(120, 92 + n * 0.2));
      albedo[i + 3] = 255;

      // Water stains / nicotine bloom along soft vertical bands
      if (seededRand(84000 + i) > 0.965) {
        albedo[i] = Math.max(40, albedo[i]! - 28);
        albedo[i + 1] = Math.max(38, albedo[i + 1]! - 26);
        albedo[i + 2] = Math.max(36, albedo[i + 2]! - 18);
        rough[i] = Math.min(255, rough[i]! + 35);
      }

      rough[i + 1] = rough[i]!;
      rough[i + 2] = rough[i]!;
      rough[i + 3] = 255;
    }
  }

  // Hairline wall cracks
  for (let c = 0; c < 5; c++) {
    let x = Math.floor(seededRand(85000 + c) * size);
    let y = Math.floor(seededRand(85100 + c) * size);
    for (let s = 0; s < 28; s++) {
      x = (x + Math.floor((seededRand(85200 + c * 40 + s) - 0.5) * 5) + size) % size;
      y = (y + Math.floor((seededRand(85300 + c * 40 + s) - 0.5) * 5) + size) % size;
      const i = (y * size + x) * 4;
      albedo[i] = 48;
      albedo[i + 1] = 46;
      albedo[i + 2] = 52;
    }
  }

  return {
    map: makeDataTexture(albedo, size, SRGBColorSpace),
    normalMap: makeDataTexture(heightToNormal(height, size, 0.36), size, NoColorSpace),
    roughnessMap: makeDataTexture(rough, size, NoColorSpace),
    repeat: 4,
  };
}

function buildWood(size: number): SurfaceDetailMaps {
  const albedo = alloc(size);
  const height = alloc(size);
  const rough = alloc(size);
  writeNoise(height, size, 92001, 55, 128);
  writeNoise(rough, size, 93001, 35, 165);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const band = Math.sin(x * 0.35 + seededRand(90000 + x) * 0.8) * 18;
      const shade = 88 + band + (height[i]! - 128) * 0.08;
      albedo[i] = Math.max(40, Math.min(160, shade));
      albedo[i + 1] = Math.max(30, Math.min(130, shade * 0.72));
      albedo[i + 2] = Math.max(20, Math.min(90, shade * 0.42));
      albedo[i + 3] = 255;
      rough[i + 3] = 255;
    }
  }

  return {
    map: makeDataTexture(albedo, size, SRGBColorSpace),
    normalMap: makeDataTexture(heightToNormal(height, size, 0.35), size, NoColorSpace),
    roughnessMap: makeDataTexture(rough, size, NoColorSpace),
    repeat: 3,
  };
}

function buildSidewalk(size: number): SurfaceDetailMaps {
  const base = buildConcrete(size);
  const src = base.map.image.data as Uint8Array;
  const albedo = new Uint8Array(src);
  const tile = Math.max(8, Math.floor(size / 4));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x % tile === 0 || y % tile === 0) {
        const i = (y * size + x) * 4;
        albedo[i] = 35;
        albedo[i + 1] = 35;
        albedo[i + 2] = 48;
      }
    }
  }
  // Own textures so cache disposal never double-frees concrete entries.
  base.map.dispose();
  return {
    map: makeDataTexture(albedo, size, SRGBColorSpace),
    normalMap: base.normalMap,
    roughnessMap: base.roughnessMap,
    repeat: 5,
  };
}

function buildKind(kind: SurfaceDetailKind, size: number): SurfaceDetailMaps {
  switch (kind) {
    case 'asphalt':
      return buildAsphalt(size);
    case 'concrete':
      return buildConcrete(size);
    case 'plaster':
      return buildPlaster(size);
    case 'wood':
      return buildWood(size);
    case 'sidewalk':
      return buildSidewalk(size);
    default: {
      const _exhaustive: never = kind;
      return _exhaustive;
    }
  }
}

/** Resolution by quality — keep GPU memory modest for browser 60 FPS. */
export function resolveSurfaceTextureSize(textureScale: 0.25 | 0.5 | 1): number {
  if (textureScale <= 0.25) return 64;
  if (textureScale <= 0.5) return 128;
  return 512; // high/ultra — 512² detail maps for hero surfaces
}

export function getCachedSurfaceDetailMaps(
  kind: SurfaceDetailKind,
  textureScale: 0.25 | 0.5 | 1 = 1,
): SurfaceDetailMaps {
  const size = resolveSurfaceTextureSize(textureScale);
  const key = `${kind}:${size}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const maps = buildKind(kind, size);
  cache.set(key, maps);
  return maps;
}

export function clearSurfaceDetailCache(): void {
  for (const maps of cache.values()) {
    maps.map.dispose();
    maps.normalMap.dispose();
    maps.roughnessMap.dispose();
    maps.metalnessMap?.dispose();
    maps.puddleMaskMap?.dispose();
    maps.rippleNormalMap?.dispose();
    maps.rippleHeightMap?.dispose();
  }
  cache.clear();
}

/** Apply tiled detail maps to a standard/physical material (mutates in place). */
export function applySurfaceDetailMaps(
  material: MeshStandardMaterial,
  kind: SurfaceDetailKind,
  textureScale: 0.25 | 0.5 | 1 = 1,
  repeatScale = 1,
): void {
  const maps = getCachedSurfaceDetailMaps(kind, textureScale);
  const repeat = maps.repeat * repeatScale;

  // Dispose previously-assigned clones BEFORE overwriting — Three.js
  // Material.dispose() does NOT dispose its textures (intentional), so re-applying
  // detail maps to an existing material would otherwise leak the previous clones.
  // Only touches textures we previously cloned here (tracked via userData marker),
  // so externally-owned maps (photo-source kitbash, MeshReflectorMaterial's own
  // render target, etc.) are never disposed by this routine.
  disposePrevSurfaceDetailClone(material.map);
  disposePrevSurfaceDetailClone(material.normalMap);
  disposePrevSurfaceDetailClone(material.roughnessMap);
  disposePrevSurfaceDetailClone(material.metalnessMap);

  const cloneMap = (src: DataTexture) => {
    const t = src.clone();
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.needsUpdate = true;
    // Mark as a surface-detail clone so the next applySurfaceDetailMaps call can
    // safely dispose this texture. Texture.copy() deep-copies userData via JSON,
    // so the marker stays local to this clone (cached source tex.userData is clean).
    t.userData.volodkaSurfaceDetailClone = true;
    return t;
  };

  material.map = cloneMap(maps.map);
  material.normalMap = cloneMap(maps.normalMap);
  material.normalScale = new Vector2(0.55, 0.55);
  material.roughnessMap = cloneMap(maps.roughnessMap);
  material.metalnessMap = maps.metalnessMap ? cloneMap(maps.metalnessMap) : null;
  material.needsUpdate = true;
}

/** Disposes a previously-assigned surface-detail clone (no-op for textures we don't own). */
function disposePrevSurfaceDetailClone(tex: Texture | null | undefined): void {
  if (tex && (tex as Texture & { userData?: Record<string, unknown> }).userData?.volodkaSurfaceDetailClone === true) {
    tex.dispose();
  }
}


/**
 * Procedural detail maps are shared GPU allocations. When the adaptive quality
 * overlay changes their resolution, release the old tier's source textures;
 * active materials own independent clones; consumers rebind them when their
 * quality-scaled surface material or scene is rebuilt.
 */
const unsubscribeGfxPressureCache = subscribeGfxPressureLevel(() => {
  clearSurfaceDetailCache();
});
registerHmrDispose(() => {
  unsubscribeGfxPressureCache();
  clearSurfaceDetailCache();
});
