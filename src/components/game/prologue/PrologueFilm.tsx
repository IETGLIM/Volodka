import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import { PerspectiveCamera as DreiPerspectiveCamera } from '@react-three/drei';
import { ACESFilmicToneMapping, Camera, CanvasTexture, MathUtils, MeshBasicMaterial, PerspectiveCamera, SRGBColorSpace, Vector3, type BufferGeometry, type Mesh, type PointLight } from 'three';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/engine/AudioEngine';
import { ambientEngine } from '@/engine/audio/AmbientEngine';
import { musicEngine } from '@/engine/MusicEngine';
import type { MusicIntensityLayer } from '@/engine/audio/musicIntensityLayers';
import { VolodkaRoomVisual } from '@/components/3d/VolodkaRoomVisual';
import { VolodkaCorridorVisual } from '@/components/3d/VolodkaCorridorVisual';
import { StreetVisual } from '@/components/3d/StreetVisual';
import { CesiumPlayerModel } from '@/components/3d/CesiumPlayerModel';
import { SleepDreamVisual } from '@/components/3d/SleepDreamVisual';
import { PrologueFilmNarrationDirector } from './PrologueNarrationDirectors';

type FilmMusicScene = 'street_night' | 'volodka_corridor' | 'volodka_room' | 'sleep_dream';

type FilmScene = {
  id: 'city' | 'corridor' | 'room' | 'signal' | 'dream' | 'reaction';
  location: 'street' | 'corridor' | 'room' | 'dream';
  musicScene: FilmMusicScene;
  place: string;
  time: string;
  line: string;
  accent: string;
  durationMs: number;
};

const RAIN_STREAK_COUNT = 128;

// A 65-second, thirteen-shot thriller cut. The hero remains at his desk;
// the camera, not repeated scene resets, carries the edit.
const SCENES: FilmScene[] = [
  { id: 'city', location: 'street', musicScene: 'street_night', place: 'ГОРОД', time: '06:47:13 · ОТКЛЮЧЕНИЕ', line: 'В 06:47 город погас.', accent: '#8bb6c7', durationMs: 5400 },
  { id: 'city', location: 'street', musicScene: 'street_night', place: 'ШЕСТОЙ ЭТАЖ', time: '06:47:14 · ОДНО ОКНО', line: 'Но в одном окне экран продолжал работать.', accent: '#a8d1df', durationMs: 4600 },
  { id: 'corridor', location: 'corridor', musicScene: 'volodka_corridor', place: 'ПОДЪЕЗД', time: '06:47:16 · ПОДЪЕЗД', line: 'Володька должен был спать. Он и спал.', accent: '#b8a4c9', durationMs: 5000 },
  { id: 'corridor', location: 'corridor', musicScene: 'volodka_corridor', place: 'ДВЕРЬ №14', time: '06:47:19 · ДВЕРЬ №14', line: 'А его компьютер включился сам.', accent: '#d1b4d9', durationMs: 4200 },
  { id: 'room', location: 'room', musicScene: 'volodka_room', place: 'РАБОЧЕЕ МЕСТО', time: '06:47:21 · КОМНАТА', line: 'На экране появилось входящее сообщение.', accent: '#d8ad72', durationMs: 5800 },
  { id: 'room', location: 'room', musicScene: 'volodka_room', place: 'ВОЛОДЬКА', time: '06:47:24 · ЗА РАБОТОЙ', line: 'Отправитель: Володька.', accent: '#e3c18f', durationMs: 4300 },
  { id: 'signal', location: 'room', musicScene: 'volodka_room', place: 'ВХОДЯЩИЙ ПАКЕТ', time: '06:47:27 · СООБЩЕНИЕ', line: 'Подпись совпала. Ключ доступа — тоже.', accent: '#72d9c2', durationMs: 4800 },
  { id: 'signal', location: 'room', musicScene: 'volodka_room', place: 'ОТПРАВИТЕЛЬ', time: '06:47:30 · НЕВОЗМОЖНАЯ ДАТА', line: 'Но сообщение было отправлено завтра.', accent: '#91f0dc', durationMs: 5200 },
  { id: 'dream', location: 'dream', musicScene: 'sleep_dream', place: 'КАМЕРА НАБЛЮДЕНИЯ', time: '06:47:34 · ВИДЕОПОТОК', line: 'Запись с камеры отставала всего на три секунды.', accent: '#b9a2ff', durationMs: 5400 },
  { id: 'room', location: 'room', musicScene: 'volodka_room', place: 'КОМНАТА ВОЛОДЬКИ', time: '06:47:38 · ПОВТОР', line: 'На записи Володька уже стоял за собственной спиной.', accent: '#d8ad72', durationMs: 4800 },
  { id: 'reaction', location: 'room', musicScene: 'volodka_room', place: 'ВОЛОДЬКА', time: '06:47:43 · БЕЗ СОЗНАНИЯ', line: 'Он ещё не открыл глаза.', accent: '#e3c18f', durationMs: 5100 },
  { id: 'signal', location: 'room', musicScene: 'volodka_room', place: 'СООБЩЕНИЕ', time: '06:47:47 · ПРЕДУПРЕЖДЕНИЕ', line: 'Появились два слова: «Не оборачивайся».', accent: '#72d9c2', durationMs: 5200 },
  { id: 'reaction', location: 'room', musicScene: 'volodka_room', place: 'ЗА ЕГО СПИНОЙ', time: '06:47:52 · СТУК', line: 'И тут постучали. Изнутри комнаты.', accent: '#e3c18f', durationMs: 5200 },
];

export const PROLOGUE_FILM_DURATION_MS = SCENES.reduce((total, shot) => total + shot.durationMs, 0);

/** Reduced-motion editorial still gives each narrated line time to finish. */
export const PROLOGUE_FILM_REDUCED_MOTION_SHOT_MS = 5500;

type DirectedShot = {
  camera: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
  focus: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
  fov: number;
};

