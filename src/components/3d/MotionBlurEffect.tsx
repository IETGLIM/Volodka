'use client';

/* ─── Volodka RPG – Cinematic Radial Motion Blur ───
 *  Custom post-processing effect: radial blur from screen center.
 *  Activated during cutscenes, dialogue camera drift, and scene transitions.
 *  Strength is driven imperatively via module-level state
 *  (src/engine/camera/motionBlurState.ts) to avoid React re-renders.
 *
 *  Quality gate: ULTRA only (or forceDuringCutscene=true for any tier).
 *  Always-mounted when gates pass; strength=0 is a no-op (~0.15ms/frame).
 *  Smooth 0.4s easeInOutCubic transition avoids jarring blur pops.
 *
 *  PERF: 8 texture samples per pixel, half-resolution-safe. The effect
 *  reads from inputBuffer (postprocessing's built-in sampler) so no
 *  additional render targets are allocated.
 */

import { useRef } from 'react';
import { Uniform } from 'three';
import { Effect } from 'postprocessing';
// v4.45.2: wrapEffect 3.0.4 + React 19 — ref попадал в JSON.stringify-депсы
// и ронял повторный рендер (circular). safeWrapEffect — идентичное поведение,
// безопасная сериализация.
import { safeWrapEffect } from '@/engine/graphics/safeWrapEffect';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import { getMotionBlurStrength } from '@/engine/camera/motionBlurState';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';
import { isRuntimeQualityPressureActive } from '@/engine/graphics/qualityPresets';
import { useEffectiveReducedMotion } from '@/hooks/useEffectiveReducedMotion';
import { useIsMobileVisual } from '@/hooks/use-mobile';
import { isSoftWorkAffordable } from '@/engine/graphics/softWorkBudget';
import { useGameStore } from '@/store/gameStore';
import type { Effect as EffectType } from 'postprocessing';

/* ─── GLSL fragment shader ─── */
// Радиальное размытие от центра экрана — 8 семплов вдоль направления от центра.
// Сила размытия пропорциональна расстоянию от центра (в imitation настоящего
// motion blur при панорамировании камеры).
const RADIAL_BLUR_FRAGMENT_SHADER = /* glsl */ `
  uniform float strength;

  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    // Early-out when strength is negligible — skip all texture fetches.
    if (strength < 0.001) {
      outputColor = inputColor;
      return;
    }

    vec2 center = vec2(0.5);
    vec2 dir = uv - center;
    float dist = length(dir);

    // Distance-weighted: blur concentrates at screen edges (like real lens motion blur).
    float distWeight = smoothstep(0.0, 0.7, dist);
    float effectiveStrength = strength * distWeight * 0.06;

    vec4 color = vec4(0.0);
    float totalWeight = 0.0;

    // 8 samples along the radial direction from center through current pixel.
    for (int i = 0; i < 8; i++) {
      float t = float(i) / 8.0;
      vec2 offset = dir * t * effectiveStrength;
      color += texture2D(inputBuffer, uv + offset);
      totalWeight += 1.0;
    }

    outputColor = color / totalWeight;
  }
`;

/* ─── postprocessing Effect class ─── */
// Custom effect extending postprocessing's Effect base class.
// The mainImage function signature is required by the postprocessing pipeline.
class RadialBlurEffect extends Effect {
  constructor({ strength = 0 }: { strength?: number } = {}) {
    super('RadialBlurEffect', RADIAL_BLUR_FRAGMENT_SHADER, {
      blendFunction: 0, // BlendFunction.NORMAL — replace input, don't add
      uniforms: new Map([
        ['strength', new Uniform(strength)],
      ]),
    });
  }
}

/* ─── React wrapper via safeWrapEffect ─── */
// Declarative R3F element for <EffectComposer> (see safeWrapEffect.tsx for
// the React-19/circular-JSON rationale).
const RadialBlur = safeWrapEffect(RadialBlurEffect);

/* ─── Transition animation state (same pattern as DOF in ExplorationPostFX) ─── */
interface BlurTransition {
  current: number;
  target: number;
  start: number;
  elapsed: number;
  duration: number;
}

