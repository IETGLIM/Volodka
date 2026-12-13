import { Suspense, useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { Material, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D } from 'three';
import { INTERIOR_SHELL_MODELS } from '@/config/interiorShellModels';
import {
  getSceneAssetQualityAvailability,
  isSceneAssetQualityAllowed,
  isSceneAssetSystemAllowed,
  type SceneAssetQualityTier,
} from '@/config/assetOwnership';
import { isAssetEffectiveShipped } from '@/config/assetManifest';
import {
  isExteriorBuildingShell,
  type InteriorShellModelId,
} from '@/config/interiorShellScale';
import { extendGltfLoader } from '@/engine/assets/gltfPipeline';
import { createSourceSkipSet, disposeClonedScene } from '@/engine/three/disposeThreeResources';
import { scheduleGltfPreload, GltfPreloadPriority } from '@/engine/assets/gltfPreloadScheduler';
import {
  applyPhotoPbrMapSetToRoot,
  classifyShellSurfaceRole,
  polyHavenIdsForMood,
  type PhotoPbrMapSet,
} from '@/engine/graphics/materials/applyPhotoPbrMaps';
import {
  weatherEnvironmentMaterials,
  type EnvironmentMaterialMood,
} from '@/engine/graphics/materials/weatherEnvironmentMaterials';
import { usePolyHavenPbr } from '@/hooks/usePolyHavenPbr';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';
import { getCurrentQualityPreset, getTextureAnisotropy, isRuntimeQualityPressureActive } from '@/engine/graphics/qualityPresets';
import type { SceneId } from '@/shared/types/game';

const extendLoader = extendGltfLoader as unknown as NonNullable<Parameters<typeof useGLTF>[3]>;

type InteriorShellScale = number | [number, number, number];

interface AuthoredInteriorShellProps {
  sceneId?: SceneId;
  url: string;
  position?: [number, number, number];
  rotationY?: number;
  scale?: InteriorShellScale;
  castShadow?: boolean;
  /** When set, exterior Kenney building impostors are refused even if ownership allows. */
  shellModelId?: InteriorShellModelId;
  /** Outdoor backdrops should use street/plaza wear, not plaster interiors. */
  materialMood?: EnvironmentMaterialMood;
}

function resolveShellModelId(
  url: string,
  shellModelId?: InteriorShellModelId,
): InteriorShellModelId | null {
  if (shellModelId) return shellModelId;
  const entry = Object.entries(INTERIOR_SHELL_MODELS).find(([, path]) => path === url);
  if (!entry) return null;
  return entry[0] as InteriorShellModelId;
}

/** Map an InteriorShellModelId to its ASSET_MANIFEST id so we can verify the
 *  processed GLB is actually present on disk. When the shell asset is not
 *  shipped, AuthoredInteriorShell returns null and the caller falls back to
 *  procedural geometry (floor/walls/ceiling built from shared box planes). */
const SHELL_MODEL_TO_ASSET_ID: Partial<Record<InteriorShellModelId, string>> = {
  volodkaBedroom: 'interior_room_bedroom',
  cafe: 'interior_cafe',
  office: 'interior_office',
  library: 'interior_library',
  factory: 'interior_factory',
  basement: 'interior_basement',
  pier: 'interior_pier',
  forestClearing: 'interior_forest_clearing',
};

function isShellAssetShipped(shellId: InteriorShellModelId | null): boolean {
  if (!shellId) return false;
  const assetId = SHELL_MODEL_TO_ASSET_ID[shellId];
  if (!assetId) return false;
  return isAssetEffectiveShipped(assetId);
}

/**
 * WS18-C: Upgrade a MeshStandardMaterial to MeshPhysicalMaterial with clearcoat
 * for wet/rainy surface effect. Preserves all standard PBR props (color, map,
 * normalMap, roughnessMap, aoMap, roughness, metalness, emissive, etc.) and
 * adds clearcoat + clearcoatRoughness. Used on floor-role shell meshes so
 * interior floors read as damp/rain-spilled without altering wall/ceiling reads.
 */
function upgradeShellFloorToPhysicalWet(
  std: MeshStandardMaterial,
  clearcoat: number,
  clearcoatRoughness: number,
): MeshPhysicalMaterial {
  const phys = new MeshPhysicalMaterial();
  // Preserve the complete standard-material surface definition. The physical
  // upgrade must not silently drop authored detail maps (metalness, bump,
  // displacement, alpha) or material render flags.
  phys.name = std.name;
  phys.color.copy(std.color);
  phys.roughness = std.roughness;
  phys.metalness = std.metalness;
  phys.map = std.map;
  phys.lightMap = std.lightMap;
  phys.lightMapIntensity = std.lightMapIntensity;
  phys.aoMap = std.aoMap;
  phys.aoMapIntensity = std.aoMapIntensity;
  phys.emissive.copy(std.emissive);
  phys.emissiveMap = std.emissiveMap;
  phys.emissiveIntensity = std.emissiveIntensity;
  phys.bumpMap = std.bumpMap;
  phys.bumpScale = std.bumpScale;
  phys.normalMap = std.normalMap;
  phys.normalMapType = std.normalMapType;
  phys.normalScale.copy(std.normalScale);
  phys.displacementMap = std.displacementMap;
  phys.displacementScale = std.displacementScale;
  phys.displacementBias = std.displacementBias;
  phys.roughnessMap = std.roughnessMap;
  phys.metalnessMap = std.metalnessMap;
  phys.alphaMap = std.alphaMap;
  phys.envMap = std.envMap;
  phys.envMapIntensity = std.envMapIntensity;
  phys.wireframe = std.wireframe;
  phys.wireframeLinewidth = std.wireframeLinewidth;
  phys.flatShading = std.flatShading;
  phys.vertexColors = std.vertexColors;
  phys.fog = std.fog;
  phys.transparent = std.transparent;
  phys.opacity = std.opacity;
  phys.depthWrite = std.depthWrite;
  phys.depthTest = std.depthTest;
  phys.depthFunc = std.depthFunc;
  phys.side = std.side;
  phys.blending = std.blending;
  phys.blendColor.copy(std.blendColor);
  phys.blendAlpha = std.blendAlpha;
  phys.blendSrc = std.blendSrc;
  phys.blendDst = std.blendDst;
  phys.blendEquation = std.blendEquation;
  phys.blendSrcAlpha = std.blendSrcAlpha;
  phys.blendDstAlpha = std.blendDstAlpha;
  phys.blendEquationAlpha = std.blendEquationAlpha;
  phys.premultipliedAlpha = std.premultipliedAlpha;
  phys.dithering = std.dithering;
  phys.toneMapped = std.toneMapped;
  phys.visible = std.visible;
  phys.alphaTest = std.alphaTest;
  phys.alphaToCoverage = std.alphaToCoverage;
  phys.clipShadows = std.clipShadows;
  phys.clipIntersection = std.clipIntersection;
  phys.clippingPlanes = std.clippingPlanes;
  phys.shadowSide = std.shadowSide;
  phys.colorWrite = std.colorWrite;
  phys.stencilWrite = std.stencilWrite;
  phys.stencilWriteMask = std.stencilWriteMask;
  phys.stencilFunc = std.stencilFunc;
  phys.stencilRef = std.stencilRef;
  phys.stencilFuncMask = std.stencilFuncMask;
  phys.stencilFail = std.stencilFail;
  phys.stencilZFail = std.stencilZFail;
  phys.stencilZPass = std.stencilZPass;
  phys.forceSinglePass = std.forceSinglePass;
  phys.polygonOffset = std.polygonOffset;
  phys.polygonOffsetFactor = std.polygonOffsetFactor;
  phys.polygonOffsetUnits = std.polygonOffsetUnits;
  phys.userData = { ...std.userData };
  // Clearcoat adds the damp-floor response without replacing base PBR data.
  phys.clearcoat = clearcoat;
  phys.clearcoatRoughness = clearcoatRoughness;
  phys.needsUpdate = true;
  return phys;
}

function cloneInteriorShell(
  source: Object3D,
  castShadow: boolean,
  materialMood: EnvironmentMaterialMood,
  photoMapSet: PhotoPbrMapSet | null,
  underRuntimePressure: boolean,
): Object3D {
  const clone = source.clone(true);
  const sourceMaterials = createSourceSkipSet(source).materials ?? new Set<Material>();
  clone.traverse((node) => {
    if ((node as Mesh).isMesh) {
      const mesh = node as Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
  });
  // Clamp plastic IBL first; multi-role photo PBR replaces procedural noise on large surfaces.
  // weatherEnvironmentMaterials owns cloned PBR materials; explicitly clone any
  // unsupported source material before applying per-instance polygon offset.
  weatherEnvironmentMaterials(clone, materialMood, { applyMaps: photoMapSet ? false : true });
  if (photoMapSet) {
    applyPhotoPbrMapSetToRoot(clone, photoMapSet, 1);
  }
  clone.traverse((node) => {
    if (!(node as Mesh).isMesh) return;
    const mesh = node as Mesh;
    const sourceMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const nextMats = sourceMats.map((material) => {
      if (!material || !('polygonOffset' in material)) return material;
      const owned = sourceMaterials.has(material) ? material.clone() : material;
      const standard = owned as MeshStandardMaterial;
      // Pull shell geometry slightly back so props/contact shadows win z-order.
      standard.polygonOffset = true;
      standard.polygonOffsetFactor = -1;
      standard.polygonOffsetUnits = -1;
      standard.needsUpdate = true;
      return owned;
    });
    mesh.material = nextMats.length === 1 ? nextMats[0]! : nextMats;
  });
  // WS18-C: upgrade floor-role shell materials to MeshPhysicalMaterial with
  // clearcoat for wet/rainy surface effect on normal-quality tiers. Under
  // adaptive GPU pressure the same floor remains on its source PBR material.
  if (!underRuntimePressure) clone.traverse((node) => {
    if (!(node as Mesh).isMesh) return;
    const mesh = node as Mesh;
    if (classifyShellSurfaceRole(mesh) !== 'floor') return;
    const sourceMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    let mutated = false;
    const nextMats = sourceMats.map((material) => {
      if (!material) return material;
      // Skip if already MeshPhysicalMaterial (e.g. shell GLB authored with physical).
      if ((material as MeshPhysicalMaterial).isMeshPhysicalMaterial) return material;
      if (!('envMapIntensity' in material)) return material;
      mutated = true;
      const standard = material as MeshStandardMaterial;
      const physical = upgradeShellFloorToPhysicalWet(standard, 0.4, 0.35);
      // The physical replacement now owns the same texture references.
      // Material.dispose() releases only the abandoned material program.
      standard.dispose();
      return physical;
    });
    if (mutated) {
      mesh.material = nextMats.length === 1 ? nextMats[0]! : nextMats;
    }
  });
  return clone;
}

function AuthoredInteriorShellModel({
  url,
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  castShadow = true,
  materialMood = 'interior',
}: AuthoredInteriorShellProps) {
  const gltf = useGLTF(url, true, true, extendLoader);
  const { preset } = useGraphicsQuality();
  const underRuntimePressure = isRuntimeQualityPressureActive(preset);
  const anisotropy = getTextureAnisotropy(preset);
  const ids = polyHavenIdsForMood(materialMood);
  const floorMaps = usePolyHavenPbr(ids.floor, materialMood === 'street' ? 1.2 : 1.05, anisotropy);
  const wallMaps = usePolyHavenPbr(ids.wall, 1, anisotropy);
  const ceilingMaps = usePolyHavenPbr(ids.ceiling, 0.9, anisotropy);
  // usePolyHavenPbr returns a fresh object each render — depend on texture
  // identities so we do not clone/dispose the shell every frame (black flash).
  const photoMapSet = useMemo<PhotoPbrMapSet>(
    () => ({ floor: floorMaps, wall: wallMaps, ceiling: ceilingMaps }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      floorMaps.map,
      floorMaps.normalMap,
      floorMaps.roughnessMap,
      floorMaps.aoMap,
      floorMaps.repeat,
      wallMaps.map,
      wallMaps.normalMap,
      wallMaps.roughnessMap,
      wallMaps.aoMap,
      wallMaps.repeat,
      ceilingMaps.map,
      ceilingMaps.normalMap,
      ceilingMaps.roughnessMap,
      ceilingMaps.aoMap,
      ceilingMaps.repeat,
    ],
  );
  const scene = useMemo(
    () => cloneInteriorShell(gltf.scene, castShadow, materialMood, photoMapSet, underRuntimePressure),
    [gltf.scene, castShadow, materialMood, photoMapSet, underRuntimePressure],
  );

  // GLTF source geometry/materials stay cached; release only the room-owned
  // material clones and the per-surface PBR maps attached to this clone.
  useEffect(() => {
    const skip = createSourceSkipSet(gltf.scene);
    return () => disposeClonedScene(scene, { skip });
  }, [gltf.scene, scene]);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <primitive object={scene} />
    </group>
  );
}

export function AuthoredInteriorShell(props: AuthoredInteriorShellProps) {
  const { preset } = useGraphicsQuality();
  const qualityTier: SceneAssetQualityTier = preset.visualLite ? 'lite' : 'highUltra';
  if (
    props.sceneId &&
    getSceneAssetQualityAvailability(props.sceneId, 'interior_shell', qualityTier) === 'blocked'
  ) {
    return null;
  }
  if (
    props.sceneId &&
    !isSceneAssetSystemAllowed(props.sceneId, 'interior_shell', 'AuthoredInteriorShell')
  ) {
    return null;
  }

  const shellId = resolveShellModelId(props.url, props.shellModelId);
  // Block Kenney facade impostors from walkable mounts; allow backdrop_dressing
  // (factory/basement/pier/forest via SceneBackdropShell) and walkable_envelope
  // (corridor) through. Never use backdrop shells as wall replacements.
  if (shellId && isExteriorBuildingShell(shellId)) {
    return null;
  }
  // Ship gate: if the processed interior shell GLB is not on disk, bail out
  // so the caller renders procedural floor/walls/ceiling instead of crashing
  // the scene with a 404 → thrown error → RecoveryScreen.
  if (!isShellAssetShipped(shellId)) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <AuthoredInteriorShellModel {...props} />
    </Suspense>
  );
}

