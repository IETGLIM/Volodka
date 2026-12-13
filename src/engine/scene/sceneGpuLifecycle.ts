/**
 * Scene GPU lifecycle — evict previous scene loader cache, preload next scene GLBs.
 * Prop/NPC preloads are scoped per scene instead of loading the full registry.
 */

import { Cache } from 'three';
import { useGLTF } from '@react-three/drei';
import type { SceneId } from '@/shared/types/game';
import { sceneMatchesScheduleEntry, resolveDerivedSceneId } from '@/config/sceneInheritance';
import { NPC_SCHEDULES_MAP, ACT_SCHEDULE_OVERRIDES } from '@/data/npcSchedules';
import { getAssetDefinition, isAssetEffectiveShipped, resolveAssetUrlsForQuality } from '@/config/assetManifest';
import { getCurrentQualityPreset } from '@/engine/graphics/qualityPresets';
import { FPS_ARMS_URL } from '@/config/fpsArmsUrl';
import { preloadGltfAsset } from '@/components/3d/assets/GltfAsset';
import { preloadTriggerZoneProps } from '@/components/3d/TriggerZoneProp';
import { preloadScenePropDressing } from '@/components/3d/ScenePropDressing';
import { preloadSceneJsChunks } from '@/components/3d/sceneChunks/sceneChunkRegistry';
import { isUniqueNpcMeshOnDisk, resolveNpcModelUrl } from '@/config/npcModelRegistry';
import { getPropModelDefinition } from '@/config/propModelRegistry';
import { getScenePropDressingIds } from '@/config/scenePropDressing';
import {
  getSceneAssetOwnership,
  getSceneAssetQualityAvailability,
  isSceneAssetSystemAllowed,
  type SceneAssetQualityTier,
} from '@/config/assetOwnership';
import { getSceneStreetDressingUrls } from '@/config/streetDressingGpuUrls';
import { getSceneAuthoredModelUrls } from '@/config/sceneAuthoredModelUrls';
import { extendGltfLoader } from '@/engine/assets/gltfPipeline';
import {
  GltfPreloadPriority,
  resetGltfPreloadQueue,
  scheduleGltfPreload,
} from '@/engine/assets/gltfPreloadScheduler';
import { unloadSceneGpuResources } from '@/engine/three/unloadSceneGpuResources';

const extendLoader = extendGltfLoader as unknown as NonNullable<Parameters<typeof useGLTF>[3]>;

/**
 * Derived variants (pier_evening ↔ river_pier) share GPU pools — do not unload mid-hop.
 * Canonical guard for scene:unload GLTF eviction + module ownership release.
 */
export function shouldUnloadSceneGpuOnTransition(
  sceneId: SceneId,
  nextSceneId: SceneId,
): boolean {
  if (sceneId === nextSceneId) return false;
  return resolveDerivedSceneId(sceneId) !== resolveDerivedSceneId(nextSceneId);
}

/**
 * Single scene:unload teardown path: ownership claims + GLTF/Cache eviction.
 * Prefer this over ad-hoc dispose of module-level shared resources.
 */
export function releaseSceneGpuOnUnload(sceneId: SceneId, nextSceneId: SceneId): void {
  if (!shouldUnloadSceneGpuOnTransition(sceneId, nextSceneId)) return;
  unloadSceneGpuResources(resolveDerivedSceneId(sceneId));
  evictSceneGpuCache(sceneId, nextSceneId);
}

/** GLB assets warmed per scene — extend as interior props migrate off procedural meshes. */
const SCENE_GLTF_ASSETS: Partial<Record<SceneId, readonly string[]>> = {
  // Cafe's walkable envelope is procedural; only the High/Ultra manifest props are mounted.
  cafe_evening: ['env_cafe_props'],
  // Tree GLBs are owned by ScenePropDressing; do not warm the retired manifest pine.
  park_day: [],
  volodka_room: ['player_volodka'], // apartment_envelope.glb + ThinMonitors own the wake room
  // Office/library authored shells are blocked by ownership; their procedural envelopes are active.
  abandoned_factory: ['interior_factory'],
  factory_basement: ['interior_basement'],
  // RiverPierVisual owns the pier; the old path-stone GLB is not a pier.
  chk_forest_zorge: ['interior_forest_clearing'],
  street_night: [],
};

/** Kenney prop ids used per scene — derived from scenePropDressing placements. */
function getScenePropIds(
  sceneId: SceneId,
  qualityTier?: SceneAssetQualityTier,
): readonly string[] {
  return getScenePropDressingIds(sceneId, qualityTier);
}

