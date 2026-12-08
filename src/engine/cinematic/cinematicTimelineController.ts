/**
 * Pure timeline playback — phase index, camera interpolation, actor sync.
 */

import { Euler, PerspectiveCamera, Vector3 } from 'three';
import {
  applyHandoffCamera,
  easeInOutCubic,
  lerpWakeCamera,
  type WakeCameraWaypoint,
} from '@/engine/wakeup/wakeUpCinematic';
import type { CameraWaypointData } from '@/shared/types/camera';
import type {
  CinematicActorKeyframe,
  CinematicActorMotion,
  CinematicTimelineActorFrame,
  CinematicTimelineCameraFrame,
  CinematicTimelineDef,
  CinematicTimelinePhase,
  CinematicTimelineRuntimeOptions,
  CinematicTimelineUpdateResult,
  CinematicOverlayConfig,
} from './cinematicTimelineTypes';
import { getCinematicCameraPreset } from './cinematicCameraPresets';

const _lookTarget = new Vector3();
const _actorPos = new Vector3();
const _actorRot = new Euler();
const _zeroAnchor = new Vector3();
const _handoffFrom = {
  position: new Vector3(),
  lookAt: new Vector3(),
  fov: 54,
};

export interface CinematicTimelineState {
  def: CinematicTimelineDef;
  elapsed: number;
  phaseIndex: number;
  isPlaying: boolean;
  isComplete: boolean;
  anchor: Vector3;
  npcId?: string;
  skipMotion: boolean;
  prevCamera: { position: Vector3; lookAt: Vector3; fov: number };
  /** Immutable camera origin for the currently active phase. */
  phaseCameraStart: { position: Vector3; lookAt: Vector3; fov: number };
  cameraPhaseIndex: number;
  handoffCaptured: boolean;
  lastOverlayPhaseId: string | null;
}

function waypointFromData(data: CameraWaypointData, anchor: Vector3): WakeCameraWaypoint {
  return {
    position: new Vector3(...data.position).add(anchor),
    lookAt: new Vector3(...data.lookAt).add(anchor),
    fov: data.fov,
    duration: data.duration,
    controlPoint: data.controlPoint
      ? new Vector3(...data.controlPoint).add(anchor)
      : undefined,
  };
}

function resolvePhaseCamera(
  phase: CinematicTimelinePhase,
  anchor: Vector3,
  prevEnd: { position: Vector3; lookAt: Vector3; fov: number },
): {
  from: { position: Vector3; lookAt: Vector3; fov: number };
  to: WakeCameraWaypoint | null;
  handoffTarget: CameraWaypointData | null;
} {
  switch (phase.camera.mode) {
    case 'hold': {
      const at = waypointFromData(phase.camera.at, anchor);
      return {
        from: { position: at.position, lookAt: at.lookAt, fov: at.fov },
        to: null,
        handoffTarget: null,
      };
    }
    case 'handoff':
      return { from: prevEnd, to: null, handoffTarget: phase.camera.target };
    case 'waypoint': {
      const to = waypointFromData(phase.camera.to, anchor);
      const from = phase.camera.from
        ? (() => {
            const wp = waypointFromData(phase.camera.from!, anchor);
            return { position: wp.position, lookAt: wp.lookAt, fov: wp.fov };
          })()
        : prevEnd;
      return { from, to, handoffTarget: null };
    }
    case 'preset': {
      // Preset waypoints are in absolute world space — use zero anchor to avoid double-offset
      const preset = getCinematicCameraPreset(phase.camera.presetId);
      if (!preset) {
        // Fallback: treat as hold at origin
        const at = waypointFromData({ position: [0, 1.6, 3], lookAt: [0, 1, 0], fov: 54, duration: 1 }, anchor);
        return { from: { position: at.position, lookAt: at.lookAt, fov: at.fov }, to: null, handoffTarget: null };
      }
      const wp = preset.toWaypoint(phase.camera.subjectPos, phase.camera.subjectFacing);
      const at = waypointFromData(wp, _zeroAnchor);
      return {
        from: { position: at.position, lookAt: at.lookAt, fov: at.fov },
        to: null,
        handoffTarget: null,
      };
    }
    default: {
      const _exhaustive: never = phase.camera;
      return _exhaustive;
    }
  }
}

function lerpAngle(from: number, to: number, t: number): number {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + delta * t;
}

