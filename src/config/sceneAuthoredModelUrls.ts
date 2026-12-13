import type { SceneId } from '@/shared/types/game';
import type { SceneAssetQualityTier } from '@/config/assetOwnership';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';

/**
 * Directly mounted authored GLB URLs that do not flow through the generic
 * scene prop/manifest registries. Keep this list aligned with the Authored*
 * prop components so scene transitions can retain shared URLs and evict
 * room-only assets. Rendering remains owned by the scene components.
 */
interface SceneAuthoredModelEntry {
  urls: readonly string[];
  /** This visual only mounts the direct GLBs when the procedural-lite path is off. */
  minimumTier?: 'highUltra';
}

const SCENE_AUTHORED_MODEL_URLS: Partial<Record<SceneId, SceneAuthoredModelEntry>> = {
  volodka_room: {
    urls: [
      POLYHAVEN_MODELS.gothicBed,
      POLYHAVEN_MODELS.armChair,
      POLYHAVEN_MODELS.hangingPictureFrame,
      POLYHAVEN_MODELS.shutterWindow,
      POLYHAVEN_MODELS.paintedWoodenTable,
      POLYHAVEN_MODELS.deskLampArm,
      POLYHAVEN_MODELS.cassettePlayer,
      POLYHAVEN_MODELS.paintedWoodenCabinet,
    ],
  },
  // OfficeDayVisual mounts these two GLBs directly via AuthoredOfficeProp
  // only when useAuthoredShell is active (High/Ultra).
  office_day: {
    minimumTier: 'highUltra',
    urls: [
      POLYHAVEN_MODELS.armChair,
      POLYHAVEN_MODELS.paintedWoodenTable,
    ],
  },
};

export function getSceneAuthoredModelUrls(
  sceneId: SceneId,
  qualityTier?: SceneAssetQualityTier,
): readonly string[] {
  const entry = SCENE_AUTHORED_MODEL_URLS[sceneId];
  if (!entry) return [];
  if (qualityTier === 'lite' && entry.minimumTier === 'highUltra') return [];
  return entry.urls;
}

export function getAllSceneAuthoredModelUrls(): string[] {
  return [...new Set(Object.values(SCENE_AUTHORED_MODEL_URLS).flatMap((entry) => entry?.urls ?? []))];
}
