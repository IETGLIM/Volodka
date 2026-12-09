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

const RAIN_STREAK_COUNT = 220;

// A three-minute, thirteen-shot edit. The dream cut reveals a glimpse of the
// authored subconscious world, then snaps back to the same physical bedroom.
const SCENES: FilmScene[] = [
  { id: 'city', location: 'street', musicScene: 'street_night', place: 'ГОРОД', time: '06:41 · ДОЖДЬ', line: 'Город ещё спит. Дождь стирает следы прошедшей ночи.', accent: '#8bb6c7', durationMs: 15000 },
  { id: 'city', location: 'street', musicScene: 'street_night', place: 'ОДНО ОКНО', time: '06:42 · НЕОБЫЧНЫЙ СВЕТ', line: 'Но в одном окне свет не гаснет уже много часов.', accent: '#a8d1df', durationMs: 13000 },
  { id: 'corridor', location: 'corridor', musicScene: 'volodka_corridor', place: 'ДОМ · КОРИДОР', time: '06:45 · УТРО', line: 'За стенами дома начинается обычное утро.', accent: '#b8a4c9', durationMs: 13000 },
  { id: 'corridor', location: 'corridor', musicScene: 'volodka_corridor', place: 'ДВЕРЬ №14', time: '06:46 · ТИШИНА', line: 'За дверью №14 не доносится ни звука.', accent: '#d1b4d9', durationMs: 11000 },
  { id: 'room', location: 'room', musicScene: 'volodka_room', place: 'КОМНАТА ВОЛОДЬКИ', time: '06:47 · ПОСЛЕ ДОЛГОЙ НОЧИ', line: 'Три монитора продолжают работать. Хозяин комнаты уснул прямо за столом.', accent: '#d8ad72', durationMs: 15000 },
  { id: 'room', location: 'room', musicScene: 'volodka_room', place: 'ВОЛОДЬКА', time: '06:47 · ГЛУБОКИЙ СОН', line: 'Он не слышит ни дождя, ни города. Кажется, ничто не может его разбудить.', accent: '#e3c18f', durationMs: 15000 },
  { id: 'signal', location: 'room', musicScene: 'volodka_room', place: 'РАБОЧЕЕ МЕСТО', time: '06:47 · ВХОДЯЩИЙ СИГНАЛ', line: 'На одном из экранов появляется строка, которой здесь не было.', accent: '#72d9c2', durationMs: 13000 },
  { id: 'signal', location: 'room', musicScene: 'volodka_room', place: 'НЕИЗВЕСТНЫЙ ИСТОЧНИК', time: '06:47 · ПОВТОР', line: 'Строка исчезает. Через несколько секунд возникает снова.', accent: '#91f0dc', durationMs: 17000 },
  { id: 'dream', location: 'dream', musicScene: 'sleep_dream', place: 'МЕЖДУ СНОМ И ЯВЬЮ', time: '06:47 · ПРОВАЛ СИГНАЛА', line: 'На одно мгновение мир за экраном оказывается больше, чем сама комната.', accent: '#b9a2ff', durationMs: 12000 },
  { id: 'room', location: 'room', musicScene: 'volodka_room', place: 'КОМНАТА ВОЛОДЬКИ', time: '06:48 · ВОЗВРАЩЕНИЕ', line: 'Экран снова обычный. Но ощущение чужого присутствия не исчезает.', accent: '#d8ad72', durationMs: 15000 },
  { id: 'reaction', location: 'room', musicScene: 'volodka_room', place: 'ВОЛОДЬКА', time: '06:48 · НА ГРАНИ СНА', line: 'Володька чувствует что-то даже сквозь сон. Но пока не открывает глаз.', accent: '#e3c18f', durationMs: 17000 },
  { id: 'signal', location: 'room', musicScene: 'volodka_room', place: 'ЭКРАН', time: '06:48 · ТРЕТИЙ СИГНАЛ', line: 'На этот раз сигнал не исчезает. Он будто ждёт ответа.', accent: '#72d9c2', durationMs: 15000 },
  { id: 'reaction', location: 'room', musicScene: 'volodka_room', place: 'ПЕРЕД ПРОБУЖДЕНИЕМ', time: '06:48 · НАЧАЛО', line: 'Утро уже началось. И вместе с ним — история, в которую тебе предстоит войти.', accent: '#e3c18f', durationMs: 9000 },
];

