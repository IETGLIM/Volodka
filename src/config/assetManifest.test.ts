import { describe, expect, it } from 'vitest';
import {
  ASSET_MANIFEST,
  isAssetEffectiveShipped,
  resolveAssetUrl,
  resolveAssetUrlsForQuality,
  type GltfAssetDefinition,
} from '@/config/assetManifest';
import { ASSET_DISK_SHIPPED } from '@/config/assetManifestShipped.generated';

describe('assetManifest effective shipped', () => {
  it('returns false for unknown assets', () => {
    expect(isAssetEffectiveShipped('not_a_real_asset')).toBe(false);
  });

  it('returns false for manifest entries not marked shipped', () => {
    const unshippedId = Object.entries(ASSET_MANIFEST).find(([, asset]) => asset.shipped !== true)?.[0];
    if (!unshippedId) return;
    expect(isAssetEffectiveShipped(unshippedId)).toBe(false);
  });

  it('respects ASSET_DISK_SHIPPED when a flag is present', () => {
    const flaggedId = Object.keys(ASSET_DISK_SHIPPED).find(
      (id) => ASSET_MANIFEST[id]?.shipped === true,
    );
    if (!flaggedId) return;
    expect(isAssetEffectiveShipped(flaggedId)).toBe(ASSET_DISK_SHIPPED[flaggedId] === true);
  });

  it('uses the generated Meshopt hero as the canonical player asset', () => {
    expect(ASSET_MANIFEST.player_volodka.lods[0]?.url).toContain(
      'characters/volodka/volodka_runtime.meshopt.glb',
    );
    expect(ASSET_MANIFEST.player_volodka.variants?.none).toBe(
      ASSET_MANIFEST.player_volodka.lods[0]?.url,
    );
  });

  it('does not preload the unused raw and duplicate NPC LOD variants', () => {
    const urls = resolveAssetUrlsForQuality(ASSET_MANIFEST.npc_albert!, 'draco', 1);
    expect(urls).toEqual(['/models/npcs/albert.draco.glb']);
  });

  it('falls back to the raw variant for a variant-only asset', () => {
    const asset: GltfAssetDefinition = {
      id: 'test_variant_only',
      category: 'prop',
      lods: [],
      variants: { none: '/models/test/raw.glb' },
    };
    expect(resolveAssetUrlsForQuality(asset, 'none', 1)).toEqual(['/models/test/raw.glb']);
    expect(resolveAssetUrlsForQuality(asset, 'draco', 1)).toEqual(['/models/test/raw.glb']);
    expect(resolveAssetUrl(asset, 'none', 0, 1)).toBe('/models/test/raw.glb');
    expect(resolveAssetUrl(asset, 'draco', 0, 1)).toBe('/models/test/raw.glb');
  });

  it('keeps real distant LODs while compressing only the highest-detail mesh', () => {
    const asset: GltfAssetDefinition = {
      id: 'test_lod_chain',
      category: 'environment',
      lods: [
        { url: '/models/test/high.glb', maxDistance: 0 },
        { url: '/models/test/medium.glb', maxDistance: 12 },
        { url: '/models/test/low.glb', maxDistance: 30 },
      ],
      variants: { draco: '/models/test/high.draco.glb' },
    };

    expect(resolveAssetUrlsForQuality(asset, 'draco', 1)).toEqual([
      '/models/test/high.draco.glb',
      '/models/test/medium.glb',
      '/models/test/low.glb',
    ]);
  });

  it('treats missing disk flags as shipped for backward compatibility', () => {
    const shippedId = Object.entries(ASSET_MANIFEST).find(([, asset]) => asset.shipped === true)?.[0];
    if (!shippedId || shippedId in ASSET_DISK_SHIPPED) return;
    expect(isAssetEffectiveShipped(shippedId)).toBe(true);
  });
});