/** All NPC ids that may appear in a scene (base schedules + act overrides). */
export function getScheduleBackedNpcIdsForScene(sceneId: SceneId): readonly string[] {
  const rootSceneId = resolveDerivedSceneId(sceneId);
  const ids = new Set<string>();

  for (const [npcId, schedule] of Object.entries(NPC_SCHEDULES_MAP)) {
    for (const entry of schedule.entries) {
      if (sceneMatchesScheduleEntry(rootSceneId, entry.sceneId)) {
        ids.add(npcId);
        break;
      }
    }
  }

  for (const override of ACT_SCHEDULE_OVERRIDES) {
    for (const entry of override.entries) {
      if (sceneMatchesScheduleEntry(rootSceneId, entry.sceneId)) {
        ids.add(override.npcId);
        break;
      }
    }
  }

  return [...ids].sort();
}

function getSceneNpcIds(sceneId: SceneId): readonly string[] {
  return getScheduleBackedNpcIdsForScene(sceneId);
}

export function getSceneGltfAssetIds(
  sceneId: SceneId,
  qualityTier?: SceneAssetQualityTier,
): readonly string[] {
  const rootSceneId = resolveDerivedSceneId(sceneId);
  const assetIds = SCENE_GLTF_ASSETS[rootSceneId] ?? [];
  if (!qualityTier) return assetIds;

  const ownership = getSceneAssetOwnership(rootSceneId);
  return assetIds.filter((assetId) => {
    const owners = ownership.filter((entry) => entry.assetIds?.includes(assetId));
    // Unowned player/NPC assets remain eligible; owned assets must have at
    // least one active runtime consumer on the destination tier.
    if (owners.length === 0) return true;
    return owners.some((entry) => {
      const runtimeOwnerAllowed = entry.systems.some(
        (system) =>
          system !== 'prune-deploy-assets' &&
          isSceneAssetSystemAllowed(rootSceneId, entry.slot, system),
      );
      return runtimeOwnerAllowed &&
        getSceneAssetQualityAvailability(rootSceneId, entry.slot, qualityTier) !== 'blocked';
    });
  });
}

function collectAssetUrls(assetId: string): string[] {
  const asset = getAssetDefinition(assetId);
  if (!asset) return [];
  // Eviction considers every possible variant; the destination keep-set below
  // retains only URLs selected by the current compression/LOD tier.
  const urls = new Set<string>();
  for (const lod of asset.lods) urls.add(lod.url);
  if (asset.variants) {
    for (const url of Object.values(asset.variants)) {
      if (url) urls.add(url);
    }
  }
  return [...urls];
}

function evictGltfUrl(url: string): void {
  useGLTF.clear(url);
  Cache.remove(url);
}

function preloadScenePropModels(sceneId: SceneId): void {
  const preset = getCurrentQualityPreset();
  preloadScenePropDressing(
    resolveDerivedSceneId(sceneId),
    preset.visualLite ? 'lite' : 'highUltra',
  );
}

function preloadSceneNpcModels(sceneId: SceneId): void {
  for (const npcId of getSceneNpcIds(sceneId)) {
    if (!isUniqueNpcMeshOnDisk(npcId)) continue;
    const url = resolveNpcModelUrl(npcId);
    if (!url) continue;
    scheduleGltfPreload(
      url,
      () => useGLTF.preload(url, true, true, extendLoader),
      GltfPreloadPriority.Low,
    );
  }
}

function preloadSceneStreetDressing(sceneId: SceneId, qualityTier: SceneAssetQualityTier): void {
  for (const url of getSceneStreetDressingUrls(sceneId, qualityTier)) {
    scheduleGltfPreload(
      url,
      () => useGLTF.preload(url, true, true, extendLoader),
      GltfPreloadPriority.High,
    );
  }
}

export function preloadSceneGpuAssets(sceneId: SceneId): void {
  resetGltfPreloadQueue();
  const preset = getCurrentQualityPreset();

  const qualityTier: SceneAssetQualityTier = preset.visualLite ? 'lite' : 'highUltra';
  for (const assetId of getSceneGltfAssetIds(sceneId, qualityTier)) {
    const priority = assetId.startsWith('interior_')
      ? GltfPreloadPriority.Deferred
      : GltfPreloadPriority.Critical;
    preloadGltfAsset(assetId, priority, preset.compression, preset.lodBias);
  }
  preloadTriggerZoneProps(sceneId, GltfPreloadPriority.High);
  preloadScenePropModels(sceneId);
  preloadSceneStreetDressing(sceneId, qualityTier);
  preloadSceneNpcModels(sceneId);
  if (isAssetEffectiveShipped('fps_arms')) {
    scheduleGltfPreload(
      FPS_ARMS_URL,
      () => useGLTF.preload(FPS_ARMS_URL, true, true, extendLoader),
      GltfPreloadPriority.Deferred,
    );
  }
}

