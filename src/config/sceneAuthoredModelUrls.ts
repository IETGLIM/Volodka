import type { SceneId } from '@/shared/types/game';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';

/**
 * Directly mounted authored GLB URLs that do not flow through the generic
 * scene prop/manifest registries. Keep this list aligned with the Authored*
 * prop components so scene transitions can retain shared URLs and evict
 * room-only assets. Rendering remains owned by the scene components.
 */
const SCENE_AUTHORED_MODEL_URLS: Partial<Record<SceneId, readonly string[]>> = {
  volodka_room: [
    POLYHAVEN_MODELS.gothicBed,
    POLYHAVEN_MODELS.armChair,
    POLYHAVEN_MODELS.hangingPictureFrame,
    POLYHAVEN_MODELS.shutterWindow,
    POLYHAVEN_MODELS.paintedWoodenTable,
    POLYHAVEN_MODELS.deskLampArm,
    POLYHAVEN_MODELS.cassettePlayer,
    POLYHAVEN_MODELS.paintedWoodenCabinet,
  ],
  // OfficeDayVisual mounts these two GLBs directly via AuthoredOfficeProp.
  // They are also used by volodka_room, so both scene families retain them.
  office_day: [
    POLYHAVEN_MODELS.armChair,
    POLYHAVEN_MODELS.paintedWoodenTable,
  ],
};

export function getSceneAuthoredModelUrls(sceneId: SceneId): readonly string[] {
  return SCENE_AUTHORED_MODEL_URLS[sceneId] ?? [];
}

export function getAllSceneAuthoredModelUrls(): string[] {
  return [...new Set(Object.values(SCENE_AUTHORED_MODEL_URLS).flatMap((urls) => urls ?? []))];
}
