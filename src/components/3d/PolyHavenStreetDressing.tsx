/* Street dressing: unique authored facades + Poly Haven props (no facade GLB clone grid). */

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { Color, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { extendGltfLoader } from '@/engine/assets/gltfPipeline';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';
import {
  STREET_FACADE_SCALE,
  STREET_SHUTTER_DOOR_SCALE,
  STREET_SHUTTER_WINDOW_SCALE,
} from '@/config/metricScaleCoherence';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';
import { allowsGlbAssetRendering } from '@/engine/graphics/qualityPresets';
import {
  isSceneAssetQualityAllowed,
  isSceneAssetSystemAllowed,
  type SceneAssetQualityTier,
} from '@/config/assetOwnership';
import type { SceneId } from '@/shared/types/game';
import { disposeClonedScene, createSourceSkipSet } from '@/engine/three/disposeThreeResources';
import { useGltfPropPlacement } from '@/hooks/useGltfPropPlacement';
import { UniqueStreetFacades } from './UniqueStreetFacades';
import { InstancedProp, type InstancedPropTransform } from '@/engine/graphics/InstancedProp';
import { STREET_LAMP_BASE_POSITION } from '@/engine/graphics/streetLampLighting';

const extendLoader = extendGltfLoader as unknown as NonNullable<Parameters<typeof useGLTF>[3]>;

// FIX v4.14.0: нативный modular_fire_escape — 6.66×9.76×1.42 м (после выпечки
// нод). Прежние масштабы 0.95–1.25 давали 6–12-метровые лестницы над фасадами
// (~5–7 м). Новые 0.5–0.62 → лестницы 4.9–6.0 м — в габаритах фасадов.
const FIRE_ESCAPES: Array<{ position: [number, number, number]; rotationY: number; scale: number }> = [
  { position: [-10.0, 0, -15.2], rotationY: 0.12, scale: 0.6 },
  { position: [10.8, 0, -18.5], rotationY: Math.PI - 0.08, scale: 0.62 },
  { position: [-11.2, 0, -5.8], rotationY: 0.2, scale: 0.55 },
  { position: [13.8, 0, 6.2], rotationY: -Math.PI / 2 - 0.04, scale: 0.5 },
  { position: [-0.8, 0, -24.2], rotationY: 0.03, scale: 0.58 },
];

type GltfMaterialVariant = {
  tint?: string;
  envMapIntensity?: number;
  roughnessFloor?: number;
};

const AUTHORED_STREET_FACADES: Array<{
  position: [number, number, number];
  rotationY: number;
  scale: number;
  variant: GltfMaterialVariant;
}> = [
  { position: [-12.4, 0, -16.0], rotationY: 0.06, scale: STREET_FACADE_SCALE.hero, variant: { tint: '#9aa0ad', envMapIntensity: 0.58, roughnessFloor: 0.62 } },
  { position: [-12.8, 0, -5.4], rotationY: 0.18, scale: STREET_FACADE_SCALE.mid, variant: { tint: '#7f8b96', envMapIntensity: 0.52, roughnessFloor: 0.68 } },
  { position: [-11.8, 0, 6.3], rotationY: Math.PI / 2 + 0.04, scale: STREET_FACADE_SCALE.side, variant: { tint: '#a28d7c', envMapIntensity: 0.55, roughnessFloor: 0.64 } },
  { position: [12.8, 0, -18.8], rotationY: Math.PI - 0.11, scale: STREET_FACADE_SCALE.hero + 0.06, variant: { tint: '#7b8190', envMapIntensity: 0.62, roughnessFloor: 0.58 } },
  { position: [14.0, 0, -7.0], rotationY: Math.PI + 0.14, scale: STREET_FACADE_SCALE.mid + 0.04, variant: { tint: '#8c7f72', envMapIntensity: 0.54, roughnessFloor: 0.7 } },
  { position: [12.5, 0, 5.5], rotationY: -Math.PI / 2 - 0.09, scale: STREET_FACADE_SCALE.side + 0.04, variant: { tint: '#8fa0a5', envMapIntensity: 0.56, roughnessFloor: 0.66 } },
  { position: [0.6, 0, -25.2], rotationY: 0.02, scale: STREET_FACADE_SCALE.hero + 0.1, variant: { tint: '#756f74', envMapIntensity: 0.5, roughnessFloor: 0.72 } },
];

function clonePreparedScene(
  source: Object3D,
  castShadow: boolean,
  variant?: GltfMaterialVariant,
): Object3D {
  const clone = source.clone(true);
  clone.traverse((obj) => {
    if ((obj as Mesh).isMesh) {
      const mesh = obj as Mesh;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => m.clone());
      } else {
        mesh.material = mesh.material.clone();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m && 'envMapIntensity' in m) {
          const std = m as MeshStandardMaterial;
          std.envMapIntensity = variant?.envMapIntensity ?? 0.55;
          if (variant?.tint && std.color) {
            std.color.multiply(new Color(variant.tint));
          }
          if (typeof std.roughness === 'number') {
            std.roughness = Math.min(1, Math.max(variant?.roughnessFloor ?? 0.58, std.roughness * 1.18));
          }
          if (typeof std.metalness === 'number') {
            std.metalness = Math.min(std.metalness, 0.35);
          }
          std.polygonOffset = true;
          std.polygonOffsetFactor = 1;
          std.polygonOffsetUnits = 1;
          std.needsUpdate = true;
        }
      }
    }
  });
  return clone;
}

