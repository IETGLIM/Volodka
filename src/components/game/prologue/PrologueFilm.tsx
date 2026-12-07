import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import { Group, MathUtils, Vector3 } from 'three';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/engine/AudioEngine';
import { VolodkaRoomVisual } from '@/components/3d/VolodkaRoomVisual';
import { VolodkaCorridorVisual } from '@/components/3d/VolodkaCorridorVisual';
import { StreetVisual } from '@/components/3d/StreetVisual';
import { CesiumPlayerModel } from '@/components/3d/CesiumPlayerModel';

type FilmScene = {
  id: 'city' | 'room' | 'corridor' | 'signal';
  place: string;
  time: string;
  line: string;
  accent: string;
};

const SCENES: FilmScene[] = [
  { id: 'city', place: 'ГОРОД', time: '06:41 · ДОЖДЬ', line: '06:41. Дождь смывает с улиц вчерашний день. В одном окне до сих пор горит свет.', accent: '#8bb6c7' },
  { id: 'room', place: 'КОМНАТА ВОЛОДЬКИ', time: '06:47 · ТИШИНА', line: 'Володька уснул за компьютером. Кофе остыл. На мониторе: «Скоро синк. Необходимо присутствие».', accent: '#d8ad72' },
  { id: 'corridor', place: 'ДОМ · КОРИДОР', time: 'ЗА ТОНКОЙ СТЕНОЙ', line: 'За дверью просыпается дом: лифт, шаги, чужие голоса. У каждого здесь своё утро.', accent: '#b8a4c9' },
  { id: 'signal', place: 'НЕИЗВЕСТНЫЙ УЗЕЛ', time: 'ВХОДЯЩИЙ СИГНАЛ', line: 'Терминал подаёт короткий сигнал. Обычный рабочий день начинается раньше, чем Володька открывает глаза.', accent: '#72d9c2' },
];

const SHOT_MS = 4300;
type DirectedShot = {
  camera: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
  focus: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
  fov: number;
};

const DIRECTED_SHOTS: DirectedShot[] = [
  {
    // Establish the rain-soaked city, then drift down toward one lit window.
    camera: [[10, 5.2, 12], [5.4, 4.3, 10.1], [-3.2, 3.8, 8.8]],
    focus: [[0, 1.7, 0], [0.2, 1.8, -1.4], [0.35, 1.75, -3.2]],
    fov: 39,
  },
  {
    // Enter the bedroom from a wide doorway angle and finish on Volodka.
    camera: [[-0.8, 2.45, 5.8], [-0.15, 1.95, 4.25], [0.75, 1.52, 3.35]],
    focus: [[1.1, 0.95, 2.1], [1.55, 0.9, 2.05], [1.78, 0.88, 2.05]],
    fov: 43,
  },
  {
    // A restrained corridor push: the empty building feels inhabited beyond frame.
    camera: [[0, 2.1, 6.4], [0.16, 1.95, 5.6], [-0.12, 1.78, 4.65]],
    focus: [[0, 1.45, -4.1], [0.08, 1.5, -5.2], [0, 1.52, -6.4]],
    fov: 42,
  },
  {
    // The signal is revealed as a detail, not a floating full-screen graphic.
    camera: [[0, 1.4, 8.5], [1.15, 1.62, 5.7], [0.25, 1.82, 3.8]],
    focus: [[0, 2, 0], [0.1, 1.85, -0.8], [0, 1.8, -1]],
    fov: 36,
  },
];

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

  useFrame(({ camera, clock }) => {
    const shot = DIRECTED_SHOTS[sceneIndex];
    if (shotStartedAt.current === null) shotStartedAt.current = clock.elapsedTime;
    const raw = Math.min(1, Math.max(0, (clock.elapsedTime - shotStartedAt.current) / (SHOT_MS / 1000)));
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
    if (camera instanceof PerspectiveCamera) {
      camera.fov = MathUtils.lerp(camera.fov, shot.fov, reducedMotion ? 1 : 0.08);
      camera.updateProjectionMatrix();
    }
  });

  return null;
}

