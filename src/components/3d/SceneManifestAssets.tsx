/* ─── Volodka RPG – asset manifest GLB bundles in scene visuals ─── */

import { Suspense, useMemo } from 'react';
import { useCurrentSceneId } from '@/store/selectors';
import { getSceneManifestAssets } from '@/config/sceneManifestAssets';
import {
  getSceneAssetQualityAvailability,
  type SceneAssetQualityTier,
} from '@/config/assetOwnership';
import { useSceneLoadedGate } from '@/hooks/useSceneLoadedGate';
import { allowsGlbAssetRendering } from '@/engine/graphics/qualityPresets';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';
import { GltfAsset } from './assets/GltfAsset';

/** Renders shipped manifest bundles (env / vegetation) for the active scene. */
export function SceneManifestAssets() {
  const sceneId = useCurrentSceneId();
  const { preset } = useGraphicsQuality();
  const qualityTier: SceneAssetQualityTier = preset.visualLite ? 'lite' : 'highUltra';
  const sceneLoaded = useSceneLoadedGate(sceneId);
  const availability = getSceneAssetQualityAvailability(sceneId, 'manifest_environment', qualityTier);
  const placements = useMemo(() => getSceneManifestAssets(sceneId, qualityTier), [sceneId, qualityTier]);

  if (
    !allowsGlbAssetRendering(preset.environmentRenderMode) ||
    (availability === 'deferred' && !sceneLoaded) ||
    placements.length === 0
  ) {
    return null;
  }

  return (
    <group key={`manifest:${sceneId}`}>
      {placements.map((placement, index) => (
        <Suspense key={`${placement.assetId}:${index}`} fallback={null}>
          <GltfAsset
            assetId={placement.assetId}
            position={placement.position}
            rotation={placement.rotation}
            scale={placement.scale ?? 1}
            groundAnchor={placement.groundAnchor}
          />
        </Suspense>
      ))}
    </group>
  );
}