function GltfProp({
  url,
  position,
  rotationY = 0,
  scale = 1,
  castShadow = true,
  variant,
  groundAnchor = false,
}: {
  url: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  castShadow?: boolean;
  variant?: GltfMaterialVariant;
  /**
   * FIX v4.14.0: поднять модель так, чтобы её низ стоял на authored Y.
   * Часть Poly Haven-пропсов имеет minY<0 (street_lamp_02 −0.395, old_tyre −0.30,
   * power_box −0.252 — раньше наполовину уходили под асфальт).
   * НЕ включать для настенных/подвесных пропсов (aircon, камеры, окна,
   * industrialLamp — их origin = точка крепления) и для люка (заподлицо).
   */
  groundAnchor?: boolean;
}) {
  const gltf = useGLTF(url, true, true, extendLoader);
  const [scene, setScene] = useState<Object3D | null>(null);
  const cloneRef = useRef<Object3D | null>(null);
  const emptyFallback = useMemo(() => new Object3D(), []);

  useEffect(() => {
    const next = clonePreparedScene(gltf.scene, castShadow, variant);
    if (cloneRef.current) {
      disposeClonedScene(cloneRef.current, { skip: createSourceSkipSet(gltf.scene) });
    }
    cloneRef.current = next;
    setScene(next);
    return () => {
      if (cloneRef.current) {
        disposeClonedScene(cloneRef.current, { skip: createSourceSkipSet(gltf.scene) });
        cloneRef.current = null;
      }
    };
  }, [gltf.scene, castShadow, variant]);

  // Ground anchoring reuses the dressing-path measurement (manualScale only —
  // без targetSize: у уличных пропсов авторские масштабы сохранены).
  const { footY } = useGltfPropPlacement(scene ?? emptyFallback, { manualScale: scale });

  if (!scene) return null;

  return (
    <group
      position={[position[0], position[1] + (groundAnchor ? footY : 0), position[2]]}
      rotation={[0, rotationY, 0]}
      scale={scale}
    >
      <primitive object={scene} />
    </group>
  );
}