const DIRECTED_SHOTS: DirectedShot[] = [
  {
    // 01 — skyline establish, dropping from the rain into the powerless block.
    camera: [[6.2, 8.4, 10.5], [1.8, 5.1, 2.0], [-5.8, 3.0, -8.4]],
    focus: [[-4.2, 2.4, -5.5], [-8.8, 1.9, -10.4], [-12.6, 1.8, -15.0]],
    fov: 43,
  },
  {
    // 02 — the only lit window; a fast, controlled push through the rain.
    camera: [[3.1, 6.45, -15.3], [1.75, 6.25, -18.8], [0.8, 6.15, -21.9]],
    focus: [[0.2, 6.4, -24.48], [0.2, 6.4, -24.48], [0.2, 6.4, -24.48]],
    fov: 29,
  },
  {
    // 03 — forward dolly down the corridor, keeping the vanishing point centred.
    camera: [[1.45, 1.78, 7.65], [0.82, 1.9, 5.45], [0.18, 1.82, 3.65]],
    focus: [[0.25, 1.46, -3.6], [0.08, 1.49, -5.3], [0, 1.52, -7.2]],
    fov: 37,
  },
  {
    // 04 — hard insert on the apartment number; a short lateral move reveals the open seam.
    camera: [[1.45, 1.65, 8.15], [1.1, 1.55, 7.75], [0.85, 1.49, 7.55]],
    focus: [[0.62, 1.45, 8.9], [0.62, 1.45, 8.9], [0.62, 1.45, 8.9]],
    fov: 28,
  },
  {
    // 05 — reveal the entire workstation and the sleeping figure in one readable composition.
    camera: [[3.5, 2.7, 1.8], [2.5, 2.1, 0.7], [1.2, 1.65, -0.2]],
    focus: [[0.1, 1.25, -1.7], [0.08, 1.28, -1.7], [0.02, 1.34, -1.7]],
    fov: 40,
  },
  {
    // 06 — profile close-up: the hero is physically slumped in the chair, not on the bed.
    camera: [[1.45, 1.55, -0.05], [0.82, 1.42, -0.85], [0.28, 1.34, -1.38]],
    focus: [[0.04, 1.18, -1.42], [0.02, 1.24, -1.55], [0, 1.32, -1.66]],
    fov: 30,
  },
  {
    // 07 — first terminal insert; perspective compresses the room around the incoming packet.
    camera: [[0.82, 1.65, -0.55], [0.48, 1.42, -1.4], [0.16, 1.3, -1.95]],
    focus: [[0, 1.18, -2.5], [0, 1.18, -2.5], [0, 1.18, -2.5]],
    fov: 27,
  },
  {
    // 08 — extreme screen detail; the date is the reveal, not another explanatory monologue.
    camera: [[0.25, 1.4, -1.55], [0.02, 1.25, -2.0], [-0.1, 1.18, -2.18]],
    focus: [[0, 1.08, -2.5], [0, 1.08, -2.5], [0, 1.08, -2.5]],
    fov: 23,
  },
  {
    // 09 — the impossible camera feed becomes a passage into the signal-space.
    camera: [[-4.2, 4.7, 9.5], [-2.0, 3.8, 3.1], [1.4, 3.25, -0.4]],
    focus: [[0, 2.7, -7.9], [0, 2.65, -8.0], [0, 2.65, -8.0]],
    fov: 43,
  },
  {
    // 10 — match back into the room; the camera arcs toward the still-sleeping hero.
    camera: [[3.8, 2.6, 1.7], [2.1, 2.0, 0.5], [0.85, 1.55, -0.7]],
    focus: [[0.3, 1.15, -1.7], [0.1, 1.22, -1.7], [0, 1.3, -1.7]],
    fov: 39,
  },
  {
    // 11 — intimate face shot; the tiny response must read before the warning.
    camera: [[1.0, 1.55, 0.0], [0.55, 1.5, -0.85], [0.25, 1.42, -1.3]],
    focus: [[0, 1.45, -1.4], [0, 1.45, -1.55], [0, 1.45, -1.65]],
    fov: 28,
  },
  {
    // 12 — return to the monitor from a tighter, lower angle for the warning.
    camera: [[0.8, 1.35, -1.45], [0.35, 1.28, -1.9], [0.08, 1.18, -2.13]],
    focus: [[0, 1.08, -2.5], [0, 1.08, -2.5], [0, 1.08, -2.5]],
    fov: 23,
  },
  {
    // 13 — the final knock lands on the hero's face; gameplay owns the actual wake-up.
    camera: [[2.3, 1.65, -0.1], [1.5, 1.35, -0.7], [0.65, 1.24, -1.25]],
    focus: [[0.1, 1.1, -1.45], [0.08, 1.22, -1.55], [0.02, 1.32, -1.7]],
    fov: 26,
  },
];

export function applyDirectedCameraFov(
  camera: Camera,
  targetFov: number,
  reducedMotion: boolean,
  delta: number,
): void {
  // PerspectiveCamera from drei is a React component, not a Three.js constructor.
  // This type check must use the class imported from 'three' above.
  if (!(camera instanceof PerspectiveCamera)) return;
  const nextFov = reducedMotion ? targetFov : MathUtils.damp(camera.fov, targetFov, 5, delta);
  if (Math.abs(camera.fov - nextFov) > 0.01) {
    camera.fov = nextFov;
    camera.updateProjectionMatrix();
  }
}