// Exterior Kenney building impostors (cafe/office/library) are blocked from
// walkable mounts — do not preload them here. Backdrop shells below remain valid.
// Session 9 perf: routed through gltfPreloadScheduler to avoid sync parse-storm.
const SHELL_PRELOADS: readonly { sceneId: SceneId; url: string }[] = [
  { sceneId: 'volodka_room', url: INTERIOR_SHELL_MODELS.volodkaBedroom },
  { sceneId: 'abandoned_factory', url: INTERIOR_SHELL_MODELS.factory },
  { sceneId: 'factory_basement', url: INTERIOR_SHELL_MODELS.basement },
  { sceneId: 'river_pier', url: INTERIOR_SHELL_MODELS.pier },
  { sceneId: 'chk_forest_zorge', url: INTERIOR_SHELL_MODELS.forestClearing },
];
const initialShellQuality = getCurrentQualityPreset();
const initialShellTier: SceneAssetQualityTier = initialShellQuality.visualLite ? 'lite' : 'highUltra';
for (const { sceneId, url } of SHELL_PRELOADS) {
  // Don't fetch High/Ultra-only backdrops on Lite (Low/Medium) sessions.
  if (!isSceneAssetQualityAllowed(sceneId, 'interior_shell', initialShellTier)) continue;
  // Only preload shells whose processed GLB is actually on disk.
  const entry = Object.entries(INTERIOR_SHELL_MODELS).find(([, path]) => path === url);
  const shellId = entry ? (entry[0] as InteriorShellModelId) : null;
  if (!isShellAssetShipped(shellId)) continue;
  scheduleGltfPreload(
    url,
    () => useGLTF.preload(url, true, true, extendLoader),
    GltfPreloadPriority.Normal,
  );
}
