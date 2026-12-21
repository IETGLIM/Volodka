
/* ─── Volodka RPG – Volodka's room procedural 3D visual ─── */

import { memo, useMemo, useRef, useEffect, useState, Suspense, type MutableRefObject } from 'react';
import { useGLTF } from '@react-three/drei';
import { BoxGeometry, CanvasTexture, CircleGeometry, ClampToEdgeWrapping, Color, CylinderGeometry, DoubleSide, Group, Material, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, RepeatWrapping, SRGBColorSpace, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { isAssetEffectiveShipped } from '@/config/assetManifest';
import { getSharedStandardMaterial, mat } from '@/engine/three/moduleMaterialRegistry';
import {
  registerModuleGeometries,
  getSharedBoxGeometry,
} from '@/engine/three/moduleGeometryRegistry';
import { Lamp, Rug, Radiator } from './lazyInteriorModels';
import { useCachedCanvasTexture } from '@/hooks/useCachedCanvasTexture';
import { createVolodkaRoomCityViewTexture, createVolodkaRoomNightSkyTexture, createVolodkaRoomWindowRainTexture } from '@/engine/graphics/proceduralSkyTextures';
import {
  VOLKODA_ROOM_WINDOW_CITY_BACKDROP,
  VOLKODA_ROOM_WINDOW_FRAME,
  VOLKODA_ROOM_WINDOW_PANE,
  VOLKODA_ROOM_WINDOW_SHELL_OPENING,
  VOLKODA_ROOM_BACK_WALL_FALLBACK_INTERIOR_Z,
  VOLKODA_ROOM_BACK_WALL_INTERIOR_Z,
} from '@/config/volodkaRoomWindow';
import { VolodkaRoomClutter } from './sceneChunks/volodkaRoom';
import {
  createGrafanaTexture,
  createTerminalScreenTexture,
  createZabbixTexture,
} from './sceneVisuals/volodkaRoom/monitorTextures';
import { useVolodkaRoomAnimations } from './sceneVisuals/volodkaRoom/useVolodkaRoomAnimations';
import { FlickeringCeilingLight } from './sceneVisuals/volodkaRoom/FlickeringCeilingLight';
import { useMonitorGlitch } from './sceneVisuals/volodkaRoom/useMonitorGlitch';
import { useZabbixAlertPulse } from './sceneVisuals/volodkaRoom/useZabbixAlertPulse';
import { PolyHavenStandardMaterial } from './PolyHavenStandardMaterial';
import { CraftedDeskShell, ThinMonitor } from './CraftedDeskAndMonitors';
import {
  DeskRgbKeyboard,
  DeskMouse,
  DeskWallCurtain,
} from './sceneVisuals/volodkaRoom/DeskWorkstationProps';
import { INTERIOR_SHELL_MODELS } from '../../config/interiorShellModels';
import { AuthoredInteriorShell } from './AuthoredInteriorShell';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';
import { allowsGlbAssetRendering, getEffectiveShadowMapResolution } from '@/engine/graphics/qualityPresets';
// FIX v4.48.15: allowsSelectiveMeshPhysicalWet / getWetGlassPhysicalParams
// удалены из импортов — обе ветки панелей окна слиты (transmission всё равно 0).
import { weatherEnvironmentMaterials } from '@/engine/graphics/materials/weatherEnvironmentMaterials';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';
import { getPropModelDefinition } from '@/config/propModelRegistry';
import { extendGltfLoader } from '@/engine/assets/gltfPipeline';
import { createSourceSkipSet, disposeClonedScene } from '@/engine/three/disposeThreeResources';
import { useGltfPropPlacement } from '@/hooks/useGltfPropPlacement';
import {
  getInteriorShellScale,
  isWalkableInteriorShellAllowed,
} from '@/config/interiorShellScale';
// FIX-B1: DustParticles import removed — VolodkaRoomVisual no longer renders
// its own dust system. AtmosphericEffects' DustMotes already covers
// volodka_room (it's in DUST_SCENES), so the duplicate system is gone.

interface VolodkaRoomVisualProps {
  livePlayerPositionRef?: MutableRefObject<Vector3>;
  /** Film variant pins the same GLB room set and disables shadow maps on every preset. */
  cinematic?: boolean;
}

/** Procedural 3D room for Volodka's apartment (6×8.4m; 3m ceiling). */
/* ─── Shared geometries (module-level, reused across renders) ─── */

const geo_pln_1 = new PlaneGeometry(6, 8.4);
const geo_pln_2 = new PlaneGeometry(6, 3);
const geo_pln_3 = new PlaneGeometry(8.4, 3);
const geo_box_4 = new BoxGeometry(1.2, 2.2, 0.06);
const geo_box_5 = new BoxGeometry(0.05, 2.2, 0.08);
const geo_box_6 = new BoxGeometry(1.2, 0.05, 0.08);
const geo_box_7 = new BoxGeometry(1.2, 2.2, 0.04);
const geo_cyl_8 = new CylinderGeometry(0.012, 0.012, 0.1, 6);
const geo_box_9 = new BoxGeometry(0.5, 0.6, 0.005);
const geo_box_10 = new BoxGeometry(0.8, 2, 0.55);
const geo_box_11 = new BoxGeometry(0.84, 0.03, 0.58);
const geo_box_12 = new BoxGeometry(0.76, 0.03, 0.5);
const geo_box_13 = new BoxGeometry(0.38, 1.94, 0.03);
const geo_sph_14 = new SphereGeometry(0.015, 6, 6);
const geo_box_15 = new BoxGeometry(0.24, 0.5, 0.005);
const geo_box_16 = new BoxGeometry(1.8, 0.05, 0.8);
const geo_box_17 = new BoxGeometry(0.04, 0.75, 0.04);
const geo_box_18 = new BoxGeometry(0.54, 0.38, 0.04);
const geo_pln_19 = new PlaneGeometry(0.5, 0.34);
const geo_cir_20 = new CircleGeometry(0.012, 14);
const geo_box_21 = new BoxGeometry(0.05, 0.16, 0.05);
const geo_box_22 = new BoxGeometry(0.2, 0.02, 0.12);
const geo_box_23 = new BoxGeometry(0.4, 0.02, 0.15);
const geo_box_24 = new BoxGeometry(0.008, 0.004, 0.008);
const geo_box_25 = new BoxGeometry(0.25, 0.005, 0.2);
const geo_box_26 = new BoxGeometry(0.04, 0.02, 0.06);
const geo_cyl_27 = new CylinderGeometry(0.032, 0.028, 0.08, 8);
const geo_tor_28 = new TorusGeometry(0.018, 0.005, 4, 8, 3.141592653589793);
const geo_cyl_29 = new CylinderGeometry(0.03, 0.03, 0.005, 8);
const geo_box_30 = new BoxGeometry(0.15, 0.003, 0.2);
const geo_box_31 = new BoxGeometry(0.12, 0.003, 0.18);
const geo_box_32 = new BoxGeometry(0.1, 0.003, 0.14);
const geo_box_33 = new BoxGeometry(0.5, 0.05, 0.5);
const geo_box_34 = new BoxGeometry(0.5, 0.5, 0.04);
const geo_box_35 = new BoxGeometry(0.03, 0.45, 0.03);
const geo_box_36 = new BoxGeometry(0.8, 2, 0.35);
const geo_box_37 = new BoxGeometry(0.78, 0.03, 0.33);
const geo_box_38 = new BoxGeometry(1, 0.3, 2);
const geo_box_39 = new BoxGeometry(1, 0.5, 0.08);
const geo_box_40 = new BoxGeometry(0.5, 0.1, 0.3);
// FIX v4.48.15: панель/стекло 1.34×1.20 — заполняет РЕАЛЬНЫЙ проём шелла
// (z 1.334 × y 1.2, центр y=1.5) с утопленными в четверти краями.
const geo_pln_42 = new PlaneGeometry(VOLKODA_ROOM_WINDOW_PANE.widthZ, VOLKODA_ROOM_WINDOW_PANE.heightY);
// Корпусная рамка (Low-only, процедурная стена без проёма): кайма ~4 см вокруг панели.
const geo_box_43 = new BoxGeometry(0.05, 1.26, 1.78);
// FIX v4.48.15: city-бэкдроп ЗА стеной (виден сквозь проём) вместо 5×3
// плоскости внутри комнаты. geo_pln_44 / geo_box_45 (второе окно) удалены —
// окно за непрозрачной шторой вырезано по принципу «что-то можно вырезать».
const geo_pln_79 = new PlaneGeometry(VOLKODA_ROOM_WINDOW_CITY_BACKDROP.widthZ, VOLKODA_ROOM_WINDOW_CITY_BACKDROP.heightY);
// A subdivided cloth surface with a soft drape and shallow, irregular folds.
// Local +Z becomes world +Y after the blanket mesh's -PI/2 X rotation.
const geo_bedBlanket = (() => {
  const geometry = new PlaneGeometry(1.34, 1.72, 24, 32);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const nx = Math.abs(x) / 0.67;
    const ny = Math.abs(y) / 0.86;
    const edge = Math.max(nx, ny);
    const sideDrape = 0.105 * Math.pow(Math.max(0, (ny - 0.58) / 0.42), 1.7);
    const widthDrape = 0.035 * Math.pow(nx, 2.2);
    const folds = (0.012 * Math.sin(y * 13 + x * 4) + 0.007 * Math.sin(y * 23 - x * 7)) * (0.25 + edge * 0.75);
    const centerSag = -0.018 * Math.exp(-((x * x) / 0.12 + (y * y) / 0.5));
    positions.setZ(i, -sideDrape - widthDrape + folds + centerSag);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
})();
const geo_cyl_46 = new CylinderGeometry(0.04, 0.05, 0.08, 8);
const geo_tor_47 = new TorusGeometry(0.08, 0.003, 4, 16);
const geo_box_48 = new BoxGeometry(0.06, 0.015, 0.01);
const geo_cyl_49 = new CylinderGeometry(0.008, 0.008, 0.02, 6);
const geo_box_50 = new BoxGeometry(0.2, 0.5, 0.4);
const geo_box_51 = new BoxGeometry(0.002, 0.45, 0.35);
const geo_sph_52 = new SphereGeometry(0.005, 4, 4);
const geo_sph_53 = new SphereGeometry(0.004, 4, 4);
const geo_box_54 = new BoxGeometry(0.002, 0.008, 0.15);
const geo_pln_55 = new PlaneGeometry(1, 0.4);
const geo_box_56 = new BoxGeometry(0.5, 0.7, 0.005);
const geo_box_57 = new BoxGeometry(0.35, 0.15, 0.002);
const geo_box_58 = new BoxGeometry(0.3, 0.1, 0.002);
const geo_box_59 = new BoxGeometry(0.45, 0.6, 0.005);
const geo_box_60 = new BoxGeometry(0.3, 0.12, 0.002);
const geo_box_61 = new BoxGeometry(0.06, 0.02, 0.001);
const geo_tor_62 = new TorusGeometry(0.06, 0.005, 4, 12, 3.141592653589793);
const geo_cyl_63 = new CylinderGeometry(0.03, 0.03, 0.02, 8);
const geo_cyl_64 = new CylinderGeometry(0.003, 0.003, 0.3, 4);
const geo_box_65 = new BoxGeometry(0.3, 0.06, 0.25);
const geo_box_66 = new BoxGeometry(0.25, 0.04, 0.12);
const geo_cyl_67 = new CylinderGeometry(0.02, 0.02, 0.12, 4);
const geo_box_68 = new BoxGeometry(0.4, 0.5, 0.35);
const geo_box_69 = new BoxGeometry(0.36, 0.18, 0.02);
const geo_cyl_70 = new CylinderGeometry(0.005, 0.005, 0.1, 4);
const geo_box_71 = new BoxGeometry(0.07, 0.008, 0.14);
const geo_box_72 = new BoxGeometry(0.06, 0.003, 0.12);
const geo_cyl_73 = new CylinderGeometry(0.025, 0.02, 0.08, 8);
const geo_box_74 = new BoxGeometry(0.08, 0.03, 0.18);
const geo_box_79 = new BoxGeometry(0.3, 0.4, 0.15);
const geo_box_80 = new BoxGeometry(0.03, 0.3, 0.01);
const geo_box_81 = new BoxGeometry(0.15, 0.005, 0.005);
const geo_box_82 = new BoxGeometry(0.6, 0.8, 0.005);
const geo_box_83 = new BoxGeometry(0.4, 0.2, 0.002);
const geo_posterFrame = new BoxGeometry(0.64, 0.84, 0.02);
const geo_posterBack = new BoxGeometry(0.6, 0.8, 0.005);
const geo_posterLogo = new BoxGeometry(0.18, 0.1, 0.002);
const geo_photoFrame = new BoxGeometry(0.34, 0.44, 0.02);
const geo_photoBack = new BoxGeometry(0.3, 0.4, 0.005);
const extendLoader = extendGltfLoader as unknown as NonNullable<Parameters<typeof useGLTF>[3]>;
// poetic_compiler / neural_filter live in ScenePropDressing off-desk — do not preload here.

// ISSUE #5: Pre-allocated color for emissive monitor screens (avoids per-render allocation)

function bookSpineGeo(w: number, h: number, d = 0.18): BoxGeometry {
  // Use the lifecycle-aware shared cache. A private module Map would retain
  // disposed BufferGeometry instances after scene:unload, so revisiting the
  // room could reuse GPU resources that had already been released.
  return getSharedBoxGeometry(w, h, d);
}

registerModuleGeometries([geo_pln_1, geo_pln_2, geo_pln_3, geo_box_4, geo_box_5, geo_box_6, geo_box_7, geo_cyl_8, geo_box_9, geo_box_10, geo_box_11, geo_box_12, geo_box_13, geo_sph_14, geo_box_15, geo_box_16, geo_box_17, geo_box_18, geo_pln_19, geo_cir_20, geo_box_21, geo_box_22, geo_box_23, geo_box_24, geo_box_25, geo_box_26, geo_cyl_27, geo_tor_28, geo_cyl_29, geo_box_30, geo_box_31, geo_box_32, geo_box_33, geo_box_34, geo_box_35, geo_box_36, geo_box_37, geo_box_38, geo_box_39, geo_box_40, geo_pln_42, geo_box_43, geo_pln_79, geo_bedBlanket, geo_cyl_46, geo_tor_47, geo_box_48, geo_cyl_49, geo_box_50, geo_box_51, geo_sph_52, geo_sph_53, geo_box_54, geo_pln_55, geo_box_56, geo_box_57, geo_box_58, geo_box_59, geo_box_60, geo_box_61, geo_tor_62, geo_cyl_63, geo_cyl_64, geo_box_65, geo_box_66, geo_cyl_67, geo_box_68, geo_box_69, geo_cyl_70, geo_box_71, geo_box_72, geo_cyl_73, geo_box_74, geo_box_79, geo_box_80, geo_box_81, geo_box_82, geo_box_83, geo_posterFrame, geo_posterBack, geo_posterLogo, geo_photoFrame, geo_photoBack]);

const mat_1 = getSharedStandardMaterial({ color: '#3a2820', roughness: 0.85 });
const mat_2 = getSharedStandardMaterial({ color: '#5a4838', roughness: 0.8 });
const mat_3 = getSharedStandardMaterial({ color: '#5a4030', roughness: 0.75 });
const mat_4 = getSharedStandardMaterial({ color: '#aaa', metalness: 0.8, roughness: 0.2 });
const mat_5 = getSharedStandardMaterial({ color: '#4a3525', roughness: 0.85 });
const mat_6 = getSharedStandardMaterial({ color: '#4a3828', roughness: 0.8 });
const mat_7 = getSharedStandardMaterial({ color: '#3a2818', roughness: 0.8 });
const mat_8 = getSharedStandardMaterial({ color: '#3a2818', roughness: 0.85 });
const mat_9 = getSharedStandardMaterial({ color: '#5a4530', roughness: 0.8 });
const mat_10 = getSharedStandardMaterial({ color: '#4a3820', roughness: 0.85 });
const mat_11 = getSharedStandardMaterial({ color: '#4a3a28', roughness: 0.7 });
const mat_18 = getSharedStandardMaterial({ color: '#1a1a2a', roughness: 0.95 });
const mat_20 = getSharedStandardMaterial({ color: '#6b3a1a', roughness: 0.7 });
const mat_21 = getSharedStandardMaterial({ color: '#2a1508', roughness: 0.3 });
const mat_25 = getSharedStandardMaterial({ color: '#2a2a30', roughness: 0.8 });
const mat_26 = getSharedStandardMaterial({ color: '#333' });
const mat_27 = getSharedStandardMaterial({ color: '#5a4030', roughness: 0.8 });
const mat_28 = getSharedStandardMaterial({ color: '#4a3525' });
const mat_29 = getSharedStandardMaterial({ color: '#2a3040', roughness: 0.9 });
const mat_30 = getSharedStandardMaterial({ color: '#3a2a20', roughness: 0.8 });
const mat_31 = getSharedStandardMaterial({ color: '#aaaacc', roughness: 0.95 });
// FIX v4.48.15: mat_34 (второе окно) и mat_city_view (5×3 плоскость) удалены —
// см. volodkaRoomWindow.ts. City-вид теперь текстурный бэкдроп за проёмом.
const mat_35 = getSharedStandardMaterial({ color: '#333333', metalness: 0.5, roughness: 0.4 });
const mat_36 = getSharedStandardMaterial({ color: '#555555', metalness: 0.6, roughness: 0.3 });
const mat_37 = getSharedStandardMaterial({ color: '#666666', metalness: 0.3, roughness: 0.5, side: DoubleSide });
const mat_38 = getSharedStandardMaterial({ color: '#444', metalness: 0.7, roughness: 0.2 });
const mat_39 = getSharedStandardMaterial({ color: '#1a1a1e', metalness: 0.3, roughness: 0.7 });
const mat_40 = getSharedStandardMaterial({ color: '#2a2a2e' });
const mat_41 = getSharedStandardMaterial({ color: '#ff4400', emissive: '#ff4400', emissiveIntensity: 1.5 });
const mat_42 = getSharedStandardMaterial({ color: '#151515', emissive: '#ffcc88', emissiveIntensity: 0.2 });
const mat_43 = getSharedStandardMaterial({ color: '#1a1a2a', roughness: 0.8 });
const mat_44 = getSharedStandardMaterial({ color: '#001133', emissive: '#0088ff', emissiveIntensity: 0.45 });
const mat_45 = getSharedStandardMaterial({ color: '#110033', emissive: '#aa44ff', emissiveIntensity: 0.25 });
const mat_46 = getSharedStandardMaterial({ color: '#2a1a1a', roughness: 0.8 });
const mat_47 = getSharedStandardMaterial({ color: '#1a0000', emissive: '#ff2244', emissiveIntensity: 0.8 });
const mat_48 = getSharedStandardMaterial({ color: '#c8c0a0', roughness: 0.9, transparent: true, opacity: 0.7, depthWrite: false });
const mat_49 = getSharedStandardMaterial({ color: '#1a1a1a', roughness: 0.7 });
const mat_50 = getSharedStandardMaterial({ color: '#2a2a2a', roughness: 0.8 });
const mat_51 = getSharedStandardMaterial({ color: '#222', roughness: 0.9 });
const mat_52 = getSharedStandardMaterial({ color: '#3a4a5a', roughness: 0.95 });
const mat_53 = getSharedStandardMaterial({ color: '#1a2a4a', roughness: 0.9 });
const mat_54 = getSharedStandardMaterial({ color: '#4a4a4a', roughness: 0.95 });
const mat_55 = getSharedStandardMaterial({ color: '#5a4535', roughness: 0.8 });
const mat_56 = getSharedStandardMaterial({ color: '#aaa', metalness: 0.7, roughness: 0.3 });
const mat_57 = getSharedStandardMaterial({ color: '#1a1a1a', roughness: 0.6 });
const mat_58 = getSharedStandardMaterial({ color: '#001122', emissive: '#3355aa', emissiveIntensity: 0.5 });
const mat_59 = getSharedStandardMaterial({ color: '#333', roughness: 0.9 });
const mat_60 = getSharedStandardMaterial({ color: '#c0d0e0', transparent: true, opacity: 0.4, roughness: 0.2, depthWrite: false });
const mat_61 = getSharedStandardMaterial({ color: '#5a4050', roughness: 0.95 });
// FIX v4.48.15: mat_62/63/64 (декали-силуэты города на стекле) удалены —
// заменены полноценной city-текстурой бэкдропа за проёмом.
const mat_65 = getSharedStandardMaterial({ color: '#2a3a2a', roughness: 0.9 });
const mat_66 = getSharedStandardMaterial({ color: '#1a2a1a', roughness: 0.9 });
const mat_67 = getSharedStandardMaterial({ color: '#888', metalness: 0.7, roughness: 0.3 });
const mat_68 = getSharedStandardMaterial({ color: '#1a2a1a', roughness: 0.8 });
const mat_69 = getSharedStandardMaterial({ color: '#0a1a12', emissive: '#5a9a68', emissiveIntensity: 0.35 });
const mat_led_power = getSharedStandardMaterial({
  color: '#3a6a52',
  emissive: '#5a9a68',
  emissiveIntensity: 0.65,
});
const mat_zabbix_led = getSharedStandardMaterial({
  color: '#c84840',
  emissive: '#c84840',
  emissiveIntensity: 1.2,
  toneMapped: false,
});
const mat_posterTeal = getSharedStandardMaterial({ color: '#0a3a3a', roughness: 0.7 });
const mat_posterLogo = getSharedStandardMaterial({ color: '#00ccaa', emissive: '#00ccaa', emissiveIntensity: 0.55, toneMapped: false });
const mat_photoWarm = getSharedStandardMaterial({ color: '#d4b870', roughness: 0.8 });

function bookSpineMaterial(color: string) {
  return mat(color, { roughness: 0.6 });
}

function cloneRoomAsset(source: Object3D, castShadow: boolean): Object3D {
  const clone = source.clone(true);
  clone.traverse((node) => {
    if ((node as Mesh).isMesh) {
      const mesh = node as Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
    }
  });
  weatherEnvironmentMaterials(clone, 'interior');
  return clone;
}

function useRoomAssetClone(
  source: Object3D,
  castShadow: boolean,
  colorTint?: string,
): Object3D | null {
  const [scene, setScene] = useState<Object3D | null>(null);
  const { preset } = useGraphicsQuality();

  useEffect(() => {
    const clone = cloneRoomAsset(source, castShadow);
    if (colorTint) {
      const tint = new Color(colorTint);
      const sourceMaterials = createSourceSkipSet(source).materials ?? new Set<Material>();
      clone.traverse((node) => {
        if (!(node as Mesh).isMesh) return;
        const mesh = node as Mesh;
        const applyTint = (material: Material) => {
          // weatherEnvironmentMaterials already clones supported GLTF materials.
          // Clone only materials that are still shared with the useGLTF cache.
          const owned = sourceMaterials.has(material) ? material.clone() : material;
          if ('color' in owned && (owned as MeshStandardMaterial).color) {
            (owned as MeshStandardMaterial).color.multiply(tint);
          }
          return owned;
        };
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(applyTint);
        } else if (mesh.material) {
          mesh.material = applyTint(mesh.material);
        }
      });
    }

    setScene(clone);
    return () => {
      // Object3D.clone(true) shares GLTF geometry and source textures.
      // Dispose only the room-owned material clones and generated detail maps.
      disposeClonedScene(clone, { skip: createSourceSkipSet(source) });
    };
  }, [source, castShadow, colorTint, preset.proceduralTextureScale]);

  return scene;
}

