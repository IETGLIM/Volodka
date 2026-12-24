import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';
import { CHAIR_FACING_DESK_YAW, CHAIR_POSITION } from '@/engine/wakeup/wakeUpCinematic';
import { CesiumPlayerModel } from './CesiumPlayerModel';
import { VolodkaRoomVisual } from './VolodkaRoomVisual';

/**
 * Main-menu world plate. Reuses the real Act I room and the canonical hero rig
 * inside the already-mounted gameplay Canvas — no second WebGL context, no
 * physics world and no separate approximation of the player's home.
 */
function MenuRoomCamera() {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    camera.position.set(3.8, 2.9, 2.4);
    camera.lookAt(0, 1.15, -1.9);
    if (camera instanceof PerspectiveCamera) {
      camera.fov = 42;
      camera.updateProjectionMatrix();
    }
    invalidate();
  }, [camera, invalidate]);

  return null;
}

/**
 * The menu Canvas normally sleeps in demand mode. Give the seated character
 * and room lights a short warm-up window, then let the one-frame composition
 * settle so the menu costs essentially no continuous GPU time.
 */
function MenuRoomWarmup() {
  const invalidate = useThree((state) => state.invalidate);
  const gl = useThree((state) => state.gl);
  const startedAt = useRef<number | null>(null);
  const firstFrame = useRef<number | null>(null);
  const renderedFrameCount = useRef(0);

  useEffect(() => {
    gl.domElement.dataset.menuRoomReady = 'loading';
    return () => {
      delete gl.domElement.dataset.menuRoomReady;
    };
  }, [gl]);

  useFrame(({ clock }) => {
    // Renderer info is diagnostic telemetry and auto-resets by default.
    // Count rendered frames locally so readiness is deterministic in demand mode.
    const frame = ++renderedFrameCount.current;
    if (firstFrame.current === null) firstFrame.current = frame;
    else if (frame > firstFrame.current) {
      gl.domElement.dataset.menuRoomReady = 'true';
    }

    if (startedAt.current === null) startedAt.current = clock.elapsedTime;
    if (clock.elapsedTime - startedAt.current < 1.8) invalidate();
  });

  return null;
}

export function MenuRoomBackdrop() {
  const { preset } = useGraphicsQuality();
  const currentAnimRef = useRef('sitting');
  const currentHSpeedRef = useRef(0);
  const rotationRef = useRef(CHAIR_FACING_DESK_YAW);
  const headRotationRef = useRef<[number, number, number]>([0.035, -0.08, 0]);

  return (
    <group>
      <color attach="background" args={['#101923']} />
      <fog attach="fog" args={['#17120f', 9, 25]} />
      <MenuRoomCamera />
      <MenuRoomWarmup />

      <VolodkaRoomVisual cinematic={preset.id !== 'low'} />

      <group position={[CHAIR_POSITION.x, CHAIR_POSITION.y, CHAIR_POSITION.z]}>
        <CesiumPlayerModel
          modelScale={1}
          karmaGlow="#00ffee"
          hideGlasses
          currentAnimRef={currentAnimRef}
          currentHSpeedRef={currentHSpeedRef}
          rotationRef={rotationRef}
          headRotationRef={headRotationRef}
          requiredAnimation="sitting"
        />
      </group>

      <ambientLight intensity={0.32} color="#aab5c2" />
      <pointLight position={[-0.55, 1.62, -2.12]} intensity={0.72} distance={3.8} color="#e7ad76" />
      <pointLight position={[0.08, 1.36, -1.72]} intensity={0.55} distance={2.6} color="#72cfc2" />
      <pointLight position={[-2.35, 2.05, 2.65]} intensity={0.68} distance={6.5} color="#7899c5" />
    </group>
  );
}
