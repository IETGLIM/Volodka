import { MathUtils } from 'three';
import { setPhysicsStepMs, shouldTrackFrameTiming } from '@/engine/frame/FrameBudgetRegistry';
import { sampleHeldVirtualControls } from '@/engine/VirtualInputHold';
import { getTouchLocomotionFactor } from '@/config/scenes';
import { getGameSnapshot } from '@/engine/GameActionDispatcher';
import { resolveMovementSpeedMultiplier } from '@/shared/perks/perkModifiers';
import { determineWeatherType, getWeatherEffect } from '@/data/weatherEffects';
import {
  logKccRecreateAttempt,
  notifyControlsDegraded,
  restoreKccMovementMode,
} from '@/engine/player/directMovementTelemetry';
import {
  nextKccHealthyFrameCount,
  shouldAttemptKccRecreate,
  shouldEnterKccDegraded,
  shouldRestoreKccFromHealthyFrames,
} from '@/engine/player/kccRecoveryState';
import {
  WALK_SPEED,
  RUN_SPEED,
  CROUCH_SPEED,
  BLOCK_SPEED,
  MAX_HORIZONTAL_SPEED,
  JUMP_FORCE,
  GRAVITY,
  ROTATION_SPEED,
  ROTATION_SPEED_REVERSAL,
  ROTATION_REVERSAL_THRESHOLD,
  SNAP_DISTANCE,
  BLOCKED_RATIO,
  COYOTE_TIME,
  JUMP_COOLDOWN,
  TERMINAL_VELOCITY,
  KCC_FAIL_FRAMES_BEFORE_DEGRADE,
  MAX_DIRECT_DISPLACEMENT,
  VARIABLE_JUMP_FALL_MULT,
  LANDING_SHAKE_MIN_VELOCITY,
  LANDING_SHAKE_INTENSITY,
  LANDING_SHAKE_DECAY,
  WALL_BUMP_SHAKE_INTENSITY,
  WALL_BUMP_SHAKE_DECAY,
  WALL_BUMP_COOLDOWN,
} from '@/engine/player/playerConstants';
import { lerpAngle, enforceFloor, clampHorizontalDisplacement } from '@/engine/player/playerMath';
import { sharedPlayerCrouchRef, sharedPlayerBlockRef, sharedCameraYawRef, sharedCameraFirstPersonRef } from '@/engine/PlayerRotationState';
import { isSprintAllowedByStamina, tickPlayerStamina } from '@/engine/player/playerStamina';
import { eventBus } from '@/engine/EventBus';
import {
  consumeRollRequest,
  getRollDirection,
  getRollElapsed,
  getRollSpeed,
  isPlayerRolling,
  tickPlayerRoll,
  tryStartRoll,
} from '@/engine/player/playerRoll';
import { triggerCameraShake } from '@/engine/camera/cameraShake';
import { triggerLandingFovDip } from '@/engine/camera/landingImpact';
import { computeKccMovementSubstepped } from '@/engine/player/physicsSubstep';
import {
  computeSlopeLocomotionScale,
  getAccessibilityLocomotionScale,
  resolveMovementIntent,
  updateMoveBlendRef,
} from '@/engine/player/playerLocomotionPresentation';
import { syncResolvedMovementScratch } from '@/engine/player/playerScratchSync';
import type { PlayerMovementDeps } from '@/engine/player/playerFrameTypes';
import { setCameraRelativeMovementBasis } from '@/engine/player/playerCameraBasis';

/* FIX (perf v4.22): погодный множитель скорости кэшируется по квантованному
 * ключу (флаг/сцена/час/интенсивность дождя). Раньше determineWeatherType +
 * getWeatherEffect вычислялись КАЖДЫЙ кадр на улице — стабильный расход в
 * горячем пути движения при почти неизменных входах (погода меняется редко,
 * час — раз в игровой час). */
let weatherSpeedCacheKey = '';
let weatherSpeedCacheValue = 1;