function AuthoredRoomProp({
  url,
  position,
  rotationY = 0,
  scale = 1,
  castShadow,
  colorTint,
}: {
  url: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number | [number, number, number];
  castShadow: boolean;
  /** Optional albedo multiply for painted furniture (e.g. yellow wardrobe). */
  colorTint?: string;
}) {
  const gltf = useGLTF(url, true, true, extendLoader);
  const scene = useRoomAssetClone(gltf.scene, castShadow, colorTint);
  if (!scene) return null;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <primitive object={scene} />
    </group>
  );
}

/** Kenney door.glb leaf under roomDoorRef hinge — Medium+ replaces box geo_box_7.
 *  FIX v4.46 («размер текстуры двери не совпадает с масштабом проёма»):
 *  проём в расширенной комнате Володьки — 1.2 м × 2.2 м (geo_box_4/5/6).
 *  Полотно и шарнир центрированы относительно нового проёма: hinge X=-0.6,
 *  leaf center X=+0.6. Высота по-прежнему доводится до 2.2 м без растяжения
 *  по горизонтали сверх заданной ширины. */
function AuthoredHingedDoorLeaf({ castShadow }: { castShadow: boolean }) {
  const def = getPropModelDefinition('kenney_door');
  const gltf = useGLTF(def!.url, true, true, extendLoader);
  const scene = useRoomAssetClone(gltf.scene, castShadow);
  const placementFallback = useMemo(() => new Object3D(), []);
  const { scale: fitScale, footY } = useGltfPropPlacement(scene ?? placementFallback, {
    targetSizeM: def!.targetSizeM,
    fitAxis: def!.fitAxis,
  });
  // Ровно в проём: ширина/глубина — как в нативном аспекте (фит по высоте 2.1),
  // высота — доводится до 2.2 лёгким растяжением по Y.
  const DOOR_OPENING_W = 1.2;
  const DOOR_OPENING_H = 2.2;
  const nativeW = def!.targetSizeM?.[0] ?? 1.0;
  const nativeH = def!.targetSizeM?.[1] ?? 2.1;
  const xStretch = DOOR_OPENING_W / nativeW;
  const yStretch = DOOR_OPENING_H / nativeH;
  // Hinge at group origin (left edge of the opening): shift by half opening width.
  const halfW = DOOR_OPENING_W * 0.5;
  if (!scene) return null;
  return (
    <group position={[halfW, footY, 0]} scale={[fitScale * xStretch, fitScale * yStretch, fitScale]} rotation={[0, Math.PI, 0]}>
      <primitive object={scene} />
    </group>
  );
}