function StreetPropDressing({ sceneId }: { sceneId: SceneId }) {
  const { preset } = useGraphicsQuality();
  const qualityTier: SceneAssetQualityTier = preset.visualLite ? 'lite' : 'highUltra';
  const showOwnedStreetSetpieces =
    isSceneAssetSystemAllowed(sceneId, 'street_setpiece', 'SceneVisual') &&
    isSceneAssetQualityAllowed(sceneId, 'street_setpiece', qualityTier);
  const castShadow = preset.shadows;

  // ── Instanced prop transforms (stable refs via useMemo) ──
  // BEFORE: each group was N individual <GltfProp> mounts = N × meshParts draw calls
  // AFTER:  1 <InstancedProp> per group = meshParts draw calls total
  //
  // Fire escapes: 5 instances × ~4 parts ≈ 20 draw calls → 4 draw calls
  const fireEscapeInstances = useMemo(
    () => FIRE_ESCAPES.map((p) => ({ position: p.position, rotation: [0, p.rotationY, 0] as [number, number, number], scale: p.scale } as InstancedPropTransform)),
    [],
  );
  // Benches: 3 × ~3 parts ≈ 9 → 3
  // FIX v4.36.0: натив скамьи измерен — 1.16×0.89 м; прежние 1.35/1.15/1.1
  // давали 0.98–1.20 м ростом (скамья почти с человека). ~×1.0 сохраняет
  // авторские пропорции: 1.05–1.16 м длина, 0.80–0.89 м высота.
  const benchInstances = useMemo<InstancedPropTransform[]>(
    () => [
      { position: [0, 0, 0], scale: 1.0 },
      { position: [-4.4, 0, 2.0], rotation: [0, Math.PI / 2, 0], scale: 0.95 },
      { position: [3.8, 0, -6.4], rotation: [0, -0.4, 0], scale: 0.9 },
    ],
    [],
  );
  // Metal trash cans: 2 × ~2 parts ≈ 4 → 2
  // FIX v4.14.0: GLB — пара контейнеров (AABB 1.84×1.35); прежние масштабы 1.2/1.1
  // давали 2.2-метровых монстров. 0.67/0.62 → баки ~0.9 м высотой.
  const trashCanInstances = useMemo<InstancedPropTransform[]>(
    () => [
      { position: [2.15, 0, 3.1], scale: 0.67 },
      { position: [-2.55, 0, -8.1], rotation: [0, 0.4, 0], scale: 0.62 },
    ],
    [],
  );
  // Trash bags: 2 × ~2 parts ≈ 4 → 2
  const trashbagInstances = useMemo<InstancedPropTransform[]>(
    () => [
      { position: [2.55, 0, 3.35], rotation: [0, 0.7, 0], scale: 1.4 },
      { position: [-2.9, 0, -7.7], rotation: [0, -0.3, 0], scale: 1.25 },
    ],
    [],
  );
  // Barrels: 2 × ~2 parts ≈ 4 → 2
  const barrelInstances = useMemo<InstancedPropTransform[]>(
    () => [
      { position: [2.4, 0, 2.5], scale: 1.15 },
      { position: [-3.1, 0, -7.2], rotation: [0, 0.9, 0], scale: 1.05 },
    ],
    [],
  );
  // Cardboard boxes: 2 × ~2 parts ≈ 4 → 2
  const cardboardBoxInstances = useMemo<InstancedPropTransform[]>(
    () => [
      { position: [-5.2, 0, -3.5], rotation: [0, 0.35, 0], scale: 1.5 },
      { position: [-4.7, 0.55, -3.3], rotation: [0, -0.6, 0], scale: 1.15 },
    ],
    [],
  );

  return (
    <group>
      {/* ── Instanced props (batched draw calls; normalizeFootY — v4.14.0) ── */}
      <InstancedProp url={POLYHAVEN_MODELS.fireEscape} instances={fireEscapeInstances} castShadow={castShadow} normalizeFootY />
      <InstancedProp url={POLYHAVEN_MODELS.bench} instances={benchInstances} normalizeFootY />
      <InstancedProp url={POLYHAVEN_MODELS.metalTrashCan} instances={trashCanInstances} normalizeFootY />
      <InstancedProp url={POLYHAVEN_MODELS.trashbag} instances={trashbagInstances} normalizeFootY />
      <InstancedProp url={POLYHAVEN_MODELS.barrel} instances={barrelInstances} normalizeFootY />
      <InstancedProp url={POLYHAVEN_MODELS.cardboardBox} instances={cardboardBoxInstances} normalizeFootY />

      {/* ── Unique props (single instance — no instancing benefit) ── */}
      {/* Наземные пропсы — groundAnchor (min.y → authored Y); настенные/подвесные — нет. */}
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.shutterDoor} position={[11.6, 0, -17.8]} rotationY={Math.PI} scale={STREET_SHUTTER_DOOR_SCALE} groundAnchor />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.roadBarrierAlt} position={[-5.9, 0, 8.7]} rotationY={-0.18} scale={1.15} groundAnchor />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.roadBarrier} position={[0.3, 0, 9.2]} rotationY={0.08} scale={1.25} groundAnchor />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.wetFloorSign} position={[1.6, 0, 1.2]} rotationY={-0.5} scale={1.3} groundAnchor />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.woodenCrate} position={[4.7, 0, -6.9]} rotationY={0.25} scale={1.3} groundAnchor />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.oldTyre} position={[4.2, 0, -7.45]} rotationY={0.8} scale={1.2} groundAnchor />
      </Suspense>
      <Suspense fallback={null}>
        {/* Люк — заподлицо с дорогой (min.y < 0 намеренно) — БЕЗ groundAnchor. */}
        <GltfProp url={POLYHAVEN_MODELS.manholeCover} position={[-0.8, 0.018, -1.8]} rotationY={0.4} scale={1.25} />
      </Suspense>
      {showOwnedStreetSetpieces ? (
        <Suspense fallback={null}>
          <GltfProp url={POLYHAVEN_MODELS.streetLamp} position={[-6.2, 0, -1.2]} scale={1.0} castShadow={castShadow} groundAnchor />
        </Suspense>
      ) : null}
      <Suspense fallback={null}>
        {/* FIX v4.36.0: натив street_lamp_02 — 1.68 м (minY −0.395); ×1.0 давал
            1.28 м над землёй — фонарь ниже игрока. ×2.6 + groundAnchor → ≈4.37 м. */}
        <GltfProp url={POLYHAVEN_MODELS.streetLampAlt} position={STREET_LAMP_BASE_POSITION} rotationY={Math.PI / 5} scale={2.6} castShadow={castShadow} groundAnchor />
      </Suspense>
      <Suspense fallback={null}>
        {/* Подвесной светильник — origin = точка крепления — БЕЗ groundAnchor. */}
        <GltfProp url={POLYHAVEN_MODELS.industrialLamp} position={[-5.5, 3.8, -2]} scale={1.25} />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.shutterWindow} position={[12.5, 5.2, -19.2]} rotationY={Math.PI} scale={STREET_SHUTTER_WINDOW_SCALE} />
      </Suspense>
      {showOwnedStreetSetpieces ? (
        <>
          <Suspense fallback={null}>
            <GltfProp url={POLYHAVEN_MODELS.exteriorAirconUnit} position={[-12.3, 4.25, -11.6]} rotationY={0.08} scale={1.1} />
          </Suspense>
          <Suspense fallback={null}>
            <GltfProp url={POLYHAVEN_MODELS.securityCamera} position={[12.3, 4.8, -13.2]} rotationY={Math.PI} scale={0.85} />
          </Suspense>
          <Suspense fallback={null}>
            <GltfProp url={POLYHAVEN_MODELS.powerBox} position={[-10.7, 0, 2.4]} rotationY={0.08} scale={1.0} groundAnchor />
          </Suspense>
          <Suspense fallback={null}>
            <GltfProp url={POLYHAVEN_MODELS.utilityBox} position={[9.8, 0, -3.2]} rotationY={Math.PI} scale={1.05} groundAnchor />
          </Suspense>
        </>
      ) : null}
    </group>
  );
}