const BLUR_TRANSITION_DURATION = 0.4; // seconds — easeInOutCubic ramp

/* ─── Public component ─── */

/**
 * Cinematic radial motion blur — mounts inside <ManagedEffectComposer> / <EffectComposer>.
 * Reads target strength from motionBlurState each frame; smoothly animates via ref.
 *
 * Этап 98: cutscene/dialogue-состояние читается внутри (showStoryOverlay /
 * activeCutsceneId из стора) — компонент больше не принимает пропов, чтобы
 * дети композера оставались константными (мемо детей — нулевой churn при
 * смене сцены / открытии диалога).
 *
 * To trigger blur from cinematic camera code:
 *   import { setMotionBlurStrength } from '@/engine/camera/motionBlurState';
 *   setMotionBlurStrength(0.8);  // 0–1
 */
export function MotionBlurEffect() {
  const { preset, selectedPreset } = useGraphicsQuality();
  const underRuntimePressure = isRuntimeQualityPressureActive(preset);
  const reducedMotion = useEffectiveReducedMotion();
  const isMobile = useIsMobileVisual();
  const effectRef = useRef<EffectType | null>(null);
  const transitionRef = useRef<BlurTransition>({
    current: 0,
    target: 0,
    start: 0,
    elapsed: 0,
    duration: BLUR_TRANSITION_DURATION,
  });

  // Quality gate: ultra-only by default; force during cutscenes/dialogue opens
  // the gate on any preset that has postProcessing enabled (high/ultra).
  // Виталы/оверлеи читаются getState() в тике — без store-подписок на рендер.
  const keepsCinematicPostFx = !underRuntimePressure && !preset.visualLite && preset.effectsScale >= 0.7;
  const isUltra = keepsCinematicPostFx && preset.id === 'ultra' && selectedPreset === 'ultra';
  const isHighOrUltra = keepsCinematicPostFx
    && (preset.id === 'high' || preset.id === 'ultra')
    && (selectedPreset === 'high' || selectedPreset === 'ultra');
  const softOk = isSoftWorkAffordable();
  const wantsMotionBlur = !reducedMotion && !isMobile && softOk && (isUltra || isHighOrUltra);

  // Imperative per-frame update: read module-level state, animate transition.
  useFrameTick('postfx', () => {
    const effect = effectRef.current;
    if (!effect) return;

    // Силуэр cutscene-форса читается каждый кадр из стора — без ре-рендеров.
    const state = useGameStore.getState();
    const inCutsceneOrDialogue = !!state.activeCutsceneId || !!state.showStoryOverlay;
    const gate = isUltra || (inCutsceneOrDialogue && isHighOrUltra);
    const targetStrength = gate && !reducedMotion && !isMobile && isSoftWorkAffordable()
      ? getMotionBlurStrength()
      : 0;

    const t = transitionRef.current;
    if (t.target !== targetStrength) {
      // Start a new easeInOutCubic transition.
      t.start = t.current;
      t.target = targetStrength;
      t.elapsed = 0;
    }

    if (t.current !== t.target) {
      t.elapsed += 1 / 60; // approximate delta (FrameBudgetRegistry normalizes)
      const progress = Math.min(t.elapsed / t.duration, 1);
      // easeInOutCubic
      const eased = progress < 0.5
        ? 4 * progress * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      t.current = t.start + (t.target - t.start) * eased;
    }

    // Update the uniform imperatively (avoids Effect re-creation on prop change).
    const strengthUniform = effect.uniforms.get('strength');
    if (strengthUniform) {
      strengthUniform.value = t.current;
    }
  });

  // Always mount when quality gates pass — strength=0 is a no-op in the shader.
  // Mounting/unmounting the pass would force a full EffectComposer remount →
  // expensive shader recompiles (same issue as DOF in ExplorationPostFX).
  if (!wantsMotionBlur) return null as any;

  return <RadialBlur ref={effectRef as any} strength={0} />;
}
