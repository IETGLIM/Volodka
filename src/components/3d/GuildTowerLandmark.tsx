import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  Color,
  Group,
  InstancedMesh,
  Object3D,
  PointLight,
  SRGBColorSpace,
} from 'three';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import { useEffectiveReducedMotion } from '@/hooks/useEffectiveReducedMotion';

type TowerWindow = {
  position: [number, number, number];
  rotationY: number;
  tint: Color;
};

function buildTowerWindows(): TowerWindow[] {
  const windows: TowerWindow[] = [];
  for (let floor = 0; floor < 10; floor++) {
    const y = 4.2 + floor * 1.92;
    const taper = (y - 3) / 22.4;
    const radius = 3.94 - taper * 1.45;
    for (let side = 0; side < 8; side++) {
      const seed = floor * 17 + side * 29 + 11;
      if ((seed * 7) % 11 < 3) continue;
      // CylinderGeometry's octagonal face normals are offset by half a segment.
      const angle = -Math.PI * 3 / 8 + side * Math.PI / 4;
      const warm = (seed * 13) % 9 === 0;
      windows.push({
        position: [
          Math.sin(angle) * radius,
          y,
          Math.cos(angle) * radius,
        ],
        rotationY: angle,
        tint: new Color(warm ? '#ffc88b' : '#8be8f6'),
      });
    }
  }
  return windows;
}

function createGuildSignTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Не удалось создать текстуру вывески IT-гильдии');

  const panel = ctx.createLinearGradient(0, 0, 512, 192);
  panel.addColorStop(0, '#071321');
  panel.addColorStop(0.52, '#10283b');
  panel.addColorStop(1, '#07121e');
  ctx.fillStyle = panel;
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = 'rgba(83,224,244,0.9)';
  ctx.lineWidth = 5;
  ctx.strokeRect(9, 9, 494, 174);
  ctx.strokeStyle = 'rgba(83,224,244,0.24)';
  ctx.lineWidth = 2;
  ctx.strokeRect(19, 19, 474, 154);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#40dff5';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#d7fbff';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('IT', 256, 73);
  ctx.shadowBlur = 8;
  ctx.font = 'bold 29px sans-serif';
  ctx.fillText('ГИЛЬДИЯ', 256, 139);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,188,128,0.85)';
  ctx.fillRect(44, 160, 424, 2);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Distinctive, animated Guild landmark shared by the street and apartment skyline. */
