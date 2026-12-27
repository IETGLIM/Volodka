/* Shared rain-wet planar reflector ground — Poly Haven asphalt/concrete PBR. */

import { Suspense, useRef, useLayoutEffect, type ComponentRef } from 'react';
import { MeshReflectorMaterial } from '@react-three/drei';
import { useWetSurfaceMaterial } from '@/hooks/useWetSurfaceMaterial';
import { getCachedSurfaceDetailMaps } from '@/engine/graphics/proceduralSurfaceTextures';
import { registerFrameTick, unregisterFrameTick } from '@/engine/frame/FrameBudgetRegistry';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';
import { getTextureAnisotropy, isRuntimeQualityPressureActive } from '@/engine/graphics/qualityPresets';
import { useIsMobileVisual } from '@/hooks/use-mobile';
import { allowsHeavyGfxFeature } from '@/engine/graphics/qualityFeatureGates';
import { useReflectorCleanup } from '@/hooks/useReflectorCleanup';
import {
  ENABLE_BASIC_WET_REFLECTOR,
  allowsUltraSsrWetStreet,
  getReflectorMaterialSettings,
  getUltraSsrWetStreetMirrorAmount,
  getWinterIceSheenSettings,
  isWetStreetScene,
  scaleReflectorMixStrength,
} from '@/engine/graphics/wetStreetScenes';
import { useEffectiveReducedMotion } from '@/hooks/useEffectiveReducedMotion';
import { applyWetness } from '@/engine/graphics/materials/pbrPresets';
import { applySurfaceDetailMaps } from '@/engine/graphics/proceduralSurfaceTextures';
import { getSharedPlaneGeometry } from '@/engine/three/moduleGeometryRegistry';
import { usePolyHavenPbr } from '@/hooks/usePolyHavenPbr';
import type { SceneId } from '@/shared/types/game';
import { RepeatWrapping, Vector2 } from 'three';

export type WetStreetGroundProps = {
  sceneId: SceneId;
  isWinter?: boolean;
  rainIntensity: number;
  size?: number;
  groundColor?: string;
};

/**
 * Clear-coated water pockets rendered above the Poly Haven asphalt.
 *
 * The procedural albedo/roughness/metalness masks also power the lightweight
 * fallback material, but the normal production path uses Poly Haven PBR maps.
 * This thin, alpha-masked physical layer makes those same authored puddles
 * visible on that path without replacing the source asphalt textures.
 */
function PuddleRippleOverlay({
  size,
  textureScale,
  pbrRepeat,
  rainIntensity,
  animate,
}: {
  size: number;
  textureScale: 0.25 | 0.5 | 1;
  pbrRepeat: Vector2;
  rainIntensity: number;
  animate: boolean;
}) {
  const rippleTextures = useMemo(() => {
    const details = getCachedSurfaceDetailMaps('asphalt', textureScale);
    if (!details.puddleMaskMap || !details.rippleNormalMap || !details.rippleHeightMap) {
      return null;
    }
    const mask = details.puddleMaskMap.clone();
    const normal = details.rippleNormalMap.clone();
    const bump = details.rippleHeightMap.clone();
    for (const texture of [mask, normal, bump]) {
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.repeat.copy(pbrRepeat);
      texture.offset.set(0, 0);
      texture.needsUpdate = true;
    }
    return { mask, normal, bump };
  }, [textureScale, pbrRepeat.x, pbrRepeat.y]);

  useEffect(() => () => {
    rippleTextures?.mask.dispose();
    rippleTextures?.normal.dispose();
    rippleTextures?.bump.dispose();
  }, [rippleTextures]);

  useLayoutEffect(() => {
    if (!rippleTextures || !animate || rainIntensity <= 0.06) return;
    const tickId = registerFrameTick('weather', ({ delta }) => {
      // Two independent UV velocities keep the ripple interference alive:
      // broad wave normals travel slowly; the finer bump layer crosses them.
      rippleTextures.normal.offset.x = (rippleTextures.normal.offset.x + delta * 0.012) % 1;
      rippleTextures.normal.offset.y = (rippleTextures.normal.offset.y - delta * 0.006) % 1;
      rippleTextures.bump.offset.x = (rippleTextures.bump.offset.x - delta * 0.021 + 1) % 1;
      rippleTextures.bump.offset.y = (rippleTextures.bump.offset.y + delta * 0.014) % 1;
    });
    return () => unregisterFrameTick(tickId);
  }, [rippleTextures, animate, rainIntensity]);

  if (!rippleTextures || rainIntensity <= 0.06) return null;

  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position-y={0.0038}
      geometry={getSharedPlaneGeometry(size, size)}
      renderOrder={2}
    >
      <meshPhysicalMaterial
        color="#263f4a"
        alphaMap={rippleTextures.mask}
        normalMap={rippleTextures.normal}
        normalScale={new Vector2(0.18, 0.18)}
        bumpMap={rippleTextures.bump}
        bumpScale={0.009 + rainIntensity * 0.008}
        roughness={0.11}
        metalness={0.24}
        clearcoat={0.92}
        clearcoatRoughness={0.07}
        transparent
        opacity={Math.min(0.42, 0.12 + rainIntensity * 0.28)}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-1}
        polygonOffsetUnits={-1}
      />
    </mesh>
  );
}