function CityShot() {
  return (
    <group>
      <color attach="background" args={['#101923']} />
      <fog attach="fog" args={['#172633', 8, 29]} />
      <StreetVisual sceneId="street_night" />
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

function RoomShot() {
  const playerPosition = useRef(new Vector3(1.78, 0.55, 2.05));
  const currentAnimRef = useRef('sleeping');
  const currentHSpeedRef = useRef(0);
  const rotationRef = useRef(-2.47);
  const actionStartedAt = useRef<number | null>(null);

  useFrame(({ clock }) => {
    if (actionStartedAt.current === null) actionStartedAt.current = clock.elapsedTime;
    const localTime = clock.elapsedTime - actionStartedAt.current;
    // Keep the sleeping pose readable, then let the existing authored sit clip
    // carry the first visible movement. Do not fake a root translation.
    currentAnimRef.current = localTime < 3.05 ? 'sleeping' : 'sitting';
    currentHSpeedRef.current = 0;
  });

  return (
    <group>
      <color attach="background" args={['#17120f']} />
      <fog attach="fog" args={['#17120f', 9, 25]} />
      <VolodkaRoomVisual livePlayerPositionRef={playerPosition} />
      <ambientLight intensity={0.48} color="#c6a98a" />
      <pointLight position={[2.8, 2.35, 1.4]} intensity={1.7} distance={7} color="#ffca83" />
      <pointLight position={[-2.2, 1.8, -1.6]} intensity={0.7} distance={5} color="#6d8eb8" />
      <group position={playerPosition.current}>
        <CesiumPlayerModel
          modelScale={1}
          karmaGlow="#00ffee"
          currentAnimRef={currentAnimRef}
          currentHSpeedRef={currentHSpeedRef}
          rotationRef={rotationRef}
        />
      </group>
    </group>
  );
}

function SignalShot() {
  const rings = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (rings.current) {
      rings.current.rotation.z = clock.elapsedTime * 0.12;
      rings.current.rotation.x = Math.sin(clock.elapsedTime * 0.2) * 0.08;
    }
  });
  return (
    <group>
      <color attach="background" args={['#031014']} />
      <fog attach="fog" args={['#031014', 5, 24]} />
      <ambientLight intensity={0.24} color="#65d9c4" />
      <pointLight position={[0, 0, 0]} intensity={16} distance={14} color="#58e3ca" />
      <group ref={rings} position={[0, 1.8, -1]}>
        {[1.2, 2.15, 3.1].map((radius, i) => (
          <mesh key={radius}>
            <torusGeometry args={[radius, 0.018, 8, 96]} />
            <meshBasicMaterial color={i === 0 ? '#b1fff0' : '#4bcbb7'} transparent opacity={0.68 - i * 0.15} />
          </mesh>
        ))}
        <mesh>
          <icosahedronGeometry args={[0.72, 2]} />
          <meshStandardMaterial color="#164b49" emissive="#42d9c0" emissiveIntensity={1.6} metalness={0.72} roughness={0.22} wireframe />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={i} position={[Math.cos(i * Math.PI / 6) * 4.1, Math.sin(i * Math.PI / 6) * 2.4, -0.6]}>
            <boxGeometry args={[0.06, 0.55 + (i % 3) * 0.22, 0.06]} />
            <meshBasicMaterial color="#67dcca" transparent opacity={0.42} />
          </mesh>
        ))}
      </group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02}>
        <planeGeometry args={[24, 24]} />
        <meshStandardMaterial color="#061619" roughness={0.42} metalness={0.35} />
      </mesh>
    </group>
  );
}

function FilmWorld({ sceneIndex, reducedMotion }: { sceneIndex: number; reducedMotion: boolean }) {
  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 2, 8]} fov={42} near={0.1} far={100} />
      <CameraDirector sceneIndex={sceneIndex} reducedMotion={reducedMotion} />
      {sceneIndex === 0 && <CityShot />}
      {sceneIndex === 1 && <RoomShot />}
      {sceneIndex === 2 && <CorridorShot />}
      {sceneIndex === 3 && <SignalShot />}
    </>
  );
}

export function PrologueFilm({ onComplete, reducedMotion }: { onComplete: () => void; reducedMotion: boolean }) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const scene = SCENES[sceneIndex];

  useEffect(() => {
    if (scene.id === 'signal') {
      try { audioEngine.playSfx('notify'); } catch { /* Audio unlock may still be pending. */ }
    }
  }, [scene.id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (sceneIndex >= SCENES.length - 1) onComplete();
      else setSceneIndex((index) => index + 1);
    }, reducedMotion ? 1800 : SHOT_MS);
    return () => clearTimeout(timer);
  }, [sceneIndex, reducedMotion, onComplete]);

  return (
    <div data-testid="prologue-film" className="absolute inset-0 overflow-hidden bg-[#05080d]" aria-label="Трёхмерный кинематографический пролог Volodka">
      <Canvas
        dpr={[1, 1.6]}
        shadows
        gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        camera={{ position: [0, 2, 8], fov: 42, near: 0.1, far: 100 }}
      >
        <Suspense fallback={null}>
          <FilmWorld sceneIndex={sceneIndex} reducedMotion={reducedMotion} />
        </Suspense>
      </Canvas>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/35" />
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 34%, rgba(0,0,0,.62) 100%)' }} />
      <AnimatePresence mode="wait">
        <motion.div key={scene.id} className="absolute left-[8%] right-[8%] bottom-[15%] z-10" initial={{ opacity: 0, y: 18, filter: 'blur(7px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }} transition={{ duration: reducedMotion ? 0.15 : 0.85 }}>
          <p className="mb-3 font-mono text-[9px] sm:text-[10px] tracking-[0.32em] uppercase" style={{ color: scene.accent }}>{scene.time}<span className="mx-2 opacity-40">/</span>{scene.place}</p>
          <p className="max-w-3xl font-serif text-xl sm:text-2xl md:text-4xl leading-[1.25] text-white/90 [text-shadow:0_2px_24px_rgba(0,0,0,0.9)]">{scene.line}</p>
        </motion.div>
      </AnimatePresence>
      <div className="absolute top-[12%] left-[8%] font-mono text-[8px] tracking-[0.3em] text-white/35">VOLODKA <span className="text-white/15">/</span> ACT I</div>
      <div className="absolute top-[12%] right-[8%] font-mono text-[8px] tracking-[0.25em] text-white/35">{String(sceneIndex + 1).padStart(2, '0')} — 04</div>
      <div className="absolute bottom-[8%] left-[8%] right-[8%] h-px bg-white/15">
        <motion.div key={scene.id} className="h-full origin-left" style={{ backgroundColor: scene.accent }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: (reducedMotion ? 1.8 : SHOT_MS) / 1000, ease: 'linear' }} />
      </div>
    </div>
  );
}