function AuthoredStreetArchitecture() {
  const { preset } = useGraphicsQuality();
  const castShadow = preset.shadows;

  return (
    <group>
      {AUTHORED_STREET_FACADES.map((p, i) => (
        <Suspense key={`street-authored-facade-${i}`} fallback={null}>
          {/* FIX v4.36.0: натив фасада minY −2.0 — без якоря инстанс топил
              наземный этаж на −2.36…−4.76 м (двери первого этажа под землёй). */}
          <GltfProp
            url={POLYHAVEN_MODELS.urbanFacade}
            position={p.position}
            rotationY={p.rotationY}
            scale={p.scale}
            castShadow={castShadow}
            variant={p.variant}
            groundAnchor
          />
        </Suspense>
      ))}
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.shutterDoor} position={[-10.6, 0, -2.4]} rotationY={0.08} scale={STREET_SHUTTER_DOOR_SCALE} variant={{ tint: '#8a8f96', roughnessFloor: 0.56 }} />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.shutterDoor} position={[12.2, 0, -14.8]} rotationY={Math.PI} scale={STREET_SHUTTER_DOOR_SCALE * 0.96} variant={{ tint: '#746a62', roughnessFloor: 0.64 }} />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.shutterWindow} position={[-12.0, 5.4, -9.8]} rotationY={0.08} scale={STREET_SHUTTER_WINDOW_SCALE * 1.04} variant={{ tint: '#9299a2' }} />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.shutterWindowAlt} position={[13.1, 5.8, -3.8]} rotationY={Math.PI} scale={STREET_SHUTTER_WINDOW_SCALE * 0.98} variant={{ tint: '#7b858c' }} />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.shutterWindow} position={[-12.4, 6.2, 3.4]} rotationY={Math.PI / 2 + 0.04} scale={STREET_SHUTTER_WINDOW_SCALE} variant={{ tint: '#a08f80' }} />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.shutterWindow} position={[0.2, 6.4, -24.7]} rotationY={0.02} scale={STREET_SHUTTER_WINDOW_SCALE * 1.06} variant={{ tint: '#6f747c' }} />
      </Suspense>
      <Suspense fallback={null}>
        <GltfProp url={POLYHAVEN_MODELS.shutterDoor} position={[5.4, 0, -24.4]} rotationY={0.02} scale={STREET_SHUTTER_DOOR_SCALE * 0.94} variant={{ tint: '#8c8378', roughnessFloor: 0.62 }} />
      </Suspense>
    </group>
  );
}


