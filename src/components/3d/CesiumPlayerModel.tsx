import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import { useGLTF } from '@react-three/drei';
import { AnimationAction, Group, MathUtils } from 'three';
import { getPlayerVolodkaModelUrl } from '@/config/playerModelUrl';
import { publicAsset } from '@/config/publicAssetPath';
import { extendGltfLoader } from '@/engine/assets/gltfPipeline';
import { fitCharacterGltf, measureCharacterGltfBounds } from '@/engine/assets/gltfScale';
import { usePlayerLocomotionController } from '@/engine/player/usePlayerLocomotionController';
import { PLAYER_SIM_DELTA_MAX } from '@/engine/player/playerOwnership';
import { deplasticizeCharacterMaterials } from '@/engine/graphics/materials/deplasticizeCharacterMaterials';
import { useMixamoAnimationClips } from '@/hooks/useMixamoAnimationClips';
import { useSkinnedGltfClone } from '@/hooks/useSkinnedGltfClone';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';
import { isAssetEffectiveShipped } from '@/config/assetManifest';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import type { ProceduralPlayerModelProps } from './useProceduralPlayerAnimation';
import { ProceduralPlayerModelLite } from './ProceduralPlayerModelLite';
import { ProceduralAviatorGlasses } from './sceneVisuals/volodkaRoom/AviatorGlasses';
import { eventBus } from '@/engine/EventBus';

import { devLog } from '@/shared/utils/devLog';
const extendLoader = extendGltfLoader as unknown as NonNullable<Parameters<typeof useGLTF>[3]>;
const PLAYER_MODEL_URL = getPlayerVolodkaModelUrl();
/** True when the Volodka hero GLB is actually present on disk. When false,
 *  we skip useGLTF entirely and render the procedural lite model permanently —
 *  this avoids 404 → thrown error → RecoveryScreen on deployments without
 *  the models/ directory (e.g. local dev after a sparse checkout). */
const PLAYER_MODEL_SHIPPED = isAssetEffectiveShipped('player_volodka');
if (PLAYER_MODEL_SHIPPED) {
  useGLTF.preload(PLAYER_MODEL_URL, true, true, extendLoader);
}

const ANIMATIONS_BASE = publicAsset('/models/animations');
/** Critical clips only — talking/working deferred to cut load hitch on New Game wake. */
const PLAYER_CRITICAL_ANIM_URLS = [
  `${ANIMATIONS_BASE}/idle.glb`,
  `${ANIMATIONS_BASE}/walking.glb`,
  `${ANIMATIONS_BASE}/sitting.glb`,
  `${ANIMATIONS_BASE}/sleeping.glb`,
];
const PLAYER_DEFERRED_ANIM_URLS = [
  `${ANIMATIONS_BASE}/talking.glb`,
  `${ANIMATIONS_BASE}/working.glb`,
];
if (typeof window !== 'undefined' && PLAYER_MODEL_SHIPPED) {
  for (const url of PLAYER_CRITICAL_ANIM_URLS) {
    useGLTF.preload(url, true, true, extendLoader);
  }
  // Defer secondary clips off the first wake frame.
  queueMicrotask(() => {
    for (const url of PLAYER_DEFERRED_ANIM_URLS) {
      useGLTF.preload(url, true, true, extendLoader);
    }
  });
}

/**
 * Yaw for the avatar model. The Volodka hero GLB and procedural lite both face
 * +Z at rotation.y = 0. Movement / camera write `livePlayerRotationRef` as
 * `atan2(moveDir.x, moveDir.z)` — the world yaw that aims +Z toward the move
 * direction. Do NOT add π here: that double-flipped the GLB vs ProceduralLite
 * and made WASD look like moonwalking (спиной).
 */
const FORWARD_OFFSET = 0;

interface Fit {
  scale: number;
  rotX: number;
  y: number;
}

