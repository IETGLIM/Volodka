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
import { CHAIR_FACING_DESK_YAW, CHAIR_POSITION } from '@/engine/wakeup/wakeUpCinematic';
import { PrologueFilmNarrationDirector } from './PrologueNarrationDirectors';
import {
  getPrologueFinalKnockPulse,
  PROLOGUE_FINAL_KNOCK_OFFSETS_MS,
  PROLOGUE_FINAL_KNOCK_INTENSITIES,
} from '@/engine/cinematic/prologueFinalKnockSequence';

type FilmMusicScene = 'street_night' | 'volodka_corridor' | 'volodka_room' | 'sleep_dream';

type FilmBeat =
  | 'city_blackout' | 'window_signal' | 'grid_collapse' | 'empty_street' | 'origin_signal'
  | 'corridor_approach' | 'door_camera' | 'door_signal'
  | 'desk_message' | 'room_reveal' | 'hero_profile' | 'monitor_wake'
  | 'identity_packet' | 'identity_proof' | 'future_date'
  | 'dream_entry' | 'dream_glitch' | 'dream_figure'
  | 'double_reveal' | 'double_hold' | 'hero_still' | 'camera_motion'
  | 'warning' | 'final_knock' | 'final_aftershock';

type FilmScene = {
  id: 'city' | 'corridor' | 'room' | 'signal' | 'dream' | 'reaction';
  event: FilmBeat;
  location: 'street' | 'corridor' | 'room' | 'dream';
  musicScene: FilmMusicScene;
  place: string;
  time: string;
  line: string;
  accent: string;
  durationMs: number;
};

const RAIN_STREAK_COUNT = 64;

// A three-minute, twenty-five-shot thriller. The city blackout escalates into a
// physical impossibility in Volodka's room; the final cut lands on a threat.
const SCENES: FilmScene[] = [
  { id: 'city', event: 'city_blackout', location: 'street', musicScene: 'street_night', place: 'ГОРОД', time: '06:47:13 · СБОЙ СЕТИ', line: 'В 06:47 город исчез из сети.', accent: '#8bb6c7', durationMs: 9000 },
  { id: 'city', event: 'window_signal', location: 'street', musicScene: 'street_night', place: 'ШЕСТОЙ ЭТАЖ', time: '06:47:14 · ОДИН СИГНАЛ', line: 'Один экран продолжал светиться.', accent: '#a8d1df', durationMs: 7000 },
  { id: 'city', event: 'grid_collapse', location: 'street', musicScene: 'street_night', place: 'ЭНЕРГОСЕТЬ', time: '06:47:16 · ЦЕПНОЙ ОТКАЗ', line: 'Свет гас не по районам. По этажам.', accent: '#9bbac9', durationMs: 9000 },
  { id: 'city', event: 'empty_street', location: 'street', musicScene: 'street_night', place: 'ПЕРЕКРЁСТОК', time: '06:47:18 · НИКАКОГО ДВИЖЕНИЯ', line: 'Ни один светофор не сменил сигнал.', accent: '#879eae', durationMs: 6000 },
  { id: 'city', event: 'origin_signal', location: 'street', musicScene: 'street_night', place: 'ИСТОЧНИК ПАКЕТА', time: '06:47:20 · ДОМ №14', line: 'Последний пакет пришёл из дома №14.', accent: '#a8d1df', durationMs: 6000 },
  { id: 'corridor', event: 'corridor_approach', location: 'corridor', musicScene: 'volodka_corridor', place: 'ПОДЪЕЗД', time: '06:47:21 · ШЕСТОЙ ЭТАЖ', line: 'На шестом этаже никто не ждал гостей.', accent: '#b8a4c9', durationMs: 8000 },
  { id: 'corridor', event: 'door_camera', location: 'corridor', musicScene: 'volodka_corridor', place: 'КАМЕРА ПОДЪЕЗДА', time: 'ЗАПИСЬ 06:47:18 · ЗАДЕРЖКА 00:03', line: 'Камера не видела, кто поднялся по лестнице.', accent: '#aa9cbd', durationMs: 6000 },
  { id: 'corridor', event: 'door_signal', location: 'corridor', musicScene: 'volodka_corridor', place: 'ДВЕРЬ №14', time: '06:47:19 · ПОД ДВЕРЬЮ', line: 'Из-под двери потянулся свет.', accent: '#d1b4d9', durationMs: 6000 },
  { id: 'room', event: 'desk_message', location: 'room', musicScene: 'volodka_room', place: 'РАБОЧЕЕ МЕСТО', time: '06:47:21 · КОМНАТА', line: 'На столе лежало сообщение без отправителя.', accent: '#d8ad72', durationMs: 9000 },
  { id: 'room', event: 'room_reveal', location: 'room', musicScene: 'volodka_room', place: 'КОМНАТА ВОЛОДЬКИ', time: '06:47:22 · ВСЁ НА МЕСТЕ', line: 'Бумага была ещё тёплой.', accent: '#c9a982', durationMs: 8000 },
  { id: 'room', event: 'hero_profile', location: 'room', musicScene: 'volodka_room', place: 'ВОЛОДЬКА', time: '06:47:23 · РАБОЧЕЕ МЕСТО', line: 'Володька сидел перед тремя мониторами.', accent: '#e3c18f', durationMs: 6000 },
  { id: 'room', event: 'monitor_wake', location: 'room', musicScene: 'volodka_room', place: 'МОНИТОР', time: '06:47:24 · ПИТАНИЕ ПОДАНО', line: 'Монитор включился раньше него.', accent: '#e3c18f', durationMs: 6000 },
  { id: 'signal', event: 'identity_packet', location: 'room', musicScene: 'volodka_room', place: 'ВХОДЯЩИЙ ПАКЕТ', time: '06:47:27 · АВТОРСТВО', line: 'Отправитель: Володька. Подпись совпала.', accent: '#72d9c2', durationMs: 8000 },
  { id: 'room', event: 'identity_proof', location: 'room', musicScene: 'volodka_room', place: 'ЦИФРОВОЙ ОТПЕЧАТОК', time: '06:47:28 · ПРОВЕРКА', line: 'Цифровой отпечаток был подлинным.', accent: '#80d5c5', durationMs: 6000 },
  { id: 'signal', event: 'future_date', location: 'room', musicScene: 'volodka_room', place: 'НЕВОЗМОЖНАЯ ДАТА', time: '06:47:30 · ЗАВТРА', line: 'Время отправки — завтрашнее утро.', accent: '#91f0dc', durationMs: 8000 },
  { id: 'dream', event: 'dream_entry', location: 'dream', musicScene: 'sleep_dream', place: 'КАМЕРА 04', time: '06:47:34 · ЗАДЕРЖКА 00:03', line: 'Камера показала следующие три секунды.', accent: '#b9a2ff', durationMs: 8000 },
  { id: 'dream', event: 'dream_glitch', location: 'dream', musicScene: 'sleep_dream', place: 'СБОЙ ЗАПИСИ', time: '06:47:35 · КАДР НЕ СОВПАЛ', line: 'Плёнка перескочила. Часы — нет.', accent: '#9b8bda', durationMs: 7000 },
  { id: 'dream', event: 'dream_figure', location: 'dream', musicScene: 'sleep_dream', place: 'КАМЕРА 04', time: '06:47:37 · ЛИШНЯЯ ФИГУРА', line: 'В кадре стоял человек, которого не было в комнате.', accent: '#c5a9ff', durationMs: 6000 },
  { id: 'reaction', event: 'double_reveal', location: 'room', musicScene: 'volodka_room', place: 'ЗА ЕГО СПИНОЙ', time: '06:47:38 · ВТОРАЯ ФИГУРА', line: 'За его спиной стоял второй Володька.', accent: '#d8ad72', durationMs: 7000 },
  { id: 'reaction', event: 'double_hold', location: 'room', musicScene: 'volodka_room', place: 'ДВЕ ФИГУРЫ', time: '06:47:40 · ОДИН КАДР', line: 'Один сидел. Второй стоял.', accent: '#e3c18f', durationMs: 8000 },
  { id: 'reaction', event: 'hero_still', location: 'room', musicScene: 'volodka_room', place: 'ВОЛОДЬКА', time: '06:47:42 · БЕЗ ДВИЖЕНИЯ', line: 'Настоящий Володька не пошевелился.', accent: '#e3c18f', durationMs: 6000 },
  { id: 'reaction', event: 'camera_motion', location: 'room', musicScene: 'volodka_room', place: 'КАМЕРА 04', time: '06:47:44 · ДВИЖЕНИЕ ЗА СПИНОЙ', line: 'Камера отметила движение за его спиной.', accent: '#c9a982', durationMs: 7000 },
  { id: 'signal', event: 'warning', location: 'room', musicScene: 'volodka_room', place: 'ПРЕДУПРЕЖДЕНИЕ', time: '06:47:47 · НЕ ОБОРАЧИВАЙСЯ', line: 'На экране вспыхнуло: «Не оборачивайся».', accent: '#72d9c2', durationMs: 6000 },
  { id: 'reaction', event: 'final_knock', location: 'room', musicScene: 'volodka_room', place: 'ЗА КАДРОМ', time: '06:47:52 · ТРИ УДАРА', line: 'И тут постучали. Изнутри комнаты.', accent: '#e3c18f', durationMs: 8000 },
  { id: 'reaction', event: 'final_aftershock', location: 'room', musicScene: 'volodka_room', place: 'ПОСЛЕДНИЙ КАДР', time: '06:47:56 · ТИШИНА', line: 'Три удара. Ответа не последовало.', accent: '#d8ad72', durationMs: 9000 },
];