/** Procedural counterparts for street props omitted when GLB rendering is disabled. */
function LowStreetBench({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation-y={rotationY}>
      {[-0.12, 0, 0.12].map((z) => (
        <mesh key={z} position={[0, 0.47, z]} castShadow receiveShadow>
          <boxGeometry args={[1.16, 0.045, 0.095]} />
          <meshStandardMaterial color="#594332" roughness={0.88} />
        </mesh>
      ))}
      {[-0.46, 0.46].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.25, 0]} castShadow>
            <boxGeometry args={[0.065, 0.48, 0.34]} />
            <meshStandardMaterial color="#343c43" metalness={0.68} roughness={0.62} />
          </mesh>
          <mesh position={[x, 0.68, -0.17]} castShadow>
            <boxGeometry args={[0.065, 0.76, 0.055]} />
            <meshStandardMaterial color="#343c43" metalness={0.68} roughness={0.62} />
          </mesh>
        </group>
      ))}
      {[0.67, 0.82, 0.97].map((y) => (
        <mesh key={y} position={[0, y, -0.17]} castShadow>
          <boxGeometry args={[1.16, 0.055, 0.045]} />
          <meshStandardMaterial color="#513d2e" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.96, 0.045, 0.055]} />
        <meshStandardMaterial color="#252c32" metalness={0.72} roughness={0.58} />
      </mesh>
    </group>
  );
}

function LowStreetWasteBin({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.22, 0.18, 0.6, 12]} />
        <meshStandardMaterial color="#454b50" metalness={0.62} roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.615, 0]} castShadow>
        <cylinderGeometry args={[0.245, 0.23, 0.045, 12]} />
        <meshStandardMaterial color="#252b30" metalness={0.68} roughness={0.58} />
      </mesh>
      {[0.16, 0.44].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.205, 0.012, 5, 16]} />
          <meshStandardMaterial color="#737b80" metalness={0.76} roughness={0.48} />
        </mesh>
      ))}
    </group>
  );
}

