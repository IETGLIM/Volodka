/* ─── Volodka RPG – invisible meshes for camera collision raycasts ─── */
/* Mirrors Rapier cuboid colliders on CAMERA_COLLISION_LAYER (layer 5). */

import { useLayoutEffect, useMemo, useRef } from 'react';
import { DoubleSide, Mesh } from 'three';
import { useGameStore } from '@/store/gameStore';
import { buildCameraCollisionProxyDefs } from '@/config/cameraCollisionProxyDefs';
import type { ColliderDef } from '@/shared/types/sceneDefinition';
import type { SceneId } from '@/shared/types/game';
import { enableCameraCollisionLayer, registerCameraCollisionProxy, unregisterCameraCollisionProxy } from '@/engine/camera/cameraCollisionLayers';

interface CameraCollisionProxiesProps {
  sceneId: SceneId;
}

function CameraCollisionBox({ def }: { def: ColliderDef }) {
  const meshRef = useRef<Mesh>(null);
  const rotationY = def.rotation ?? 0;
  const [hx, hy, hz] = def.size;

  useLayoutEffect(() => {
    if (meshRef.current) {
      enableCameraCollisionLayer(meshRef.current);
      registerCameraCollisionProxy(meshRef.current);
    }
    return () => {
      if (meshRef.current) {
        unregisterCameraCollisionProxy(meshRef.current);
      }
    };
  }, []);

  return (
    <mesh
      ref={meshRef}
      position={def.position}
      rotation={[0, rotationY, 0]}
      visible={false}
      matrixAutoUpdate
    >
      <boxGeometry args={[hx * 2, hy * 2, hz * 2]} />
      {/* Reverse raycasts must also hit from inside a proxy after a
          camera snap/scene transition; otherwise a back-face exit is invisible. */}
      <meshBasicMaterial side={DoubleSide} colorWrite={false} depthWrite={false} />
    </mesh>
  );
}

/** Invisible proxy boxes tagged for camera collision layer filtering. */
export function CameraCollisionProxies({ sceneId }: CameraCollisionProxiesProps) {
  const interactiveObjectStates = useGameStore((state) => state.interactiveObjectStates);
  const defs = useMemo(
    () => buildCameraCollisionProxyDefs(sceneId, interactiveObjectStates),
    [sceneId, interactiveObjectStates],
  );

  return (
    <group key={`camera-collision:${sceneId}`}>
      {defs.map((def, i) => (
        <CameraCollisionBox key={`${sceneId}-${def.name ?? 'cam-col'}-${i}`} def={def} />
      ))}
    </group>
  );
}