function sampleActorKeyframes(
  motion: Extract<CinematicActorMotion, { mode: 'in_place' }>,
  localT: number,
  anchor: Vector3,
  out: CinematicTimelineActorFrame,
): void {
  const keys = motion.keyframes;
  out.clip = motion.clip;

  if (keys.length === 0) {
    out.position.set(anchor.x, anchor.y, anchor.z);
    out.rotation.set(0, 0, 0);
    out.facingY = 0;
    return;
  }

  if (keys.length === 1) {
    applyActorKeyframe(keys[0], anchor, out);
    return;
  }

  let i = 0;
  while (i < keys.length - 1 && localT > keys[i + 1].t) i++;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const span = Math.max(b.t - a.t, 0.0001);
  const segT = easeInOutCubic(Math.max(0, Math.min(1, (localT - a.t) / span)));

  _actorPos.set(
    a.position[0] + (b.position[0] - a.position[0]) * segT,
    a.position[1] + (b.position[1] - a.position[1]) * segT,
    a.position[2] + (b.position[2] - a.position[2]) * segT,
  );
  _actorPos.add(anchor);
  out.position.copy(_actorPos);

  if (a.rotation && b.rotation) {
    _actorRot.set(
      a.rotation[0] + (b.rotation[0] - a.rotation[0]) * segT,
      lerpAngle(a.rotation[1], b.rotation[1], segT),
      a.rotation[2] + (b.rotation[2] - a.rotation[2]) * segT,
    );
    out.rotation.copy(_actorRot);
  } else {
    out.rotation.set(0, 0, 0);
  }

  const facingA = a.facingY ?? a.rotation?.[1] ?? 0;
  const facingB = b.facingY ?? b.rotation?.[1] ?? facingA;
  out.facingY = lerpAngle(facingA, facingB, segT);
  const headA = a.headRotation ?? [0, 0, 0];
  const headB = b.headRotation ?? headA;
  out.headRotation.set(
    headA[0] + (headB[0] - headA[0]) * segT,
    headA[1] + (headB[1] - headA[1]) * segT,
    headA[2] + (headB[2] - headA[2]) * segT,
  );
  const blendPose = (aPose: [number, number, number] | undefined, bPose: [number, number, number] | undefined, target: Euler) => {
    const from = aPose ?? [0, 0, 0];
    const to = bPose ?? from;
    target.set(
      from[0] + (to[0] - from[0]) * segT,
      from[1] + (to[1] - from[1]) * segT,
      from[2] + (to[2] - from[2]) * segT,
    );
  };
  out.hasTorsoPose = Boolean(a.torsoRotation || b.torsoRotation);
  out.hasLeftArmPose = Boolean(a.leftArmRotation || b.leftArmRotation);
  out.hasRightArmPose = Boolean(a.rightArmRotation || b.rightArmRotation);
  out.hasLeftForearmPose = Boolean(a.leftForearmRotation || b.leftForearmRotation);
  out.hasRightForearmPose = Boolean(a.rightForearmRotation || b.rightForearmRotation);
  out.hasBodyPose = out.hasTorsoPose || out.hasLeftArmPose || out.hasRightArmPose || out.hasLeftForearmPose || out.hasRightForearmPose;
  blendPose(a.torsoRotation, b.torsoRotation, out.torsoRotation);
  blendPose(a.leftArmRotation, b.leftArmRotation, out.leftArmRotation);
  blendPose(a.rightArmRotation, b.rightArmRotation, out.rightArmRotation);
  blendPose(a.leftForearmRotation, b.leftForearmRotation, out.leftForearmRotation);
  blendPose(a.rightForearmRotation, b.rightForearmRotation, out.rightForearmRotation);
}

function applyActorKeyframe(
  key: CinematicActorKeyframe,
  anchor: Vector3,
  out: CinematicTimelineActorFrame,
): void {
  out.position.set(
    anchor.x + key.position[0],
    anchor.y + key.position[1],
    anchor.z + key.position[2],
  );
  if (key.rotation) {
    out.rotation.set(key.rotation[0], key.rotation[1], key.rotation[2]);
  } else {
    out.rotation.set(0, 0, 0);
  }
  out.facingY = key.facingY ?? key.rotation?.[1] ?? 0;
  const head = key.headRotation ?? [0, 0, 0];
  out.headRotation.set(head[0], head[1], head[2]);
  const torso = key.torsoRotation ?? [0, 0, 0];
  const leftArm = key.leftArmRotation ?? [0, 0, 0];
  const rightArm = key.rightArmRotation ?? [0, 0, 0];
  const leftForearm = key.leftForearmRotation ?? [0, 0, 0];
  const rightForearm = key.rightForearmRotation ?? [0, 0, 0];
  out.torsoRotation.set(torso[0], torso[1], torso[2]);
  out.leftArmRotation.set(leftArm[0], leftArm[1], leftArm[2]);
  out.rightArmRotation.set(rightArm[0], rightArm[1], rightArm[2]);
  out.leftForearmRotation.set(leftForearm[0], leftForearm[1], leftForearm[2]);
  out.rightForearmRotation.set(rightForearm[0], rightForearm[1], rightForearm[2]);
  out.hasTorsoPose = Boolean(key.torsoRotation);
  out.hasLeftArmPose = Boolean(key.leftArmRotation);
  out.hasRightArmPose = Boolean(key.rightArmRotation);
  out.hasLeftForearmPose = Boolean(key.leftForearmRotation);
  out.hasRightForearmPose = Boolean(key.rightForearmRotation);
  out.hasBodyPose = out.hasTorsoPose || out.hasLeftArmPose || out.hasRightArmPose || out.hasLeftForearmPose || out.hasRightForearmPose;
}