function WetStreetGroundPbr({
  sceneId,
  isWinter = false,
  rainIntensity,
  size = 60,
  groundColor: groundColorOverride,
}: WetStreetGroundProps) {
  const { preset, selectedPreset } = useGraphicsQuality();
  const underRuntimePressure = isRuntimeQualityPressureActive(preset);
  const coarsePointer = useIsMobileVisual();
  const reducedMotion = useEffectiveReducedMotion();
  const reflectorSettings = getReflectorMaterialSettings(preset.id);
  const winterSheen = isWinter ? getWinterIceSheenSettings() : null;
  // Three-state wet-street gate:
  //  (1) Ultra SSR tier — 1024-res planar reflector + anisotropic streak blur
  //      + rain-gated strong mirror (only on ultra + non-winter + non-coarse
  //      + non-reduced-motion + wet-street scene). The user explicitly asked
  //      for ultra-only SSR wet streets — medium/high keep the basic reflector.
  //  (2) Basic reflector tier — legacy 256/384-res path (medium/high).
  //  (3) Plain wet MeshStandard — low/auto/winter/coarse/reduced-motion.
  const useUltraSsr =
    !isWinter
    && !reducedMotion
    && !underRuntimePressure
    && allowsUltraSsrWetStreet(sceneId, selectedPreset, { coarsePointer });
  const useBasicReflector =
    ENABLE_BASIC_WET_REFLECTOR
    && !useUltraSsr
    && !isWinter
    && !reducedMotion
    && isWetStreetScene(sceneId)
    && !underRuntimePressure
    && allowsHeavyGfxFeature(selectedPreset, 'reflector', { coarsePointer });
  const usePlanarReflector = useUltraSsr || useBasicReflector;
  const groundColor = groundColorOverride ?? (winterSheen?.groundColor ?? '#ffffff');
  const dryRoughness = winterSheen
    ? Math.max(0.12, winterSheen.dryRoughness - winterSheen.sheenBoost * 0.5)
    : 0.85;
  const dryMetalness = winterSheen
    ? Math.min(0.7, winterSheen.dryMetalness + winterSheen.sheenBoost * 0.5)
    : 0.05;
  const effectiveRain = isWinter ? 0 : rainIntensity;
  const mixStrength = scaleReflectorMixStrength(reflectorSettings.mixStrength, effectiveRain);
  const maps = usePolyHavenPbr(
    isWinter ? 'concrete_floor_painted' : 'asphalt_02',
    size / 60,
    getTextureAnisotropy(preset),
  );
  // Ultra SSR tier uses the rain-gated strong mirror formula; basic reflector
  // keeps the legacy 0.5 + 0.1 ultra mirror boost (ultra never reaches the
  // basic path now — useUltraSsr takes precedence when allowed).
  const basicMirrorBoost = useBasicReflector && preset.id === 'ultra' ? 0.1 : 0;
  const mirrorAmount = useUltraSsr
    ? effectiveRain >= (reflectorSettings.mixShowThreshold ?? 0)
      ? getUltraSsrWetStreetMirrorAmount(effectiveRain)
      : 0
    : (0.5 + basicMirrorBoost) * Math.min(1, 0.4 + effectiveRain * 0.6);
  // Ultra SSR tier swaps the uniform blur for an anisotropic streak tuple
  // (heavy horizontal, light vertical) — mimics screen-space SSR streak blur.
  const reflectorBlur: [number, number] = useUltraSsr
    ? (reflectorSettings.streakBlur ?? reflectorSettings.blur)
    : reflectorSettings.blur;

  const reflectorMatRef = useRef<ComponentRef<typeof MeshReflectorMaterial>>(null);
  const wetActive = effectiveRain > 0;

  useLayoutEffect(() => {
    if (!usePlanarReflector) return;
    const mat = reflectorMatRef.current;
    if (!mat) return;
    if (!wetActive) {
      applyWetness(mat, dryRoughness, dryMetalness, 0);
      return;
    }
    const tickId = registerFrameTick('weather', () => {
      const current = reflectorMatRef.current;
      if (!current) return;
      applyWetness(current, dryRoughness, dryMetalness, effectiveRain);
    });
    return () => unregisterFrameTick(tickId);
  }, [usePlanarReflector, wetActive, dryRoughness, dryMetalness, effectiveRain]);

  // Dispose reflector GPU resources (textures + shader programs) on unmount.
  // drei creates 2 FBOs + BlurPass in useMemo with no cleanup; the hook
  // frees the reachable textures (~10-14 MB at 1024 res). See
  // disposeReflectorResources.ts for the full rationale.
  useReflectorCleanup(reflectorMatRef);

  return (
    <mesh
      rotation-x={-Math.PI / 2}
      receiveShadow
      position-y={0.0025}
      geometry={getSharedPlaneGeometry(size, size)}
    >
      {usePlanarReflector ? (
        <MeshReflectorMaterial
          ref={reflectorMatRef}
          color={groundColor}
          map={maps.map}
          normalMap={maps.normalMap}
          normalScale={new Vector2(0.75, 0.75)}
          roughnessMap={maps.roughnessMap}
          aoMap={maps.aoMap}
          roughness={dryRoughness}
          metalness={dryMetalness}
          blur={reflectorBlur}
          resolution={reflectorSettings.resolution}
          mixBlur={0.85}
          mixStrength={mixStrength}
          mirror={mirrorAmount}
          depthScale={1.15}
          minDepthThreshold={0.45}
          maxDepthThreshold={1.5}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      ) : (
        <meshStandardMaterial
          color={groundColor}
          map={maps.map}
          normalMap={maps.normalMap}
          normalScale={new Vector2(0.75, 0.75)}
          roughnessMap={maps.roughnessMap}
          aoMap={maps.aoMap}
          roughness={dryRoughness}
          metalness={dryMetalness}
          // Этап 30 / D9: envmap-фейк вместо basic-рефлектора — мокрый асфальт
          // читает scene.environment тем сильнее, чем сильнее дождь.
          envMapIntensity={wetActive ? 1.35 : 0.85}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      )}
    </mesh>
    {!isWinter && !underRuntimePressure && rainIntensity > 0.06 && (
      <PuddleRippleOverlay
        size={size}
        textureScale={preset.proceduralTextureScale}
        pbrRepeat={maps.map.repeat}
        rainIntensity={rainIntensity}
        animate={!reducedMotion}
      />
    )}
  );
}

