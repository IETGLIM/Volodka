import type { SceneId } from '@/shared/types/game';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';
import { publicAsset } from '@/config/publicAssetPath';

/**
 * Directly mounted authored GLB URLs that do not flow through the generic
 * scene prop/manifest registries. Keep this list aligned with direct useGLTF
 * call-sites in scene visuals; the readiness audit validates every URL on disk.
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
  office_day: [
    // AuthoredOfficeDesk in OfficeDayVisual bypasses ScenePropDressing.
    POLYHAVEN_MODELS.paintedWoodenTable,
    POLYHAVEN_MODELS.armChair,
    publicAsset('/models/props/terminal.glb'),
  ],
  city_square: [
    // AuthoredPlazaDressing/AuthoredPlazaLandmark in CitySquareVisual.
    POLYHAVEN_MODELS.roadBarrier,
    POLYHAVEN_MODELS.roadBarrierAlt,
    POLYHAVEN_MODELS.shutterDoor,
    POLYHAVEN_MODELS.metalTrashCan,
    POLYHAVEN_MODELS.trashbag,
    POLYHAVEN_MODELS.cardboardBox,
    POLYHAVEN_MODELS.wetFloorSign,
    POLYHAVEN_MODELS.barrel,
    POLYHAVEN_MODELS.utilityBox,
    POLYHAVEN_MODELS.powerBox,
    POLYHAVEN_MODELS.oldTyre,
    POLYHAVEN_MODELS.manholeCover,
    POLYHAVEN_MODELS.woodenCrate,
    POLYHAVEN_MODELS.exteriorAirconUnit,
    POLYHAVEN_MODELS.securityCamera,
    POLYHAVEN_MODELS.urbanFacade,
    POLYHAVEN_MODELS.fireEscape,
    POLYHAVEN_MODELS.bench,
    POLYHAVEN_MODELS.streetLamp,
    POLYHAVEN_MODELS.streetLampAlt,
    POLYHAVEN_MODELS.gothicStatue,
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
  street_night: [
    // StreetHybridGlbLandmarks are a direct visual overlay, separate from street dressing.
    POLYHAVEN_MODELS.fireEscape,
    POLYHAVEN_MODELS.shutterDoor,
    POLYHAVEN_MODELS.roadBarrier,
    POLYHAVEN_MODELS.barrel,
    POLYHAVEN_MODELS.metalTrashCan,
  ],
};

export function getSceneAuthoredModelUrls(sceneId: SceneId): readonly string[] {
  return SCENE_AUTHORED_MODEL_URLS[sceneId] ?? [];
}

export function getAllSceneAuthoredModelUrls(): string[] {
  return [...new Set(Object.values(SCENE_AUTHORED_MODEL_URLS).flatMap((urls) => urls ?? []))];
}
