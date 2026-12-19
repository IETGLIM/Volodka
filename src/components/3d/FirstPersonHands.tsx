import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import { PLAYER_SIM_DELTA_MAX } from '@/engine/player/playerOwnership';
import { useGLTF } from '@react-three/drei';
import {
  AnimationAction,
  Group,
  LoopOnce,
  MathUtils,
  Mesh,
  SkinnedMesh,
} from 'three';
import { usePlayerPresentationState } from '@/store/selectors';
import { shouldUseFirstPersonHands } from '@/engine/camera/cinematicPresentation';
import { isEffectiveReducedMotion } from '@/engine/accessibility/accessibilitySettings';
import { eventBus } from '@/engine/EventBus';
import { extendGltfLoader } from '@/engine/assets/gltfPipeline';
import {
  scheduleGltfPreload,
  GltfPreloadPriority,
} from '@/engine/assets/gltfPreloadScheduler';
import { useSkinnedGltfClone } from '@/hooks/useSkinnedGltfClone';
import { pickPlayerClipAction, PLAYER_IDLE_CLIP_NAMES } from '@/engine/player/playerClipResolution';
import { FPS_ARMS_URL } from '@/config/fpsArmsUrl';
import { resolveFpsArmClipName, resolveFpsArmsPresentation } from '@/engine/player/fpsArmsPresentation';

const extendLoader = extendGltfLoader as unknown as NonNullable<Parameters<typeof useGLTF>[3]>;

// First-person view is a supported exploration mode. Load its small CC0 viewmodel
// during idle time so switching perspectives does not reveal an empty frame.
scheduleGltfPreload(
  FPS_ARMS_URL,
  () => useGLTF.preload(FPS_ARMS_URL, true, true, extendLoader),
  GltfPreloadPriority.Normal,
);

interface FirstPersonHandsProps {
  moveBlendRef?: MutableRefObject<number>;
}

interface FirstPersonHandsInnerProps extends FirstPersonHandsProps {
  inCombat: boolean;
}

function findAction(
  actions: Record<string, AnimationAction>,
  pattern: RegExp,
): AnimationAction | null {
  return Object.entries(actions).find(([name]) => pattern.test(name))?.[1] ?? null;
}