function LowStreetDressing() {
  const barrels = [
    { position: [2.4, 0.38, 2.5] as [number, number, number], rotationY: 0 },
    { position: [-3.1, 0.38, -7.2] as [number, number, number], rotationY: 0.9 },
  ];

  return (
    <group>
      <LowStreetBench position={[0, 0, 0]} />
      <LowStreetBench position={[-4.4, 0, 2]} rotationY={Math.PI / 2} />
      <LowStreetBench position={[3.8, 0, -6.4]} rotationY={-0.4} />

      <LowStreetWasteBin position={[2.15, 0, 3.1]} />
      <LowStreetWasteBin position={[-2.55, 0, -8.1]} />

      <group position={[2.55, 0.2, 3.35]} rotation-y={0.7}>
        <mesh scale={[1, 0.78, 1.2]} castShadow>
          <icosahedronGeometry args={[0.24, 1]} />
          <meshStandardMaterial color="#17191d" roughness={0.96} />
        </mesh>
        <mesh position={[0.08, 0.15, 0.03]} scale={[0.62, 0.5, 0.7]} castShadow>
          <icosahedronGeometry args={[0.2, 1]} />
          <meshStandardMaterial color="#202226" roughness={0.98} />
        </mesh>
      </group>
      <group position={[-2.9, 0.18, -7.7]} rotation-y={-0.3}>
        <mesh scale={[1.1, 0.74, 0.9]} castShadow>
          <icosahedronGeometry args={[0.23, 1]} />
          <meshStandardMaterial color="#181a1e" roughness={0.98} />
        </mesh>
      </group>

      {barrels.map(({ position, rotationY }) => (
        <group key={position.join(":")} position={position} rotation-y={rotationY}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.27, 0.24, 0.76, 12]} />
            <meshStandardMaterial color="#4c4a43" metalness={0.54} roughness={0.72} />
          </mesh>
          {[-0.24, 0.24].map((y) => (
            <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.255, 0.018, 5, 16]} />
              <meshStandardMaterial color="#77766e" metalness={0.76} roughness={0.55} />
            </mesh>
          ))}
        </group>
      ))}

      <group position={[-5.2, 0.36, -3.5]} rotation-y={0.35}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.72, 0.72]} />
          <meshStandardMaterial color="#6a5139" roughness={0.92} />
        </mesh>
        <mesh position={[0, 0, 0.365]}>
          <boxGeometry args={[0.64, 0.64, 0.018]} />
          <meshStandardMaterial color="#513d2c" roughness={0.94} />
        </mesh>
      </group>
      <group position={[-4.7, 0.9, -3.3]} rotation-y={-0.6}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.58, 0.58, 0.58]} />
          <meshStandardMaterial color="#745a3d" roughness={0.94} />
        </mesh>
      </group>

      {/* A flush, worn manhole cover gives the road a readable service detail. */}
      <group position={[-0.8, 0.015, -1.8]} rotation-y={0.4}>
        <mesh position={[0, 0.012, 0]}>
          <cylinderGeometry args={[0.34, 0.34, 0.026, 20]} />
          <meshStandardMaterial color="#343b43" metalness={0.78} roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2}>
          <torusGeometry args={[0.29, 0.018, 6, 24]} />
          <meshStandardMaterial color="#77818a" metalness={0.82} roughness={0.46} />
        </mesh>
      </group>
    </group>
  );
}

/** Authored GLTF architecture on every tier; LOD and distance budgets control cost. */
export function HeroStreetFacadesWithAssets({ sceneId }: { sceneId: SceneId }) {
  const { preset } = useGraphicsQuality();
  const glbProps = allowsGlbAssetRendering(preset.environmentRenderMode);

  return (
    <group>
      {glbProps ? (
        <Suspense fallback={null}>
          <AuthoredStreetArchitecture />
        </Suspense>
      ) : (
        <>
          <UniqueStreetFacades />
          <LowStreetDressing />
        </>
      )}
      {glbProps ? (
        <Suspense fallback={null}>
          <StreetPropDressing sceneId={sceneId} />
        </Suspense>
      ) : null}
    </group>
  );
}

// FIX S13-13: module-level preload loop REMOVED. This was a DUPLICATE of
// sceneGpuLifecycle.ts:preloadSceneStreetDressing which already preloads the
// same 23 URLs via STREET_NIGHT_DRESSING_URLS (streetDressingGpuUrls.ts) when
// street_night enters. The module-level loop fired whenever this chunk loaded
// (even during volodka_room if the street chunk was previously imported),
// queuing 23 preloads in the scheduler that drained via requestIdleCallback
// during the WRONG scene — causing the 3.8s frame freeze. Scene-gated preload
// in sceneGpuLifecycle is the single source of truth.