function resolveActorFrame(
  motion: CinematicActorMotion,
  localT: number,
  anchor: Vector3,
): CinematicTimelineActorFrame | null {
  switch (motion.mode) {
    case 'none':
      return null;
    case 'root_motion':
      return {
        clip: motion.clip,
        position: anchor.clone(),
        rotation: new Euler(0, 0, 0),
        facingY: 0,
        headRotation: new Euler(),
        torsoRotation: new Euler(),
        leftArmRotation: new Euler(),
        rightArmRotation: new Euler(),
        leftForearmRotation: new Euler(),
        rightForearmRotation: new Euler(),
        hasBodyPose: false,
        hasTorsoPose: false,
        hasLeftArmPose: false,
        hasRightArmPose: false,
        hasLeftForearmPose: false,
        hasRightForearmPose: false,
      };
    case 'in_place': {
      const frame: CinematicTimelineActorFrame = {
        clip: motion.clip,
        position: new Vector3(),
        rotation: new Euler(),
        facingY: 0,
        headRotation: new Euler(),
        torsoRotation: new Euler(),
        leftArmRotation: new Euler(),
        rightArmRotation: new Euler(),
        leftForearmRotation: new Euler(),
        rightForearmRotation: new Euler(),
        hasBodyPose: false,
        hasTorsoPose: false,
        hasLeftArmPose: false,
        hasRightArmPose: false,
        hasLeftForearmPose: false,
        hasRightForearmPose: false,
      };
      sampleActorKeyframes(motion, localT, anchor, frame);
      return frame;
    }
    default: {
      const _exhaustive: never = motion;
      return _exhaustive;
    }
  }
}

export function createCinematicTimelineState(
  def: CinematicTimelineDef,
  options: CinematicTimelineRuntimeOptions = {},
): CinematicTimelineState {
  const anchor = new Vector3(...(options.anchor ?? def.anchor?.position ?? [0, 0, 0]));
  return {
    def,
    elapsed: 0,
    phaseIndex: 0,
    isPlaying: false,
    isComplete: false,
    anchor,
    npcId: options.npcId ?? def.anchor?.npcId,
    skipMotion: options.skipMotion ?? false,
    prevCamera: {
      position: new Vector3(),
      lookAt: new Vector3(0, 1, 0),
      fov: 54,
    },
    phaseCameraStart: {
      position: new Vector3(),
      lookAt: new Vector3(0, 1, -1),
      fov: 54,
    },
    cameraPhaseIndex: -1,
    handoffCaptured: false,
    lastOverlayPhaseId: null,
  };
}

export function startCinematicTimelineState(state: CinematicTimelineState): void {
  state.elapsed = 0;
  state.phaseIndex = 0;
  state.isPlaying = true;
  state.isComplete = false;
  state.handoffCaptured = false;
  state.cameraPhaseIndex = -1;
  state.lastOverlayPhaseId = null;
}

export function skipCinematicTimelineState(state: CinematicTimelineState): void {
  const total = state.def.phases.reduce((sum, p) => sum + p.duration, 0);
  state.elapsed = total;
  state.phaseIndex = Math.max(0, state.def.phases.length - 1);
  state.isPlaying = false;
  state.isComplete = true;
}

export function getCinematicTimelineTotalDuration(def: CinematicTimelineDef): number {
  return def.phases.reduce((sum, phase) => sum + phase.duration, 0);
}

function findPhaseAtElapsed(
  phases: CinematicTimelinePhase[],
  elapsed: number,
): { index: number; localT: number; phaseStart: number } {
  let acc = 0;
  for (let i = 0; i < phases.length; i++) {
    const phase = phases[i];
    if (elapsed < acc + phase.duration) {
      // Clamp localT to [0, 1] to prevent floating-point micro-jumps at phase boundaries
      const rawT = (elapsed - acc) / phase.duration;
      return { index: i, localT: Math.max(0, Math.min(1, rawT)), phaseStart: acc };
    }
    acc += phase.duration;
  }
  const last = Math.max(0, phases.length - 1);
  return { index: last, localT: 1, phaseStart: acc - (phases[last]?.duration ?? 0) };
}