interface CesiumPlayerModelInnerProps extends ProceduralPlayerModelProps {
  /** Film callers may wait until this named clip is registered, not just until the mesh streams. */
  requiredAnimation?: string;
  headRotationRef?: MutableRefObject<[number, number, number]>;
  torsoRotationRef?: MutableRefObject<[number, number, number] | null>;
  leftArmRotationRef?: MutableRefObject<[number, number, number] | null>;
  rightArmRotationRef?: MutableRefObject<[number, number, number] | null>;
  leftForearmRotationRef?: MutableRefObject<[number, number, number] | null>;
  rightForearmRotationRef?: MutableRefObject<[number, number, number] | null>;
  onReadyChange?: (ready: boolean) => void;
}

function CesiumPlayerModelInner({
  modelScale,
  currentAnimRef,
  currentHSpeedRef,
  rotationRef,
  onReadyChange,
  requiredAnimation,
  hideGlasses = false,
  headRotationRef,
  torsoRotationRef,
  leftArmRotationRef,
  rightArmRotationRef,
  leftForearmRotationRef,
  rightForearmRotationRef,
}: CesiumPlayerModelInnerProps) {
  const { preset } = useGraphicsQuality();
  const gltf = useGLTF(PLAYER_MODEL_URL, true, true, extendLoader);
  const { scene, mixer, ready } = useSkinnedGltfClone(gltf.scene, gltf.animations, {
    castShadow: preset.shadows,
  });
  const yawRef = useRef<Group>(null);
  const [fit, setFit] = useState<Fit>({ scale: 1, rotX: 0, y: 0 });

  useLayoutEffect(() => {
    const bounds = measureCharacterGltfBounds(scene);
    const { scale, rotX, footY } = fitCharacterGltf(bounds, {
      scaleMultiplier: modelScale,
    });

    if (import.meta.env.DEV) {
      devLog('[CesiumPlayerModel] fit:', {
        scale: scale.toFixed(3),
        rotX: rotX.toFixed(3),
        footY: footY.toFixed(3),
        boundsSize: bounds.size.toArray().map((v: number) => v.toFixed(3)),
        boundsMin: bounds.min.toArray().map((v: number) => v.toFixed(3)),
        boundsMax: bounds.max.toArray().map((v: number) => v.toFixed(3)),
        modelScale,
      });
    }

    const safeScale = scale > 0.3 && scale < 3.0 ? scale : 1.0;
    const safeFootY = Number.isFinite(footY) ? footY : 0;
    setFit({ scale: safeScale, rotX, y: safeFootY });
  }, [scene, modelScale]);

  useLayoutEffect(() => {
    deplasticizeCharacterMaterials(scene, {
      envMapIntensity: 0.58,
      minRoughness: 0.6,
      roughnessMul: 1.32,
      maxMetalness: 0.16,
    });
  }, [scene]);

  const embeddedActions = useMemo(() => {
    if (!mixer) return null;
    const record: Record<string, AnimationAction> = {};
    for (const clip of gltf.animations) {
      record[clip.name] = mixer.clipAction(clip, scene);
    }
    return record;
  }, [mixer, gltf.animations, scene]);

  const mixamoActions = useMixamoAnimationClips(mixer, scene, embeddedActions);
  const actions = mixamoActions ?? embeddedActions;
  const requiredAnimationReady = !requiredAnimation || Boolean(actions?.[requiredAnimation]);

  useEffect(() => {
    onReadyChange?.(ready && requiredAnimationReady);
  }, [ready, requiredAnimationReady, onReadyChange]);

  usePlayerLocomotionController({
    mixer: ready ? mixer : null,
    root: scene,
    animations: gltf.animations,
    actions,
    currentAnimRef,
    currentHSpeedRef,
  });

  useFrameTick('player', ({ delta, state }) => {
    if (!ready) return;
    const frameDelta = Math.min(Math.max(delta, 0), PLAYER_SIM_DELTA_MAX);
    const elapsedSeconds = state.clock.elapsedTime;
    if (yawRef.current) yawRef.current.rotation.y = rotationRef.current + FORWARD_OFFSET;

    // AAA Phase B: cinematic body lean + stride sway + torso breathing when sprinting
    // Forward pitch + rhythmic side-to-side + vertical squash for ultra-rich weight transfer.
    // Perfectly synced to locomotion timescale, camera bob, and footstep cadence.
    // HARDER NUCLEAR for хм, и: more extreme lean/sway/squash/arm/hip
    const hSpeed = currentHSpeedRef?.current ?? 0;
    const leanT = Math.min(1, Math.max(0, (hSpeed - 4) / 3));
    // Session 13 (ramp-tame): forward body lean ~6.3° max (was 0.385rad / 22° — extreme).
    const bodyLean = -0.11 * leanT;
    const bodyGroup = yawRef.current?.children?.[0] as Group | undefined;
    if (bodyGroup) {
      const targetLean = leanT > 0.05 ? bodyLean : 0;
      bodyGroup.rotation.x = MathUtils.damp(bodyGroup.rotation.x || 0, targetLean, 8, frameDelta);

      // Rhythmic side sway (figure-8 gait) — matches camera lateral bob phase
      const swayPhase = ((elapsedSeconds * 1000 / 180) % (Math.PI * 2)); // ~same frequency as bob
      // Session 13 (ramp-tame): side sway ~2° max (was 0.085rad / 4.9°).
      const sideSway = Math.sin(swayPhase) * 0.035 * leanT;
      bodyGroup.rotation.z = MathUtils.damp(bodyGroup.rotation.z || 0, sideSway, 10, frameDelta);

      // AAA Phase B: micro vertical compression on heavy sprint steps (weight pressing down)
      // Gives delicious "grounded" feel — the body squats slightly into each stride.
      // Session 13 (ramp-tame): vertical compression ~5% max (was 27.5% — avatar shrank to 72.5% height during sprint).
      const compression = 1 - (leanT * 0.05);
      const landingSquash = landingSquashRef.current;
      const targetScaleY = compression * (1 - landingSquash);
      const targetScaleXZ = (1 + leanT * 0.032) * (1 + landingSquash * 0.72);
      bodyGroup.scale.y = MathUtils.damp(bodyGroup.scale.y || 1, targetScaleY, 12, frameDelta);
      bodyGroup.scale.x = MathUtils.damp(bodyGroup.scale.x || 1, targetScaleXZ, 12, frameDelta);
      bodyGroup.scale.z = bodyGroup.scale.x;

      // Subtle torso breathing / head bob on the upper body (idle + sprint)
      const breath = Math.sin(elapsedSeconds * 1000 / 420) * 0.013 * (1 + leanT * 0.9);
      bodyGroup.position.y = MathUtils.damp(bodyGroup.position.y || 0, breath, 12, frameDelta);

      // Cinematic upper-body pose overrides are blended over the active body clip.
      const cinematicTorso = torsoRotationRef?.current;
      if (cinematicTorso) {
        bodyGroup.rotation.x = MathUtils.lerp(bodyGroup.rotation.x || 0, cinematicTorso[0], 0.22);
        bodyGroup.rotation.y = MathUtils.lerp(bodyGroup.rotation.y || 0, cinematicTorso[1], 0.22);
        bodyGroup.rotation.z = MathUtils.lerp(bodyGroup.rotation.z || 0, cinematicTorso[2], 0.22);
      }

      // AAA Phase B: dynamic arm swing + shoulder roll + head lean (very visible cinematic weight)
      // Scales perfectly with speed + matches footstep cadence. HARDER
      const swingPhase = ((elapsedSeconds * 1000 / 165) % (Math.PI * 2));
      // Session 13 (ramp-tame): arm swing amplitude ~0.35rad / 20° (was 1.45rad / 83°).
      const swingAmp = leanT * 0.35;
      const armSwing = Math.sin(swingPhase) * swingAmp;
      const shoulderRoll = Math.cos(swingPhase * 0.5) * swingAmp * 1.35;

      // Apply to left/right shoulders (common Mixamo bone names)
      const leftShoulder = bodyGroup.getObjectByName?.('mixamorigLeftArm') || bodyGroup.getObjectByName?.('LeftArm') || bodyGroup.getObjectByName?.('mixamorigLeftShoulder') || bodyGroup.getObjectByName?.('LeftShoulder');
      const rightShoulder = bodyGroup.getObjectByName?.('mixamorigRightArm') || bodyGroup.getObjectByName?.('RightArm') || bodyGroup.getObjectByName?.('mixamorigRightShoulder') || bodyGroup.getObjectByName?.('RightShoulder');

      // Session 13 (ramp-tame): shoulder rotation multiplier 1.1 (was 1.55 → 129°).
      // Do not write to animated bones while idle or during authored clips.
      // The mixer owns sleeping/sitting/working poses; procedural overrides are
      // only layered while moving or when a cinematic keyframe explicitly asks.
      const leftPose = leftArmRotationRef?.current;
      const rightPose = rightArmRotationRef?.current;
      if (leftShoulder && (leanT > 0.05 || leftPose)) {
        leftShoulder.rotation.set(
          MathUtils.lerp(leftShoulder.rotation.x || 0, leftPose?.[0] ?? 0, 0.22),
          MathUtils.lerp(leftShoulder.rotation.y || 0, leftPose?.[1] ?? 0, 0.22),
          MathUtils.lerp(leftShoulder.rotation.z || 0, leftPose?.[2] ?? armSwing * 1.1, 0.28),
        );
      }
      if (rightShoulder && (leanT > 0.05 || rightPose)) {
        rightShoulder.rotation.set(
          MathUtils.lerp(rightShoulder.rotation.x || 0, rightPose?.[0] ?? 0, 0.22),
          MathUtils.lerp(rightShoulder.rotation.y || 0, rightPose?.[1] ?? 0, 0.22),
          MathUtils.lerp(rightShoulder.rotation.z || 0, rightPose?.[2] ?? -armSwing * 1.1, 0.28),
        );
      }
      const leftForearm = bodyGroup.getObjectByName?.('mixamorigLeftForeArm') || bodyGroup.getObjectByName?.('LeftForeArm') || bodyGroup.getObjectByName?.('mixamorig:LeftForeArm');
      const rightForearm = bodyGroup.getObjectByName?.('mixamorigRightForeArm') || bodyGroup.getObjectByName?.('RightForeArm') || bodyGroup.getObjectByName?.('mixamorig:RightForeArm');
      const leftElbowPose = leftForearmRotationRef?.current;
      const rightElbowPose = rightForearmRotationRef?.current;
      if (leftForearm && leftElbowPose) leftForearm.rotation.set(MathUtils.lerp(leftForearm.rotation.x || 0, leftElbowPose[0], 0.22), MathUtils.lerp(leftForearm.rotation.y || 0, leftElbowPose[1], 0.22), MathUtils.lerp(leftForearm.rotation.z || 0, leftElbowPose[2], 0.22));
      if (rightForearm && rightElbowPose) rightForearm.rotation.set(MathUtils.lerp(rightForearm.rotation.x || 0, rightElbowPose[0], 0.22), MathUtils.lerp(rightForearm.rotation.y || 0, rightElbowPose[1], 0.22), MathUtils.lerp(rightForearm.rotation.z || 0, rightElbowPose[2], 0.22));

      // Locomotion sway is a fallback layer, not an unconditional write.
      // The previous unconditional assignment ran AFTER cinematicTorso above,
      // overwriting its Y rotation every frame. That made authored wake-up
      // turns/leans partly disappear even though the timeline supplied them.
      // Keep the procedural gait twist only when no cinematic torso pose owns
      // this channel; the cinematic value is already eased in the block above.
      if (!cinematicTorso) {
        bodyGroup.rotation.y = MathUtils.lerp(
          bodyGroup.rotation.y || 0,
          shoulderRoll * 0.35,
          0.25,
        );
      }

      // Head lean forward + slight bob on sprint (very filmic "looking into the run")
      const head = bodyGroup.getObjectByName?.('mixamorigHead') || bodyGroup.getObjectByName?.('Head') || bodyGroup.children.find(c => c.name.toLowerCase().includes('head'));
      const cinematicHead = headRotationRef?.current;
      if (head && (leanT > 0.05 || cinematicHead)) {
        // Preserve the clip's authored head motion unless a cinematic pose or
        // active locomotion explicitly layers a procedural adjustment.
        const headLean = -0.09 * leanT;
        const headBob = Math.sin(swingPhase * 1.8) * 0.055 * leanT;
        head.rotation.x = MathUtils.lerp(head.rotation.x || 0, cinematicHead?.[0] ?? (headLean + headBob), cinematicHead ? 0.24 : 0.32);
        if (cinematicHead) {
          head.rotation.y = MathUtils.lerp(head.rotation.y || 0, cinematicHead[1], 0.24);
          head.rotation.z = MathUtils.lerp(head.rotation.z || 0, cinematicHead[2], 0.24);
        }
      }

      // AAA Phase B: knee / hip drive — the body "drives" the legs forward on sprint
      // Very visible weight transfer and power. HARDER
      const hip = bodyGroup.getObjectByName?.('mixamorigHips') || bodyGroup.getObjectByName?.('Hips');
      if (hip && leanT > 0.05) {
        const hipDrive = Math.sin(swingPhase * 1.3) * 0.105 * leanT;
        hip.rotation.x = MathUtils.lerp(hip.rotation.x || 0, hipDrive, 0.3);
      }

      // AAA Phase B: hard brake recovery — torso pitches forward on stop, then settles
      // Feels like the character is fighting momentum. Very satisfying.
      if (window.__brakeRecovery && window.__brakeRecovery > 0) {
        // Session 13 (ramp-tame): brake pitch ~7° max (was 0.48rad / 27.5°).
        const brakePitch = window.__brakeRecovery * 0.12;
        bodyGroup.rotation.x = MathUtils.lerp(bodyGroup.rotation.x || 0, brakePitch, 0.45);
        window.__brakeRecovery = Math.max(0, window.__brakeRecovery - frameDelta * 4.1);
      }
      // Decay in the same writer that composes locomotion scale. This keeps
      // landing impact additive instead of letting a second tick reset scale.
      if (landingSquashRef.current > 0) {
        landingSquashRef.current *= Math.exp(-landingSquashDecayRef.current * frameDelta);
        if (landingSquashRef.current < 0.002) landingSquashRef.current = 0;
      }
    }
  }, {
    label: 'PlayerAvatarYaw',
    phase: 'pre_render',
    maxDelta: PLAYER_SIM_DELTA_MAX,
  });

  // Listen for hard brake to trigger torso pitch recovery
  useEffect(() => {
    const unsub = eventBus.on('player:hard_brake', () => {
      window.__brakeRecovery = 1.0;
    });
    return unsub;
  }, []);

  // Session 14 (closure-fix): landing squash state in refs so useEffect event
  // handlers and useFrameTick share the same mutable values across renders.
  // Previously `let` in component body — reset to 0 every render, so the frame
  // tick always read 0 (reactive landing squash was dead code). Now alive at
  // the sane Session 13 values (8% max squash).
  const landingSquashRef = useRef(0);
  const landingSquashDecayRef = useRef(0);

  useEffect(() => {
    const unsub = eventBus.on('player:landed', ({ impact }) => {
      const str = Math.min(1, Math.max(0.3, (impact || 0.7)));
      // Session 13 (ramp-tame): landing squash 8% max (was 32% — extreme).
      // Session 14 (closure-fix): now stored in refs — this reactive squash is ALIVE.
      landingSquashRef.current = str * 0.08;
      landingSquashDecayRef.current = 9.5;     // fast cinematic recovery
    });
    return unsub;
  }, []);

  // AAA Phase B: per-footstep micro impact squash (gives delicious rhythmic "thud" feeling while running)
  useEffect(() => {
    const unsub = eventBus.on('exploration:footstep', ({ speed, runWeight }: any) => {
      const rw = Math.max(0, Math.min(1, runWeight ?? (speed > 5.5 ? 1 : 0.4)));
      // Small rhythmic squash per step — stronger on sprint
      const stepSquash = rw * 0.036;
      landingSquashRef.current = Math.max(landingSquashRef.current, stepSquash);
      landingSquashDecayRef.current = 18; // quick recovery between steps
    });
    return unsub;
  }, []);



  // Stay mounted (invisible) while mixer warms — parent keeps lite silhouette.
  if (!ready) return null;

  // FIX S15-GLASSES-FLOAT: очки появлялись вися в воздухе перед лицом во время пролога,
  // потому что они были приаттачены к фиксированной позиции головы, а не к кости головы,
  // и во время sleeping анимации голова двигалась, а очки оставались.
  // Теперь скрываем очки во время sleeping/sitting в кровати, показываем только в idle/walk.
  const showGlasses = !hideGlasses && (() => {
    const clip = currentAnimRef.current?.toLowerCase() ?? '';
    // Скрываем во время сна и вставания с кровати
    if (clip.includes('sleep')) return false;
    // В сидячем положении за столом очки тоже не нужны — Володька без них за компом
    // Но оставляем в idle/walk
    return clip === 'idle' || clip === 'walk' || clip === 'run' || clip === 'talking';
  })();

  return (
    <group ref={yawRef}>
      <group
        rotation={[fit.rotX, 0, 0]}
        position={[0, fit.y, 0]}
        scale={[fit.scale, fit.scale, fit.scale]}
      >
        <primitive object={scene} />
        {/* Approx head height in character metres — GLB may lack a Head bone name. */}
        {showGlasses && (
          <group position={[0, 1.62, 0.08]} scale={1 / Math.max(fit.scale, 0.001)}>
            <ProceduralAviatorGlasses />
          </group>
        )}
      </group>
    </group>
  );
}