export interface PlayerMovementDebugSnapshot {
  dt: number;
  speed: number;
  locomotionScale: number;
  accessibilityScale: number;
  analogSpeedScale: number;
  perkSpeedMultiplier: number;
  weatherSpeedMultiplier: number;
  velocity: { x: number; y: number; z: number };
  desiredDisplacement: { x: number; y: number; z: number };
  actualDisplacement: { x: number; y: number; z: number };
  collisionCount: number;
  blockedByWall: boolean;
}

const captureMovementDebug = typeof window !== 'undefined'
  && (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost');
let lastMovementDebugSnapshot: PlayerMovementDebugSnapshot | null = null;

export function getPlayerMovementDebugSnapshot(): PlayerMovementDebugSnapshot | null {
  return lastMovementDebugSnapshot ? {
    ...lastMovementDebugSnapshot,
    velocity: { ...lastMovementDebugSnapshot.velocity },
    desiredDisplacement: { ...lastMovementDebugSnapshot.desiredDisplacement },
    actualDisplacement: { ...lastMovementDebugSnapshot.actualDisplacement },
  } : null;
}

function resolveWeatherSpeedMultiplier(
  weatherEnabled: boolean,
  rainIntensity: number,
  sceneId: string,
  timeOfDay: number | undefined,
): number {
  const hourKey = Math.floor(timeOfDay ?? 12);
  const rainKey = Math.round(rainIntensity * 10);
  const key = `${weatherEnabled ? 1 : 0}|${sceneId}|${hourKey}|${rainKey}`;
  if (key === weatherSpeedCacheKey) return weatherSpeedCacheValue;
  weatherSpeedCacheKey = key;
  try {
    const wt = determineWeatherType(weatherEnabled, rainIntensity, false, sceneId, timeOfDay ?? 12);
    weatherSpeedCacheValue = getWeatherEffect(wt).movementSpeed;
  } catch {
    /* store not ready */
    weatherSpeedCacheValue = 1;
  }
  return weatherSpeedCacheValue;
}

function applyDegradedMovement(deps: PlayerMovementDeps, onFlatGround: boolean): void {
  const scratch = deps.frameScratchRef.current;
  const rb = scratch.rb!;
  const vel = scratch.vel;
  const dt = scratch.dt;
  const groundY = scratch.groundY;

  const pos = rb.translation();
  const { dx, dz } = clampHorizontalDisplacement(vel.x * dt, vel.z * dt, MAX_DIRECT_DISPLACEMENT);

  // H1 fix: apply gravity in degraded mode so the player falls instead of floating
  // at constant velocity when the KCC fails while airborne.
  if (!onFlatGround) {
    vel.y += GRAVITY * dt;
    if (vel.y < TERMINAL_VELOCITY) vel.y = TERMINAL_VELOCITY;
  }

  const [sceneW, sceneD] = deps.config.size;
  const boundaryMargin = MAX_DIRECT_DISPLACEMENT;
  const halfW = sceneW / 2 - boundaryMargin;
  const halfD = sceneD / 2 - boundaryMargin;

  const newX = Math.max(-halfW, Math.min(halfW, pos.x + dx));
  const newZ = Math.max(-halfD, Math.min(halfD, pos.z + dz));
  const newY = onFlatGround ? pos.y : pos.y + vel.y * dt;

  const prevVelY = vel.y;
  rb.setTranslation({ x: newX, y: newY, z: newZ }, true);
  const floorEnforced = enforceFloor(rb, vel, groundY);
  const isGroundedNow = floorEnforced || onFlatGround;
  if (floorEnforced) {
    deps.isGroundedRef.current = true;
    deps.coyoteTimerRef.current = 0;
  } else if (!onFlatGround) {
    deps.isGroundedRef.current = false;
  }
  // Position publish is finalizePlayerFrame-only (post_physics).

  const hSpeed = Math.sqrt(vel.x * vel.x + vel.z * vel.z);
  updateMoveBlendRef(deps.moveBlendRef, hSpeed > 0.15 ? 1 : 0, dt);
  syncResolvedMovementScratch(deps, {
    isGroundedNow,
    onFlatGround: isGroundedNow && !scratch.airborneIntent,
    airborneIntent: scratch.airborneIntent,
    isMoving: hSpeed > 0.15,
    running: scratch.running,
    keyboardDrivesMove: scratch.keyboardDrivesMove,
    blockedByWall: false,
    prevVelY,
  });
}

function tryRecoverKcc(deps: PlayerMovementDeps, reason: string): boolean {
  const collider = deps.capsuleColliderRef.current;
  let controller = deps.controllerRef.current;
  if (collider && controller) return true;

  if (!shouldAttemptKccRecreate(deps.directMovementTelemetry.recreateAttemptsRef.current)) {
    return false;
  }

  logKccRecreateAttempt(deps.directMovementTelemetry, reason, {
    sceneId: deps.sceneId,
    failFrames: deps.controllerFailCountRef.current,
    stuckFrames: deps.noMovementFramesRef.current,
  });
  const recreated = deps.recreateCharacterController();
  controller = recreated ?? deps.controllerRef.current;
  deps.frameScratchRef.current.controller = controller;

  if (deps.capsuleColliderRef.current && controller) {
    deps.controllerFailCountRef.current = 0;
    if (deps.controlsDegradedRef.current) {
      restoreKccMovementMode(deps.directMovementTelemetry, { sceneId: deps.sceneId });
    }
    return true;
  }
  return false;
}

/** Main KCC movement path — returns false when degraded fallback handled the frame. */
export function runMainPlayerMovement(deps: PlayerMovementDeps): boolean {
  const scratch = deps.frameScratchRef.current;
  const rb = scratch.rb!;
  if (!rb.isValid()) return false;
  const vel = scratch.vel;
  const dt = scratch.dt;
  const tickState = scratch.tickState!;

  scratch.wasGrounded = deps.isGroundedRef.current;

  const camFwd = deps.tempCameraForward.current;
  const camRight = deps.tempCameraRight.current;
  const up = deps.tempUp.current;
  const moveDir = deps.tempMoveDir.current;

  // Locomotion follows the orbit heading, not the spring-lagged rendered
  // camera. Keep the camera-relative basis in a pure helper with unit coverage.
  setCameraRelativeMovementBasis(
    sharedCameraYawRef.current,
    sharedCameraFirstPersonRef.current,
    camFwd,
    camRight,
    up,
  );

  const keys = deps.controls.getKeys();
  const virtual = sampleHeldVirtualControls(
    deps.virtualControlsRef?.current,
    tickState.clock.elapsedTime,
    deps.virtualHoldTimesRef.current,
  );
  const intent = resolveMovementIntent({ keys, virtual });
  const {
    fwd,
    bwd,
    lft,
    rgt,
    running,
    jumping,
    crouching,
    blocking,
    keyboardDrivesMove,
    analogSpeedScale,
    isMoving,
  } = intent;

  // Write crouch/block state for camera to read
  sharedPlayerCrouchRef.current = crouching;
  sharedPlayerBlockRef.current = blocking;

  moveDir.set(0, 0, 0);
  moveDir.addScaledVector(camFwd, fwd - bwd);
  moveDir.addScaledVector(camRight, rgt - lft);

  if (deps.moveBlendRef) {
    updateMoveBlendRef(deps.moveBlendRef, isMoving ? 1 : 0, dt);
  }
  const isOutdoor = !deps.config.hasCeiling;
  const touchScale = keyboardDrivesMove ? 1 : getTouchLocomotionFactor();
  const a11yScale = getAccessibilityLocomotionScale();
  // Perk movement speed multiplier (cyber_reflexes always, night_owl /
  // shadow_walker at night, invisible detection reduction). Read from the
  // cached game snapshot so the hot path stays O(1).
  // FIX (perf): был второй getGameSnapshot() ниже для погоды — один снапшот
  // переиспользуется для перков и погоды (одна выборка/кадр вместо двух).
  const frameSnap = getGameSnapshot();
  const perkSpeedMult = resolveMovementSpeedMultiplier(
    frameSnap.playerState.progression?.unlockedPerks ?? [],
    { timeOfDay: frameSnap.exploration?.timeOfDay },
  );
  let weatherSpeedMult = 1;
  if (isOutdoor) {
    try {
      if (frameSnap.weatherEnabled) {
        weatherSpeedMult = resolveWeatherSpeedMultiplier(
          frameSnap.weatherEnabled,
          frameSnap.rainIntensity ?? 0,
          frameSnap.exploration.currentSceneId,
          frameSnap.exploration.timeOfDay,
        );
      }
    } catch {
      /* store not ready */
    }
  }
  // ── Stamina (audit 2-b P1: was dead — constants unused, sprint was infinite) ──
  // Sprint counts only when the run key is held while actually moving and no
  // stance suppresses it (crouch/block). Exhausted stamina denies sprint until
  // the bar recovers above the threshold + hysteresis (see playerStamina.ts).
  const wantsSprint = running && isMoving && !crouching && !blocking;
  const sprinting = wantsSprint && isSprintAllowedByStamina();
  tickPlayerStamina({ dt, sprinting, moving: isMoving, crouching });

  // ── Roll / кувырок (Q, v4.52.0) ──
  // Тик таймеров кувырка + разбор запроса. Запрос consumится КАЖДЫЙ кадр
  // (даже когда старт невозможен) — протухшая очередь не выстреливает позже.
  tickPlayerRoll(dt);
  const rollingNow = isPlayerRolling();
  const rollRequested = consumeRollRequest();
  let rollJustStarted = false;
  if (rollRequested && !rollingNow && deps.isGroundedRef.current && !blocking && !crouching) {
    // Направление: по движению, а в стойке — вперёд по камере (dodge-рывок).
    const dirX = isMoving ? moveDir.x : camFwd.x;
    const dirZ = isMoving ? moveDir.z : camFwd.z;
    if (tryStartRoll(dirX, dirZ)) {
      rollJustStarted = true;
      // Мультиканальный отклик: микро-тряска + FOV-пинч + событие для аудио/HUD.
      triggerCameraShake(0.012, 7);
      triggerLandingFovDip(0.35);
      try {
        eventBus.emit('player:roll', {
          dirX,
          dirZ,
          sceneId: deps.sceneId,
        });
      } catch {
        /* event bus not ready */
      }
    }
  }
  const rolling = rollingNow || rollJustStarted;

  // Crouch overrides run; block slows movement to guard pace (block + crouch =
  // the slower of the two, audit 2-b P1: BLOCK_SPEED was unused). When stamina
  // denies sprint the target speed caps at walk — the velocity damp below
  // yields the smooth run→walk falloff instead of a hard stop.
  let baseSpeed: number;
  if (crouching) {
    baseSpeed = CROUCH_SPEED;
  } else if (sprinting) {
    baseSpeed = RUN_SPEED;
  } else {
    baseSpeed = WALK_SPEED;
  }
  if (blocking) {
    baseSpeed = Math.min(baseSpeed, BLOCK_SPEED);
  }
  const speed = Math.min(
    baseSpeed
    * deps.locomotionScale
    * touchScale
    * a11yScale
    * analogSpeedScale
    * perkSpeedMult
    * weatherSpeedMult,
    MAX_HORIZONTAL_SPEED,
  );
  // Keyboard, gamepad and touch now share the same scene-aware response curve.
  // Previously keyboard used a fixed, much lower damping constant (7.67) while
  // analog input used per-scene tuning (up to 28), making keyboard movement feel
  // sluggish and coasty in small rooms despite identical intended directions.
  const moveAccel = deps.movementTuning.accel;
  const stopDamping = deps.movementTuning.damping;

  scratch.isMoving = isMoving || rolling;
  // Effective sprint flag (stamina-gated) — drives the run animation and the
  // sprint_start edge. Run-key intent alone must not read as sprinting.
  scratch.running = sprinting && !rolling;
  scratch.keyboardDrivesMove = keyboardDrivesMove;
  scratch.isOutdoor = isOutdoor;
  scratch.jumpHeld = jumping && !rolling;
  scratch.justLanded = false;
  scratch.landingImpactVel = 0;

  if (isMoving) {
    moveDir.normalize();
    const targetVx = moveDir.x * speed;
    const targetVz = moveDir.z * speed;
    // One response curve for keyboard and analog controls. The input source
    // changes intent and analog magnitude, never the character's acceleration.
    vel.x = MathUtils.damp(vel.x, targetVx, moveAccel, dt);
    vel.z = MathUtils.damp(vel.z, targetVz, moveAccel, dt);
  } else {
    vel.x = MathUtils.damp(vel.x, 0, stopDamping, dt);
    vel.z = MathUtils.damp(vel.z, 0, stopDamping, dt);
  }

  // Roll velocity override — the roll vector wins over locomotion damping.
  if (rolling) {
    const rd = getRollDirection();
    const rs = getRollSpeed(getRollElapsed());
    vel.x = rd.x * rs;
    vel.z = rd.z * rs;
  }

  // Body facing: roll snaps the model to the roll vector (fast), locomotion
  // turns toward its actual travel vector, idle leaves facing alone.
  if (rolling) {
    const rd = getRollDirection();
    const targetYaw = Math.atan2(rd.x, rd.z);
    const rollRotT = 1 - Math.exp(-16 * dt);
    deps.livePlayerRotationRef.current = lerpAngle(
      deps.livePlayerRotationRef.current, targetYaw, rollRotT,
    );
  } else if (isMoving) {
    // Face the velocity vector after acceleration/damping, not the raw input
    // intent. During a hard reversal the body must not turn before momentum
    // has actually changed direction; otherwise the model appears to skate
    // backwards while the KCC still carries it along the old vector.
    // Camera orbit remains independent and can still be aimed freely.
    const facingSpeed = Math.hypot(vel.x, vel.z);
    const facingX = facingSpeed > 0.08 ? vel.x : moveDir.x;
    const facingZ = facingSpeed > 0.08 ? vel.z : moveDir.z;
    const targetYaw = Math.atan2(facingX, facingZ);
    let yawDiff = targetYaw - deps.livePlayerRotationRef.current;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const effectiveRotSpeed = Math.abs(yawDiff) > ROTATION_REVERSAL_THRESHOLD
      ? ROTATION_SPEED_REVERSAL
      : ROTATION_SPEED;
    const rotT = 1 - Math.exp(-effectiveRotSpeed * dt);
    deps.livePlayerRotationRef.current = lerpAngle(
      deps.livePlayerRotationRef.current, targetYaw, rotT,
    );
  }

  // PHYS-1: Sanitize velocity to prevent NaN/Infinity from propagating
  // to KCC displacement (would teleport player to infinity or crash Rapier).
  if (!Number.isFinite(vel.x)) vel.x = 0;
  if (!Number.isFinite(vel.z)) vel.z = 0;
  if (!Number.isFinite(vel.y)) vel.y = 0;
  // PHYS-5: Clamp horizontal speed after damping to prevent momentary spikes.
  const hSpeedClamp = Math.sqrt(vel.x * vel.x + vel.z * vel.z);
  if (hSpeedClamp > MAX_HORIZONTAL_SPEED) {
    const s = MAX_HORIZONTAL_SPEED / hSpeedClamp;
    vel.x *= s;
    vel.z *= s;
  }

  const wantsJump =
    jumping &&
    !rolling &&
    deps.jumpCooldownRef.current <= 0 &&
    (deps.isGroundedRef.current || deps.coyoteTimerRef.current > 0);

  const posForGroundCheck = rb.translation();
  const groundY = scratch.groundY;
  const floorSlack = isOutdoor ? 0.08 : 0.05;
  const nearFloor = posForGroundCheck.y <= groundY + floorSlack;

  const airborneIntent = wantsJump || vel.y > 0.2;
  scratch.airborneIntent = airborneIntent;
  scratch.floorSlack = floorSlack;

  if (wantsJump && !deps.controlsDegradedRef.current) {
    vel.y = JUMP_FORCE;
    deps.isGroundedRef.current = false;
    deps.jumpCooldownRef.current = JUMP_COOLDOWN;
    deps.coyoteTimerRef.current = 0;
  } else if (
    !airborneIntent &&
    (deps.isGroundedRef.current || (nearFloor && vel.y <= 0 && !jumping))
  ) {
    vel.y = 0;
    if (nearFloor) {
      deps.isGroundedRef.current = true;
      deps.coyoteTimerRef.current = 0;
    }
  } else {
    // Variable jump height: when ascending and jump released, apply
    // stronger gravity so short hops feel snappy while full presses
    // reach peak height.
    const gravityMult = (vel.y > 0 && !jumping) ? VARIABLE_JUMP_FALL_MULT : 1;
    vel.y += GRAVITY * gravityMult * dt;
    if (vel.y < TERMINAL_VELOCITY) vel.y = TERMINAL_VELOCITY;
  }

  const onFlatGround = (deps.isGroundedRef.current || nearFloor) && !airborneIntent;
  scratch.onFlatGround = onFlatGround;
  const desiredDisplacement = {
    x: vel.x * dt,
    y: onFlatGround ? 0 : vel.y * dt,
    z: vel.z * dt,
  };

  let collider = deps.capsuleColliderRef.current;
  let controller = scratch.controller;

  if (!collider || !controller) {
    deps.controllerFailCountRef.current++;
    const recovered = tryRecoverKcc(
      deps,
      !collider ? 'collider_or_controller_missing' : 'controller_missing',
    );
    collider = deps.capsuleColliderRef.current;
    controller = deps.controllerRef.current;
    scratch.controller = controller;

    if (!recovered) {
      if (shouldEnterKccDegraded(deps.controllerFailCountRef.current, KCC_FAIL_FRAMES_BEFORE_DEGRADE)) {
        notifyControlsDegraded(deps.directMovementTelemetry, 'kcc_unavailable', {
          sceneId: deps.sceneId,
          failFrames: deps.controllerFailCountRef.current,
        });
      }
      deps.kccHealthyFramesRef.current = 0;
      applyDegradedMovement(deps, onFlatGround);
      return false;
    }
  } else if (deps.controllerFailCountRef.current > 0) {
    deps.controllerFailCountRef.current = 0;
    if (deps.controlsDegradedRef.current) {
      restoreKccMovementMode(deps.directMovementTelemetry, { sceneId: deps.sceneId });
      deps.kccHealthyFramesRef.current = 0;
    }
  }

  deps.controllerFailCountRef.current = 0;

  if (airborneIntent !== deps.snapAirborneRef.current) {
    deps.snapAirborneRef.current = airborneIntent;
    controller!.enableSnapToGround(airborneIntent ? 0 : SNAP_DISTANCE);
  }

  let physicsT0: number | undefined;
  if (shouldTrackFrameTiming()) physicsT0 = performance.now();
  const {
    actualDisplacement,
    isGrounded: isGroundedNow,
    collisionCount,
  } = computeKccMovementSubstepped(controller!, collider!, rb, desiredDisplacement, dt);
  if (shouldTrackFrameTiming()) setPhysicsStepMs(performance.now() - physicsT0!);

  scratch.isGroundedNow = isGroundedNow;

  // Save vertical velocity BEFORE zeroing so landing impact can be measured.
  const prevVelY = vel.y;
  scratch.prevVelY = prevVelY;

  const wasGrounded = scratch.wasGrounded;
  if (isGroundedNow && !airborneIntent) {
    if (!wasGrounded && prevVelY < LANDING_SHAKE_MIN_VELOCITY) {
      // Landing with significant downward speed — trigger ground-impact feedback.
      const impactStrength = Math.min(1, Math.abs(prevVelY) / 12);
      triggerCameraShake(
        LANDING_SHAKE_INTENSITY * impactStrength,
        LANDING_SHAKE_DECAY,
      );
      // Landing FOV dip — brief inward FOV pinch that recovers in ~0.4s. Pairs
      // with the shake + footstep audio for a multi-channel impact cue.
      triggerLandingFovDip(impactStrength);
      scratch.justLanded = true;
      scratch.landingImpactVel = prevVelY;
    }
    vel.y = 0;
    if (!wasGrounded) {
      deps.jumpCooldownRef.current = 0;
    }
    deps.isGroundedRef.current = true;
    deps.coyoteTimerRef.current = 0;
  } else if (!isGroundedNow) {
    if (wasGrounded && !isGroundedNow && vel.y <= 0) {
      deps.coyoteTimerRef.current = COYOTE_TIME;
    }
    deps.isGroundedRef.current = false;

    if (dt > 0.001) {
      const actualVy = actualDisplacement.y / dt;
      const desiredVy = vel.y;
      if (desiredVy < 0 && actualVy > desiredVy + 2.0) {
        vel.y = actualVy;
      }
      if (desiredVy > 0 && actualVy < desiredVy - 2.0) {
        vel.y = 0;
      }
    }
  }

  const desiredHLen = Math.sqrt(desiredDisplacement.x ** 2 + desiredDisplacement.z ** 2);
  const actualHLen = Math.sqrt(actualDisplacement.x ** 2 + actualDisplacement.z ** 2);
  const blockedByCollider = desiredHLen > 0.001 && actualHLen < desiredHLen * BLOCKED_RATIO;
  const blockedByWall = blockedByCollider && collisionCount > 0;

  if (captureMovementDebug) {
    lastMovementDebugSnapshot = {
      dt,
      speed,
      locomotionScale: deps.locomotionScale,
      accessibilityScale: a11yScale,
      analogSpeedScale,
      perkSpeedMultiplier: perkSpeedMult,
      weatherSpeedMultiplier: weatherSpeedMult,
      velocity: { x: vel.x, y: vel.y, z: vel.z },
      desiredDisplacement: { ...desiredDisplacement },
      actualDisplacement: { ...actualDisplacement },
      collisionCount,
      blockedByWall,
    };
  }
  scratch.blockedByWall = blockedByWall;

  if (blockedByWall) {
    const slideRatio = Math.max(actualHLen / Math.max(desiredHLen, 0.001), 0.15);
    vel.x *= slideRatio;
    vel.z *= slideRatio;

    // Wall bump feedback — subtle camera shake with cooldown.
    if (deps.wallBumpCooldownRef.current <= 0) {
      // slideRatio: 0.15 = hard stop (full block), 1.0 = free slide. Scale the
      // shake so a head-on wall thud registers strongly while a corner brush
      // barely does — encodes impact severity, not just occurrence.
      const wallImpactScale = Math.max(0.3, 1.15 - slideRatio);
      triggerCameraShake(WALL_BUMP_SHAKE_INTENSITY * wallImpactScale, WALL_BUMP_SHAKE_DECAY);
      deps.wallBumpCooldownRef.current = WALL_BUMP_COOLDOWN;
    }
  }
  if (deps.wallBumpCooldownRef.current > 0) {
    deps.wallBumpCooldownRef.current -= dt;
  }

  if (isGroundedNow && !airborneIntent && isMoving) {
    const slopeScale = computeSlopeLocomotionScale(
      actualDisplacement.x,
      actualDisplacement.y,
      actualDisplacement.z,
      true,
    );
    if (slopeScale < 1) {
      vel.x *= slopeScale;
      vel.z *= slopeScale;
    }
  }

  if (deps.controlsDegradedRef.current) {
    deps.kccHealthyFramesRef.current = nextKccHealthyFrameCount(
      true,
      true,
      deps.kccHealthyFramesRef.current,
    );
    if (shouldRestoreKccFromHealthyFrames(true, deps.kccHealthyFramesRef.current)) {
      restoreKccMovementMode(deps.directMovementTelemetry, { sceneId: deps.sceneId });
      deps.kccHealthyFramesRef.current = 0;
    }
  } else {
    deps.kccHealthyFramesRef.current = 0;
  }

  return true;
}