export function updateCinematicTimelineState(
  state: CinematicTimelineState,
  delta: number,
  cameraOut: PerspectiveCamera,
): CinematicTimelineUpdateResult | null {
  if (!state.isPlaying || state.isComplete) return null;

  const dt = Math.min(delta, 0.05);
  state.elapsed += dt;

  const { phases } = state.def;
  if (phases.length === 0) {
    state.isComplete = true;
    state.isPlaying = false;
    return null;
  }

  const total = getCinematicTimelineTotalDuration(state.def);
  if (state.elapsed >= total) {
    state.isComplete = true;
    state.isPlaying = false;
    state.elapsed = total;
  }

  const { index, localT } = findPhaseAtElapsed(phases, state.elapsed);
  state.phaseIndex = index;
  const phase = phases[index];

  // Capture the camera origin once per phase. Using prevCamera here caused
  // every frame to become the next frame's interpolation origin, producing
  // exponential easing and camera movement that never reached its authored
  // waypoint on time.
  if (state.cameraPhaseIndex !== index) {
    state.cameraPhaseIndex = index;
    state.phaseCameraStart.position.copy(cameraOut.position);
    cameraOut.getWorldDirection(_lookTarget);
    state.phaseCameraStart.lookAt.copy(cameraOut.position).add(_lookTarget);
    state.phaseCameraStart.fov = cameraOut.fov;
  }

  const cameraFrame: CinematicTimelineCameraFrame = {
    position: cameraOut.position,
    lookAt: _lookTarget,
    fov: cameraOut.fov,
  };

  const camSpec = resolvePhaseCamera(phase, state.anchor, state.phaseCameraStart);
  const isHandoff = phase.camera.mode === 'handoff';

  if (isHandoff) {
    if (!state.handoffCaptured) {
      state.handoffCaptured = true;
      _handoffFrom.position.copy(cameraOut.position);
      cameraOut.getWorldDirection(_lookTarget);
      _handoffFrom.lookAt.copy(cameraOut.position).add(_lookTarget);
      _handoffFrom.fov = cameraOut.fov;
    }
    const targetWaypoint = waypointFromData(camSpec.handoffTarget!, state.anchor);
    // applyHandoffCamera also owns its easing curve; pass normalized time.
    applyHandoffCamera(
      localT,
      _handoffFrom.position,
      _handoffFrom.lookAt,
      _handoffFrom.fov,
      cameraOut,
      { position: targetWaypoint.position, lookAt: targetWaypoint.lookAt, fov: targetWaypoint.fov },
      state.def.id === 'intro_wakeup',
    );
    cameraFrame.position.copy(cameraOut.position);
    cameraOut.getWorldDirection(_lookTarget);
    cameraFrame.lookAt.copy(cameraOut.position).add(_lookTarget);
    cameraFrame.fov = cameraOut.fov;
  } else if (camSpec.to) {
    // lerpWakeCamera owns the easing curve. Passing an already-eased
    // value here applied easeInOutCubic twice and made every camera move
    // crawl at the beginning/end of a shot.
    cameraFrame.fov = lerpWakeCamera(
      camSpec.from.position,
      camSpec.from.lookAt,
      camSpec.from.fov,
      camSpec.to,
      localT,
      cameraOut.position,
      _lookTarget,
      state.def.id === 'intro_wakeup',
    );
    cameraFrame.position.copy(cameraOut.position);
    cameraFrame.lookAt.copy(_lookTarget);
    cameraOut.lookAt(_lookTarget);
    cameraOut.updateProjectionMatrix();
  } else {
    cameraOut.position.copy(camSpec.from.position);
    cameraOut.lookAt(camSpec.from.lookAt);
    cameraOut.fov = camSpec.from.fov;
    cameraOut.updateProjectionMatrix();
    cameraFrame.position.copy(camSpec.from.position);
    cameraFrame.lookAt.copy(camSpec.from.lookAt);
    cameraFrame.fov = camSpec.from.fov;
  }

  state.prevCamera.position.copy(cameraFrame.position);
  state.prevCamera.lookAt.copy(cameraFrame.lookAt);
  state.prevCamera.fov = cameraFrame.fov;

  const actor = resolveActorFrame(phase.actor, localT, state.anchor);

  let overlay: CinematicOverlayConfig | null = null;
  if (phase.overlay && state.lastOverlayPhaseId !== phase.id) {
    overlay = phase.overlay;
    state.lastOverlayPhaseId = phase.id;
  }

  return {
    phaseId: phase.id,
    phaseIndex: index,
    phaseLocalT: localT,
    camera: cameraFrame,
    actor,
    overlay,
    isComplete: state.isComplete,
    isHandoff,
  };
}

export function setCinematicTimelineAnchor(
  state: CinematicTimelineState,
  anchor: Vector3,
): void {
  state.anchor.copy(anchor);
}
