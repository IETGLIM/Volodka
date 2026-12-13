/**
 * Evicts quality-dependent GPU caches when the graphics preset changes.
 * Registered once inside Canvas via GltfPipelineInit.
 */

import { Cache } from 'three';
import { registerHmrDispose } from '@/shared/dev/hmrDispose';
import { useGLTF } from '@react-three/drei';
import { ASSET_MANIFEST } from '@/config/assetManifest';
import { FPS_ARMS_URL } from '@/config/fpsArmsUrl';
import { getNpcModelUrls } from '@/config/npcModelRegistry';
import { getPropModelUrls } from '@/config/propModelRegistry';
import { getAllSceneAuthoredModelUrls } from '@/config/sceneAuthoredModelUrls';
import { QUALITY_GPU_CLEANUP } from '@/engine/graphics/graphicsSettingsStorage';
import { clearAmbientCrowdImpostorTexture } from '@/engine/graphics/ambientCrowdImpostorTexture';
import { clearHeroEnvMapCache } from '@/engine/graphics/proceduralEnvMaps';
import { clearSurfaceDetailCache } from '@/engine/graphics/proceduralSurfaceTextures';
import { clearSkyTextureCache } from '@/engine/graphics/proceduralSkyTextures';
import { evictCanvasTextureCache } from '@/engine/three/cachedCanvasTexture';
import { evictNpcTemplateCache } from '@/engine/three/npcTemplateCache';
import { evictTextureReuseMap } from '@/engine/three/textureReuseMap';

function collectQualityDependentGltfUrls(): string[] {
  const urls = new Set<string>([FPS_ARMS_URL]);

  for (const asset of Object.values(ASSET_MANIFEST)) {
    for (const lod of asset.lods) urls.add(lod.url);
    if (asset.variants) {
      for (const url of Object.values(asset.variants)) {
        if (url) urls.add(url);
      }
    }
  }

  for (const url of getPropModelUrls()) urls.add(url);
  for (const url of getAllSceneAuthoredModelUrls()) urls.add(url);
  for (const url of getNpcModelUrls()) urls.add(url);

  return [...urls];
}

/** Clear loader caches and module-level texture/material pools. */
export function evictQualityDependentGpuCache(): void {
  for (const url of collectQualityDependentGltfUrls()) {
    useGLTF.clear(url);
    Cache.remove(url);
  }
  evictCanvasTextureCache();
  clearSkyTextureCache();
  evictTextureReuseMap();
  evictNpcTemplateCache();
  // Singleton procedural GPU caches — PMREM env maps, surface detail DataTextures,
  // and the ambient crowd impostor atlas all live at module scope and otherwise
  // survive across scene transitions (several MB each).
  clearHeroEnvMapCache();
  clearSurfaceDetailCache();
  clearAmbientCrowdImpostorTexture();
}

let qualityGpuCleanupListener: EventListener | null = null;

export function registerQualityGpuCleanupListener(): void {
  if (qualityGpuCleanupListener || typeof window === 'undefined') return;
  qualityGpuCleanupListener = () => evictQualityDependentGpuCache();
  window.addEventListener(QUALITY_GPU_CLEANUP, qualityGpuCleanupListener);
}

/** Detach the actual listener before HMR or test re-registration. */
export function resetQualityGpuCleanupListener(): void {
  if (typeof window !== 'undefined' && qualityGpuCleanupListener) {
    window.removeEventListener(QUALITY_GPU_CLEANUP, qualityGpuCleanupListener);
  }
  qualityGpuCleanupListener = null;
}

registerHmrDispose(resetQualityGpuCleanupListener);

/** Test-only reset */
export function resetQualityGpuCleanupListenerForTests(): void {
  resetQualityGpuCleanupListener();
}
