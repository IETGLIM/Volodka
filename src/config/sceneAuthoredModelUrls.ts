import type { SceneId } from '@/shared/types/game';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';

/**
 * Directly mounted authored GLB URLs that do not flow through the generic
 * scene prop/manifest registries. Keep this list aligned with direct useGLTF
 * call-sites in scene visuals; the readiness audit validates every URL on disk.
 */
const SCENE_AUTHORED_MODEL_URLS: Partial<Record<SceneId, readonly string[]>> = {
  volodka_room: [
    POLYHAVEN_MODELS.oldBedFrame,
    POLYHAVEN_MODELS.armChair,
    POLYHAVEN_MODELS.hangingPictureFrame,
    POLYHAVEN_MODELS.shutterWindow,
    POLYHAVEN_MODELS.paintedWoodenTable,
    POLYHAVEN_MODELS.deskLampArm,
    POLYHAVEN_MODELS.cassettePlayer,
    POLYHAVEN_MODELS.paintedWoodenCabinet,
  ],
  procedural_aaa: [
    // ProceduralAaaGlbLandmarks are authored directly in the hybrid SDF world.
    POLYHAVEN_MODELS.fireEscape,
    POLYHAVEN_MODELS.shutterDoor,
    POLYHAVEN_MODELS.streetLamp,
    POLYHAVEN_MODELS.roadBarrier,
    POLYHAVEN_MODELS.barrel,
    POLYHAVEN_MODELS.industrialLamp,
  ],
};

export function getSceneAuthoredModelUrls(sceneId: SceneId): readonly string[] {
  return SCENE_AUTHORED_MODEL_URLS[sceneId] ?? [];
}

export function getAllSceneAuthoredModelUrls(): string[] {
  return [...new Set(Object.values(SCENE_AUTHORED_MODEL_URLS).flatMap((urls) => urls ?? []))];
}