function CameraDirector({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  const shotStartedAt = useRef<number | null>(null);
  const position = useMemo(() => new Vector3(), []);
  const focus = useMemo(() => new Vector3(), []);
  const from = useMemo(() => new Vector3(), []);
  const control = useMemo(() => new Vector3(), []);
  const to = useMemo(() => new Vector3(), []);
  const focusFrom = useMemo(() => new Vector3(), []);
  const focusControl = useMemo(() => new Vector3(), []);
  const focusTo = useMemo(() => new Vector3(), []);

  useEffect(() => {
    shotStartedAt.current = null;
  }, [sceneIndex]);

  useFrame(({ camera, clock }, delta) => {
    const shot = DIRECTED_SHOTS[sceneIndex];
    if (shotStartedAt.current === null) shotStartedAt.current = clock.elapsedTime;
    const raw = Math.min(1, Math.max(0, (clock.elapsedTime - shotStartedAt.current) / (SCENES[sceneIndex].durationMs / 1000)));
    const t = reducedMotion ? 0 : raw;
    // Quintic smootherstep leaves both velocity and acceleration at zero at
    // the cut boundaries, so each move settles before the next composition.
    const eased = t * t * t * (t * (t * 6 - 15) + 10);
    from.set(...shot.camera[0]);
    control.set(...shot.camera[1]);
    to.set(...shot.camera[2]);
    position.copy(from).multiplyScalar((1 - eased) * (1 - eased))
      .addScaledVector(control, 2 * (1 - eased) * eased)
      .addScaledVector(to, eased * eased);

    focusFrom.set(...shot.focus[0]);
    focusControl.set(...shot.focus[1]);
    focusTo.set(...shot.focus[2]);
    focus.copy(focusFrom).multiplyScalar((1 - eased) * (1 - eased))
      .addScaledVector(focusControl, 2 * (1 - eased) * eased)
      .addScaledVector(focusTo, eased * eased);

    camera.position.copy(position);
    if (!reducedMotion) {
      // Tight camera vibration makes the anomaly feel physical without unstable handheld footage.
      const shake = sceneIndex === 6 ? 0.006 : sceneIndex === 7 ? 0.009 : sceneIndex === 11 ? 0.014 : sceneIndex === 12 ? 0.007 : 0;
      if (shake > 0) {
        camera.position.x += Math.sin(clock.elapsedTime * 31) * shake;
        camera.position.y += Math.cos(clock.elapsedTime * 23) * shake * 0.55;
      }
    }
    camera.lookAt(focus);
    applyDirectedCameraFov(camera, shot.fov, reducedMotion, delta);
  });

  return null;
}

function RainStreaks() {
  const geometryRef = useRef<BufferGeometry>(null);
  const positions = useMemo(() => {
    const values = new Float32Array(RAIN_STREAK_COUNT * 6);
    for (let i = 0; i < RAIN_STREAK_COUNT; i++) {
      const seed = i + 1;
      const x = Math.sin(seed * 127.1) * 43758.5453;
      const y = Math.sin(seed * 311.7) * 24634.6345;
      const z = Math.sin(seed * 74.7) * 56445.234;
      const length = 0.28 + Math.abs(Math.sin(seed * 19.19)) * 0.34;
      const px = (x - Math.floor(x)) * 32 - 16;
      const py = (y - Math.floor(y)) * 8;
      const pz = (z - Math.floor(z)) * 32 - 20;
      values.set([px, py, pz, px - 0.025, py - length, pz - 0.06], i * 6);
    }
    return values;
  }, []);

  // Rain is decorative work: route it through the shared frame budget so it
  // yields under load instead of competing with player, camera and physics.
  useFrameTick('misc', ({ delta }) => {
    const attribute = geometryRef.current?.getAttribute('position');
    if (!attribute) return;
    const values = attribute.array as Float32Array;
    const fall = delta * 8.5;
    const driftX = delta * 0.22;
    const driftZ = delta * 0.5;
    for (let i = 0; i < RAIN_STREAK_COUNT; i++) {
      const offset = i * 6;
      values[offset] += driftX;
      values[offset + 1] -= fall;
      values[offset + 2] += driftZ;
      values[offset + 3] += driftX;
      values[offset + 4] -= fall;
      values[offset + 5] += driftZ;
      if (values[offset + 1] < 0) {
        const seed = i + 1;
        const x = Math.sin(seed * 127.1 + 9) * 43758.5453;
        const z = Math.sin(seed * 74.7 + 3) * 56445.234;
        const length = 0.28 + Math.abs(Math.sin(seed * 19.19)) * 0.34;
        const px = (x - Math.floor(x)) * 32 - 16;
        const pz = (z - Math.floor(z)) * 32 - 20;
        values.set([px, 8, pz, px - 0.025, 8 - length, pz - 0.06], offset);
      }
    }
    attribute.needsUpdate = true;
  });

  return (
    <lineSegments frustumCulled={false}>
      <bufferGeometry ref={geometryRef}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#b9d5e5" transparent opacity={0.28} depthWrite={false} />
    </lineSegments>
  );
}

function CityWindowSignal({ reducedMotion }: { reducedMotion: boolean }) {
  const windowLightRef = useRef<PointLight>(null);
  const windowGlassRef = useRef<MeshBasicMaterial>(null);

  useFrameTick('misc', ({ state }) => {
    const pulse = reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 0.72) * 0.08
      + Math.sin(state.clock.elapsedTime * 2.1) * 0.025;
    if (windowLightRef.current) windowLightRef.current.intensity = 7.8 * (1 + pulse);
    if (windowGlassRef.current) windowGlassRef.current.opacity = 0.82 + pulse * 0.35;
  });

  return (
    <group position={[0.2, 6.4, -24.42]}>
      {/* The window is deliberately placed in front of the distant shutter asset. */}
      <mesh position={[0, 0, 0.015]}>
        <planeGeometry args={[1.58, 1.92]} />
        <meshBasicMaterial color="#171c27" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.04]}>
        <planeGeometry args={[1.3, 1.62]} />
        <meshBasicMaterial ref={windowGlassRef} color="#ffd19a" transparent opacity={0.82} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[-0.38, 0, 0.065]}>
        <planeGeometry args={[0.48, 1.42]} />
        <meshBasicMaterial color="#72543f" transparent opacity={0.48} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0.38, 0, 0.065]}>
        <planeGeometry args={[0.48, 1.42]} />
        <meshBasicMaterial color="#72543f" transparent opacity={0.48} depthWrite={false} toneMapped={false} />
      </mesh>
      {([-0.7, 0, 0.7] as const).map((x) => (
        <mesh key={x} position={[x, 0, 0.09]}>
          <boxGeometry args={[0.055, 1.78, 0.085]} />
          <meshStandardMaterial color="#353743" metalness={0.42} roughness={0.62} />
        </mesh>
      ))}
      {([-0.85, 0.85] as const).map((y) => (
        <mesh key={y} position={[0, y, 0.09]}>
          <boxGeometry args={[1.48, 0.07, 0.085]} />
          <meshStandardMaterial color="#353743" metalness={0.42} roughness={0.62} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.095]}>
        <boxGeometry args={[1.4, 0.045, 0.08]} />
        <meshStandardMaterial color="#353743" metalness={0.42} roughness={0.62} />
      </mesh>
      <pointLight ref={windowLightRef} position={[0, 0, -0.24]} color="#ffc17e" intensity={7.8} distance={10} decay={2} />
    </group>
  );
}

function CityShot({ highlightWindow, reducedMotion }: { highlightWindow: boolean; reducedMotion: boolean }) {
  return (
    <group>
      <color attach="background" args={['#101923']} />
      <fog attach="fog" args={['#172633', 8, 29]} />
      <StreetVisual sceneId="street_night" />
      {highlightWindow && <CityWindowSignal reducedMotion={reducedMotion} />}
      <RainStreaks />
      {/* The first shot is a real city blackout; the next cut restores one window. */}
      <ambientLight intensity={highlightWindow ? 0.42 : 0.12} color="#9ab4c8" />
      <directionalLight position={[-5, 9, 4]} intensity={highlightWindow ? 1.1 : 0.22} color="#c2d5e0" />
    </group>
  );
}