/** Procedural fallback while PBR maps load / on failure. */
function WetStreetGroundProceduralFallback({
  sceneId,
  isWinter = false,
  rainIntensity,
  size = 60,
  groundColor: groundColorOverride,
}: WetStreetGroundProps) {
  const { preset, selectedPreset } = useGraphicsQuality();
  const underRuntimePressure = isRuntimeQualityPressureActive(preset);
  const coarsePointer = useIsMobileVisual();
  const reducedMotion = useEffectiveReducedMotion();
  const reflectorSettings = getReflectorMaterialSettings(preset.id);
  const winterSheen = isWinter ? getWinterIceSheenSettings() : null;
  // Parity with the PBR variant: three-state wet-street gate so the
  // procedural fallback (loaded while PBR maps stream in) matches the PBR
  // component's ultra SSR / basic reflector / MeshStandard split.
  const useUltraSsr =
    !isWinter
    && !reducedMotion
    && !underRuntimePressure
    && allowsUltraSsrWetStreet(sceneId, selectedPreset, { coarsePointer });
  const useBasicReflector =
    ENABLE_BASIC_WET_REFLECTOR
    && !useUltraSsr
    && !isWinter
    && !reducedMotion
    && isWetStreetScene(sceneId)
    && !underRuntimePressure
    && allowsHeavyGfxFeature(selectedPreset, 'reflector', { coarsePointer });
  const usePlanarReflector = useUltraSsr || useBasicReflector;
  const groundColor = groundColorOverride ?? (winterSheen?.groundColor ?? '#3a3a52');
  const dryRoughness = winterSheen
    ? Math.max(0.12, winterSheen.dryRoughness - winterSheen.sheenBoost * 0.5)
    : 0.85;
  const dryMetalness = winterSheen
    ? Math.min(0.7, winterSheen.dryMetalness + winterSheen.sheenBoost * 0.5)
    : 0.05;
  const effectiveRain = isWinter ? 0 : rainIntensity;
  const mixStrength = scaleReflectorMixStrength(reflectorSettings.mixStrength, effectiveRain);
  const wetMat = useWetSurfaceMaterial(groundColor, {
    dryRoughness,
    dryMetalness,
    rainIntensity: effectiveRain,
  });
  // Parity with the PBR variant: Ultra SSR mirror formula + anisotropic streak blur.
  const basicMirrorBoost = useBasicReflector && preset.id === 'ultra' ? 0.1 : 0;
  const mirrorAmount = useUltraSsr
    ? effectiveRain >= (reflectorSettings.mixShowThreshold ?? 0)
      ? getUltraSsrWetStreetMirrorAmount(effectiveRain)
      : 0
    : (0.5 + basicMirrorBoost) * Math.min(1, 0.4 + effectiveRain * 0.6);
  const reflectorBlur: [number, number] = useUltraSsr
    ? (reflectorSettings.streakBlur ?? reflectorSettings.blur)
    : reflectorSettings.blur;

  const wetActive = effectiveRain > 0;

  useLayoutEffect(() => {
    if (usePlanarReflector) return;
    applySurfaceDetailMaps(wetMat, isWinter ? 'concrete' : 'asphalt', preset.proceduralTextureScale, size / 60);
    // Этап 30 / D9: envmap-фейк — мокрая procedural-дорожка тоже читает окружение.
    wetMat.envMapIntensity = wetActive ? 1.35 : 0.85;
  }, [wetMat, usePlanarReflector, isWinter, preset.proceduralTextureScale, size, wetActive]);

  const reflectorMatRef = useRef<ComponentRef<typeof MeshReflectorMaterial>>(null);

  useLayoutEffect(() => {
    if (!usePlanarReflector) return;
    const mat = reflectorMatRef.current;
    if (!mat) return;
    applySurfaceDetailMaps(mat, 'asphalt', preset.proceduralTextureScale, size / 60);
    if (!wetActive) {
      applyWetness(mat, dryRoughness, dryMetalness, 0);
      return;
    }
    const tickId = registerFrameTick('weather', () => {
      const current = reflectorMatRef.current;
      if (!current) return;
      applyWetness(current, dryRoughness, dryMetalness, effectiveRain);
    });
    return () => unregisterFrameTick(tickId);
  }, [usePlanarReflector, wetActive, dryRoughness, dryMetalness, effectiveRain, preset.proceduralTextureScale, size]);

  // Dispose reflector GPU resources on unmount — same hook as Pbr variant.
  useReflectorCleanup(reflectorMatRef);

  return (
    <mesh
      rotation-x={-Math.PI / 2}
      receiveShadow
      position-y={0.0025}
      geometry={getSharedPlaneGeometry(size, size)}
    >
      {usePlanarReflector ? (
        <MeshReflectorMaterial
          ref={reflectorMatRef}
          color={groundColor}
          roughness={dryRoughness}
          metalness={dryMetalness}
          blur={reflectorBlur}
          resolution={reflectorSettings.resolution}
          mixBlur={0.85}
          mixStrength={mixStrength}
          mirror={mirrorAmount}
          depthScale={1.15}
          minDepthThreshold={0.45}
          maxDepthThreshold={1.5}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      ) : (
        <primitive object={wetMat} attach="material" />
      )}
    </mesh>
  );
}

/** Rain-wet ground plane with Poly Haven asphalt (Suspense → procedural fallback). */
export function WetStreetGround(props: WetStreetGroundProps) {
  return (
    <Suspense fallback={<WetStreetGroundProceduralFallback {...props} />}>
      <WetStreetGroundPbr {...props} />
    </Suspense>
  );
}