// FIX v4.48.15: заднестенные координаты привязаны к текущей оболочке
// в volodkaRoomWindow.ts; при расширении глубины шелла грань рассчитывается
// от актуального коэффициента fit, а не от прежней комнаты 5×3×7.

/** Верх нижнего жёлтого кабинета: painted_wooden_cabinet GLB 1.18 м × scale 0.95
 *  = 1.121 м (замер accessor'ов GLB, v4.15). Верхний кабинет (scale 0.55) ставится
 *  ровно на крышку — раньше висел на y=1.55 с зазором 0.43 м («тумба ни к месту»). */
const PAINTED_CABINET_TOP_Y = 1.12;

/** Процедурная кровать — Low-пресет и Suspense-fallback для Poly Haven Old Bed Frame.
 *  Её footprint совпадает с импортированным металлическим каркасом; mattress,
 *  pillow and animated blanket stay as separate authored room elements.
 *  The fallback keeps the bed visible while the GLB streams or if loading fails. */
function BoxBed({ castShadow }: { castShadow: boolean }) {
  return (
    <group position={[1.78, 0, 2.05]} scale={[1.48, 1, 1]}>
      <mesh position={[0, 0.35, 0]} castShadow={castShadow} geometry={geo_box_38} material={mat_29} />
      <mesh position={[0, 0.6, -0.95]} castShadow={castShadow} geometry={geo_box_39} material={mat_30} />
      <mesh position={[0, 0.55, -0.7]} geometry={geo_box_40} material={mat_31} />
      {/* Blanket is rendered by the deformable cloth mesh outside the bed frame. */}
    </group>
  );
}

function AuthoredVolodkaRoomDressing({ castShadow, backDressingZ }: { castShadow: boolean; backDressingZ: number }) {
  return (
    <group>
      <Suspense fallback={<BoxBed castShadow={castShadow} />}>
        <group position={[1.78, 0, 2.05]} scale={[1.63, 1, 1]}>
          <AuthoredRoomProp
            url={POLYHAVEN_MODELS.oldBedFrame}
            position={[0, 0, 0]}
            rotationY={Math.PI}
            castShadow={castShadow}
          />
          {/* Poly Haven's frame is a bare metal base: retain a metre-fitted
              mattress and pillow so the existing animated cloth blanket
              remains a real, separate object rather than a rigid bed slab. */}
          <mesh
            position={[0, 0.35, 0]}
            scale={[0.905, 1, 0.9]}
            castShadow={castShadow}
            receiveShadow
            geometry={geo_box_38}
            material={mat_29}
          />
          <mesh
            position={[0, 0.55, -0.7]}
            scale={[0.905, 1, 1]}
            castShadow={castShadow}
            geometry={geo_box_40}
            material={mat_31}
          />
        </group>
      </Suspense>
      {/* GLB chair shares the Low chair's center and metre-scale footprint at [0,0,-1.7]. */}
      <Suspense fallback={null}>
        <AuthoredRoomProp
          url={POLYHAVEN_MODELS.armChair}
          position={[0, 0, -1.7]}
          rotationY={Math.PI}
          scale={0.7}
          castShadow={castShadow}
        />
      </Suspense>
      {/* Compact procedural bedside table is shared across quality presets; its
          0.8× scale keeps a 32×28 cm footprint beside the full-width bed. */}
      {/* FIX v4.48.15: картины с задней стены перевешены — раньше висели на
          z=-3.48, что ПОГРЕБЕНО внутри старого authored-шелла. Теперь:
          одна на левой стене, другая на задней стене ПЕРЕД реальной гранью,
          вне зоны шторы (штора занимает x∈[-1.3, 1.3]). */}
      <Suspense fallback={null}>
        <AuthoredRoomProp
          url={POLYHAVEN_MODELS.hangingPictureFrame}
          position={[-2.37, 1.6, 1.2]}
          rotationY={Math.PI / 2}
          scale={0.55}
          castShadow={castShadow}
        />
      </Suspense>
      <Suspense fallback={null}>
        <AuthoredRoomProp
          url={POLYHAVEN_MODELS.hangingPictureFrame}
          position={[1.9, 1.55, backDressingZ]}
          rotationY={0}
          scale={0.48}
          castShadow={castShadow}
        />
      </Suspense>
      <Suspense fallback={null}>
        <AuthoredRoomProp
          url={POLYHAVEN_MODELS.hangingPictureFrame}
          position={[2.85, 1.5, 1.55]}
          rotationY={-Math.PI / 2}
          scale={0.42}
          castShadow={castShadow}
        />
      </Suspense>
      {/* Window frame is fitted to the expanded shell opening by the shared window contract. */}
      <Suspense fallback={null}>
        <AuthoredRoomProp
          url={POLYHAVEN_MODELS.shutterWindow}
          position={VOLKODA_ROOM_WINDOW_FRAME.position as unknown as [number, number, number]}
          rotationY={-Math.PI / 2}
          scale={VOLKODA_ROOM_WINDOW_FRAME.scale}
          castShadow={castShadow}
        />
      </Suspense>
    </group>
  );
}