export const PROLOGUE_FILM_DURATION_MS = SCENES.reduce((total, shot) => total + shot.durationMs, 0);

/** Reduced-motion editorial still gives each narrated line time to finish. */
export const PROLOGUE_FILM_REDUCED_MOTION_SHOT_MS = 3800;

type DirectedShot = {
  camera: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
  focus: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
  fov: number;
};

const DIRECTED_SHOTS: DirectedShot[] = [
  {
    // 01 — wide skyline descent into the powerless city.
    camera: [[6.2,8.4,10.5],[1.8,5.1,2],[-5.8,3,-8.4]],
    focus: [[-4.2,2.4,-5.5],[-8.8,1.9,-10.4],[-12.6,1.8,-15]],
    fov: 43,
  },
  {
    // 02 — long-lens push to the only lit window.
    camera: [[3.1,6.45,-15.3],[1.75,6.25,-18.8],[0.8,6.15,-21.9]],
    focus: [[0.2,6.4,-24.48],[0.2,6.4,-24.48],[0.2,6.4,-24.48]],
    fov: 29,
  },
  {
    // 03 — slow lateral reveal as the grid fails floor by floor.
    camera: [[4.1,7.2,-13.8],[2.35,6.3,-17.3],[0.9,5.8,-20.2]],
    focus: [[0.2,6.4,-24.48],[0.2,6.4,-24.48],[0.2,6.4,-24.48]],
    fov: 34,
  },
  {
    // 04 — empty street and dead intersection.
    camera: [[-4.3,4.2,-15.6],[-2.1,4.4,-19.1],[0.8,4.1,-22.3]],
    focus: [[0,2.8,-24.3],[0,2.8,-24.3],[0.1,2.8,-24.3]],
    fov: 39,
  },
  {
    // 05 — isolate the signal source in the dark façade.
    camera: [[2.3,5.9,-23.5],[1.2,5.1,-24.5],[0.2,4.8,-25.2]],
    focus: [[0.2,6.4,-24.48],[0.2,6.4,-24.48],[0.2,6.4,-24.48]],
    fov: 31,
  },
  {
    // 06 — controlled dolly down the apartment corridor.
    camera: [[1.45,1.78,7.65],[0.82,1.9,5.45],[0.18,1.82,3.65]],
    focus: [[0.25,1.46,-3.6],[0.08,1.49,-5.3],[0,1.52,-7.2]],
    fov: 37,
  },
  {
    // 07 — push into the live intercom lens; the blind spot is the clue.
    camera: [[-0.8,1.82,6.0],[-1.35,1.62,5.98],[-1.82,1.48,5.97]],
    focus: [[-2.96,1.44,5.96],[-2.96,1.44,5.96],[-2.96,1.44,5.96]],
    fov: 31,
  },
  {
    // 08 — low macro on the cold light under the door.
    camera: [[0.55,1.42,7.9],[0.42,1.18,8.35],[0.3,1.22,8.58]],
    focus: [[0.62,0.1,8.92],[0.62,0.1,8.92],[0.62,0.1,8.92]],
    fov: 33,
  },
  {
    // 09 — start on the warning note, then reveal the workstation.
    camera: [[2.2,1.75,-0.5],[2.25,1.95,-0.75],[1.3,1.62,-1.62]],
    focus: [[0.59,0.82,-2.28],[0.35,1.1,-1.95],[0.02,1.38,-1.7]],
    fov: 40,
  },
  {
    // 10 — room geography before the anomaly.
    camera: [[3.8,2.9,2.4],[2.9,2.3,0.2],[1.7,1.9,-1.4]],
    focus: [[0,1.15,-1.9],[0,1.2,-1.8],[0,1.32,-1.7]],
    fov: 42,
  },
  {
    // 11 — profile portrait held in monitor light.
    camera: [[1.55,1.62,-2.32],[1.05,1.55,-2.14],[0.72,1.48,-1.98]],
    focus: [[0.04,1.38,-1.7],[0.02,1.44,-1.7],[0,1.48,-1.7]],
    fov: 30,
  },
  {
    // 12 — push to the terminal as it wakes.
    camera: [[0.82,1.65,-0.55],[0.48,1.42,-1.4],[0.16,1.3,-1.95]],
    focus: [[0,1.18,-2.5],[0,1.18,-2.5],[0,1.18,-2.5]],
    fov: 27,
  },
  {
    // 13 — extreme insert on the incoming identity packet.
    camera: [[0.25,1.4,-1.55],[0.02,1.25,-2],[-0.1,1.18,-2.18]],
    focus: [[0,1.08,-2.5],[0,1.08,-2.5],[0,1.08,-2.5]],
    fov: 23,
  },
  {
    // 14 — rack focus across the signed packet proof.
    camera: [[0.62,1.52,-1.35],[0.32,1.35,-1.95],[0.12,1.27,-2.24]],
    focus: [[0,1.1,-2.52],[0,1.1,-2.52],[0,1.1,-2.52]],
    fov: 25,
  },
  {
    // 15 — the impossible date fills the frame.
    camera: [[0.25,1.4,-1.55],[0.02,1.25,-2],[-0.1,1.18,-2.18]],
    focus: [[0,1.08,-2.5],[0,1.08,-2.5],[0,1.08,-2.5]],
    fov: 23,
  },
  {
    // 16 — match cut through the surveillance feed into signal space.
    camera: [[-4.2,4.7,9.5],[-2,3.8,3.1],[1.4,3.25,-0.4]],
    focus: [[0,2.7,-7.9],[0,2.65,-8],[0,2.65,-8]],
    fov: 43,
  },
  {
    // 17 — unstable orbit while the camera loses frames.
    camera: [[4.4,4.1,8.2],[2.1,3.5,3.2],[0.3,2.95,-0.8]],
    focus: [[0,2.65,-8],[0,2.65,-8],[0,2.65,-8]],
    fov: 38,
  },
  {
    // 18 — compressed surveillance close-up: a second silhouette appears.
    camera: [[-1.2,3.15,0.8],[0.1,3,-2.2],[1.1,2.9,-4.5]],
    focus: [[0,2.65,-8],[0,2.65,-8],[0,2.65,-8]],
    fov: 31,
  },
  {
    // 19 — composed two-shot; hold both Volodkas in the same frame.
    camera: [[3.8,2.6,1.7],[3.2,2.25,1.35],[2.75,2,1.15]],
    focus: [[0.2,1.2,-1.9],[0.35,1.15,-1.45],[0.41,1.1,-1.18]],
    fov: 39,
  },
  {
    // 20 — slow push toward the impossible duplicate.
    camera: [[4.3,2.3,1.8],[3.8,2.1,1.3],[3.1,1.92,0.95]],
    focus: [[0.25,1.12,-1.72],[0.38,1.12,-1.38],[0.42,1.15,-1.1]],
    fov: 37,
  },
  {
    // 21 — close portrait: the seated figure refuses to react.
    camera: [[1.25,1.62,-2.28],[0.82,1.56,-2.12],[0.42,1.48,-1.96]],
    focus: [[0,1.46,-1.7],[0,1.49,-1.7],[0,1.52,-1.7]],
    fov: 28,
  },
  {
    // 22 — a measured arc keeps both silhouettes in peripheral view.
    camera: [[2.7,1.9,0.55],[2.15,1.7,0.05],[1.6,1.55,-0.48]],
    focus: [[0.1,1.35,-1.7],[0.2,1.35,-1.52],[0.28,1.35,-1.28]],
    fov: 34,
  },
  {
    // 23 — the warning returns to the monitor in an extreme insert.
    camera: [[0.8,1.35,-1.45],[0.35,1.28,-1.9],[0.08,1.18,-2.13]],
    focus: [[0,1.08,-2.5],[0,1.08,-2.5],[0,1.08,-2.5]],
    fov: 23,
  },
  {
    // 24 — the three knocks land while we stay on the hero's face.
    camera: [[2.2,1.72,-2.3],[1.48,1.44,-2.12],[0.86,1.34,-1.96]],
    focus: [[0.1,1.22,-1.7],[0.08,1.34,-1.7],[0.02,1.45,-1.7]],
    fov: 26,
  },
  {
    // 25 — pull back into an unresolved silence; hand control to the player.
    camera: [[1.4,1.72,-2.4],[1.65,1.58,-2.2],[2.1,1.5,-1.9]],
    focus: [[0,1.45,-1.7],[0.04,1.42,-1.7],[0.08,1.4,-1.7]],
    fov: 29,
  },
];