export const PROLOGUE_FILM_DURATION_MS = SCENES.reduce((total, shot) => total + shot.durationMs, 0);

type DirectedShot = {
  camera: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
  focus: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
  fov: number;
};

const DIRECTED_SHOTS: DirectedShot[] = [
  {
    // 01 — aerial-scale establish, descending toward the inhabited block.
    camera: [[4.5, 5.6, 8.5], [-1.4, 4.2, 1.2], [-8.2, 3.1, -8.1]],
    focus: [[-6.2, 2.0, -7.4], [-9.1, 2.0, -11.8], [-12.0, 2.0, -15.6]],
    fov: 41,
  },
  {
    // 02 — lower, tighter approach; the lit window becomes the visual anchor.
    camera: [[-4.8, 3.7, -3.2], [-7.2, 2.8, -7.8], [-9.8, 2.35, -11.8]],
    focus: [[-8.5, 2.0, -10.4], [-10.2, 2.0, -13.1], [-12.0, 2.0, -15.6]],
    fov: 34,
  },
  {
    // 03 — corridor reveal, moving from the threshold into its depth.
    camera: [[1.45, 1.78, 8.05], [0.75, 1.92, 6.25], [0.12, 1.8, 4.55]],
    focus: [[0.62, 1.45, 8.9], [0.18, 1.5, 1.4], [0, 1.52, -5.8]],
    fov: 42,
  },
  {
    // 04 — intimate insert on the apartment's doorplate / threshold.
    camera: [[1.05, 1.68, 8.45], [0.82, 1.58, 8.1], [0.48, 1.48, 7.72]],
    focus: [[0.62, 1.45, 8.9], [0.62, 1.45, 8.9], [0.62, 1.45, 8.9]],
    fov: 31,
  },
  {
    // 05 — enter the bedroom and establish its geography.
    camera: [[-0.8, 2.45, 5.8], [-0.15, 1.95, 4.25], [0.75, 1.52, 3.35]],
    // Hold the hero in the near plane while the workstation remains readable behind him.
    focus: [[0.85, 1.18, 0.15], [1.0, 1.1, -0.18], [1.12, 1.04, -0.48]],
    fov: 43,
  },
  {
    // 06 — slow portrait push toward the sleeping protagonist.
    camera: [[-0.25, 1.75, 4.25], [0.42, 1.45, 3.75], [1.08, 1.22, 3.28]],
    focus: [[1.78, 0.88, 2.05], [1.78, 0.95, 2.05], [1.78, 1.02, 2.05]],
    fov: 36,
  },
  {
    // 07 — first workstation insert, framed like an interruption.
    camera: [[0.85, 1.78, 0.65], [0.42, 1.52, 0.28], [0.12, 1.34, 0.08]],
    focus: [[0, 1.32, -2.5], [0, 1.3, -2.5], [0, 1.3, -2.5]],
    fov: 34,
  },
  {
    // 08 — tighter terminal angle; the alert has room to breathe.
    camera: [[0.72, 1.55, 0.9], [0.36, 1.42, 0.52], [0.08, 1.32, 0.22]],
    focus: [[0, 1.32, -2.5], [0, 1.32, -2.5], [0, 1.32, -2.5]],
    fov: 29,
  },
  {
    // 09 — surreal reveal of the game's authored dreamscape.
    camera: [[-3, 5, 15], [-1, 6, 2], [6, 4.5, -9]],
    focus: [[0, 5, -5], [2, 6, -6], [7, 5, -8]],
    fov: 48,
  },
  {
    // 10 — snap back to the same bedroom geography after the dream fragment.
    camera: [[-0.25, 2.2, 5.3], [-0.05, 1.85, 4.15], [0.65, 1.55, 3.55]],
    // Re-establish the bedroom geography: sleeping hero foreground, three monitors beyond.
    focus: [[0.9, 1.18, 0.18], [1.02, 1.1, -0.16], [1.14, 1.04, -0.46]],
    fov: 40,
  },
  {
    // 11 — close reaction shot; the camera settles rather than rushing the reveal.
    camera: [[0.15, 1.55, 4.4], [0.95, 1.35, 3.8], [1.45, 1.25, 3.25]],
    focus: [[1.78, 0.95, 2.05], [1.78, 1.05, 2.05], [1.78, 1.1, 2.05]],
    fov: 34,
  },
  {
    // 12 — final signal insert, slightly off-axis to make the screen feel alive.
    camera: [[1.15, 1.65, 0.95], [0.55, 1.45, 0.48], [0.18, 1.32, 0.16]],
    focus: [[0, 1.32, -2.5], [0, 1.32, -2.5], [0, 1.32, -2.5]],
    fov: 27,
  },
  {
    // 13 — hold on the sleeping face; gameplay's wake-up timeline takes over.
    camera: [[0.42, 1.42, 3.95], [0.95, 1.25, 3.55], [1.28, 1.18, 3.35]],
    focus: [[1.78, 1.0, 2.05], [1.78, 1.06, 2.05], [1.78, 1.1, 2.05]],
    fov: 32,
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
  camera.fov = reducedMotion ? targetFov : MathUtils.damp(camera.fov, targetFov, 5, delta);
  camera.updateProjectionMatrix();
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
    // Cubic smoothstep has zero velocity at both ends: every cut gets its own
    // deliberate camera move instead of inheriting the previous shot's clock.
    const eased = t * t * (3 - 2 * t);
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

function CityShot() {
  return (
    <group>
      <color attach="background" args={['#101923']} />
      <fog attach="fog" args={['#172633', 8, 29]} />
      <StreetVisual sceneId="street_night" />
      <RainStreaks />
      <ambientLight intensity={0.42} color="#9ab4c8" />
      <directionalLight position={[-5, 9, 4]} intensity={1.1} color="#c2d5e0" />
    </group>
  );
}

function CorridorShot() {
  return (
    <group>
      <color attach="background" args={['#111018']} />
      <fog attach="fog" args={['#17151d', 7, 22]} />
      <VolodkaCorridorVisual />
      <ambientLight intensity={0.34} color="#c2b5a8" />
      <pointLight position={[0, 2.55, -2]} intensity={2.2} distance={8} color="#d7a96d" />
    </group>
  );
}

/**
 * Restrained additive acting for the sleeping hero. The authored sleeping
 * clip remains the pose owner; these offsets use the avatar's existing
 * cinematic head/torso channels and yield to the shared frame budget.
 */
function useSleepingActorPerformance(sceneIndex: number, reducedMotion: boolean) {
  const headRotationRef = useRef<[number, number, number]>([0, 0, 0]);
  const torsoRotationRef = useRef<[number, number, number] | null>([0, 0, 0]);
  const shotStartedAt = useRef<number | null>(null);

  useEffect(() => {
    shotStartedAt.current = null;
    headRotationRef.current = [0, 0, 0];
    torsoRotationRef.current = [0, 0, 0];
  }, [sceneIndex]);

  useFrameTick('misc', ({ state }) => {
    if (shotStartedAt.current === null) shotStartedAt.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - shotStartedAt.current;
    const smooth = (value: number, start: number, end: number) => {
      const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
      return t * t * (3 - 2 * t);
    };

    const breath = reducedMotion ? 0 : Math.sin((elapsed / 3.8) * Math.PI * 2);
    let response = 0;
    if (!reducedMotion && sceneIndex === 5) {
      // A barely conscious glance toward the workstation, then stillness.
      response = smooth(elapsed, 2.2, 5.2) * (1 - smooth(elapsed, 8.4, 12.2));
    } else if (!reducedMotion && sceneIndex === 10) {
      // The strange signal reaches him, but he never fully wakes in the film.
      response = smooth(elapsed, 0.8, 2.5) * (1 - smooth(elapsed, 7.2, 11.4));
    } else if (!reducedMotion && sceneIndex === 12) {
      response = smooth(elapsed, 0.6, 3.4) * (1 - smooth(elapsed, 6.8, 8.8));
    }

    const head = headRotationRef.current;
    head[0] = breath * 0.003 + response * 0.008;
    head[1] = sceneIndex === 5 ? -response * 0.034 : -response * 0.022;
    head[2] = breath * 0.0015;

    const torso = torsoRotationRef.current;
    if (torso) {
      torso[0] = breath * 0.008 + response * 0.0025;
      torso[1] = 0;
      torso[2] = breath * 0.0018;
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
      screenBounceRef.current.intensity = 0.22 + slowBreath * 0.07 + signalEnvelope * 0.42;
    }
  });

  return (
    <>
      <ambientLight intensity={0.3} color="#aab5c2" />
      {/* Cool dawn entering from the window, separating the room from the hero. */}
      <pointLight position={[-2.35, 2.05, 2.65]} intensity={0.82} distance={6.5} color="#7899c5" />
      {/* Warm desk practical keeps the workstation tactile, not neon-lit. */}
      <pointLight position={[-0.55, 1.62, -2.12]} intensity={0.72} distance={3.8} color="#e7ad76" />
      {/* A restrained cyan bounce gives the signal a physical presence on nearby surfaces. */}
      <pointLight ref={screenBounceRef} position={[0.08, 1.36, -1.72]} intensity={0.25} distance={2.6} color="#72cfc2" />
      <pointLight position={[2.8, 2.35, 1.4]} intensity={0.9} distance={7} color="#ffca83" />
    </>
  );
}

function RoomShot({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  const { headRotationRef, torsoRotationRef } = useSleepingActorPerformance(sceneIndex, reducedMotion);
  const playerPosition = useRef(new Vector3(1.78, 0.55, 2.05));
  const currentAnimRef = useRef('sleeping');
  const currentHSpeedRef = useRef(0);
  const rotationRef = useRef(-2.47);

  return (
    <group>
      <color attach="background" args={['#17120f']} />
      <fog attach="fog" args={['#17120f', 9, 25]} />
      <VolodkaRoomVisual livePlayerPositionRef={playerPosition} />
      <CinematicBedroomLightRig signalActivity={sceneIndex >= 10} />
      <group position={playerPosition.current}>
        <CesiumPlayerModel
          modelScale={1}
          karmaGlow="#00ffee"
          currentAnimRef={currentAnimRef}
          currentHSpeedRef={currentHSpeedRef}
          rotationRef={rotationRef}
          headRotationRef={headRotationRef}
          torsoRotationRef={torsoRotationRef}
        />
      </group>
    </group>
  );
}

/**
 * A diegetic message rendered on the center terminal during the film inserts.
 * The translucent glass keeps the original terminal texture visible beneath it.
 */
function TerminalAnomaly({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  const sweepRef = useRef<Mesh>(null);
  const materialRef = useRef<MeshBasicMaterial>(null);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 288;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(1, 10, 14, 0.78)';
    ctx.fillRect(0, 0, 512, 288);
    ctx.strokeStyle = 'rgba(105, 235, 214, 0.72)';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, 496, 272);
    ctx.fillStyle = '#7cebd8';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('VOL // INCOMING', 28, 42);
    ctx.fillStyle = 'rgba(124, 235, 216, 0.58)';
    ctx.font = '14px monospace';
    ctx.fillText('SOURCE: UNRESOLVED', 28, 76);
    ctx.fillText('ROUTE: NONE', 28, 101);
    ctx.fillText('TIME: 06:47:13', 28, 126);
    ctx.fillStyle = '#d7fff7';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(sceneIndex >= 11 ? 'НЕ ОТВЕЧАЙ' : sceneIndex === 7 ? 'ТЫ УЖЕ ЗДЕСЬ' : 'КТО-ТО В СЕТИ', 28, 190);
    ctx.fillStyle = 'rgba(105, 235, 214, 0.8)';
    ctx.font = '13px monospace';
    ctx.fillText('> ' + (sceneIndex >= 11 ? 'WAITING FOR RESPONSE_' : 'PACKET RECEIVED_'), 28, 238);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }, [sceneIndex]);

  useEffect(() => () => texture.dispose(), [texture]);

  useFrameTick('misc', ({ state }) => {
    const elapsed = state.clock.elapsedTime;
    if (materialRef.current) {
      const flicker = reducedMotion ? 1 : 0.88 + 0.12 * Math.sin(elapsed * 17.5);
      materialRef.current.opacity = flicker;
    }
    if (sweepRef.current) {
      const phase = reducedMotion ? 0.5 : (elapsed * 0.22) % 1;
      sweepRef.current.position.y = 1.08 + (0.115 - phase * 0.23);
      sweepRef.current.visible = !reducedMotion;
    }
  });

  return (
    <group>
      <mesh position={[0, 1.08, -2.525]} renderOrder={12}>
        <planeGeometry args={[0.46, 0.26]} />
        <meshBasicMaterial ref={materialRef} map={texture} transparent opacity={0.92} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={sweepRef} position={[0, 1.08, -2.518]} renderOrder={13}>
        <planeGeometry args={[0.445, 0.0025]} />
        <meshBasicMaterial color="#9dfff0" transparent opacity={0.68} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function SignalShot({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  const signalLightRef = useRef<PointLight>(null);
  const signalStartedAt = useRef<number | null>(null);
  const activeShotIndex = useRef(sceneIndex);

  useFrameTick('misc', ({ state }) => {
    if (activeShotIndex.current !== sceneIndex) {
      activeShotIndex.current = sceneIndex;
      signalStartedAt.current = state.clock.elapsedTime;
    }
    if (reducedMotion) {
      if (signalLightRef.current) signalLightRef.current.intensity = 0.55;
      return;
    }
    if (signalStartedAt.current === null) signalStartedAt.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - signalStartedAt.current;
    const pulse = (at: number, width: number, strength: number) =>
      Math.exp(-Math.pow((elapsed - at) / width, 2)) * strength;
    // Each editorial insert owns its own pulse clock. Never schedule pulses
    // beyond the current shot's duration or carry the previous insert's clock.
    const pulses = sceneIndex === 6
      ? [[0.18, 0.14, 1.0], [0.72, 0.18, 0.62], [5.4, 0.3, 0.78], [11.8, 0.42, 1.0]]
      : sceneIndex === 7
        ? [[0.18, 0.14, 1.0], [0.72, 0.18, 0.62], [5.4, 0.3, 0.78], [11.8, 0.42, 1.0], [15.2, 0.34, 0.86]]
        : [[0.18, 0.14, 1.0], [0.72, 0.18, 0.62], [5.4, 0.3, 0.9], [11.8, 0.42, 1.15]];
    const signal = pulses.reduce((sum, [at, width, strength]) => sum + pulse(at, width, strength), 0);
    if (signalLightRef.current) signalLightRef.current.intensity = 0.18 + signal * 2.0;
  });

  return (
    <group>
      <color attach="background" args={['#11100e']} />
      <fog attach="fog" args={['#17120f', 8, 24]} />
      {/* Same room, same terminal texture and alert pulse as the wide shot. */}
      <VolodkaRoomVisual />
      <TerminalAnomaly sceneIndex={sceneIndex} reducedMotion={reducedMotion} />
      <ambientLight intensity={0.24} color="#9ab2b8" />
      <pointLight position={[-2.35, 2.05, 2.65]} intensity={0.46} distance={6.5} color="#7899c5" />
      <pointLight ref={signalLightRef} position={[0.2, 1.9, -1.2]} intensity={0.22} distance={4.5} color="#69c9b8" />
      <pointLight position={[-0.8, 1.5, -2.2]} intensity={0.72} distance={2.8} color="#ffbd78" />
    </group>
  );
}

function ReactionShot({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  const { headRotationRef, torsoRotationRef } = useSleepingActorPerformance(sceneIndex, reducedMotion);
  const playerPosition = useRef(new Vector3(1.78, 0.55, 2.05));
  const currentAnimRef = useRef('sleeping');
  const currentHSpeedRef = useRef(0);
  const rotationRef = useRef(-2.47);

  // The film ends on the sleeping actor. The gameplay-owned intro_wakeup
  // timeline remains the sole owner of the actual sit-up after handoff.
  return (
    <group>
      <color attach="background" args={['#17120f']} />
      <fog attach="fog" args={['#17120f', 9, 25]} />
      <VolodkaRoomVisual livePlayerPositionRef={playerPosition} />
      <CinematicBedroomLightRig signalActivity />
      <group position={playerPosition.current}>
        <CesiumPlayerModel
          modelScale={1}
          karmaGlow="#00ffee"
          currentAnimRef={currentAnimRef}
          currentHSpeedRef={currentHSpeedRef}
          rotationRef={rotationRef}
          headRotationRef={headRotationRef}
          torsoRotationRef={torsoRotationRef}
        />
      </group>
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
      {SCENES[sceneIndex].id === 'city' && <CityShot />}
      {SCENES[sceneIndex].id === 'corridor' && <CorridorShot />}
      {SCENES[sceneIndex].id === 'room' && <RoomShot sceneIndex={sceneIndex} reducedMotion={reducedMotion} />}
      {SCENES[sceneIndex].id === 'signal' && <SignalShot sceneIndex={sceneIndex} reducedMotion={reducedMotion} />}
      {SCENES[sceneIndex].id === 'dream' && <SleepDreamVisual />}
      {SCENES[sceneIndex].id === 'reaction' && <ReactionShot sceneIndex={sceneIndex} reducedMotion={reducedMotion} />}
    </>
  );
}

export function PrologueFilm({ onComplete, reducedMotion }: { onComplete: () => void; reducedMotion: boolean }) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [readySceneIndex, setReadySceneIndex] = useState(-1);
  const [failedSceneIndex, setFailedSceneIndex] = useState(-1);
  const [cutPhase, setCutPhase] = useState<'clear' | 'closing' | 'opening'>('clear');
  const previousMusicIntensityRef = useRef<MusicIntensityLayer>('exploration');
  const scene = SCENES[sceneIndex];
  const handleSceneReady = useCallback((index: number) => setReadySceneIndex(index), []);
  const handleSceneError = useCallback((index: number, error: Error) => {
    console.error(`[PrologueFilm] Scene ${index} failed to load; continuing with 3D fallback.`, error);
    setFailedSceneIndex(index);
  }, []);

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
    } else {
      musicEngine.setIntensityLayer(previousMusicIntensityRef.current);
    }
  }, [scene.id, sceneIndex]);

  useEffect(() => {
    // Reduced-motion playback is a text-first editorial mode. It must not
    // wait for WebGL/Suspense readiness: a device with unavailable graphics
    // should still be able to watch and finish the complete story.
    if (reducedMotion) {
      const timer = setTimeout(() => {
        if (sceneIndex >= SCENES.length - 1) onComplete();
        else setSceneIndex((index) => index + 1);
      }, 1800);
      return () => clearTimeout(timer);
    }

    // Full cinematic timing begins only when the authored 3D shot is mounted.
    if (readySceneIndex !== sceneIndex) return;

    const closeTimer = setTimeout(() => setCutPhase('closing'), scene.durationMs - 260);
    const advanceTimer = setTimeout(() => {
      if (sceneIndex >= SCENES.length - 1) onComplete();
      else {
        setSceneIndex((index) => index + 1);
        setCutPhase('opening');
      }
    }, scene.durationMs);
    return () => {
      clearTimeout(closeTimer);
      clearTimeout(advanceTimer);
    };
  }, [sceneIndex, readySceneIndex, scene.durationMs, reducedMotion, onComplete]);

  useEffect(() => {
    if (cutPhase !== 'opening') return;
    const timer = setTimeout(() => setCutPhase('clear'), 420);
    return () => clearTimeout(timer);
  }, [cutPhase]);

  return (
    <div data-testid="prologue-film" className="absolute inset-0 overflow-hidden bg-[#05080d]" aria-label="Трёхмерный кинематографический пролог Volodka">
      <Canvas
        dpr={[1, 1.6]}
        shadows
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.12;
          gl.outputColorSpace = SRGBColorSpace;
        }}
        camera={{ position: [0, 2, 8], fov: 42, near: 0.1, far: 100 }}
      >
        <FilmSceneErrorBoundary
          key={sceneIndex}
          onError={(error) => handleSceneError(sceneIndex, error)}
          fallback={<FilmFailureScene sceneIndex={sceneIndex} onReady={handleSceneReady} />}
        >
          <Suspense fallback={<AssetLoadingScene />}>
            <FilmWorld sceneIndex={sceneIndex} reducedMotion={reducedMotion} onReady={handleSceneReady} />
          </Suspense>
        </FilmSceneErrorBoundary>
      </Canvas>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/35" />
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[30] bg-black"
        initial={{ opacity: 0 }}
        animate={{ opacity: cutPhase === 'closing' ? (sceneIndex > 0 && SCENES[sceneIndex - 1].location === scene.location ? 0.32 : 1) : 0 }}
        transition={{ duration: cutPhase === 'closing' ? 0.26 : 0.42, ease: [0.76, 0, 0.24, 1] }}
      />
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 34%, rgba(0,0,0,.62) 100%)' }} />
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
      <div className="absolute bottom-[calc(env(safe-area-inset-bottom)+8%)] left-[8%] right-[8%] h-px bg-white/15">
        <motion.div key={sceneIndex} className="h-full origin-left" style={{ backgroundColor: scene.accent }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: (reducedMotion ? 1.8 : scene.durationMs) / 1000, ease: 'linear' }} />
      </div>
    </div>
  );
}