// FIX-B6 (Phase 7.2 — Volodka Room duplicate-frame cleanup):
// Wrap VolodkaRoomVisual in memo() so that any incidental parent re-render
// (e.g. from a Zustand store read elsewhere in the tree) does NOT cause
// this heavy procedural-geometry component to reconcile. The component has
// no internal useState and all its animation state lives in refs, so a
// shallow props comparison is sufficient to prevent wasted renders.
export const VolodkaRoomVisual = memo(function VolodkaRoomVisual({ livePlayerPositionRef: _livePlayerPositionRef, cinematic = false }: VolodkaRoomVisualProps) {
  const { preset: gamePreset } = useGraphicsQuality();
  // Keep the film's authored room composition fixed, but do not flatten its
  // lighting: room meshes cast into the scene's existing directional shadow map.
  // The same adaptive cap protects mobile and memory-pressure sessions.
  const roomCastShadows = getEffectiveShadowMapResolution(512, gamePreset, {
    normal: 512,
    memory: 256,
    critical: 128,
  }) > 0;
  const preset = cinematic
    ? { environmentRenderMode: 'glb' as const, shadows: false }
    : gamePreset;
  const roomAssetsShipped = isAssetEffectiveShipped('interior_room_bedroom');
  const useGltfFurniture = allowsGlbAssetRendering(preset.environmentRenderMode) && roomAssetsShipped;
  // Normalize the oversized table GLB to the registry's metre-scale footprint.
  // Its measured tabletop Y=0.958 × 0.82 ≈ 0.786m, matching the procedural
  // CraftedDeskShell fallback (0.78m), so monitors and accessories share anchors.
  const deskSurfaceY = 0.79;
  // Metre-scale apartment_envelope.glb — shared by every preset when shipped, not a Kenney exterior.
  const useAuthoredShell =
    useGltfFurniture && isWalkableInteriorShellAllowed('volodkaBedroom');
  // FIX v4.48.15: usePhysicalGlass / nightWindowGlass удалены — transmission у
  // roomNightWindow и так 0 (black-square фикс), обе ветки панелей слиты в одну.
  // Заднестенная декорация (штора) привязывается к РЕАЛЬНОЙ грани задней стены:
  // структурный z-fit оболочки = 8.4/7; грань задней стены вычисляется в volodkaRoomWindow.ts —
  // раньше штора/картины/второе окно стояли на -3.35..-3.48 и были ПОГРЕБЕНЫ
  // в стене шелла (старый репорт «штора отсутствует»).
  const backDressingZ = useAuthoredShell
    ? VOLKODA_ROOM_BACK_WALL_INTERIOR_Z + 0.02
    : VOLKODA_ROOM_BACK_WALL_FALLBACK_INTERIOR_Z + 0.02;
  // FIX v4.48.15: текстурный ночной город ЗА правой стеной (виден сквозь проём).
  const cityViewTexture = useCachedCanvasTexture('volodka_room:city-view:v1', createVolodkaRoomCityViewTexture);
  const windowRainTexture = useCachedCanvasTexture('volodka_room:window-rain:v1', createVolodkaRoomWindowRainTexture);
  const bedBlanketTexture = useCachedCanvasTexture('volodka_room:bed-blanket:v1', createBedBlanketTexture);
  // Canvas textures created synchronously via useMemo
  const floorTexture = useCachedCanvasTexture('volodka_room:floor:v2', createFloorTexture);
  const wallTexture = useCachedCanvasTexture('volodka_room:wall:v2', createWallTexture);
  const ceilingWashTexture = useCachedCanvasTexture(
    'volodka_room:matrix-ceiling',
    createVolodkaRoomNightSkyTexture,
  );
  const sovietPosterTexture = useCachedCanvasTexture(
    'volodka_room:soviet-poster:v1',
    createSovietPosterTexture,
  );
  const neuroHologramTexture = useCachedCanvasTexture(
    'volodka_room:neuro-hologram:v1',
    createNeuroHologramTexture,
  );

  const mat_floor = useMemo(
    () =>
      getSharedStandardMaterial({
        map: floorTexture,
        color: '#5c4a36',
        roughness: 0.78,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    [floorTexture],
  );
  const mat_ceiling = useMemo(
    () =>
      getSharedStandardMaterial({
        map: ceilingWashTexture,
        color: '#101820',
        emissive: '#183828',
        emissiveIntensity: 0.26,
        roughness: 0.95,
      }),
    [ceilingWashTexture],
  );
  const mat_wall = useMemo(
    () =>
      getSharedStandardMaterial({
        map: wallTexture,
        color: '#3a3548',
        roughness: 0.9,
        emissive: '#1a1828',
        emissiveIntensity: 0.15,
      }),
    [wallTexture],
  );
  const mat_bedBlanket = useMemo(
    () =>
      getSharedStandardMaterial({
        map: bedBlanketTexture,
        bumpMap: bedBlanketTexture,
        bumpScale: 0.008,
        color: '#a5b0b4',
        roughness: 0.98,
        side: DoubleSide,
      }),
    [bedBlanketTexture],
  );

  // ── Desk monitor screen textures (Grafana · terminal · Zabbix) ──
  const terminalTexture = useMemo(() => createTerminalScreenTexture(), []);
  const grafanaTexture = useMemo(() => createGrafanaTexture(), []);
  const zabbixTexture = useMemo(() => createZabbixTexture(), []);

  // ── Animated elements refs ──
  const fanGroupRef = useRef<Group>(null);
  const keyboardGroupRef = useRef<Group>(null);
  const mouseGroupRef = useRef<Group>(null);
  // ISSUE #3: Initialize refs directly to module-level materials instead of
  // setting them in useEffect([], []) — avoids 1-2 frames of null on mount.
  const ledRef = useRef<MeshStandardMaterial>(mat_led_power);
  const ledTimeRef = useRef(0);
  const terminalTexRef = useRef<CanvasTexture | null>(terminalTexture);
  const zabbixAlertRef = useRef<MeshStandardMaterial>(mat_zabbix_led);
  const neuroHologramMaterialRef = useRef<MeshStandardMaterial>(null);

  // ── Ambient effect refs ──
  const terminalMonitorGroupRef = useRef<Group>(null);
  const ambientPulseLightRef = useRef<PointLight>(null);

  // ── Interactive object animation refs ──
  const roomDoorRef = useRef<Group>(null);
  const roomWardrobeDoorRef = useRef<Group>(null);

  const W = 6; // width (x) — widened to give furniture and interaction lanes room
  const D = 8.4; // depth (z) — longer approach to the workstation and bed
  const H = 3; // height (y)

  // terminalTexRef now initialized directly above — no useEffect needed.

  useEffect(() => {
    return () => {
      terminalTexture.dispose();
      grafanaTexture.dispose();
      zabbixTexture.dispose();
    };
  }, [terminalTexture, grafanaTexture, zabbixTexture]);

  // NOTE: floorTexture and wallTexture come from useCachedCanvasTexture,
  // which already refcounts and auto-disposes when the last consumer
  // unmounts. The previous manual ft.dispose()/wt.dispose() here was
  // double-disposing — it corrupted the shared cache, causing the next
  // scene visit to re-upload the texture (shader recompile + GPU stutter).
  // The terminal/grafana/zabbix textures below are NOT cached (created
  // via useMemo directly), so they DO need manual dispose.

  // ledRef and zabbixAlertRef are now initialized directly (see above).

  useVolodkaRoomAnimations({
    fanGroupRef,
    ledRef,
    ledTimeRef,
    terminalTexRef,
    zabbixAlertRef,
    neuroHologramMaterialRef,
    roomDoorRef,
    roomWardrobeDoorRef,
    keyboardGroupRef,
    mouseGroupRef,
  });

  // ── Ambient room effects ──
  useMonitorGlitch(terminalMonitorGroupRef);
  useZabbixAlertPulse(zabbixAlertRef, ambientPulseLightRef);

  return (
    <group>
      {useAuthoredShell ? (
        <AuthoredInteriorShell
          sceneId="volodka_room"
          shellModelId="volodkaBedroom"
          url={INTERIOR_SHELL_MODELS.volodkaBedroom}
          scale={getInteriorShellScale('volodkaBedroom', [W, H, D])}
          castShadow={roomCastShadows}
        />
      ) : (
        <>
          {/* ── Floor — Poly Haven wood parquet (canvas fallback while loading) ── */}
          <Suspense
            fallback={
              <mesh rotation-x={-Math.PI / 2} receiveShadow position-y={0.001} geometry={geo_pln_1}>
                {/* WS23-C: PBR upgrade */}
                <meshPhysicalMaterial map={floorTexture} color="#5c4a36" roughness={0.78} metalness={0.02} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} clearcoat={0.4} clearcoatRoughness={0.35} />
              </mesh>
            }
          >
            <mesh rotation-x={-Math.PI / 2} receiveShadow position-y={0.001} geometry={geo_pln_1}>
              <PolyHavenStandardMaterial
                materialId="wood_floor"
                repeatScale={0.85}
                color="#c8b090"
                metalness={0.02}
                roughness={0.82}
                polygonOffset
              />
            </mesh>
          </Suspense>

          {/* ── Ceiling — matrix monitor HDR wash ── */}
          {/* FIX AUDIT-R7: added receiveShadow so desk-lamp + ceiling lamp cast shadow pooling on ceiling. */}
          <mesh position={[0, H, 0]} rotation-x={Math.PI / 2} receiveShadow geometry={geo_pln_1} material={mat_ceiling} />

          {/* ── Walls — inset slightly to avoid coplanar z-fight at corners/door ── */}
          <Suspense
            fallback={
              <>
                <mesh position={[0, H / 2, -D / 2 + 0.01]} receiveShadow geometry={geo_pln_2} material={mat_wall} />
                <mesh position={[0, H / 2, D / 2 - 0.01]} rotation-y={Math.PI} receiveShadow geometry={geo_pln_2} material={mat_wall} />
                <mesh position={[-W / 2 + 0.01, H / 2, 0]} rotation-y={Math.PI / 2} receiveShadow geometry={geo_pln_3} material={mat_wall} />
                <mesh position={[W / 2 - 0.01, H / 2, 0]} rotation-y={-Math.PI / 2} receiveShadow geometry={geo_pln_3} material={mat_wall} />
              </>
            }
          >
            <mesh position={[0, H / 2, -D / 2 + 0.01]} receiveShadow geometry={geo_pln_2}>
              <PolyHavenStandardMaterial materialId="plastered_wall" repeatScale={0.7} color="#9a94a8" roughness={0.92} />
            </mesh>
            <mesh position={[0, H / 2, D / 2 - 0.01]} rotation-y={Math.PI} receiveShadow geometry={geo_pln_2}>
              <PolyHavenStandardMaterial materialId="plastered_wall" repeatScale={0.7} color="#9a94a8" roughness={0.92} />
            </mesh>
            <mesh position={[-W / 2 + 0.01, H / 2, 0]} rotation-y={Math.PI / 2} receiveShadow geometry={geo_pln_3}>
              <PolyHavenStandardMaterial materialId="plastered_wall" repeatScale={0.75} color="#9a94a8" roughness={0.92} />
            </mesh>
            <mesh position={[W / 2 - 0.01, H / 2, 0]} rotation-y={-Math.PI / 2} receiveShadow geometry={geo_pln_3}>
              <PolyHavenStandardMaterial materialId="plastered_wall" repeatScale={0.75} color="#9a94a8" roughness={0.92} />
            </mesh>
          </Suspense>

          {/* Architectural trim — baseboards + crown (breaks flat-plane room read).
              Must stay inside Suspense: PolyHavenStandardMaterial uses useTexture and
              would otherwise suspend the whole MIDGROUND tree past greybox. */}
          <Suspense
            fallback={
              <>
                <mesh position={[0, 0.06, -D / 2 + 0.02]} geometry={getSharedBoxGeometry(W - 0.08, 0.12, 0.04)} material={mat_floor} />
                <mesh position={[0, 0.06, D / 2 - 0.02]} geometry={getSharedBoxGeometry(W - 0.08, 0.12, 0.04)} material={mat_floor} />
                <mesh position={[-W / 2 + 0.02, 0.06, 0]} geometry={getSharedBoxGeometry(0.04, 0.12, D - 0.08)} material={mat_floor} />
                <mesh position={[W / 2 - 0.02, 0.06, 0]} geometry={getSharedBoxGeometry(0.04, 0.12, D - 0.08)} material={mat_floor} />
              </>
            }
          >
            <mesh position={[0, 0.06, -D / 2 + 0.02]} geometry={getSharedBoxGeometry(W - 0.08, 0.12, 0.04)}>
              <PolyHavenStandardMaterial materialId="wood_floor" repeatScale={1.3} color="#4a3d30" roughness={0.82} metalness={0.04} />
            </mesh>
            <mesh position={[0, 0.06, D / 2 - 0.02]} geometry={getSharedBoxGeometry(W - 0.08, 0.12, 0.04)}>
              <PolyHavenStandardMaterial materialId="wood_floor" repeatScale={1.3} color="#4a3d30" roughness={0.82} metalness={0.04} />
            </mesh>
            <mesh position={[-W / 2 + 0.02, 0.06, 0]} geometry={getSharedBoxGeometry(0.04, 0.12, D - 0.08)}>
              <PolyHavenStandardMaterial materialId="wood_floor" repeatScale={1.4} color="#4a3d30" roughness={0.82} metalness={0.04} />
            </mesh>
            <mesh position={[W / 2 - 0.02, 0.06, 0]} geometry={getSharedBoxGeometry(0.04, 0.12, D - 0.08)}>
              <PolyHavenStandardMaterial materialId="wood_floor" repeatScale={1.4} color="#4a3d30" roughness={0.82} metalness={0.04} />
            </mesh>
            <mesh position={[0, H - 0.08, -D / 2 + 0.03]} geometry={getSharedBoxGeometry(W - 0.1, 0.1, 0.06)}>
              <PolyHavenStandardMaterial materialId="plastered_wall" repeatScale={1.0} color="#4a4658" roughness={0.84} metalness={0.04} />
            </mesh>
            <mesh position={[0, H - 0.08, D / 2 - 0.03]} geometry={getSharedBoxGeometry(W - 0.1, 0.1, 0.06)}>
              <PolyHavenStandardMaterial materialId="plastered_wall" repeatScale={1.0} color="#4a4658" roughness={0.84} metalness={0.04} />
            </mesh>
            <mesh position={[-W / 2 + 0.03, H - 0.08, 0]} geometry={getSharedBoxGeometry(0.06, 0.1, D - 0.1)}>
              <PolyHavenStandardMaterial materialId="plastered_wall" repeatScale={1.05} color="#4a4658" roughness={0.84} metalness={0.04} />
            </mesh>
            <mesh position={[W / 2 - 0.03, H - 0.08, 0]} geometry={getSharedBoxGeometry(0.06, 0.1, D - 0.1)}>
              <PolyHavenStandardMaterial materialId="plastered_wall" repeatScale={1.05} color="#4a4658" roughness={0.84} metalness={0.04} />
            </mesh>
            {/* Chair rail — mid-wall wood break so plaster planes read as architecture */}
            <mesh position={[0, 0.92, -D / 2 + 0.025]} geometry={getSharedBoxGeometry(W - 0.12, 0.045, 0.035)}>
              <PolyHavenStandardMaterial materialId="wood_floor" repeatScale={1.5} color="#3f3429" roughness={0.8} metalness={0.03} />
            </mesh>
            <mesh position={[0, 0.92, D / 2 - 0.025]} geometry={getSharedBoxGeometry(W - 0.12, 0.045, 0.035)}>
              <PolyHavenStandardMaterial materialId="wood_floor" repeatScale={1.5} color="#3f3429" roughness={0.8} metalness={0.03} />
            </mesh>
            <mesh position={[-W / 2 + 0.025, 0.92, 0]} geometry={getSharedBoxGeometry(0.035, 0.045, D - 0.12)}>
              <PolyHavenStandardMaterial materialId="wood_floor" repeatScale={1.55} color="#3f3429" roughness={0.8} metalness={0.03} />
            </mesh>
            <mesh position={[W / 2 - 0.025, 0.92, 0]} geometry={getSharedBoxGeometry(0.035, 0.045, D - 0.12)}>
              <PolyHavenStandardMaterial materialId="wood_floor" repeatScale={1.55} color="#3f3429" roughness={0.8} metalness={0.03} />
            </mesh>
          </Suspense>
        </>
      )}

      {/* ═══════════════════════════════════════════════ */}
      {/* ── INTERACTIVE ANIMATED OBJECTS ── */}
      {/* ═══════════════════════════════════════════════ */}

      {/* ── Room Door — animated leaf; frame only on Low (envelope owns Medium+ jambs). ── */}
      <>
        {!useGltfFurniture ? (
          <>
        <mesh position={[0, 1.1, D / 2 - 0.04]} rotation-y={Math.PI} geometry={geo_box_4}>
            <primitive object={mat_1} attach="material" />
        </mesh>
        <mesh position={[-0.6, 1.1, D / 2 - 0.045]} rotation-y={Math.PI} geometry={geo_box_5}>
            <primitive object={mat_2} attach="material" />
        </mesh>
        <mesh position={[0.6, 1.1, D / 2 - 0.045]} rotation-y={Math.PI} geometry={geo_box_5}>
            <primitive object={mat_2} attach="material" />
        </mesh>
        <mesh position={[0, 2.2, D / 2 - 0.045]} rotation-y={Math.PI} geometry={geo_box_6}>
            <primitive object={mat_2} attach="material" />
        </mesh>
          </>
        ) : null}
        {/* Door hinge sits on the widened opening's left jamb at X=-0.6. */}
        <group position={[-0.6, 0, D / 2 - 0.06]} ref={roomDoorRef}>
          {useGltfFurniture ? (
            <Suspense
              fallback={
                <mesh position={[0.6, 1.1, 0]} geometry={geo_box_7}>
                  <primitive object={mat_3} attach="material" />
                </mesh>
              }
            >
              <AuthoredHingedDoorLeaf castShadow={roomCastShadows} />
            </Suspense>
          ) : (
            <>
              <mesh position={[0.6, 1.1, 0]} geometry={geo_box_7}>
                <primitive object={mat_3} attach="material" />
              </mesh>
              <mesh position={[1.08, 1.05, 0.03]} rotation={[0, 0, Math.PI / 2]} geometry={geo_cyl_8} material={mat_4} />
              <mesh position={[0.6, 1.4, 0.025]} geometry={geo_box_9} material={mat_5} />
              <mesh position={[0.6, 0.7, 0.025]} geometry={geo_box_9} material={mat_5} />
            </>
          )}
        </group>
      </>

      {/* ── Wardrobe — Low geometry widened to the same 1.14 m footprint as the GLB cabinet. ── */}
      {!useGltfFurniture ? (
      <group position={[-1.9, 0, -2.45]} scale={[1.425, 1, 1]}>
        {/* Wardrobe body */}
        <mesh position={[0, 1.0, 0]} castShadow={roomCastShadows} geometry={geo_box_10} material={mat_6} />
        {/* Wardrobe top */}
        <mesh position={[0, 2.02, 0]} geometry={geo_box_11} material={mat_7} />
        {/* Wardrobe shelf */}
        <mesh position={[0, 1.0, 0.01]} geometry={geo_box_12} material={mat_8} />
        {/* Animated wardrobe left door — pivot on left edge */}
        <group position={[-0.38, 0, 0.28]} ref={roomWardrobeDoorRef}>
          <mesh position={[0.19, 1.0, 0]} geometry={geo_box_13} material={mat_9} />
          {/* Door handle */}
          <mesh position={[0.32, 1.0, 0.02]} geometry={geo_sph_14} material={mat_4} />
          {/* Door panel detail */}
          <mesh position={[0.19, 1.3, 0.02]} geometry={geo_box_15} material={mat_10} />
          <mesh position={[0.19, 0.65, 0.02]} geometry={geo_box_15} material={mat_10} />
        </group>
        {/* Wardrobe right door (static) */}
        <mesh position={[0.19, 1.0, 0.295]} geometry={geo_box_13} material={mat_9} />
        <mesh position={[0.06, 1.0, 0.315]} geometry={geo_sph_14} material={mat_4} />
      </group>
      ) : (
        <group ref={roomWardrobeDoorRef} visible={false} />
      )}

      {/* ── Desk workstation — table long axis along X (боком), monitors on surface.
          Left: yellow wardrobe + top cabinet. Right: book shelf. Behind: curtain. ── */}
      <group position={[0, 0, -2.5]}>
        {/* PH table long axis along X (rotationY=0). Prior PI/2 + scale 0.78 made a narrow short top → floating side monitors. */}
        {/* deskSurfaceY=0.79 is shared by the normalized GLB and procedural fallback. */}
        {useGltfFurniture ? (
          <Suspense fallback={<CraftedDeskShell matFallback={mat_11} topY={deskSurfaceY} />}>
            <AuthoredRoomProp
              url={POLYHAVEN_MODELS.paintedWoodenTable}
              position={[0, 0, 0]}
              rotationY={0}
              scale={0.82}
              castShadow={roomCastShadows}
            />
          </Suspense>
        ) : (
          <CraftedDeskShell matFallback={mat_11} topY={deskSurfaceY} />
        )}
        {useGltfFurniture ? (
          <Suspense fallback={null}>
            <AuthoredRoomProp
              url={POLYHAVEN_MODELS.deskLampArm}
              position={[-0.55, deskSurfaceY, 0.18]}
              rotationY={0.65}
              scale={0.55}
              castShadow={roomCastShadows}
            />
          </Suspense>
        ) : null}
        {([
          { id: 'grafana', tex: grafanaTexture, x: -0.48, rotY: 0.18 },
          { id: 'terminal', tex: terminalTexture, x: 0, rotY: 0 },
          { id: 'zabbix', tex: zabbixTexture, x: 0.48, rotY: -0.18 },
        ] as const).map(({ id, tex, x, rotY }) => (
          <ThinMonitor
            key={id}
            id={id}
            tex={tex}
            x={x}
            rotY={rotY}
            surfaceY={deskSurfaceY}
            groupRef={id === 'terminal' ? terminalMonitorGroupRef : undefined}
            alertLed={id === 'zabbix' ? mat_zabbix_led : undefined}
          />
        ))}

        <DeskRgbKeyboard
          position={[0, deskSurfaceY + 0.01, 0.22]}
          groupRef={keyboardGroupRef}
        />
        <DeskMouse
          position={[0.28, deskSurfaceY + 0.01, 0.2]}
          rotationY={0.25}
          groupRef={mouseGroupRef}
        />

        {/* FIX v4.48.19: настольный вентилятор теперь виден и на Medium+ —
            раньше зона осмотра room_fan вела к невидимому объекту (визуал
            существовал только в Low-ките). Тот же процедурный комплект,
            тот же fanGroupRef (вращает useVolodkaRoomAnimations). */}
        {useGltfFurniture ? (
          <group position={[-0.8, deskSurfaceY + 0.01, -0.05]}>
            <mesh position={[0, 0.04, 0]} geometry={geo_cyl_46} material={mat_35} />
            <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={geo_tor_47} material={mat_36} />
            <group ref={fanGroupRef} position={[0, 0.12, 0.02]}>
              {[0, 1, 2, 3].map((i) => (
                <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2]} geometry={geo_box_48} material={mat_37} />
              ))}
              <mesh geometry={geo_cyl_49} material={mat_38} />
            </group>
          </group>
        ) : null}

        {useGltfFurniture ? (
          <Suspense fallback={null}>
            <AuthoredRoomProp
              url={POLYHAVEN_MODELS.cassettePlayer}
              position={[0.55, deskSurfaceY + 0.01, 0.05]}
              rotationY={0.2}
              scale={0.32}
              castShadow={roomCastShadows}
            />
          </Suspense>
        ) : null}

        <pointLight position={[0, 1.15, 0.1]} color="#5a9a88" intensity={useGltfFurniture ? 0.7 : 2.0} distance={8} decay={2} />
        {!useGltfFurniture ? (
          <>
            <mesh position={[0.6, deskSurfaceY + 0.02, 0.1]} rotation={[0, 0.1, 0]} geometry={getSharedBoxGeometry(0.18, 0.004, 0.2)} material={mat_18} />
            {/* FIX v4.48.19: кассетный плеер теперь есть и на Low-ките —
                зона room_cassette_player не должна вести в пустоту. */}
            <mesh position={[0.55, deskSurfaceY + 0.025, 0.05]} rotation={[0, 0.2, 0]} castShadow={roomCastShadows} geometry={getSharedBoxGeometry(0.19, 0.05, 0.12)} material={mat_39} />
            <mesh position={[0.55, deskSurfaceY + 0.051, 0.05]} rotation={[0, 0.2, 0]} geometry={getSharedBoxGeometry(0.05, 0.004, 0.03)} material={mat_21} />
            <group position={[-0.55, deskSurfaceY + 0.02, 0.25]}>
              <mesh position={[0, 0.04, 0]} geometry={geo_cyl_27} material={mat_20} />
              <mesh position={[0.04, 0.04, 0]} rotation={[0, 0, Math.PI / 2]} geometry={geo_tor_28} material={mat_20} />
              <mesh position={[0, 0.075, 0]} geometry={geo_cyl_29} material={mat_21} />
            </group>
          </>
        ) : null}
      </group>

      {/* Curtain on the back wall behind the desk monitors.
          FIX v4.48.15: z привязан к реальной задней стене (см. backDressingZ) —
          раньше -3.35 было внутри стены шелла. */}
      <DeskWallCurtain position={[0, 0.15, backDressingZ]} width={2.6} height={2.15} />

      {/* Bookshelf — right of right monitor.
          FIX v4.15: в GLB-пресете стоял woodenBookshelfWorn (реально 1.21×1.81×0.51
          на scale 0.88), а книги — по координатам ПРОЦЕДУРНОЙ полки (0.8×2×0.35,
          полки 0.5/1.0/1.5) → корешки висели в воздухе мимо досок GLB-полки
          («книги висят в воздухе» — репорт игрока v4.15). Замер GLB показал, что
          внутренняя сетка досок worn-полки не совпадает с процедурной ни по одной
          оси. Решение: в этой комнате ОДНА процедурная полка с книгами для всех
          пресетов (доски и корешки согласованы по построению). worn-GLB остаётся
          в office/library/cafe, где книги на нём не расставляются. */}

      {/* Yellow two-door wardrobe left of left monitor + small two-door cabinet on top.
          FIX S13-7: wardrobe was at [-1.7, 0, -2.45] scale 0.95 → X span [-2.27, -1.13].
          Desk table GLB spans X=[-1.22, 1.22] → 0.09m overlap (wardrobe edge -1.13
          vs desk edge -1.22). Shifted to [-1.9, 0, -2.45] → X span [-2.47, -1.33],
          clear of the desk by 0.11m. Top cabinet moved to match.
          FIX v4.15: верхний кабинет посажен на крышку нижнего (PAINTED_CABINET_TOP_Y
          = 1.121) — раньше висел на 1.55 с зазором 0.43 м. */}
      {useGltfFurniture ? (
        <>
          <Suspense fallback={null}>
            <AuthoredRoomProp
              url={POLYHAVEN_MODELS.paintedWoodenCabinet}
              position={[-1.9, 0, -2.45]}
              rotationY={Math.PI / 2}
              scale={0.95}
              castShadow={roomCastShadows}
              colorTint="#e8c84a"
            />
          </Suspense>
          <Suspense fallback={null}>
            <AuthoredRoomProp
              url={POLYHAVEN_MODELS.paintedWoodenCabinet}
              position={[-1.9, PAINTED_CABINET_TOP_Y, -2.45]}
              rotationY={Math.PI / 2}
              scale={0.55}
              castShadow={roomCastShadows}
              colorTint="#d4b43a"
            />
          </Suspense>
        </>
      ) : null}

      {/* ── Chair — Low-fallback box chair at desk; GLB presets use armChair above ── */}
      {!useGltfFurniture ? (
      <group position={[0, 0, -1.7]} scale={[1.33, 0.7, 1.33]}>
        {/* Seat */}
        <mesh position={[0, 0.45, 0]} castShadow={roomCastShadows} geometry={geo_box_33} material={mat_25} />
        {/* Backrest */}
        <mesh position={[0, 0.75, -0.22]} castShadow={roomCastShadows} geometry={geo_box_34} material={mat_25} />
        {/* Legs */}
        {[[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.225, z]} geometry={geo_box_35} material={mat_26} />
        ))}
      </group>
      ) : null}

      {/* ── Bookshelf — единая процедурная полка для ВСЕХ пресетов (см. FIX v4.15 выше) ── */}
      <group position={[1.65, 0, -2.55]}>
        <mesh position={[0, 1.0, 0]} castShadow={roomCastShadows} geometry={geo_box_36} material={mat_27} />
        {/* Shelf dividers */}
        {[0.5, 1.0, 1.5].map((y, i) => (
          <mesh key={i} position={[0, y, 0.02]} geometry={geo_box_37} material={mat_28} />
        ))}
        {/* Books on shelves — multiple thin colored spines per shelf */}
        {/* Shelf 1 (bottom) */}
        {[
          { x: -0.25, w: 0.04, c: '#8b2020' }, { x: -0.18, w: 0.05, c: '#204080' },
          { x: -0.10, w: 0.03, c: '#208020' }, { x: -0.04, w: 0.06, c: '#806020' },
          { x: 0.06, w: 0.04, c: '#602080' }, { x: 0.14, w: 0.05, c: '#804020' },
          { x: 0.22, w: 0.03, c: '#208080' },
        ].map((b, _i) => (
          <mesh key={`s1-${b.c}`} position={[b.x, 0.27, 0.02]} geometry={bookSpineGeo(b.w, 0.2)} material={bookSpineMaterial(b.c)} />
        ))}
        {/* Shelf 2 */}
        {[
          { x: -0.22, w: 0.05, c: '#a03020' }, { x: -0.12, w: 0.04, c: '#304090' },
          { x: -0.04, w: 0.06, c: '#307030' }, { x: 0.08, w: 0.03, c: '#907030' },
          { x: 0.15, w: 0.05, c: '#703090' },
        ].map((b, _i) => (
          <mesh key={`s2-${b.c}`} position={[b.x, 0.77, 0.02]} geometry={bookSpineGeo(b.w, 0.18)} material={bookSpineMaterial(b.c)} />
        ))}
        {/* Shelf 3 */}
        {[
          { x: -0.20, w: 0.04, c: '#b04030' }, { x: -0.10, w: 0.06, c: '#2050a0' },
          { x: 0.02, w: 0.03, c: '#30a040' }, { x: 0.10, w: 0.05, c: '#a08030' },
          { x: 0.18, w: 0.04, c: '#8040a0' }, { x: 0.25, w: 0.03, c: '#30a0a0' },
        ].map((b, _i) => (
          <mesh key={`s3-${b.c}`} position={[b.x, 1.27, 0.02]} geometry={bookSpineGeo(b.w, 0.2)} material={bookSpineMaterial(b.c)} />
        ))}
        {/* Shelf 4 (top) — a few books, leaning */}
        {[
          { x: -0.15, w: 0.05, c: '#c05040', lean: 0.05 },
          { x: -0.05, w: 0.04, c: '#3060b0', lean: -0.08 },
          { x: 0.06, w: 0.06, c: '#40b050', lean: 0.02 },
        ].map((b, _i) => (
          <mesh key={`s4-${b.c}`} position={[b.x, 1.77, 0.02]} rotation={[0, 0, b.lean]} geometry={bookSpineGeo(b.w, 0.18)} material={bookSpineMaterial(b.c)} />
        ))}
      </group>

      {/* Box poster/photo — Low only; Medium+ uses Poly Haven hanging frames. */}
      {!useGltfFurniture ? (
        <>
          <group position={[1.8, 1.6, -3.45]}>
            <mesh geometry={geo_posterFrame} material={mat_49} />
            <mesh position={[0, 0, 0.013]} geometry={geo_posterBack} material={mat_posterTeal} />
            <mesh position={[0, 0.12, 0.018]} geometry={geo_posterLogo} material={mat_posterLogo} />
          </group>
          <group position={[2.85, 1.5, 1.5]} rotation-y={-Math.PI / 2}>
            <mesh geometry={geo_photoFrame} material={mat_1} />
            <mesh position={[0, 0, 0.013]} geometry={geo_photoBack} material={mat_photoWarm} />
          </group>
        </>
      ) : null}

      {/* ── Bed — box kit on Low; Medium+ uses Poly Haven GothicBed (dressing,
          Suspense-fallback = тот же box-комплект, кровать не исчезает) ── */}
      {!useGltfFurniture ? <BoxBed castShadow={roomCastShadows} /> : null}
      {/* Soft cloth overlay: folded mesh only — no rigid box insert that reads as a slab. */}
      <group position={[1.78, 0.625, 2.05]}>
        {/* Static authored drape matches the current workstation handoff: the
            opening no longer animates a bed exit, so the blanket must not move
            during the unrelated chair-to-exploration camera handoff. */}
        <mesh rotation-x={-Math.PI / 2} castShadow={roomCastShadows} receiveShadow geometry={geo_bedBlanket} material={mat_bedBlanket} />
      </group>

      {/* ── Window (right wall) — FIX v4.48.15: выровнено по РЕАЛЬНОМУ проёму
          authored-шелла (1.68×1.2 @ y=1.5, центр z=-2.4 после структурного z-фита).
          Было (репорт: «яркие квадраты, окно не пойми какое»): панель на y=1.15
          светилась по стене ПОД проёмом; «city view» — 5×3 м плоскость ВНУТРИ
          комнаты (x=2.10), камера прошивала её при орбите; рама GLB не накрывала панель
          тонула в стене, кайма панели торчала вокруг неё.
          Стало: шелл → прозрачное мокрое стекло + рама GLB 1.70×1.24 +
          текстурный ночной город СНАРУЖИ (виден сквозь настоящий проём —
          глубина вида); процедурная стена (Low) → светящаяся панель + корпус. */}
      <group
        position={[
          W / 2 - 0.05,
          VOLKODA_ROOM_WINDOW_SHELL_OPENING.yCenter,
          VOLKODA_ROOM_WINDOW_SHELL_OPENING.zCenter,
        ]}
      >
        {useAuthoredShell ? (
          <>
            {/* Night city backdrop — СНАРУЖИ стены (x=3.35 > грани 3.0), виден
                только сквозь проём; opaque → рендерится в opaque-проходе. */}
            <mesh
              rotation-y={-Math.PI / 2}
              position={[VOLKODA_ROOM_WINDOW_CITY_BACKDROP.x - VOLKODA_ROOM_WINDOW_PANE.x, 0, 0]}
              geometry={geo_pln_79}
            >
              <meshBasicMaterial map={cityViewTexture} toneMapped={false} />
            </mesh>
            {/* Wet sheen glass — прозрачная (16%), depthWrite off, чтобы город
                читался сквозь стекло и стеклянная плоскость не ловила блики
                чёрных квадратов (старый transmission-фикс сохранён). */}
            <mesh renderOrder={1} rotation-y={-Math.PI / 2} geometry={geo_pln_42}>
              <meshPhysicalMaterial
                color="#8fb4d8"
                transparent
                opacity={0.16}
                roughness={0.14}
                metalness={0.06}
                clearcoat={0.55}
                clearcoatRoughness={0.24}
                depthWrite={false}
              />
            </mesh>
          </>
        ) : (
          <>
            {/* На Low фасадный проём упрощён, но сама панорама города остаётся той же. */}
            <mesh renderOrder={1} rotation-y={-Math.PI / 2} geometry={geo_pln_42}>
              <meshBasicMaterial map={cityViewTexture} toneMapped={false} />
            </mesh>
            <mesh renderOrder={2} rotation-y={-Math.PI / 2} position={[0.018, 0, 0]} geometry={geo_box_43} material={mat_26} />
          </>
        )}
        {/* Inside-glass rain catches the city light; its cached alpha map adds no frame work. */}
        <mesh
          renderOrder={useAuthoredShell ? 2 : 3}
          rotation-y={-Math.PI / 2}
          position={[-0.008, 0, 0]}
          geometry={geo_pln_42}
        >
          <meshBasicMaterial
            map={windowRainTexture}
            color="#a9c5d8"
            transparent
            opacity={0.82}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        {/* Restrained blue spill keeps the window readable without bleaching the bed. */}
        <pointLight position={[-0.8, 0, 0.5]} color="#4488ee" intensity={3.2} distance={7} decay={2} />
      </group>

      {/* FIX v4.48.15: «Second Window» задней стены УДАЛЁН (pane geo_pln_44 +
          рама shutterWindowAlt). Он стоял за непрозрачной шторой (x∈[-1.3,1.3])
          со смещением панели x=-1.0 vs рамы x=+0.15 на 1.15 м, а после z-фита
          шелла и вовсе был погребён в стене. Принцип «что-то можно вырезать». */}

      {/* ── ENVIRONMENTAL CLUTTER / STORYTELLING (lazy chunk) ── */}
      {!useGltfFurniture ? <VolodkaRoomClutter /> : null}
      {useGltfFurniture ? <AuthoredVolodkaRoomDressing castShadow={roomCastShadows} backDressingZ={backDressingZ} /> : null}

      {/* FIX v4.48.19 «комната обещала — комната показывает» (общая секция,
          все пресеты): раньше зоны осмотра висели на пустых местах —
          room_mirror_zone [3.0,1.5,0.5] без зеркала, room_poster_zone
          [3.0,1.5,-0.3] без постера. Теперь визуалы существуют ровно там,
          куда ведут промпты. Зеркало — овальное в алюминевой раме (текст
          examine_mirror), постер — палimpsest: советский плакат под
          полупрозрачной голограммой «НейроСинтез» (текст examine_poster). */}
      <group position={[2.94, 1.5, 0.5]} rotation={[0, -Math.PI / 2, 0]} scale={[1, 1.2, 1]}>
        {/* Brushed aluminium oval frame — torus lies in the same plane as the wall. */}
        <mesh position={[0, 0, -0.012]} castShadow={roomCastShadows}>
          <torusGeometry args={[0.2, 0.014, 8, 40]} />
          <meshStandardMaterial color="#9aa8ad" metalness={0.82} roughness={0.28} />
        </mesh>
        {/* Smoked mirror glass with a narrow inner metal lip. */}
        <mesh position={[0, 0, 0.001]}>
          <circleGeometry args={[0.194, 32]} />
          <meshPhysicalMaterial
            color="#52636b"
            metalness={0.78}
            roughness={0.18}
            clearcoat={0.9}
            clearcoatRoughness={0.12}
          />
        </mesh>
        <mesh position={[0, 0, 0.005]}>
          <torusGeometry args={[0.188, 0.003, 6, 40]} />
          <meshStandardMaterial color="#718087" metalness={0.86} roughness={0.24} />
        </mesh>
        {/* A restrained diagonal reflection gives the dark glass a readable surface. */}
        <mesh position={[0.07, 0.015, 0.008]} rotation={[0, 0, -0.55]}>
          <planeGeometry args={[0.026, 0.28]} />
          <meshBasicMaterial color="#dce8ed" transparent opacity={0.14} depthWrite={false} />
        </mesh>
        {/* Fine age crack retained as a story detail. */}
        <mesh position={[0.04, 0.05, 0.01]} rotation={[0, 0, 0.6]}>
          <planeGeometry args={[0.26, 0.006]} />
          <meshBasicMaterial color="#b8c4c8" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      </group>
      <group position={[2.94, 1.5, -0.3]} rotation={[0, -Math.PI / 2, 0]}>
        {/* Lower layer: faded Soviet civic poster, worn into the wallpaper. */}
        <mesh position={[0, -0.02, -0.002]} castShadow={roomCastShadows}>
          <planeGeometry args={[0.52, 0.72]} />
          <meshStandardMaterial map={sovietPosterTexture} color="#ffffff" roughness={0.92} />
        </mesh>
        {/* Upper layer: low-power NeuroSintez corporate projection. */}
        <mesh position={[0.02, 0.03, 0.002]}>
          <planeGeometry args={[0.4, 0.54]} />
          <meshStandardMaterial
            ref={neuroHologramMaterialRef}
            map={neuroHologramTexture}
            emissiveMap={neuroHologramTexture}
            color="#a6eaf0"
            emissive="#4fa8b8"
            emissiveIntensity={0.42}
            transparent
            opacity={0.58}
            depthWrite={false}
            roughness={0.38}
          />
        </mesh>
      </group>

      {/* ═══════════════════════════════════════════════ */}
      {/* ── ANIMATED DESK ELEMENTS ── */}
      {/* ═══════════════════════════════════════════════ */}

      {/* ── ANIMATED DESK ELEMENTS — Low kit fan (Medium+ fan живёт в desk-группе
          выше, FIX v4.48.19: раньше на Medium+ рендерился пустой hidden-группой) ── */}
      {!useGltfFurniture ? (
      <group position={[-0.7, 0.78, -2.3]}>
        <mesh position={[0, 0.04, 0]} geometry={geo_cyl_46} material={mat_35} />
        <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={geo_tor_47} material={mat_36} />
        <group ref={fanGroupRef} position={[0, 0.12, 0.02]}>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2]} geometry={geo_box_48} material={mat_37} />
          ))}
          <mesh geometry={geo_cyl_49} material={mat_38} />
        </group>
      </group>
      ) : null}

      {/* ── PC case — Low only; box tower reads kit on Medium+ ── */}
      {!useGltfFurniture ? (
      <group position={[0.9, 0, -2.8]}>
        <mesh position={[0, 0.25, 0]} castShadow={roomCastShadows} geometry={geo_box_50} material={mat_39} />
        <mesh position={[-0.1, 0.25, 0]} geometry={geo_box_51} material={mat_40} />
        <mesh position={[-0.101, 0.42, 0.12]} geometry={geo_sph_52} material={mat_led_power} />
        <mesh position={[-0.101, 0.42, 0.08]} geometry={geo_sph_53} material={mat_41} />
        {[0.05, 0.1, 0.15, 0.2].map((y, i) => (
          <mesh key={`vent-${i}`} position={[-0.101, y, -0.05]} geometry={geo_box_54} material={mat_40} />
        ))}
      </group>
      ) : null}

      {/* Desk lamp practical — bonded to Poly Haven arm on Medium+; legacy float on Low */}
      <pointLight
        position={useGltfFurniture ? [-0.55, 1.35, -2.32] : [0.3, 1.5, -2.3]}
        color="#ffcc88"
        intensity={useGltfFurniture ? 2.8 : 3.2}
        distance={8}
        decay={2}
      />

      {/* Warm practical light for the compact bedside lamp, shared across presets. */}
      <pointLight
        position={[2.68, 0.7, 2.0]}
        color="#ffcc88"
        intensity={1.1}
        distance={4}
        decay={2}
      />

      {/* ── Subtle neutral fill near bed area — enough for silhouette and fabric detail ── */}
      <pointLight
        position={[-1.5, 1.8, 2.5]}
        color="#c8b8d0"
        intensity={1.3}
        distance={6}
        decay={2}
      />

      {/* Soft practical near wardrobe / door */}
      <pointLight
        position={[-1.8, 2.0, 1.2]}
        color="#ffe0c0"
        intensity={0.8}
        distance={5}
        decay={2}
      />

      {/* ── Ceiling ambient glow panel (dim — noir apartment) ── */}
      <mesh position={[0, H - 0.02, -1]} rotation-x={Math.PI / 2} geometry={geo_pln_55} material={mat_42} />

      {/* ── Ambient room effects ── */}
      <FlickeringCeilingLight />
      {/* Ambient pulse light — tinted red by Zabbix alerts via useZabbixAlertPulse */}
      <pointLight
        ref={ambientPulseLightRef}
        position={[0, 2.2, -1.5]}
        color="#ffe8cc"
        intensity={1.2}
        distance={7}
        decay={2}
      />

      {/* ═══════════════════════════════════════════════ */}
      {/* ── ADDITIONAL ROOM DETAILS ── */}
      {/* ═══════════════════════════════════════════════ */}

      {/* Posters — box fallback on Low; Medium+ uses Poly Haven hanging frames in dressing. */}
      {!useGltfFurniture ? (
        <>
          <group position={[-1.0, 1.8, -D / 2 + 0.035]}>
            <mesh renderOrder={2} geometry={geo_box_56} material={mat_43} />
            <mesh renderOrder={3} position={[0, 0.1, 0.012]} geometry={geo_box_57} material={mat_44} />
            <mesh renderOrder={3} position={[0, -0.1, 0.012]} geometry={geo_box_58} material={mat_45} />
          </group>

          <group position={[1.5, 1.6, -D / 2 + 0.035]}>
            <mesh renderOrder={2} geometry={geo_box_59} material={mat_46} />
            <mesh renderOrder={3} position={[0, 0.08, 0.012]} geometry={geo_box_60} material={mat_47} />
            <mesh renderOrder={4} position={[-0.2, 0.28, 0.018]} rotation={[0, 0, 0.3]} geometry={geo_box_61} material={mat_48} />
            <mesh renderOrder={4} position={[0.2, -0.28, 0.018]} rotation={[0, 0, -0.2]} geometry={geo_box_61} material={mat_48} />
          </group>
        </>
      ) : null}

      <group position={[0.5, 0.78, -2.6]}>
        <mesh rotation={[0, 0, 0]} geometry={geo_tor_62} material={mat_49} />
        <mesh position={[-0.06, -0.02, 0]} rotation={[0, Math.PI / 2, 0]} geometry={geo_cyl_63} material={mat_50} />
        <mesh position={[0.06, -0.02, 0]} rotation={[0, Math.PI / 2, 0]} geometry={geo_cyl_63} material={mat_50} />
        <mesh position={[0, -0.04, 0.15]} rotation={[0.3, 0, 0]} geometry={geo_cyl_64} material={mat_51} />
      </group>

      {/* ── Laundry pile on floor near bed ── */}
      {!useGltfFurniture ? (
        <group position={[1.5, 0, 3.5]}>
          <mesh position={[0, 0.05, 0]} rotation={[0.2, 0.5, 0.1]} geometry={geo_box_65} material={mat_52} />
          <mesh position={[0.15, 0.03, 0.1]} rotation={[0, -0.3, 0.15]} geometry={geo_box_66} material={mat_53} />
          <mesh position={[-0.1, 0.02, 0.15]} rotation={[0.5, 0.8, 0.2]} geometry={geo_cyl_67} material={mat_54} />
        </group>
      ) : null}

      {/* ── Compact bedside table — shared by Low and GLB presets. ── */}
      <group position={[2.68, 0, 2.0]} scale={[0.8, 1, 0.8]}>
          <mesh position={[0, 0.25, 0]} castShadow={roomCastShadows} geometry={geo_box_68} material={mat_6} />
          <mesh position={[0, 0.3, 0.18]} geometry={geo_box_69} material={mat_55} />
          <mesh position={[0, 0.3, 0.2]} rotation={[0, 0, Math.PI / 2]} geometry={geo_cyl_70} material={mat_56} />
          <mesh position={[0, 0.52, 0.05]} rotation={[0, 0.2, 0]} geometry={geo_box_71} material={mat_57} />
          <mesh position={[0, 0.533, 0.05]} rotation={[0, 0.2, 0]} geometry={geo_box_72} material={mat_58} />
          <mesh position={[0.05, 0.51, -0.05]} rotation={[0.8, 0.2, 0]} geometry={geo_cyl_64} material={mat_59} />
          <mesh renderOrder={2} position={[-0.1, 0.565, -0.05]} geometry={geo_cyl_73} material={mat_60} />
      </group>

      {!useGltfFurniture ? (
        <>
          {/* ── Slippers on floor near bed ── */}
          <mesh position={[1.3, 0.015, 3.0]} rotation={[0, 0.3, 0]} geometry={geo_box_74} material={mat_61} />
          <mesh position={[1.5, 0.015, 2.9]} rotation={[0, -0.15, 0.05]} geometry={geo_box_74} material={mat_61} />
        </>
      ) : null}

      {/* ── Backpack on floor near door — fallback only; Poly Haven boxes dress this corner on GLB presets ── */}
      {!useGltfFurniture ? (
      <group position={[-1.5, 0, 2.8]} rotation={[0, 0.5, 0]}>
        <mesh position={[0, 0.2, 0]} castShadow={roomCastShadows} geometry={geo_box_79} material={mat_65} />
        {/* Straps */}
        <mesh position={[-0.08, 0.25, 0.08]} geometry={geo_box_80} material={mat_66} />
        <mesh position={[0.08, 0.25, 0.08]} geometry={geo_box_80} material={mat_66} />
        {/* Zipper */}
        <mesh position={[0, 0.35, 0.08]} geometry={geo_box_81} material={mat_67} />
      </group>
      ) : null}

      {/* Left-wall poster — Low only; Medium+ uses hangingPictureFrame dressing */}
      {!useGltfFurniture ? (
      <group position={[-W / 2 + 0.02, 1.6, -1.0]} rotation-y={Math.PI / 2}>
        <mesh geometry={geo_box_82} material={mat_68} />
        <mesh position={[0, 0.1, 0.004]} geometry={geo_box_83} material={mat_69} />
      </group>
      ) : null}

      {/* ═══════════════════════════════════════════════ */}
      {/* ── INTERIOR MODELS (from InteriorModels.tsx) ── */}
      {/* ═══════════════════════════════════════════════ */}

      {/* Desk lamp / rug / radiator — Low kit; Medium+ lamp is Poly Haven deskLampArm */}
      {!useGltfFurniture ? (
        <>
      <Lamp position={[2.0, 0.5, 2.2]} scale={[0.6, 0.6, 0.6]} />
      <Rug position={[1.8, 0.002, 2.0]} scale={[0.8, 1, 0.7]} color="#2a2840" />
      <Radiator position={[-W / 2 + 0.06, 0.3, 1.5]} rotation={[0, Math.PI / 2, 0]} color="#a0a0a0" />
        </>
      ) : (
        <Rug position={[1.8, 0.002, 2.0]} scale={[0.8, 1, 0.7]} color="#2a2840" />
      )}

      {/* FIX-B1 (Phase 7.2 — Volodka Room duplicate-frame cleanup):
          Removed <DustParticles /> — it was a SECOND dust particle system
          running simultaneously with AtmosphericEffects' DustMotes (which
          mounts automatically because 'volodka_room' is in DUST_SCENES).
          Both wrote GPU buffers every frame, both rendered ~visible dust
          motes. DustMotes is preferred because it has player-wake response
          + mobile particle scaling; DustParticles is a static 400-particle
          raw useFrame loop. Keeping DustMotes alone saves 400 particles
          of per-frame BufferAttribute writes. */}
    </group>
  );
});