export const PROLOGUE_FILM_SHOT_COUNT = SCENES.length;
export const PROLOGUE_FILM_CAMERA_SHOT_COUNT = DIRECTED_SHOTS.length;

if (PROLOGUE_FILM_CAMERA_SHOT_COUNT !== PROLOGUE_FILM_SHOT_COUNT) {
  throw new Error(
    `Prologue montage mismatch: ${PROLOGUE_FILM_SHOT_COUNT} story shots but ${PROLOGUE_FILM_CAMERA_SHOT_COUNT} camera plans.`,
  );
}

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

function CameraDirector({ sceneIndex, reducedMotion, ready }: { sceneIndex: number; reducedMotion: boolean; ready: boolean }) {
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
    // Asset readiness is the editorial zero point: do not spend camera travel
    // while a room GLB is still loading behind the lightweight hold scene.
    shotStartedAt.current = null;
  }, [sceneIndex, ready]);

  useFrame(({ camera, clock }, delta) => {
    const shot = DIRECTED_SHOTS[sceneIndex];
    if (!ready) shotStartedAt.current = null;
    else if (shotStartedAt.current === null) shotStartedAt.current = clock.elapsedTime;
    const shotElapsedMs = !ready || shotStartedAt.current === null
      ? 0
      : Math.max(0, (clock.elapsedTime - shotStartedAt.current) * 1000);
    const raw = Math.min(1, shotElapsedMs / SCENES[sceneIndex].durationMs);
    const knockPulse = !reducedMotion && SCENES[sceneIndex].event === 'final_knock'
      ? getPrologueFinalKnockPulse(shotElapsedMs)
      : 0;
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
      const event = SCENES[sceneIndex].event;
      const shake = event === 'identity_packet' ? 0.006
        : event === 'future_date' ? 0.009
          : event === 'camera_motion' ? 0.014
            : event === 'warning' ? 0.007
              : 0;
      if (shake > 0) {
        camera.position.x += Math.sin(clock.elapsedTime * 31) * shake;
        camera.position.y += Math.cos(clock.elapsedTime * 23) * shake * 0.55;
      }
      // Each physical knock produces a restrained impact in the camera rig.
      // The final strike is strongest, but never turns the shot into random shake.
      if (knockPulse > 0) {
        camera.position.x += knockPulse * 0.026;
        camera.position.y -= knockPulse * 0.010;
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

const CITY_FACADE_WINDOWS = [
  [-1.42, -1.82], [-0.08, -1.82], [1.26, -1.82],
  [-1.42, -0.58], [1.26, -0.58],
  [-1.42, 0.66], [1.26, 0.66],
  [-1.42, 1.9], [-0.08, 1.9], [1.26, 1.9],
] as const;

function CityGridWindows({ event, reducedMotion }: { event: FilmBeat; reducedMotion: boolean }) {
  const materialsRef = useRef<Array<MeshBasicMaterial | null>>([]);
  const shotStartedAt = useRef<number | null>(null);

  useEffect(() => {
    shotStartedAt.current = null;
  }, [event]);

  useFrameTick('misc', ({ state }) => {
    if (shotStartedAt.current === null) shotStartedAt.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - shotStartedAt.current;
    const fadesWithPower = event === 'city_blackout' || event === 'grid_collapse';

    materialsRef.current.forEach((material, index) => {
      if (!material) return;
      let opacity = 0.035;

      if (fadesWithPower && !reducedMotion) {
        // A staggered floor-by-floor extinction makes the outage read as a wave.
        const order = event === 'city_blackout'
          ? index
          : (index % 3) * 2 + Math.floor(index / 3);
        const fadeStart = 0.55 + order * (event === 'city_blackout' ? 0.34 : 0.21);
        const t = Math.min(1, Math.max(0, (elapsed - fadeStart) / 0.72));
        const smooth = t * t * (3 - 2 * t);
        // The second failure is only the remaining floor lights, not a reset to a lit city.
        const peakOpacity = event === 'city_blackout' ? 0.48 : 0.16;
        opacity = peakOpacity * (1 - smooth);
      }

      material.opacity = opacity;
    });
  });

  return (
    <group position={[0.2, 6.4, -24.34]}>
      {/* Keep these emissive panes in front of the authored facade, like the surviving signal window. */}
      {CITY_FACADE_WINDOWS.map(([x, y], index) => (
        <mesh key={index} position={[x, y, 0]}>
          <planeGeometry args={[0.62, 0.92]} />
          <meshBasicMaterial
            ref={(material) => { materialsRef.current[index] = material; }}
            color="#e3a86f"
            transparent
            opacity={0.035}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function CityShot({ event, reducedMotion }: { event: FilmBeat; reducedMotion: boolean }) {
  const highlightWindow = event === 'window_signal' || event === 'origin_signal';
  const isEmptyStreet = event === 'empty_street';
  const isGridCollapse = event === 'grid_collapse';

  return (
    <group>
      <color attach="background" args={['#101923']} />
      <fog attach="fog" args={['#172633', isEmptyStreet ? 6 : 8, isEmptyStreet ? 24 : 29]} />
      <StreetVisual sceneId="street_night" />
      <CityGridWindows event={event} reducedMotion={reducedMotion} />
      {highlightWindow && <CityWindowSignal reducedMotion={reducedMotion} />}
      <RainStreaks />
      {/* The outage drains the city; the lone window becomes the only surviving practical. */}
      <ambientLight intensity={highlightWindow ? 0.28 : isEmptyStreet ? 0.07 : isGridCollapse ? 0.055 : 0.12} color="#9ab4c8" />
      <directionalLight position={[-5, 9, 4]} intensity={highlightWindow ? 0.62 : isGridCollapse ? 0.035 : 0.12} color="#c2d5e0" />
    </group>
  );
}

function CorridorSignalLeak({ event, reducedMotion }: { event: FilmBeat; reducedMotion: boolean }) {
  const glowRef = useRef<MeshBasicMaterial>(null);
  const lightRef = useRef<PointLight>(null);
  const shotStartedAt = useRef<number | null>(null);

  useEffect(() => {
    shotStartedAt.current = null;
  }, [event]);

  useFrameTick('misc', ({ state }) => {
    if (shotStartedAt.current === null) shotStartedAt.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - shotStartedAt.current;
    const active = event === 'door_signal';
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

function CorridorCameraRecordingLight({ active, reducedMotion }: { active: boolean; reducedMotion: boolean }) {
  const lensMaterialRef = useRef<MeshBasicMaterial>(null);
  const lensLightRef = useRef<PointLight>(null);

  useFrameTick('misc', ({ state }) => {
    const pulse = !active ? 0 : reducedMotion
      ? 0.82
      : 0.46 + 0.46 * (0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 5.8));
    if (lensMaterialRef.current) {
      lensMaterialRef.current.opacity = active ? pulse : 0.08;
    }
    if (lensLightRef.current) {
      lensLightRef.current.intensity = active ? 0.12 + pulse * 0.42 : 0.015;
    }
  });

  return (
    <>
      {/* Physical red status LED sits beside the intercom's existing camera lens. */}
      <mesh position={[-2.95, 1.44, 5.91]}>
        <sphereGeometry args={[0.022, 10, 8]} />
        <meshBasicMaterial
          ref={lensMaterialRef}
          color="#ff4050"
          toneMapped={false}
          transparent
          opacity={0.08}
        />
      </mesh>
      <pointLight ref={lensLightRef} position={[-2.9, 1.44, 5.92]} color="#ff3548" intensity={0.015} distance={0.7} decay={2} />
    </>
  );
}

function CorridorShot({ event, reducedMotion }: { event: FilmBeat; reducedMotion: boolean }) {
  return (
    <group>
      <color attach="background" args={['#111018']} />
      <fog attach="fog" args={['#17151d', 7, 22]} />
      <VolodkaCorridorVisual />
      <CorridorSignalLeak event={event} reducedMotion={reducedMotion} />
      <CorridorCameraRecordingLight active={event === 'door_camera'} reducedMotion={reducedMotion} />
      <ambientLight intensity={event === 'door_camera' ? 0.26 : 0.34} color="#c2b5a8" />
      {/* Cool dawn spill separates the far end of the hall from the warm, failing bulb. */}
      <pointLight position={[0, 2.35, -7.25]} intensity={1.55} distance={7.5} color="#879ec8" />
      <pointLight position={[0, 2.55, -2]} intensity={2.2} distance={8} color="#d7a96d" />
    </group>
  );
}

/**
 * Restrained breathing and micro-reactions on a stable workstation pose.
 * No sleep clip or animation root translation is used in the film.
 */
function useWorkstationActorPerformance(scene: FilmScene, reducedMotion: boolean) {
  // The authored working clip owns the torso; only a restrained head cue is layered.
  const baseHeadPitch = 0.035;
  const headRotationRef = useRef<[number, number, number]>([baseHeadPitch, 0, 0]);
  const torsoRotationRef = useRef<[number, number, number] | null>(null);
  const shotStartedAt = useRef<number | null>(null);
  useEffect(() => {
    shotStartedAt.current = null;
    headRotationRef.current = [baseHeadPitch, 0, 0];
    torsoRotationRef.current = null;
  }, [scene.event]);
  useFrameTick('misc', ({ state }) => {
    if (shotStartedAt.current === null) shotStartedAt.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - shotStartedAt.current;
    const smooth = (value: number, start: number, end: number) => {
      const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
      return t * t * (3 - 2 * t);
    };
    const breath = reducedMotion ? 0 : Math.sin((elapsed / 3.5) * Math.PI * 2);
    let response = 0;
    if (!reducedMotion && scene.event === 'monitor_wake') {
      response = smooth(elapsed, 0.35, 1.1) * (1 - smooth(elapsed, 2.4, 3.2));
    } else if (!reducedMotion && (scene.event === 'identity_packet' || scene.event === 'future_date')) {
      response = smooth(elapsed, 0.3, 0.9) * (1 - smooth(elapsed, 2.0, 2.8));
    } else if (!reducedMotion && scene.event === 'final_knock') {
      response = getPrologueFinalKnockPulse(elapsed * 1000);
    } else if (!reducedMotion && scene.event === 'final_aftershock') {
      response = smooth(elapsed, 0.2, 0.8) * (1 - smooth(elapsed, 2.2, 3.1));
    }
    const head = headRotationRef.current;
    head[0] = baseHeadPitch + breath * 0.004 + response * 0.075;
    head[1] = -response * (scene.event === 'final_knock' ? 0.085 : 0.052);
    head[2] = breath * 0.003 + response * 0.018;
    // The working clip owns spine and shoulder animation; do not override it.
  });
  return { headRotationRef, torsoRotationRef };
}

/**
 * Bedroom lighting is motivated by visible sources: cool city/window fill,
 * warm desk practical and restrained cyan monitor bounce. Only the monitor
 * bounce breathes; the authored room's own practical fixtures remain intact.
 */
function CinematicBedroomLightRig({ signalActivity = false, scene }: { signalActivity?: boolean; scene: FilmScene }) {
  const screenBounceRef = useRef<PointLight>(null);
  const shotStartedAt = useRef<number | null>(null);

  useEffect(() => {
    shotStartedAt.current = null;
  }, [scene.event]);

  useFrameTick('misc', ({ state }) => {
    const elapsed = state.clock.elapsedTime;
    if (shotStartedAt.current === null) shotStartedAt.current = elapsed;
    const knockPulse = scene.event === 'final_knock'
      ? getPrologueFinalKnockPulse((elapsed - shotStartedAt.current) * 1000)
      : 0;
    const slowBreath = 0.5 + 0.5 * Math.sin(elapsed * 1.35);
    const signalEnvelope = signalActivity
      ? Math.exp(-Math.pow((elapsed % 5.8 - 1.1) / 0.72, 2))
      : 0;
    if (screenBounceRef.current) {
      screenBounceRef.current.intensity = 0.34 + slowBreath * 0.1 + signalEnvelope * 0.62 + knockPulse * 0.38;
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
  const currentAnimRef = useRef('idle');
  const currentHSpeedRef = useRef(0);
  const rotationRef = useRef(CHAIR_FACING_DESK_YAW);
  if (!visible) return null;

  // The duplicate is the same canonical skinned hero rig, not a cheap proxy.
  // It remains mounted across a short sequence of connected reveal angles.
  return (
    <group position={[0.82, 0.02, -0.34]}>
      <CesiumPlayerModel
        modelScale={1}
        karmaGlow="#a82f5a"
        hideGlasses
        currentAnimRef={currentAnimRef}
        currentHSpeedRef={currentHSpeedRef}
        rotationRef={rotationRef}
        hideProceduralFallback
      />
      <pointLight position={[0, 1.45, -0.22]} color="#a82f5a" intensity={0.42} distance={2.2} decay={2} />
    </group>
  );
}

/**
 * Anonymous physical note on the workstation. It turns the fourth room shot
 * into an actual clue rather than asking the subtitle to describe an invisible prop.
 */
function AnonymousDeskMessage() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to create the prologue desk-message texture.');

    const paper = ctx.createLinearGradient(0, 0, 1024, 720);
    paper.addColorStop(0, '#e7dcc3');
    paper.addColorStop(0.52, '#d9ccb0');
    paper.addColorStop(1, '#c9b99a');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 1024, 720);

    // Restrained fibres and handling marks keep the note from reading as a UI card.
    for (let i = 0; i < 620; i += 1) {
      const x = (i * 619 + 73) % 1024;
      const y = (i * 373 + 41) % 720;
      const alpha = 0.025 + ((i * 17) % 9) * 0.004;
      ctx.fillStyle = i % 3 === 0
        ? `rgba(76, 57, 37, ${alpha})`
        : `rgba(255, 249, 231, ${alpha})`;
      ctx.fillRect(x, y, 2 + (i % 3), 1);
    }

    const stain = ctx.createRadialGradient(170, 585, 8, 170, 585, 118);
    stain.addColorStop(0, 'rgba(104, 72, 42, 0.13)');
    stain.addColorStop(1, 'rgba(104, 72, 42, 0)');
    ctx.fillStyle = stain;
    ctx.fillRect(40, 450, 260, 250);

    ctx.strokeStyle = 'rgba(72, 58, 42, 0.24)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, 968, 664);
    ctx.strokeStyle = 'rgba(72, 58, 42, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(74, 154);
    ctx.lineTo(950, 154);
    ctx.stroke();

    ctx.fillStyle = '#685a49';
    ctx.font = '22px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('06:47', 78, 112);
    ctx.textAlign = 'right';
    ctx.fillText('БЕЗ ПОДПИСИ', 944, 112);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#29241f';
    ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
    ctx.fillText('Когда услышишь стук —', 512, 350);
    ctx.font = 'bold italic 68px Georgia, "Times New Roman", serif';
    ctx.fillText('не отвечай.', 512, 454);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(58, 48, 37, 0.48)';
    ctx.font = '18px monospace';
    ctx.fillText('— — —', 78, 638);

    // A folded corner catches the desk light and gives the paper a tactile silhouette.
    ctx.fillStyle = 'rgba(70, 55, 38, 0.15)';
    ctx.beginPath();
    ctx.moveTo(875, 30);
    ctx.lineTo(994, 30);
    ctx.lineTo(994, 149);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#cdbd9f';
    ctx.beginPath();
    ctx.moveTo(884, 30);
    ctx.lineTo(994, 140);
    ctx.lineTo(994, 30);
    ctx.closePath();
    ctx.fill();

    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    return result;
  }, []);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group position={[0.59, 0.792, -2.28]} rotation={[-Math.PI / 2, -0.12, 0]}>
      <mesh castShadow={false} receiveShadow={false}>
        <boxGeometry args={[0.30, 0.21, 0.004]} />
        <meshStandardMaterial color="#d9c9a9" roughness={0.96} metalness={0} />
      </mesh>
      <mesh position={[0, 0, 0.0021]} renderOrder={4}>
        <planeGeometry args={[0.30, 0.21]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function RoomShot({ sceneIndex, reducedMotion, onReady }: { sceneIndex: number; reducedMotion: boolean; onReady: (index: number) => void }) {
  const [heroModelReady, setHeroModelReady] = useState(false);
  const onHeroModelReady = useCallback((ready: boolean) => {
    if (ready) setHeroModelReady(true);
  }, []);
  useEffect(() => {
    if (heroModelReady) {
      onReady(sceneIndex);
      return;
    }
    // Keep the shot closed until both the skinned mesh and its seated clip are registered.
    // The bounded fallback still protects devices with a missing/corrupt optional clip.
    const timeout = window.setTimeout(() => onReady(sceneIndex), 2600);
    return () => window.clearTimeout(timeout);
  }, [heroModelReady, sceneIndex, onReady]);
  const scene = SCENES[sceneIndex];
  const { headRotationRef, torsoRotationRef } = useWorkstationActorPerformance(scene, reducedMotion);
  const playerPosition = useMemo(() => new Vector3(CHAIR_POSITION.x, CHAIR_POSITION.y, CHAIR_POSITION.z), []);
  const playerPositionRef = useRef(playerPosition);
  playerPositionRef.current = playerPosition;
  const currentAnimRef = useRef('sitting');
  const currentHSpeedRef = useRef(0);
  const rotationRef = useRef(CHAIR_FACING_DESK_YAW);

  return (
    <group>
      <color attach="background" args={['#17120f']} />
      <fog attach="fog" args={['#17120f', 9, 25]} />
      <VolodkaRoomVisual livePlayerPositionRef={playerPositionRef} cinematic />
      <AnonymousDeskMessage />
      <CinematicBedroomLightRig
        scene={scene}
        signalActivity={['monitor_wake', 'identity_packet', 'identity_proof', 'future_date', 'warning'].includes(scene.event)}
      />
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
          onModelReady={onHeroModelReady}
          requiredAnimation="sitting"
          hideProceduralFallback
        />
      </group>
      <ImpossibleDouble visible={[
        'double_reveal',
        'double_hold',
        'hero_still',
        'camera_motion',
        'warning',
        'final_knock',
        'final_aftershock',
      ].includes(scene.event)} />
      {(['identity_packet', 'identity_proof', 'future_date', 'warning'] as FilmBeat[]).includes(scene.event) && (
        <TerminalAnomaly
          event={scene.event as 'identity_packet' | 'identity_proof' | 'future_date' | 'warning'}
          reducedMotion={reducedMotion}
        />
      )}
    </group>
  );
}

/** Diegetic terminal copy carries the plot without another layer of exposition. */
function TerminalAnomaly({ event, reducedMotion }: { event: 'identity_packet' | 'identity_proof' | 'future_date' | 'warning'; reducedMotion: boolean }) {
  const sweepRef = useRef<Mesh>(null);
  const materialRef = useRef<MeshBasicMaterial>(null);
  const finalWarning = event === 'warning';
  const futureDate = event === 'future_date';
  const signatureProof = event === 'identity_proof';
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
    ctx.fillText(finalWarning ? 'VOL // EMERGENCY' : signatureProof ? 'VOL // SIGNATURE AUDIT' : 'VOL // INCOMING', 28, 42);
    ctx.fillStyle = 'rgba(210, 243, 240, 0.72)';
    ctx.font = '14px monospace';
    ctx.fillText(
      event === 'identity_packet' ? 'IDENTITY MATCH: 100%'
        : signatureProof ? 'SIGNATURE: CRYPTOGRAPHICALLY VALID'
          : futureDate ? 'DELIVERY: TOMORROW' : 'SOURCE: UNKNOWN',
      28,
      76,
    );
    ctx.fillText(
      event === 'identity_packet' ? 'SENDER: VOLODKA'
        : signatureProof ? 'HASH: SHA-256 / MATCH'
          : futureDate ? 'TIME: 06:47 / +1 DAY' : 'ROUTE: INSIDE THIS ROOM',
      28,
      101,
    );
    ctx.fillText(
      event === 'identity_packet' ? 'ACCESS KEY ACCEPTED'
        : signatureProof ? 'CERTIFICATE: NOT EXPIRED'
          : futureDate ? 'PACKET SIGNED TOMORROW' : 'CAMERA FEED: LIVE',
      28,
      126,
    );
    ctx.fillStyle = finalWarning ? '#fff1f2' : '#d7fff7';
    ctx.font = finalWarning ? 'bold 25px monospace' : 'bold 24px monospace';
    ctx.fillText(
      finalWarning ? 'НЕ ОБОРАЧИВАЙСЯ'
        : signatureProof ? 'ПОДПИСЬ ПОДТВЕРЖДЕНА'
          : event === 'identity_packet' ? 'ЭТО ТВОЁ ИМЯ' : 'ЭТО ТВОЁ БУДУЩЕЕ',
      28,
      190,
    );
    ctx.fillStyle = ink;
    ctx.font = '13px monospace';
    ctx.fillText(
      finalWarning ? '> WAITING BEHIND YOU_'
        : signatureProof ? '> NO TAMPERING DETECTED_'
          : '> PACKET RECEIVED_',
      28,
      238,
    );
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }, [event, finalWarning, futureDate, signatureProof]);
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
function DreamSignalGateway({ reducedMotion, event }: { reducedMotion: boolean; event: FilmBeat }) {
  const screenRef = useRef<MeshBasicMaterial>(null);
  const recordLightRef = useRef<PointLight>(null);
  const surveillanceTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 576;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#081116';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(125, 185, 190, 0.10)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 1024; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 58); ctx.lineTo(x, 576); ctx.stroke();
    }
    for (let y = 64; y <= 576; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke();
    }
    ctx.fillStyle = '#0c1a20';
    ctx.fillRect(0, 0, 1024, 58);
    ctx.strokeStyle = 'rgba(124, 220, 207, 0.7)';
    ctx.strokeRect(16, 16, 992, 544);
    ctx.fillStyle = '#a9d8d1';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('CAM 04  /  КОМНАТА ВОЛОДЬКИ', 36, 39);
    ctx.textAlign = 'right';
    ctx.fillText('06:47:34  ·  DELAY 00:03', 988, 39);
    ctx.textAlign = 'left';

    // Perspective room, window and door.
    ctx.strokeStyle = 'rgba(162, 193, 190, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(96, 142); ctx.lineTo(928, 142); ctx.lineTo(970, 470);
    ctx.lineTo(54, 470); ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 194, 198, 0.6)';
    ctx.lineWidth = 5;
    ctx.strokeRect(730, 170, 142, 128);
    ctx.beginPath(); ctx.moveTo(801, 170); ctx.lineTo(801, 298); ctx.moveTo(730, 234); ctx.lineTo(872, 234); ctx.stroke();
    ctx.strokeStyle = 'rgba(173, 180, 170, 0.72)';
    ctx.strokeRect(128, 170, 132, 260);

    // Desk, monitor and chair.
    ctx.strokeStyle = 'rgba(166, 192, 188, 0.82)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(310, 388); ctx.lineTo(730, 388);
    ctx.moveTo(350, 388); ctx.lineTo(350, 486);
    ctx.moveTo(690, 388); ctx.lineTo(690, 486);
    ctx.stroke();
    ctx.strokeStyle = '#78cfc3';
    ctx.lineWidth = 5;
    ctx.strokeRect(450, 286, 150, 88);
    ctx.fillStyle = 'rgba(102, 213, 196, 0.22)';
    ctx.fillRect(456, 292, 138, 76);
    ctx.fillStyle = '#a7c7c1';
    ctx.font = '16px monospace';
    ctx.fillText('06:47:37', 470, 326);
    ctx.strokeStyle = 'rgba(160, 190, 188, 0.72)';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(520, 425, 54, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(466, 425); ctx.lineTo(466, 520); ctx.moveTo(574, 425); ctx.lineTo(574, 520); ctx.stroke();

    // Seated workstation figure; the film no longer depicts a bed wake-up.
    ctx.fillStyle = '#9eb6b4';
    ctx.beginPath(); ctx.ellipse(510, 350, 24, 31, -0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(500, 372, 64, 82);
    ctx.strokeStyle = '#9eb6b4';
    ctx.lineWidth = 18;
    ctx.beginPath(); ctx.moveTo(512, 398); ctx.lineTo(474, 370); ctx.lineTo(456, 380); ctx.stroke();

    // The anomaly unfolds across three camera shots: clean feed, broken frame,
    // then the complete second silhouette. Never reveal the answer in the first insert.
    if (event === 'dream_glitch') {
      ctx.fillStyle = 'rgba(215, 227, 223, 0.78)';
      ctx.fillRect(746, 346, 20, 38);
      ctx.fillRect(724, 389, 74, 9);
      ctx.fillRect(751, 438, 13, 46);
      ctx.fillStyle = 'rgba(255, 100, 119, 0.74)';
      ctx.fillRect(708, 316, 106, 3);
      ctx.fillRect(708, 486, 106, 3);
      ctx.fillStyle = '#ff7584';
      ctx.font = 'bold 17px monospace';
      ctx.fillText('FRAME 02?', 708, 516);
    } else if (event === 'dream_figure') {
      ctx.fillStyle = '#d7e3df';
      ctx.beginPath(); ctx.arc(760, 326, 28, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(736, 358, 48, 114);
      ctx.fillRect(724, 382, 14, 82);
      ctx.fillRect(782, 382, 14, 82);
      ctx.strokeStyle = '#ff6477';
      ctx.lineWidth = 4;
      ctx.strokeRect(694, 282, 116, 210);
      ctx.fillStyle = '#ff7584';
      ctx.font = 'bold 18px monospace';
      ctx.fillText('MOTION 02', 708, 516);
    }

    // Analogue scan lines and a restrained recording indicator.
    ctx.fillStyle = 'rgba(1, 5, 8, 0.24)';
    for (let y = 60; y < 576; y += 4) ctx.fillRect(0, y, 1024, 1);
    ctx.fillStyle = '#ff5369';
    ctx.beginPath(); ctx.arc(970, 84, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9d8d5';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('REC', 928, 90);
    ctx.fillStyle = 'rgba(201, 216, 213, 0.65)';
    ctx.font = '14px monospace';
    ctx.fillText('SIGNAL DELAY: 00:03  /  SOURCE: LOCAL', 36, 540);

    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, [event]);
  useEffect(() => () => surveillanceTexture.dispose(), [surveillanceTexture]);

  useFrameTick('misc', ({ state }) => {
    const pulse = reducedMotion ? 0 : 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * (event === 'dream_glitch' ? 31 : 18));
    const dropout = !reducedMotion && event === 'dream_glitch'
      ? Math.pow(Math.max(0, Math.sin(state.clock.elapsedTime * 11.7)), 20) * 0.3
      : 0;
    if (screenRef.current) screenRef.current.opacity = Math.max(0.58, 0.94 + pulse * 0.04 - dropout);
    if (recordLightRef.current) recordLightRef.current.intensity = reducedMotion ? 0.2 : 0.16 + pulse * 0.2 + dropout * 0.6;
  });

  return (
    <group position={[0, 0, -8]}>
      <mesh position={[0, 2.58, -0.2]}>
        <boxGeometry args={[5.45, 3.48, 0.28]} />
        <meshStandardMaterial color="#10191e" metalness={0.72} roughness={0.38} />
      </mesh>
      <mesh position={[0, 2.58, -0.045]}>
        <planeGeometry args={[5.12, 3.12]} />
        <meshBasicMaterial ref={screenRef} map={surveillanceTexture} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.77, -0.18]}>
        <boxGeometry args={[0.42, 0.12, 0.36]} />
        <meshStandardMaterial color="#11191e" metalness={0.65} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.62, -0.18]}>
        <boxGeometry args={[1.8, 0.08, 0.72]} />
        <meshStandardMaterial color="#11191e" metalness={0.58} roughness={0.48} />
      </mesh>
      <pointLight ref={recordLightRef} position={[2.42, 4.1, 0.28]} color="#ff5268" intensity={0.16} distance={2.2} />
      <pointLight position={[-2.2, 1.2, 0.25]} color="#5e9ca4" intensity={0.32} distance={6} />
    </group>
  );
}
function DreamShot({ reducedMotion, event }: { reducedMotion: boolean; event: FilmBeat }) {
  return (
    <group>
      <color attach="background" args={['#03070c']} />
      <fog attach="fog" args={['#03070c', 10, 28]} />
      <DreamSignalGateway reducedMotion={reducedMotion} event={event} />
      <ambientLight intensity={0.12} color="#7895a5" />
      <pointLight position={[0, 4.2, -7]} intensity={0.48} distance={13} color="#6a9da9" />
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

function FilmWorld({ sceneIndex, reducedMotion, sceneReady, onReady }: { sceneIndex: number; reducedMotion: boolean; sceneReady: boolean; onReady: (index: number) => void }) {
  // This effect runs only after the Suspense subtree has actually mounted.
  // The parent uses it as the start signal for the authored shot clock.
  useEffect(() => {
    if (SCENES[sceneIndex].location !== 'room') onReady(sceneIndex);
  }, [sceneIndex, onReady]);

  return (
    <>
      <DreiPerspectiveCamera makeDefault position={[0, 2, 8]} fov={42} near={0.1} far={100} />
      <CameraDirector sceneIndex={sceneIndex} reducedMotion={reducedMotion} ready={reducedMotion || sceneReady} />
      {SCENES[sceneIndex].location === 'street' && (
        <CityShot event={SCENES[sceneIndex].event} reducedMotion={reducedMotion} />
      )}
      {SCENES[sceneIndex].location === 'corridor' && <CorridorShot event={SCENES[sceneIndex].event} reducedMotion={reducedMotion} />}
      {SCENES[sceneIndex].location === 'room' && <RoomShot sceneIndex={sceneIndex} reducedMotion={reducedMotion} onReady={onReady} />}
      {SCENES[sceneIndex].location === 'dream' && <DreamShot reducedMotion={reducedMotion} event={SCENES[sceneIndex].event} />}
    </>
  );
}

/**
 * Marks the exact shot whose authored scene subtree has mounted. The marker
 * is written from the R3F frame loop, not from React mount, so browser smoke
 * tests can distinguish a live rendered shot from an empty canvas element.
 */
function PrologueFrameReadyMarker({ sceneIndex, ready }: { sceneIndex: number; ready: boolean }) {
  const markedSceneRef = useRef(-1);
  const readyFrameRef = useRef<number | null>(null);
  const readySceneRef = useRef(-1);

  useFrame(({ gl }) => {
    if (!ready) {
      readySceneRef.current = -1;
      readyFrameRef.current = null;
      return;
    }
    if (markedSceneRef.current === sceneIndex) return;

    // useFrame runs before the current draw. Capture the frame counter on the
    // first ready tick, then wait until it advances: that next tick proves a
    // complete render of this exact ready scene has happened.
    if (readySceneRef.current !== sceneIndex || readyFrameRef.current === null) {
      readySceneRef.current = sceneIndex;
      readyFrameRef.current = gl.info.render.frame;
      return;
    }
    if (gl.info.render.frame <= readyFrameRef.current) return;

    gl.domElement.dataset.prologueReadyScene = String(sceneIndex);
    markedSceneRef.current = sceneIndex;
  });
  return null;
}

export function PrologueFilm({ onComplete, reducedMotion, captureMode = false }: { onComplete: () => void; reducedMotion: boolean; captureMode?: boolean }) {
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
    if (captureMode) return;
    const handleSpace = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      advanceScene();
    };
    window.addEventListener('keydown', handleSpace);
    return () => window.removeEventListener('keydown', handleSpace);
  }, [advanceScene, captureMode]);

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
    if (scene.event === 'identity_packet' || scene.event === 'future_date' || scene.event === 'warning') {
      const stage = scene.event === 'identity_packet' ? 'first' : scene.event === 'future_date' ? 'repeat' : 'final';
      musicEngine.setIntensityLayer('tension');
      try {
        audioEngine.playCinematicSignal(stage);
        audioEngine.playSfx('notify');
      } catch { /* Audio unlock may still be pending. */ }
    } else if (scene.event === 'final_knock') {
      musicEngine.setIntensityLayer('tension');
      const knockTimers = PROLOGUE_FINAL_KNOCK_OFFSETS_MS.map((delayMs, index) => window.setTimeout(() => {
        try { audioEngine.playDoorKnock(PROLOGUE_FINAL_KNOCK_INTENSITIES[index]); } catch { /* Audio may not be unlocked. */ }
      }, delayMs));
      return () => knockTimers.forEach((timer) => window.clearTimeout(timer));
    } else {
      // City, corridor and dream carry a moving suspense pulse; the room
      // returns to its warmer major-key folk arrangement.
      const holdTension = scene.event === 'identity_proof' || scene.id === 'reaction'
        || scene.location === 'dream' || scene.location === 'corridor' || scene.location === 'street';
      musicEngine.setIntensityLayer(holdTension ? 'tension' : previousMusicIntensityRef.current);
    }
  }, [scene.event, scene.id, scene.location]);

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
    <div data-testid="prologue-film" onClick={captureMode ? undefined : handleAdvanceClick} className={"absolute inset-0 " + (captureMode ? "cursor-default" : "cursor-pointer") + " overflow-hidden bg-[#05080d]"} aria-label="Трёхмерный кинематографический пролог Volodka">
      {/* Fixed film budget and no shadow-map pass keep the composition consistent
          on low, medium, high and ultra gameplay presets. */}
      <Canvas
        dpr={1}
        gl={{ antialias: true, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.22;
          gl.outputColorSpace = SRGBColorSpace;
        }}
        camera={{ position: [0, 2, 8], fov: 42, near: 0.1, far: 100 }}
      >
        <PrologueFrameReadyMarker
          sceneIndex={sceneIndex}
          ready={readySceneIndex === sceneIndex || failedSceneIndex === sceneIndex}
        />
        <FilmSceneErrorBoundary
          key={scene.location}
          onError={(error) => handleSceneError(sceneIndex, error)}
          fallback={<FilmFailureScene sceneIndex={sceneIndex} onReady={handleSceneReady} />}
        >
          <Suspense fallback={<AssetLoadingScene />}>
            <FilmWorld
              sceneIndex={sceneIndex}
              reducedMotion={reducedMotion}
              sceneReady={readySceneIndex === sceneIndex || failedSceneIndex === sceneIndex}
              onReady={handleSceneReady}
            />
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