/** Warm a single NPC GLB before approach / dialogue (interaction:start). */
export function preloadNpcModel(npcId: string): void {
  if (!isUniqueNpcMeshOnDisk(npcId)) return;
  const url = resolveNpcModelUrl(npcId);
  if (!url) return;
  scheduleGltfPreload(
    url,
    () => useGLTF.preload(url, true, true, extendLoader),
    GltfPreloadPriority.Critical,
  );
}

/** Remove loader + Cache entries for assets only used by `fromSceneId`. */
export function evictSceneGpuCache(fromSceneId: SceneId, keepSceneId?: SceneId): void {
  const fromRoot = resolveDerivedSceneId(fromSceneId);
  const keepRoot = keepSceneId !== undefined ? resolveDerivedSceneId(keepSceneId) : undefined;
  const activePreset = getCurrentQualityPreset();
  const qualityTier: SceneAssetQualityTier = activePreset.visualLite ? 'lite' : 'highUltra';
  // One URL-level keep-set spans every loader path. The same GLB can be owned
  // by a scene prop, a direct street visual, or a manifest bundle.
  const keepGltfUrls = new Set<string>();
  if (keepRoot !== undefined) {
    for (const assetId of getSceneGltfAssetIds(keepSceneId!, qualityTier)) {
      const asset = getAssetDefinition(assetId);
      if (!asset) continue;
      for (const url of resolveAssetUrlsForQuality(asset, activePreset.compression, activePreset.lodBias)) {
        keepGltfUrls.add(url);
      }
    }
    for (const propId of getScenePropIds(keepRoot, qualityTier)) {
      const def = getPropModelDefinition(propId);
      if (def) keepGltfUrls.add(def.url);
    }
    for (const npcId of getSceneNpcIds(keepSceneId!)) {
      const url = resolveNpcModelUrl(npcId);
      if (url) keepGltfUrls.add(url);
    }
    for (const url of getSceneStreetDressingUrls(keepSceneId!, qualityTier)) {
      keepGltfUrls.add(url);
    }
    for (const url of getSceneAuthoredModelUrls(keepRoot, qualityTier)) {
      keepGltfUrls.add(url);
    }
  }

  for (const assetId of SCENE_GLTF_ASSETS[fromRoot] ?? []) {
    for (const url of collectAssetUrls(assetId)) {
      // Keep only variants that this session's active quality tier can render
      // in the destination scene; stale compression/LOD entries are evicted.
      if (keepGltfUrls.has(url)) continue;
      evictGltfUrl(url);
    }
  }

  for (const propId of getScenePropIds(fromRoot)) {
    const def = getPropModelDefinition(propId);
    if (def && !keepGltfUrls.has(def.url)) evictGltfUrl(def.url);
  }

  for (const npcId of getSceneNpcIds(fromSceneId)) {
    const url = resolveNpcModelUrl(npcId);
    if (url && !keepGltfUrls.has(url)) evictGltfUrl(url);
  }

  // Source cleanup is deliberately unfiltered: a downgrade must also evict
  // High/Ultra-only URLs loaded before the active tier changed.
  for (const url of getSceneStreetDressingUrls(fromSceneId)) {
    if (!keepGltfUrls.has(url)) evictGltfUrl(url);
  }
  for (const url of getSceneAuthoredModelUrls(fromRoot)) {
    if (!keepGltfUrls.has(url)) evictGltfUrl(url);
  }
}

/** Evict old scene GPU cache, then preload the destination scene. */
export function handleSceneGpuTransition(fromSceneId: SceneId, toSceneId: SceneId): void {
  releaseSceneGpuOnUnload(fromSceneId, toSceneId);
  preloadSceneGpuAssets(toSceneId);
  preloadSceneJsChunks(toSceneId);
}

/** Warm GLTF decoder path during menu / boot. */
export function preloadAdjacentSceneAssets(sceneId: SceneId): void {
  preloadSceneGpuAssets(sceneId);
}