function CorridorSignalLeak({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  const glowRef = useRef<MeshBasicMaterial>(null);
  const lightRef = useRef<PointLight>(null);
  const shotStartedAt = useRef<number | null>(null);

  useEffect(() => {
    shotStartedAt.current = null;
  }, [sceneIndex]);

  useFrameTick('misc', ({ state }) => {
    if (shotStartedAt.current === null) shotStartedAt.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - shotStartedAt.current;
    const active = sceneIndex === 3;
    const pulse = !active
      ? 0
      : reducedMotion
        ? 0.58
        : Math.pow(Math.max(0, Math.sin(elapsed * 17)), 10) * (0.25 + 0.75 * Math.pow(Math.sin(elapsed * 2.3), 2));
    if (glowRef.current) glowRef.current.opacity = active ? 0.12 + pulse * 0.78 : 0.015;
    if (lightRef.current) lightRef.current.intensity = active ? 0.08 + pulse * 2.6 : 0.02;
  });

  return (
    <group>
      {/* A thin cyan leak under apartment 14: the workstation has just awakened itself. */}
      <mesh position={[0, 0.055, 8.92]} renderOrder={4}>
        <boxGeometry args={[0.82, 0.032, 0.012]} />
        <meshBasicMaterial ref={glowRef} color="#6ee5d5" transparent opacity={0.015} depthWrite={false} toneMapped={false} />
      </mesh>
      <pointLight ref={lightRef} position={[0, 0.22, 8.63]} color="#62dcca" intensity={0.02} distance={2.1} decay={2} />
    </group>
  );
}

function CorridorShot({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  return (
    <group>
      <color attach="background" args={['#111018']} />
      <fog attach="fog" args={['#17151d', 7, 22]} />
      <VolodkaCorridorVisual />
      <CorridorSignalLeak sceneIndex={sceneIndex} reducedMotion={reducedMotion} />
      <ambientLight intensity={0.34} color="#c2b5a8" />
      {/* Cool dawn spill separates the far end of the hall from the warm, failing bulb. */}
      <pointLight position={[0, 2.35, -7.25]} intensity={1.55} distance={7.5} color="#879ec8" />
      <pointLight position={[0, 2.55, -2]} intensity={2.2} distance={8} color="#d7a96d" />
    </group>
  );
}

/**
 * Subtle breathing and micro-reactions on one seated workstation pose.
 * The body remains at the desk until the gameplay-owned wake-up begins.
 */
function useSleepingActorPerformance(sceneIndex: number, reducedMotion: boolean) {
  // Volodka stays seated at the workstation. The gameplay wake-up timeline
  // remains the only owner of the actual sit-up.
  const baseHeadPitch = 0.27;
  const baseTorsoPitch = 0.065;
  const headRotationRef = useRef<[number, number, number]>([baseHeadPitch, 0, 0]);
  const torsoRotationRef = useRef<[number, number, number] | null>([baseTorsoPitch, 0, 0]);
  const shotStartedAt = useRef<number | null>(null);
  useEffect(() => {
    shotStartedAt.current = null;
    headRotationRef.current = [baseHeadPitch, 0, 0];
    torsoRotationRef.current = [baseTorsoPitch, 0, 0];
  }, [sceneIndex]);
  useFrameTick('misc', ({ state }) => {
    if (shotStartedAt.current === null) shotStartedAt.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - shotStartedAt.current;
    const smooth = (value: number, start: number, end: number) => {
      const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
      return t * t * (3 - 2 * t);
    };
    const breath = reducedMotion ? 0 : Math.sin((elapsed / 3.1) * Math.PI * 2);
    let response = 0;
    if (!reducedMotion && sceneIndex === 5) response = smooth(elapsed, 0.6, 1.5) * (1 - smooth(elapsed, 2.8, 3.8));
    else if (!reducedMotion && sceneIndex === 10) response = smooth(elapsed, 0.35, 1.1) * (1 - smooth(elapsed, 2.4, 3.3));
    else if (!reducedMotion && sceneIndex === 12) response = smooth(elapsed, 0.18, 0.8) * (1 - smooth(elapsed, 2.4, 3.4));
    const sleepNod = !reducedMotion && sceneIndex === 5
      ? Math.sin(Math.min(elapsed, 3.2) * Math.PI * 0.72) * 0.045
      : 0;
    const head = headRotationRef.current;
    head[0] = baseHeadPitch + breath * 0.007 + sleepNod + response * 0.11;
    head[1] = -response * (sceneIndex === 12 ? 0.085 : 0.052);
    head[2] = breath * 0.003 + response * 0.018;
    const torso = torsoRotationRef.current;
    if (torso) {
      torso[0] = baseTorsoPitch + breath * 0.005 + response * 0.024;
      torso[1] = response * -0.018;
      torso[2] = breath * 0.003;
    }
  });
  return { headRotationRef, torsoRotationRef };
}

/**
 * Bedroom lighting is motivated by visible sources: cool city/window fill,
 * warm desk practical and restrained cyan monitor bounce. Only the monitor
 * bounce breathes; the authored room's own practical fixtures remain intact.
 */
function CinematicBedroomLightRig({ signalActivity = false }: { signalActivity?: boolean }) {
  const screenBounceRef = useRef<PointLight>(null);

  useFrameTick('misc', ({ state }) => {
    const elapsed = state.clock.elapsedTime;
    const slowBreath = 0.5 + 0.5 * Math.sin(elapsed * 1.35);
    const signalEnvelope = signalActivity
      ? Math.exp(-Math.pow((elapsed % 5.8 - 1.1) / 0.72, 2))
      : 0;
    if (screenBounceRef.current) {
      screenBounceRef.current.intensity = 0.34 + slowBreath * 0.1 + signalEnvelope * 0.62;
    }
  });

  return (
    <>
      <ambientLight intensity={0.4} color="#aab5c2" />
      {/* Cool dawn entering from the window, separating the room from the hero. */}
      <pointLight position={[-2.35, 2.05, 2.65]} intensity={0.98} distance={6.5} color="#7899c5" />
      {/* Warm desk practical keeps the workstation tactile, not neon-lit. */}
      <pointLight position={[-0.55, 1.62, -2.12]} intensity={0.96} distance={3.8} color="#e7ad76" />
      {/* A restrained cyan bounce gives the signal a physical presence on nearby surfaces. */}
      <pointLight ref={screenBounceRef} position={[0.08, 1.36, -1.72]} intensity={0.34} distance={2.6} color="#72cfc2" />
      <pointLight position={[2.8, 2.35, 1.4]} intensity={1.08} distance={7} color="#ffca83" />
    </>
  );
}

function ImpossibleDouble({ visible }: { visible: boolean }) {
  if (!visible) return null;
  // A deliberately underlit duplicate silhouette appears only in the camera-feed reveal.
  return (
    <group position={[0.82, 0.02, -0.34]} rotation={[0, Math.PI, 0]}>
      <mesh position={[0, 1.48, 0]}>
        <sphereGeometry args={[0.16, 12, 10]} />
        <meshStandardMaterial color="#05080d" emissive="#210b18" emissiveIntensity={0.16} roughness={1} />
      </mesh>
      <mesh position={[0, 0.98, 0]}>
        <boxGeometry args={[0.42, 0.74, 0.22]} />
        <meshStandardMaterial color="#04070b" emissive="#190914" emissiveIntensity={0.12} roughness={1} />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh position={[side * 0.27, 0.98, 0]} rotation={[0, 0, side * -0.12]}>
            <boxGeometry args={[0.11, 0.66, 0.13]} />
            <meshStandardMaterial color="#04070b" emissive="#190914" emissiveIntensity={0.12} roughness={1} />
          </mesh>
          <mesh position={[side * 0.12, 0.34, 0]}>
            <boxGeometry args={[0.13, 0.66, 0.14]} />
            <meshStandardMaterial color="#04070b" emissive="#190914" emissiveIntensity={0.12} roughness={1} />
          </mesh>
        </group>
      ))}
      <pointLight position={[0, 1.45, -0.22]} color="#a82f5a" intensity={0.42} distance={2.2} decay={2} />
    </group>
  );
}