function FirstPersonHandsInner({ moveBlendRef, inCombat }: FirstPersonHandsInnerProps) {
  const rigRef = useRef<Group>(null);
  const armsMountRef = useRef<Group>(null);
  const alignmentRef = useRef<Group>(null);
  const bobPhaseRef = useRef(0);
  const combatLungeRef = useRef(0);
  const combatGuardRef = useRef(inCombat ? 1 : 0);
  const idleActionRef = useRef<AnimationAction | null>(null);
  const guardActionRef = useRef<AnimationAction | null>(null);
  const attackActionRef = useRef<AnimationAction | null>(null);
  const pushActionRef = useRef<AnimationAction | null>(null);
  const grabActionRef = useRef<AnimationAction | null>(null);
  const oneShotActionRef = useRef<AnimationAction | null>(null);

  const gltf = useGLTF(FPS_ARMS_URL, true, true, extendLoader);
  const { scene, mixer } = useSkinnedGltfClone(gltf.scene, gltf.animations, { castShadow: false });

  const presentation = useMemo(() => resolveFpsArmsPresentation(scene), [scene]);

  useEffect(() => {
    scene.traverse((object) => {
      if (object instanceof Mesh || object instanceof SkinnedMesh) {
        object.visible = !presentation.proceduralOnly;
      }
    });
  }, [scene, presentation.proceduralOnly]);

  // The CC0 arms asset includes its own camera marker. Align that marker to the
  // live game camera instead of guessing offsets from the model's authoring origin.
  useLayoutEffect(() => {
    const alignment = alignmentRef.current;
    if (!alignment) return;
    scene.updateWorldMatrix(true, true);
    const cameraMarker = scene.getObjectByName('camera');
    if (!cameraMarker) {
      alignment.position.set(0, -0.2, -0.34);
      alignment.rotation.set(0, 0, 0);
      alignment.scale.set(1, 1, 1);
      return;
    }
    cameraMarker.updateWorldMatrix(true, false);
    cameraMarker.matrixWorld.clone().invert().decompose(
      alignment.position,
      alignment.quaternion,
      alignment.scale,
    );
  }, [scene]);

  const actions = useMemo(() => {
    if (!mixer || presentation.proceduralOnly) return null;
    const record: Record<string, AnimationAction> = {};
    for (const clip of gltf.animations) {
      record[clip.name] = mixer.clipAction(clip);
    }
    return record;
  }, [mixer, gltf.animations, presentation.proceduralOnly]);

  useEffect(() => {
    if (!actions) {
      idleActionRef.current = null;
      guardActionRef.current = null;
      attackActionRef.current = null;
      pushActionRef.current = null;
      grabActionRef.current = null;
      oneShotActionRef.current = null;
      return;
    }

    const idle = pickPlayerClipAction(actions, [...PLAYER_IDLE_CLIP_NAMES, 'Relax', 'Rest'])
      ?? findAction(actions, /relax|rest|idle/i);
    idleActionRef.current = idle;
    guardActionRef.current = findAction(actions, /guard/i);
    // Prefer explicitly authored right-hand clips. A loose fallback previously
    // matched Jab.L / Push.L / Grab.L first because those clips appear earlier.
    const pickSideAction = (preferred: string, fallback: RegExp) => {
      const name = resolveFpsArmClipName(Object.keys(actions), preferred, fallback);
      return name ? actions[name] ?? null : null;
    };
    attackActionRef.current = pickSideAction('Jab.R', /jab/i);
    pushActionRef.current = pickSideAction('Push.R', /push/i);
    grabActionRef.current = pickSideAction('Grab.R', /grab/i);
    idle?.reset().fadeIn(0.2).play();

    if (inCombat && guardActionRef.current) {
      idle?.fadeOut(0.12);
      guardActionRef.current.reset().fadeIn(0.12).play();
    }
  }, [actions, inCombat]);

  const playOneShot = useCallback((action: AnimationAction | null) => {
    if (!action) return;
    oneShotActionRef.current?.fadeOut(0.06);
    idleActionRef.current?.fadeOut(0.08);
    guardActionRef.current?.fadeOut(0.08);
    action.reset();
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.fadeIn(0.08).play();
    oneShotActionRef.current = action;
  }, []);

  useEffect(() => {
    const scope = eventBus.createScope();
    scope.on('interact:press', () => {
      playOneShot(grabActionRef.current);
    });
    scope.on('combat:start', () => {
      combatGuardRef.current = 1;
      idleActionRef.current?.fadeOut(0.12);
      guardActionRef.current?.reset().fadeIn(0.12).play();
    });
    scope.on('combat:end', () => {
      combatGuardRef.current = 0;
      guardActionRef.current?.fadeOut(0.12);
      idleActionRef.current?.reset().fadeIn(0.16).play();
    });
    scope.on('combat:action', ({ action }) => {
      if (action === 'attack') playOneShot(attackActionRef.current);
      if (action === 'poem_power') playOneShot(pushActionRef.current ?? attackActionRef.current);
      if (action === 'defend') {
        idleActionRef.current?.fadeOut(0.12);
        guardActionRef.current?.reset().fadeIn(0.12).play();
      }
    });
    scope.on('combat:hit', ({ isPlayerHit }) => {
      if (isPlayerHit) {
        combatLungeRef.current = -0.55;
        playOneShot(pushActionRef.current);
      }
    });
    return () => scope.dispose();
  }, [playOneShot]);

  useEffect(() => {
    if (inCombat) {
      combatGuardRef.current = 1;
      idleActionRef.current?.fadeOut(0.12);
      guardActionRef.current?.reset().fadeIn(0.12).play();
    } else {
      combatGuardRef.current = 0;
      guardActionRef.current?.fadeOut(0.12);
      idleActionRef.current?.reset().fadeIn(0.16).play();
    }
  }, [inCombat, actions]);

  useFrameTick('player', ({ state, delta }) => {
    const rig = rigRef.current;
    const mount = armsMountRef.current;
    if (!rig || !mount) return;

    rig.position.copy(state.camera.position);
    rig.quaternion.copy(state.camera.quaternion);

    const reducedMotion = isEffectiveReducedMotion();
    const move = reducedMotion ? 0 : MathUtils.clamp(moveBlendRef?.current ?? 0, 0, 1);
    if (!reducedMotion) bobPhaseRef.current += delta * (2.1 + move * 8.2);

    if (combatLungeRef.current > 0) {
      combatLungeRef.current = Math.max(0, combatLungeRef.current - delta * 5.5);
    } else if (combatLungeRef.current < 0) {
      combatLungeRef.current = Math.min(0, combatLungeRef.current + delta * 4);
    }

    const guard = combatGuardRef.current;
    const bob = bobPhaseRef.current;
    const lunge = combatLungeRef.current;

    // The model's camera marker is aligned to the game camera; these small
    // offsets add body-weighted locomotion without moving the viewmodel off-axis.
    mount.position.set(
      Math.sin(bob * 0.55) * 0.012 * move * (1 - guard * 0.8),
      Math.sin(bob) * 0.009 * move * (1 - guard * 0.8) + lunge * 0.025 - guard * 0.015,
      -0.28 + lunge * 0.09 - guard * 0.025,
    );
    mount.rotation.set(
      Math.sin(bob * 0.4) * 0.018 * move - lunge * 0.18 - guard * 0.08,
      lunge * 0.045,
      Math.sin(bob * 0.5) * 0.012 * move + guard * 0.025,
    );

    const oneShot = oneShotActionRef.current;
    if (oneShot && !oneShot.isRunning()) {
      oneShot.fadeOut(0.08);
      oneShotActionRef.current = null;
      if (guard > 0.5) guardActionRef.current?.reset().fadeIn(0.12).play();
      else idleActionRef.current?.reset().fadeIn(0.12).play();
    }

    if (mixer && !presentation.proceduralOnly) mixer.update(delta);
  }, { maxDelta: PLAYER_SIM_DELTA_MAX });

  return (
    <group ref={rigRef}>
      <group ref={armsMountRef}>
        <group ref={alignmentRef}>
          <primitive object={scene} />
        </group>
      </group>
    </group>
  );
}

export function FirstPersonHands({ moveBlendRef }: FirstPersonHandsProps) {
  const { activeCutsceneId, gameMode } = usePlayerPresentationState();
  // The shared policy is authoritative in both exploration and combat:
  // never leave the FPS viewmodel mounted after switching back to third person.
  const showHands = shouldUseFirstPersonHands(gameMode, activeCutsceneId);

  if (!showHands) return null;

  return (
    <Suspense fallback={null}>
      <FirstPersonHandsInner moveBlendRef={moveBlendRef} inCombat={gameMode === 'combat'} />
    </Suspense>
  );
}