/* ─── Canvas Texture Helpers ─── */

function createSovietPosterTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d1c2a0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const paper = ctx.createLinearGradient(0, 0, 512, 720);
  paper.addColorStop(0, '#e1d3b3');
  paper.addColorStop(0.55, '#c6b48f');
  paper.addColorStop(1, '#a99a7d');
  ctx.fillStyle = paper;
  ctx.fillRect(12, 12, 488, 696);

  // Restrained constructivist sunburst and a simple worker/gear silhouette.
  ctx.save();
  ctx.translate(256, 365);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.fillStyle = i % 2 ? 'rgba(151,54,38,0.12)' : 'rgba(151,54,38,0.2)';
    ctx.beginPath();
    ctx.moveTo(-22, -18);
    ctx.lineTo(-205, -310);
    ctx.lineTo(205, -310);
    ctx.lineTo(22, -18);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = '#873b2d';
  ctx.beginPath();
  ctx.arc(256, 330, 116, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d6c6a3';
  ctx.beginPath();
  ctx.arc(256, 330, 91, 0, Math.PI * 2);
  ctx.fill();

  // Gear-like sun emblem, deliberately imperfect from age and print wear.
  ctx.strokeStyle = '#873b2d';
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.arc(256, 330, 68, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    ctx.fillRect(256 + Math.cos(a) * 62 - 7, 330 + Math.sin(a) * 62 - 7, 14, 14);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#782f27';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('СОЗИДАЙ', 256, 112);
  ctx.font = 'bold 27px sans-serif';
  ctx.fillText('БУДУЩЕЕ СВОИМИ РУКАМИ', 256, 625);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#665746';
  ctx.fillText('ПАМЯТЬ · ТРУД · ЧЕЛОВЕК', 256, 665);

  // Fold shadows, pinholes and faded ink.
  ctx.strokeStyle = 'rgba(55,42,30,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 18);
  ctx.lineTo(68, 702);
  ctx.moveTo(466, 24);
  ctx.lineTo(438, 698);
  ctx.stroke();
  for (let i = 0; i < 90; i++) {
    const x = (i * 73 + 19) % 488 + 12;
    const y = (i * 131 + 37) % 696 + 12;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(70,48,30,0.11)' : 'rgba(245,232,200,0.13)';
    ctx.fillRect(x, y, 1 + (i % 3), 1 + (i % 2));
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createNeuroHologramTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;

  // Transparent projection: the old paper remains visible through the gaps.
  ctx.strokeStyle = 'rgba(112,245,255,0.86)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, 488, 696);
  ctx.strokeStyle = 'rgba(112,245,255,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 464, 672);

  // Corporate monogram and cold, over-designed interface typography.
  ctx.strokeStyle = 'rgba(112,245,255,0.9)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(256, 86);
  ctx.lineTo(318, 122);
  ctx.lineTo(318, 194);
  ctx.lineTo(256, 230);
  ctx.lineTo(194, 194);
  ctx.lineTo(194, 122);
  ctx.closePath();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(185,252,255,0.96)';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('НС', 256, 157);
  ctx.font = 'bold 37px sans-serif';
  ctx.fillText('НЕЙРОСИНТЕЗ', 256, 292);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = 'rgba(145,232,242,0.88)';
  ctx.fillText('СИСТЕМА ПРИСУТСТВИЯ', 256, 338);

  ctx.strokeStyle = 'rgba(112,245,255,0.68)';
  ctx.lineWidth = 3;
  ctx.strokeRect(78, 410, 356, 34);
  ctx.fillStyle = 'rgba(112,245,255,0.58)';
  ctx.fillRect(82, 414, 46, 26);
  ctx.font = '18px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(185,252,255,0.88)';
  ctx.fillText('POWER 13%', 82, 482);
  ctx.fillText('SYNC: WAITING', 82, 516);

  // Interrupted scan lines sell the failing projection without obscuring the poster.
  for (let i = 0; i < 42; i++) {
    const y = 30 + ((i * 47) % 650);
    const x = (i * 83) % 250;
    const width = 24 + ((i * 29) % 190);
    ctx.fillStyle = i % 4 === 0
      ? 'rgba(120,250,255,0.55)'
      : 'rgba(120,250,255,0.16)';
    ctx.fillRect(x, y, width, i % 5 === 0 ? 3 : 1);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createFloorTexture(): CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Worn Soviet parquet — warm mid-tone with plank bands
  ctx.fillStyle = '#5c4a36';
  ctx.fillRect(0, 0, size, size);

  const plankH = 36;
  for (let row = 0; row < size / plankH; row++) {
    const y = row * plankH;
    const shade = 78 + ((row * 17) % 28);
    ctx.fillStyle = `rgb(${shade},${(shade * 0.78) | 0},${(shade * 0.48) | 0})`;
    ctx.fillRect(0, y, size, plankH - 1);
    // Seam
    ctx.fillStyle = 'rgba(28,18,10,0.55)';
    ctx.fillRect(0, y + plankH - 1, size, 1);
    // Vertical plank joints staggered per row
    const offset = (row % 2) * 48;
    for (let x = offset; x < size; x += 96) {
      ctx.fillStyle = 'rgba(24,16,10,0.35)';
      ctx.fillRect(x, y, 1, plankH - 1);
    }
  }

  // Deterministic grain streaks
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 120; i++) {
    const y = ((i * 97) % size) + 0.5;
    ctx.strokeStyle = i % 2 === 0 ? '#3a2a18' : '#6a5640';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + ((i * 13) % 9) - 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Soft scuff / wear near center traffic path
  const wear = ctx.createRadialGradient(size * 0.5, size * 0.55, 20, size * 0.5, size * 0.55, size * 0.45);
  wear.addColorStop(0, 'rgba(90,70,50,0.18)');
  wear.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, size, size);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.anisotropy = 4;
  tex.repeat.set(3, 4);
  return tex;
}

function createWallTexture(): CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Faded wallpaper / plaster base — cool violet-grey apartment noir
  ctx.fillStyle = '#4a4050';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = (i * 53) % size;
    const y = (i * 97) % size;
    const r = 8 + (i % 24);
    ctx.globalAlpha = 0.04 + (i % 5) * 0.008;
    ctx.fillStyle = i % 2 === 0 ? '#5a5058' : '#3a3038';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Subtle vertical wallpaper stripe
  ctx.globalAlpha = 0.06;
  for (let x = 0; x < size; x += 28) {
    ctx.fillStyle = '#6a6070';
    ctx.fillRect(x, 0, 2, size);
  }
  ctx.globalAlpha = 1;

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.anisotropy = 4;
  tex.repeat.set(2, 2);
  return tex;
}

/** Woven cotton/linen detail for the bed throw — cached and shared by room visits. */
function createBedBlanketTexture(): CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base = ctx.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, '#c7cece');
  base.addColorStop(0.52, '#b9c3c4');
  base.addColorStop(1, '#c5cccc');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Fine warp threads: low-contrast lines, close enough to read as cloth at room scale.
  for (let y = 0; y < size; y += 4) {
    ctx.strokeStyle = y % 8 === 0 ? 'rgba(255,255,255,0.13)' : 'rgba(43,58,66,0.075)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(size, y + 0.5);
    ctx.stroke();
  }
  for (let x = 0; x < size; x += 4) {
    ctx.strokeStyle = x % 8 === 0 ? 'rgba(255,255,255,0.11)' : 'rgba(43,58,66,0.065)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, size);
    ctx.stroke();
  }

  // Irregular yarn flecks prevent the weave from looking like a perfect grid.
  for (let i = 0; i < 210; i++) {
    const x = (i * 137 + 29) % size;
    const y = (i * 223 + 71) % size;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(245,248,246,0.2)' : 'rgba(45,58,64,0.11)';
    ctx.lineWidth = 0.7 + (i % 3) * 0.25;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 2 + (i % 5), y + ((i % 3) - 1) * 0.6);
    ctx.stroke();
  }

  // A quiet stitched hem sits close to the blanket edge.
  ctx.strokeStyle = 'rgba(52,68,76,0.3)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 5]);
  ctx.strokeRect(9, 9, size - 18, size - 18);
  ctx.setLineDash([]);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.anisotropy = 4;
  return texture;
}

// FIX S13-13: module-level preload loop REMOVED. Was queuing 11 GLB preloads
// at module load time (whenever the volodka_room chunk imported), draining via
// requestIdleCallback during potentially the WRONG scene. Room furniture GLBs
// now load on-demand via Suspense when VolodkaRoomVisual renders (with
// CraftedDeskShell fallback for the desk, null for others). Scene-gated preload
// via preloadSceneGpuAssets is the single source of truth.