/** Cesium avatar with a lite procedural fallback while the GLB streams.
 *  Keeps the lite silhouette until the skinned clone is ready — avoids the
 *  mobile flash where Suspense resolves → null → GLB pop-in.
 *
 *  When the Volodka hero GLB is not shipped (PLAYER_MODEL_SHIPPED=false),
 *  we render the procedural lite model permanently and skip useGLTF entirely
 *  — this prevents 404 → thrown error → whole-tree crash on deployments that
 *  don't ship the models/ directory. An ErrorBoundary is still wrapped around
 *  the GLB path so any runtime GLB failure degrades gracefully to procedural.
 */
export function CesiumPlayerModel(props: ProceduralPlayerModelProps & {
  /** Optional cinematic gate: report readiness only after this action is registered. */
  requiredAnimation?: string;
  headRotationRef?: MutableRefObject<[number, number, number]>;
  torsoRotationRef?: MutableRefObject<[number, number, number] | null>;
  leftArmRotationRef?: MutableRefObject<[number, number, number] | null>;
  rightArmRotationRef?: MutableRefObject<[number, number, number] | null>;
  leftForearmRotationRef?: MutableRefObject<[number, number, number] | null>;
  rightForearmRotationRef?: MutableRefObject<[number, number, number] | null>;
  /** Notifies cinematic callers when the canonical skinned GLB is ready. */
  onModelReady?: (ready: boolean) => void;
  /** Suppress the unrelated procedural stand-in in authored cinematics. */
  hideProceduralFallback?: boolean;
}) {
  const { onModelReady } = props;
  const [glbReady, setGlbReady] = useState(false);
  useEffect(() => {
    onModelReady?.(glbReady);
  }, [glbReady, onModelReady]);

  if (!PLAYER_MODEL_SHIPPED) {
    return props.hideProceduralFallback ? null : (
      <group>
        <ProceduralPlayerModelLite {...props} />
      </group>
    );
  }

  return (
    <group>
      {!glbReady && !props.hideProceduralFallback && <ProceduralPlayerModelLite {...props} />}
      <ErrorBoundary
        name="cesium-player-model"
        fallback={props.hideProceduralFallback ? null : <ProceduralPlayerModelLite {...props} />}
      >
        <Suspense fallback={null}>
          <CesiumPlayerModelInner {...props} onReadyChange={setGlbReady} />
        </Suspense>
      </ErrorBoundary>
    </group>
  );
}
