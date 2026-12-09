/**
 * Contract for the canonical Poly Haven asset catalog.
 * All quality tiers share the same authored texture/HDRI files; performance
 * tiers may alter render budgets and procedural detail, never source identity.
 */
import { describe, it, expect } from 'vitest';
import {
  getPolyHavenFallbackMapUrl,
  getPolyHavenFallbackPbrUrls,
  getPolyHavenMapUrl,
  getPolyHavenPbrUrls,
  POLYHAVEN_KTX2_MAP_KINDS,
  POLYHAVEN_MAP_KINDS,
  POLYHAVEN_MATERIAL_IDS,
  POLYHAVEN_TEXTURE_RESOLUTION,
  resolveHeroHdriPath,
} from '@/config/polyhavenAssets';

describe('polyhavenAssets: canonical 1k source routing', () => {
  it('uses one canonical 1k source path for every material and map', () => {
    expect(POLYHAVEN_TEXTURE_RESOLUTION).toBe('1k');
    expect(POLYHAVEN_MATERIAL_IDS).toHaveLength(5);
    expect(POLYHAVEN_MAP_KINDS).toHaveLength(4);

    for (const materialId of POLYHAVEN_MATERIAL_IDS) {
      for (const map of POLYHAVEN_MAP_KINDS) {
        expect(getPolyHavenMapUrl(materialId, map)).toContain(`_${POLYHAVEN_TEXTURE_RESOLUTION}.`);
      }
    }
  });

  it('routes diff/rough/ao to KTX2 and normals to WebP at canonical resolution', () => {
    expect(getPolyHavenMapUrl('asphalt_02', 'diff')).toBe(
      '/textures/polyhaven/asphalt_02/asphalt_02_diff_1k.ktx2',
    );
    expect(getPolyHavenMapUrl('asphalt_02', 'rough')).toBe(
      '/textures/polyhaven/asphalt_02/asphalt_02_rough_1k.ktx2',
    );
    expect(getPolyHavenMapUrl('asphalt_02', 'ao')).toBe(
      '/textures/polyhaven/asphalt_02/asphalt_02_ao_1k.ktx2',
    );
    expect(getPolyHavenMapUrl('asphalt_02', 'nor_gl')).toBe(
      '/textures/polyhaven/asphalt_02/asphalt_02_nor_gl_1k.webp',
    );
  });

  it('keeps the WebP fallback on the same 1k source and normals identical', () => {
    expect(getPolyHavenFallbackMapUrl('asphalt_02', 'diff')).toBe(
      '/textures/polyhaven/asphalt_02/asphalt_02_diff_1k.webp',
    );
    expect(getPolyHavenFallbackMapUrl('metal_plate', 'nor_gl')).toBe(
      getPolyHavenMapUrl('metal_plate', 'nor_gl'),
    );
  });

  it('keeps the PBR primary/fallback set coherent', () => {
    const urls = getPolyHavenPbrUrls('plastered_wall');
    expect(Object.keys(urls).sort()).toEqual([
      'aoMap',
      'map',
      'normalMap',
      'repeat',
      'roughnessMap',
    ]);
    expect(urls.map).toBe('/textures/polyhaven/plastered_wall/plastered_wall_diff_1k.ktx2');
    expect(urls.map.endsWith('.ktx2')).toBe(true);
    expect(urls.normalMap.endsWith('.webp')).toBe(true);
    expect(urls.roughnessMap.endsWith('.ktx2')).toBe(true);
    expect(urls.aoMap.endsWith('.ktx2')).toBe(true);

    const fallback = getPolyHavenFallbackPbrUrls('plastered_wall');
    expect(fallback.map).toBe(getPolyHavenFallbackMapUrl('plastered_wall', 'diff'));
    expect(fallback.normalMap).toBe(urls.normalMap);
    expect(fallback.repeat).toBe(urls.repeat);
  });

  it('uses one canonical 1k photographic HDRI for hero night scenes', () => {
    expect(resolveHeroHdriPath('street_night')).toBe('/hdri/moonlit_golf_1k.hdr');
    expect(resolveHeroHdriPath('city_square')).toBe('/hdri/moonlit_golf_1k.hdr');
  });

  it('keeps KTX2 limited to the measured {ao, diff, rough} map set', () => {
    expect([...POLYHAVEN_KTX2_MAP_KINDS].sort()).toEqual(['ao', 'diff', 'rough']);
  });
});