export function GuildTowerLandmark() {
  const reducedMotion = useEffectiveReducedMotion();
  const windowsRef = useRef<InstancedMesh>(null);
  const upperRingRef = useRef<Group>(null);
  const lowerRingRef = useRef<Group>(null);
  const beaconRef = useRef<PointLight>(null);
  const windowLayout = useMemo(buildTowerWindows, []);
  const signTexture = useMemo(createGuildSignTexture, []);

  useEffect(() => {
    const mesh = windowsRef.current;
    if (!mesh) return;
    const dummy = new Object3D();
    windowLayout.forEach((window, index) => {
      dummy.position.set(...window.position);
      dummy.rotation.set(0, window.rotationY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      mesh.setColorAt(index, window.tint);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [windowLayout]);

  useEffect(() => () => signTexture.dispose(), [signTexture]);

  useFrameTick('misc', ({ delta, state }) => {
    if (reducedMotion) return;
    if (upperRingRef.current) upperRingRef.current.rotation.y += delta * 0.16;
    if (lowerRingRef.current) lowerRingRef.current.rotation.y -= delta * 0.105;
    if (beaconRef.current) {
      beaconRef.current.intensity =
        1.35 + (0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 2.2)) * 1.25;
    }
  });

  return (
    <group name="it-guild-tower" position={[-8.4, 0, -32]}>
      <mesh position={[0, 1.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[9.2, 2.2, 8.8]} />
        <meshStandardMaterial color="#182333" metalness={0.62} roughness={0.68} />
      </mesh>
      <mesh position={[0, 2.32, 0]}>
        <cylinderGeometry args={[4.38, 4.62, 0.28, 8]} />
        <meshStandardMaterial color="#3d5969" metalness={0.82} roughness={0.34} />
      </mesh>

      <mesh position={[0, 13.9, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.48, 4.0, 23.0, 8, 1, false]} />
        <meshStandardMaterial color="#18283b" metalness={0.74} roughness={0.42} />
      </mesh>
      <mesh position={[0, 25.55, 0]}>
        <cylinderGeometry args={[2.82, 2.94, 1.25, 8]} />
        <meshStandardMaterial color="#283f51" metalness={0.8} roughness={0.32} />
      </mesh>
      <mesh position={[0, 26.28, 0]}>
        <cylinderGeometry args={[2.38, 2.62, 0.24, 8]} />
        <meshStandardMaterial color="#6e9cac" metalness={0.76} roughness={0.3} />
      </mesh>

      <instancedMesh ref={windowsRef} args={[undefined, undefined, windowLayout.length]} castShadow={false} frustumCulled={false}>
        <boxGeometry args={[0.52, 0.76, 0.055]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#48c9e8"
          emissiveIntensity={1.05}
          metalness={0.22}
          roughness={0.42}
        />
      </instancedMesh>

      {/* Four narrow service ribs follow the shaft taper instead of floating above it. */}
      {[
        { position: [0, 8.2, 3.57] as [number, number, number], rotation: [-0.067, 0, 0] as [number, number, number] },
        { position: [0, 8.2, -3.57] as [number, number, number], rotation: [0.067, 0, 0] as [number, number, number] },
        { position: [3.57, 8.2, 0] as [number, number, number], rotation: [0, 0, 0.067] as [number, number, number] },
        { position: [-3.57, 8.2, 0] as [number, number, number], rotation: [0, 0, -0.067] as [number, number, number] },
      ].map(({ position, rotation }, index) => (
        <mesh key={index} position={position} rotation={rotation}>
          <boxGeometry args={[0.075, 11.6, 0.085]} />
          <meshStandardMaterial
            color="#4adcf2"
            emissive="#18c6ec"
            emissiveIntensity={0.9}
            metalness={0.36}
            roughness={0.3}
          />
        </mesh>
      ))}

      <group ref={lowerRingRef} position={[0, 17.8, 0]}>
        <mesh>
          <torusGeometry args={[3.04, 0.095, 8, 40]} />
          <meshStandardMaterial color="#5be4f3" emissive="#1acbe9" emissiveIntensity={1.45} metalness={0.48} roughness={0.26} />
        </mesh>
      </group>
      <group ref={upperRingRef} position={[0, 25.0, 0]}>
        <mesh>
          <torusGeometry args={[2.8, 0.12, 8, 40]} />
          <meshStandardMaterial color="#8ceefa" emissive="#38d9f3" emissiveIntensity={1.7} metalness={0.5} roughness={0.2} />
        </mesh>
      </group>

      <mesh position={[0, 11.6, 3.31]}>
        <boxGeometry args={[2.82, 1.18, 0.08]} />
        <meshStandardMaterial color="#111d2b" metalness={0.82} roughness={0.3} />
      </mesh>
      <mesh position={[0, 11.6, 3.37]}>
        <planeGeometry args={[2.6, 0.98]} />
        <meshBasicMaterial map={signTexture} toneMapped={false} />
      </mesh>

      <mesh position={[0, 29.0, 0]}>
        <cylinderGeometry args={[0.045, 0.095, 5.2, 8]} />
        <meshStandardMaterial color="#88a9b5" metalness={0.82} roughness={0.3} />
      </mesh>
      <mesh position={[0, 31.65, 0]}>
        <sphereGeometry args={[0.15, 12, 8]} />
        <meshBasicMaterial color="#ff5268" toneMapped={false} />
      </mesh>
      <pointLight ref={beaconRef} position={[0, 31.65, 0]} color="#ff5268" intensity={1.35} distance={16} decay={2} />

      <mesh position={[0, 1.2, 4.43]}>
        <boxGeometry args={[2.1, 1.3, 0.035]} />
        <meshStandardMaterial color="#07121d" emissive="#1b9fb9" emissiveIntensity={0.62} roughness={0.5} />
      </mesh>
    </group>
  );
}