function RoomShot({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  const { headRotationRef, torsoRotationRef } = useSleepingActorPerformance(sceneIndex, reducedMotion);
  const scene = SCENES[sceneIndex];
  const playerPosition = useMemo(() => new Vector3(0, 0.42, -1.7), []);
  const playerPositionRef = useRef(playerPosition);
  playerPositionRef.current = playerPosition;
  const currentAnimRef = useRef('sitting');
  const currentHSpeedRef = useRef(0);
  const rotationRef = useRef(Math.PI);

  return (
    <group>
      <color attach="background" args={['#17120f']} />
      <fog attach="fog" args={['#17120f', 9, 25]} />
      <VolodkaRoomVisual livePlayerPositionRef={playerPositionRef} cinematic />
      <CinematicBedroomLightRig signalActivity={scene.id === 'signal' || sceneIndex >= 10} />
      <group position={playerPosition}>
        <CesiumPlayerModel
          modelScale={1}
          karmaGlow="#00ffee"
          hideGlasses
          currentAnimRef={currentAnimRef}
          currentHSpeedRef={currentHSpeedRef}
          rotationRef={rotationRef}
          headRotationRef={headRotationRef}
          torsoRotationRef={torsoRotationRef}
        />
      </group>
      <ImpossibleDouble visible={sceneIndex === 9} />
      {scene.id === 'signal' && <TerminalAnomaly sceneIndex={sceneIndex} reducedMotion={reducedMotion} />}
    </group>
  );
}

/** Diegetic terminal copy carries the plot without another layer of exposition. */
function TerminalAnomaly({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  const sweepRef = useRef<Mesh>(null);
  const materialRef = useRef<MeshBasicMaterial>(null);
  const finalWarning = sceneIndex === 11;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 288;
    const ctx = canvas.getContext('2d')!;
    const ink = finalWarning ? '#ff7180' : '#7cebd8';
    ctx.fillStyle = 'rgba(1, 7, 12, 0.94)';
    ctx.fillRect(0, 0, 512, 288);
    ctx.strokeStyle = finalWarning ? 'rgba(255, 91, 112, 0.46)' : 'rgba(105, 235, 214, 0.42)';
    ctx.lineWidth = 1;
    for (let y = 12; y < 288; y += 18) {
      ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(500, y); ctx.stroke();
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, 496, 272);
    ctx.fillStyle = ink;
    ctx.font = 'bold 20px monospace';
    ctx.fillText(finalWarning ? 'VOL // EMERGENCY' : 'VOL // INCOMING', 28, 42);
    ctx.fillStyle = 'rgba(210, 243, 240, 0.72)';
    ctx.font = '14px monospace';
    ctx.fillText(sceneIndex === 6 ? 'IDENTITY MATCH: 100%' : sceneIndex === 7 ? 'DELIVERY: TOMORROW' : 'SOURCE: UNKNOWN', 28, 76);
    ctx.fillText(sceneIndex === 6 ? 'SENDER: VOLODKA' : sceneIndex === 7 ? 'TIME: 06:47 / +1 DAY' : 'ROUTE: INSIDE THIS ROOM', 28, 101);
    ctx.fillText(sceneIndex === 6 ? 'ACCESS KEY ACCEPTED' : sceneIndex === 7 ? 'PACKET SIGNED TOMORROW' : 'CAMERA FEED: LIVE', 28, 126);
    ctx.fillStyle = finalWarning ? '#fff1f2' : '#d7fff7';
    ctx.font = finalWarning ? 'bold 25px monospace' : 'bold 24px monospace';
    ctx.fillText(finalWarning ? 'НЕ ОБОРАЧИВАЙСЯ' : sceneIndex === 6 ? 'ЭТО ТВОЁ ИМЯ' : 'ЭТО ТВОЁ БУДУЩЕЕ', 28, 190);
    ctx.fillStyle = ink;
    ctx.font = '13px monospace';
    ctx.fillText(finalWarning ? '> WAITING BEHIND YOU_' : '> PACKET RECEIVED_', 28, 238);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }, [sceneIndex, finalWarning]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrameTick('misc', ({ state }) => {
    const elapsed = state.clock.elapsedTime;
    if (materialRef.current) materialRef.current.opacity = reducedMotion ? 1 : 0.9 + 0.1 * Math.sin(elapsed * 24);
    if (sweepRef.current) {
      const phase = reducedMotion ? 0.5 : (elapsed * 0.38) % 1;
      sweepRef.current.position.y = 1.08 + (0.115 - phase * 0.23);
      sweepRef.current.visible = !reducedMotion;
    }
  });
  return (
    <group>
      <mesh position={[0, 1.08, -2.525]} renderOrder={12}>
        <planeGeometry args={[0.46, 0.26]} />
        <meshBasicMaterial ref={materialRef} map={texture} transparent opacity={0.96} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={sweepRef} position={[0, 1.08, -2.518]} renderOrder={13}>
        <planeGeometry args={[0.445, 0.0025]} />
        <meshBasicMaterial color={finalWarning ? '#ff7180' : '#9dfff0'} transparent opacity={0.74} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A readable dream set-piece: the incoming signal becomes a doorway with a
 * stair of light and suspended monitor fragments. */
function DreamSignalGateway({ reducedMotion }: { reducedMotion: boolean }) {
  const orbitRef = useRef<Mesh>(null);
  const coreRef = useRef<Mesh>(null);
  const pulseLightRef = useRef<PointLight>(null);
  const runnerLightRef = useRef<PointLight>(null);
  const shotStartedAt = useRef<number | null>(null);
  const surveillanceTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 768;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#071019';
    ctx.fillRect(0, 0, 512, 768);
    ctx.strokeStyle = 'rgba(93, 218, 210, 0.26)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 768; y += 12) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }
    ctx.fillStyle = '#93e4d7';
    ctx.font = 'bold 24px monospace';
    ctx.fillText('CAM 04  /  LIVE', 28, 44);
    ctx.fillStyle = 'rgba(177, 220, 219, .7)';
    ctx.font = '17px monospace';
    ctx.fillText('06:47:34  ·  DELAY 00:03', 28, 76);
    ctx.strokeStyle = 'rgba(93, 218, 210, .55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 104, 464, 566);
    // Surveillance-room diagram: desk, sleeping body, impossible second figure.
    ctx.strokeStyle = 'rgba(93, 218, 210, .42)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(68, 526); ctx.lineTo(444, 526);
    ctx.moveTo(92, 526); ctx.lineTo(92, 586);
    ctx.moveTo(420, 526); ctx.lineTo(420, 586);
    ctx.stroke();
    ctx.fillStyle = 'rgba(79, 159, 169, .28)';
    ctx.fillRect(132, 466, 248, 56);
    ctx.fillStyle = '#92c5c6';
    ctx.beginPath(); ctx.arc(246, 422, 29, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(210, 448, 88, 18);
    // A second upright figure appears behind the chair in the three-second-old feed.
    ctx.fillStyle = '#e14f75';
    ctx.beginPath(); ctx.arc(347, 343, 27, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(322, 372, 50, 112);
    ctx.fillRect(301, 385, 20, 92);
    ctx.fillRect(374, 385, 20, 92);
    ctx.fillRect(329, 480, 17, 47);
    ctx.fillRect(352, 480, 17, 47);
    ctx.strokeStyle = '#ff5879';
    ctx.lineWidth = 3;
    ctx.strokeRect(300, 312, 115, 226);
    ctx.fillStyle = '#ff7180';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('MOTION: 02', 28, 712);
    ctx.fillText('REC ●', 394, 712);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }, []);
  useEffect(() => () => surveillanceTexture.dispose(), [surveillanceTexture]);

  useFrameTick('misc', ({ state }) => {
    if (shotStartedAt.current === null) shotStartedAt.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - shotStartedAt.current;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.55);
    if (orbitRef.current && !reducedMotion) {
      orbitRef.current.rotation.y = Math.sin(elapsed * 0.31) * 0.16;
      orbitRef.current.rotation.z = elapsed * 0.12;
    }
    if (coreRef.current) coreRef.current.scale.setScalar(1 + (reducedMotion ? 0.04 : pulse * 0.14));
    if (pulseLightRef.current) pulseLightRef.current.intensity = 2.2 + (reducedMotion ? 0.25 : pulse * 1.1);
    if (runnerLightRef.current) {
      runnerLightRef.current.position.z = reducedMotion ? 2 : 12 - ((elapsed * 2.7) % 24);
      runnerLightRef.current.intensity = 0.68 + (reducedMotion ? 0 : pulse * 0.52);
    }
  });

  return (
    <group position={[0, 0, -8]}>
      {/* The portal sits at the end of one continuous bridge, not in a void. */}
      <mesh position={[0, 0.025, 2.5]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[9.4, 25]} />
        <meshStandardMaterial
          color="#0b1226"
          emissive="#111e3e"
          emissiveIntensity={0.42}
          metalness={0.72}
          roughness={0.3}
        />
      </mesh>

      {/* Perspective rails and floor seams pull the eye from foreground into the portal. */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 4.55, 0, 2.5]}>
          <mesh position={[0, 0.92, 0]}>
            <boxGeometry args={[0.12, 0.12, 25]} />
            <meshStandardMaterial color="#1b2842" emissive="#1c526b" emissiveIntensity={0.6} metalness={0.65} roughness={0.32} />
          </mesh>
          {[-8, -4, 0, 4, 8].map((z, index) => (
            <mesh key={z} position={[0, 0.48 + (index % 2) * 0.12, z]}>
              <boxGeometry args={[0.16, 0.96, 0.22]} />
              <meshStandardMaterial color="#111a30" emissive={index % 2 === 0 ? "#1b5367" : "#4c356f"} emissiveIntensity={0.45} metalness={0.58} roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}
      {[-9, -6, -3, 0, 3, 6, 9].map((z, index) => (
        <mesh key={`seam-${z}`} position={[0, 0.043, z + 2.5]}>
          <boxGeometry args={[9.1, 0.012, 0.025]} />
          <meshBasicMaterial color={index % 2 === 0 ? "#397e96" : "#574a86"} transparent opacity={0.42} toneMapped={false} />
        </mesh>
      ))}
      <pointLight ref={runnerLightRef} position={[0, 1.45, 11]} intensity={0.9} distance={7} color="#63dff4" />

      <mesh position={[0, 2.58, -0.18]}>
        <boxGeometry args={[3.55, 5.25, 0.34]} />
        <meshStandardMaterial color="#10182d" emissive="#172b58" emissiveIntensity={0.62} metalness={0.72} roughness={0.3} />
      </mesh>
      <mesh position={[0, 2.58, 0.022]}>
        <planeGeometry args={[3.02, 4.78]} />
        <meshBasicMaterial map={surveillanceTexture} toneMapped={false} />
      </mesh>
      <mesh ref={orbitRef} position={[0, 2.68, 0.23]}>
        <torusGeometry args={[2.08, 0.065, 12, 112]} />
        <meshStandardMaterial color="#9be5ed" emissive="#30c9e8" emissiveIntensity={1.8} metalness={0.42} roughness={0.22} />
      </mesh>
      <mesh position={[0, 2.68, 0.26]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[1.72, 0.026, 8, 96]} />
        <meshStandardMaterial color="#c7a6ff" emissive="#8258ed" emissiveIntensity={1.25} metalness={0.5} roughness={0.25} />
      </mesh>
      <mesh ref={coreRef} position={[0, 2.68, 0.34]}>
        <icosahedronGeometry args={[0.34, 2]} />
        <meshStandardMaterial color="#d9f9ff" emissive="#7766ff" emissiveIntensity={2.1} metalness={0.18} roughness={0.2} />
      </mesh>
      <pointLight ref={pulseLightRef} position={[0, 2.7, 1.05]} intensity={2.6} distance={9} color="#65dff4" />

      {Array.from({ length: 6 }, (_, index) => (
        <mesh key={index} position={[Math.sin(index * 0.72) * 0.24, 0.12 + index * 0.12, 2.55 - index * 0.46]} rotation={[0, Math.sin(index * 0.55) * 0.08, 0]}>
          <boxGeometry args={[1.7 - index * 0.08, 0.12, 0.72]} />
          <meshStandardMaterial color="#17233b" emissive={index % 2 === 0 ? "#1d899e" : "#6750a8"} emissiveIntensity={0.7 + index * 0.08} metalness={0.5} roughness={0.32} />
        </mesh>
      ))}

      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * 3.25, side < 0 ? 2.8 : 3.15, 1.45]} rotation={[0, -side * 0.24, side * 0.035]}>
          <mesh>
            <boxGeometry args={[1.8, 1.22, 0.16]} />
            <meshStandardMaterial color="#17243a" emissive="#132f4c" emissiveIntensity={0.55} metalness={0.72} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0, 0.085]}>
            <planeGeometry args={[1.58, 1.0]} />
            <meshBasicMaterial color={side < 0 ? "#0b3f4b" : "#28214e"} toneMapped={false} />
          </mesh>
          {[-0.27, -0.02, 0.23].map((y, index) => (
            <mesh key={index} position={[-0.06 + index * 0.05, y, 0.095]}>
              <boxGeometry args={[0.92 - index * 0.16, 0.018, 0.008]} />
              <meshBasicMaterial color={side < 0 ? "#65daca" : "#b39bff"} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function DreamShot({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <group>
      <SleepDreamVisual />
      <DreamSignalGateway reducedMotion={reducedMotion} />
      <color attach="background" args={['#080b1b']} />
      <fog attach="fog" args={['#080b1b', 14, 34]} />
      <ambientLight intensity={0.46} color="#9bb6ec" />
      <pointLight position={[0, 5, -7]} intensity={1.25} distance={18} color="#8b78ed" />
    </group>
  );
}

function AssetLoadingScene() {
  const ringRef = useRef<Mesh>(null);

  // A lightweight in-engine 3D hold frame while the authored location assets
  // resolve. It is deliberately independent of the suspended scene subtree.
  useFrame((_, delta) => {
    if (ringRef.current) ringRef.current.rotation.z += delta * 0.48;
  });

  return (
    <group>
      <color attach="background" args={['#080d13']} />
      <fog attach="fog" args={['#080d13', 8, 18]} />
      <ambientLight intensity={0.28} color="#8ba8ba" />
      <pointLight position={[0, 1.8, 2.5]} intensity={1.6} distance={8} color="#72d9c2" />
      <mesh ref={ringRef} rotation={[0.72, 0.18, 0]}>
        <torusGeometry args={[0.82, 0.012, 8, 96]} />
        <meshBasicMaterial color="#82c7c7" transparent opacity={0.72} />
      </mesh>
      <mesh rotation={[0.72, 0.18, Math.PI / 3]}>
        <torusGeometry args={[0.66, 0.006, 6, 72]} />
        <meshBasicMaterial color="#d2b58b" transparent opacity={0.34} />
      </mesh>
      <mesh>
        <icosahedronGeometry args={[0.12, 1]} />
        <meshStandardMaterial color="#b4d7d4" emissive="#376c70" emissiveIntensity={0.8} roughness={0.32} metalness={0.28} />
      </mesh>
      <mesh position={[1.05, 0.2, 0]}>
        <sphereGeometry args={[0.035, 12, 12]} />
        <meshBasicMaterial color="#d2b58b" />
      </mesh>
      <mesh position={[-0.86, -0.48, 0.12]}>
        <sphereGeometry args={[0.025, 12, 12]} />
        <meshBasicMaterial color="#72d9c2" />
      </mesh>
    </group>
  );
}

function FilmFailureScene({ sceneIndex, onReady }: { sceneIndex: number; onReady: (index: number) => void }) {
  useEffect(() => {
    onReady(sceneIndex);
  }, [sceneIndex, onReady]);

  return <AssetLoadingScene />;
}

interface FilmSceneErrorBoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
  onError: (error: Error) => void;
}

interface FilmSceneErrorBoundaryState {
  hasError: boolean;
}

/** Keep a failed location asset from taking down the entire cinematic Canvas. */
class FilmSceneErrorBoundary extends Component<FilmSceneErrorBoundaryProps, FilmSceneErrorBoundaryState> {
  constructor(props: FilmSceneErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): FilmSceneErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    this.props.onError(error);
  }

  render(): ReactNode {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function FilmWorld({ sceneIndex, reducedMotion, onReady }: { sceneIndex: number; reducedMotion: boolean; onReady: (index: number) => void }) {
  // This effect runs only after the Suspense subtree has actually mounted.
  // The parent uses it as the start signal for the authored shot clock.
  useEffect(() => {
    onReady(sceneIndex);
  }, [sceneIndex, onReady]);

  return (
    <>
      <DreiPerspectiveCamera makeDefault position={[0, 2, 8]} fov={42} near={0.1} far={100} />
      <CameraDirector sceneIndex={sceneIndex} reducedMotion={reducedMotion} />
      {SCENES[sceneIndex].location === 'street' && (
        <CityShot highlightWindow={sceneIndex === 1} reducedMotion={reducedMotion} />
      )}
      {SCENES[sceneIndex].location === 'corridor' && <CorridorShot sceneIndex={sceneIndex} reducedMotion={reducedMotion} />}
      {SCENES[sceneIndex].location === 'room' && <RoomShot sceneIndex={sceneIndex} reducedMotion={reducedMotion} />}
      {SCENES[sceneIndex].location === 'dream' && <DreamShot reducedMotion={reducedMotion} />}
    </>
  );
}

export function PrologueFilm({ onComplete, reducedMotion }: { onComplete: () => void; reducedMotion: boolean }) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [readySceneIndex, setReadySceneIndex] = useState(-1);
  const [failedSceneIndex, setFailedSceneIndex] = useState(-1);
  const [cutPhase, setCutPhase] = useState<'clear' | 'closing' | 'opening'>('clear');
  const previousMusicIntensityRef = useRef<MusicIntensityLayer>('exploration');
  const advanceLockRef = useRef(false);
  const completedRef = useRef(false);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scene = SCENES[sceneIndex];
  const handleSceneReady = useCallback((index: number) => setReadySceneIndex(index), []);
  const handleSceneError = useCallback((index: number, error: Error) => {
    console.error(`[PrologueFilm] Scene ${index} failed to load; continuing with 3D fallback.`, error);
    setFailedSceneIndex(index);
  }, []);
  const advanceScene = useCallback((instant = false) => {
    if (advanceLockRef.current || completedRef.current) return;
    advanceLockRef.current = true;
    setCutPhase('closing');
    const delay = instant || reducedMotion ? 0 : 180;
    if (sceneIndex >= SCENES.length - 1) {
      completedRef.current = true;
      transitionTimerRef.current = setTimeout(() => {
        transitionTimerRef.current = null;
        onComplete();
      }, delay);
      return;
    }
    transitionTimerRef.current = setTimeout(() => {
      setSceneIndex((index) => Math.min(index + 1, SCENES.length - 1));
      setCutPhase('opening');
      transitionTimerRef.current = null;
    }, delay);
  }, [sceneIndex, onComplete, reducedMotion]);
  const handleAdvanceClick = useCallback(() => advanceScene(), [advanceScene]);

  useEffect(() => {
    advanceLockRef.current = false;
  }, [sceneIndex]);

  useEffect(() => () => {
    if (transitionTimerRef.current !== null) clearTimeout(transitionTimerRef.current);
  }, []);

  useEffect(() => {
    const handleSpace = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      advanceScene();
    };
    window.addEventListener('keydown', handleSpace);
    return () => window.removeEventListener('keydown', handleSpace);
  }, [advanceScene]);

  // The film owns a location-matched score, rather than leaving the menu's
  // A-minor theme underneath every shot. Keep the score slightly under the
  // location ambience; on skip/completion hand directly to the D-major room bed.
  useEffect(() => {
    previousMusicIntensityRef.current = musicEngine.getIntensityLayer();
    musicEngine.setMusicDuckFactor(0.72, 0.7);
    return () => {
      ambientEngine.fadeOutAll(700);
      musicEngine.setMusicDuckFactor(1, 1.0);
      musicEngine.setIntensityLayer(previousMusicIntensityRef.current);
      musicEngine.playSceneMusic('volodka_room');
    };
  }, []);

  useEffect(() => {
    musicEngine.playSceneMusic(scene.musicScene);
  }, [scene.musicScene]);

  useEffect(() => {
    const ambience = scene.location === 'street' ? 'rain' : scene.location === 'corridor' ? 'corridor' : 'home';
    const reverb = scene.location === 'street' || scene.location === 'dream' ? 'nature' : scene.location === 'corridor' ? 'corridor' : 'small_room';
    ambientEngine.setReverbPreset(reverb);
    ambientEngine.play(ambience, 900);
  }, [scene.location]);

  useEffect(() => {
    if (scene.id === 'signal') {
      const stage = sceneIndex === 6 ? 'first' : sceneIndex === 7 ? 'repeat' : 'final';
      musicEngine.setIntensityLayer('tension');
      try {
        audioEngine.playCinematicSignal(stage);
        audioEngine.playSfx('notify');
      } catch { /* Audio unlock may still be pending. */ }
    } else if (sceneIndex === 12) {
      musicEngine.setIntensityLayer('tension');
      const firstKnock = window.setTimeout(() => {
        try { audioEngine.playSfx('interaction_door'); } catch { /* Audio may not be unlocked. */ }
      }, 320);
      const secondKnock = window.setTimeout(() => {
        try { audioEngine.playSfx('interaction_door'); } catch { /* Audio may not be unlocked. */ }
      }, 610);
      return () => {
        window.clearTimeout(firstKnock);
        window.clearTimeout(secondKnock);
      };
    } else {
      // City, corridor and dream carry a moving suspense pulse; the room
      // returns to its warmer major-key folk arrangement.
      musicEngine.setIntensityLayer(scene.location === 'room' && scene.id !== 'reaction' ? previousMusicIntensityRef.current : 'tension');
    }
  }, [scene.id, scene.location, sceneIndex]);

  useEffect(() => {
    // Reduced-motion playback is a text-first editorial mode. It must not
    // wait for WebGL/Suspense readiness: a device with unavailable graphics
    // should still be able to watch and finish the complete story.
    if (reducedMotion) {
      const timer = setTimeout(() => advanceScene(true), PROLOGUE_FILM_REDUCED_MOTION_SHOT_MS);
      return () => clearTimeout(timer);
    }

    // Full cinematic timing begins only when the authored 3D shot is mounted.
    if (readySceneIndex !== sceneIndex) return;

    const closeTimer = setTimeout(() => setCutPhase('closing'), Math.max(0, scene.durationMs - 260));
    const advanceTimer = setTimeout(() => advanceScene(true), scene.durationMs);
    return () => {
      clearTimeout(closeTimer);
      clearTimeout(advanceTimer);
    };
  }, [sceneIndex, readySceneIndex, scene.durationMs, reducedMotion, advanceScene]);

  useEffect(() => {
    if (cutPhase !== 'opening') return;
    const timer = setTimeout(() => setCutPhase('clear'), 420);
    return () => clearTimeout(timer);
  }, [cutPhase]);

  return (
    <div data-testid="prologue-film" onClick={handleAdvanceClick} className="absolute inset-0 cursor-pointer overflow-hidden bg-[#05080d]" aria-label="Трёхмерный кинематографический пролог Volodka">
      {/* Fixed film budget and no shadow-map pass keep the composition consistent
          on low, medium, high and ultra gameplay presets. */}
      <Canvas
        dpr={[1, 1.25]}
        gl={{ antialias: true, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.22;
          gl.outputColorSpace = SRGBColorSpace;
        }}
        camera={{ position: [0, 2, 8], fov: 42, near: 0.1, far: 100 }}
      >
        <FilmSceneErrorBoundary
          key={scene.location}
          onError={(error) => handleSceneError(sceneIndex, error)}
          fallback={<FilmFailureScene sceneIndex={sceneIndex} onReady={handleSceneReady} />}
        >
          <Suspense fallback={<AssetLoadingScene />}>
            <FilmWorld sceneIndex={sceneIndex} reducedMotion={reducedMotion} onReady={handleSceneReady} />
          </Suspense>
        </FilmSceneErrorBoundary>
      </Canvas>
      <PrologueFilmNarrationDirector sceneIndex={sceneIndex} ready={reducedMotion || readySceneIndex === sceneIndex} />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/72 via-transparent to-black/24" />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[30] bg-black"
        initial={{ opacity: 0 }}
        animate={{ opacity: cutPhase === 'closing' ? (sceneIndex > 0 && SCENES[sceneIndex - 1].location === scene.location ? 0.32 : 1) : 0 }}
        transition={{ duration: cutPhase === 'closing' ? 0.26 : 0.42, ease: [0.76, 0, 0.24, 1] }}
      />
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 42%, rgba(0,0,0,.44) 100%)' }} />
      <div aria-hidden className="pointer-events-none absolute inset-0 z-20" style={{ background: 'linear-gradient(112deg, rgba(20,38,58,.12), transparent 48%, rgba(115,66,35,.10))', mixBlendMode: 'soft-light' }} />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[5.2vh] bg-black shadow-[0_1px_18px_rgba(0,0,0,.45)]" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[5.2vh] bg-black shadow-[0_-1px_18px_rgba(0,0,0,.45)]" />
      <AnimatePresence mode={reducedMotion ? 'sync' : 'wait'}>
        <motion.div key={sceneIndex} role="status" aria-live="polite" aria-atomic="true" className="absolute left-[8%] right-[8%] bottom-[max(15%,calc(env(safe-area-inset-bottom)+5.5rem))] z-10" initial={{ opacity: 0, y: 18, filter: 'blur(7px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }} transition={{ duration: reducedMotion ? 0.15 : 0.85 }}>
          <p className="mb-3 font-mono text-[9px] sm:text-[10px] tracking-[0.32em] uppercase" style={{ color: scene.accent }}>{scene.time}<span className="mx-2 opacity-40">/</span>{scene.place}</p>
          <p className="max-w-3xl font-serif text-base sm:text-xl md:text-3xl leading-[1.3] text-white/90 [text-shadow:0_2px_24px_rgba(0,0,0,0.9)]">{scene.line}</p>
          {failedSceneIndex === sceneIndex && (
            <p className="mt-3 font-mono text-[9px] tracking-[0.18em] text-amber-200/75" role="status">
              ЧАСТЬ 3D-РЕСУРСОВ НЕДОСТУПНА · ПРОЛОГ ПРОДОЛЖАЕТСЯ
            </p>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="absolute top-[calc(env(safe-area-inset-top)+12%)] left-[8%] font-mono text-[8px] tracking-[0.3em] text-white/35">VOLODKA <span className="text-white/15">/</span> ACT I</div>
      <div className="absolute top-[calc(env(safe-area-inset-top)+12%)] right-[8%] font-mono text-[8px] tracking-[0.25em] text-white/35">{String(sceneIndex + 1).padStart(2, '0')} — {String(SCENES.length).padStart(2, '0')}</div>
      <div className="pointer-events-none absolute bottom-[calc(env(safe-area-inset-bottom)+10%)] right-[8%] z-10 font-mono text-[8px] tracking-[0.2em] text-white/40 uppercase">
        ДАЛЕЕ · ПРОБЕЛ / КЛИК / ТАП
      </div>
      <div className="absolute bottom-[calc(env(safe-area-inset-bottom)+8%)] left-[8%] right-[8%] h-px bg-white/15">
        <motion.div key={sceneIndex} className="h-full origin-left" style={{ backgroundColor: scene.accent }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: (reducedMotion ? 1.8 : scene.durationMs) / 1000, ease: 'linear' }} />
      </div>
    </div>
  );
}
