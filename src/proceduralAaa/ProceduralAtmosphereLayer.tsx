/**
 * Pillar 6 React — volumetric rays + fog apply + auto LUT sampling hook.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Group, MathUtils, Vector3 } from 'three';
import { useThree } from '@react-three/fiber';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import {
  applyHeightDistanceFog,
  buildAtmosphereState,
  computeAutoLutTarget,
  createVolumetricRayPlanes,
} from './ProceduralAtmosphere';
import {
  getProceduralAaaParams,
  onProceduralAaaParamsChange,
  resolveSoftWorkForQuality,
} from './params';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';
import { getShadowMapResolution } from '@/engine/graphics/TimeOfDayLighting';
import { getEffectiveShadowMapResolution, isRuntimeQualityPressureActive } from '@/engine/graphics/qualityPresets';

export function ProceduralAtmosphereLayer() {
  const { scene, camera } = useThree();
  const groupRef = useRef<Group>(null);
  const avg = useRef({ r: 0.25, g: 0.28, b: 0.38 });
  const { preset } = useGraphicsQuality();
  const underRuntimePressure = isRuntimeQualityPressureActive(preset);
  const pressureRayScale = !underRuntimePressure ? 1 : preset.effectsScale < 0.5 ? 0 : 0.35;
  const shadowBase = getShadowMapResolution(preset.id);
  const atmosphereShadowSize = getEffectiveShadowMapResolution(shadowBase, preset, {
    normal: 1024,
    memory: 256,
    critical: 128,
  });

  const rays = useMemo(() => {
    const p = getProceduralAaaParams();
    const soft = resolveSoftWorkForQuality(preset.id, p);
    const effectiveRayStrength = soft.volumetricRays * pressureRayScale;
    if (effectiveRayStrength <= 0.05) {
      return createVolumetricRayPlanes(new Vector3(4, 10, -6), 0, 0);
    }
    if (soft.skipSoftVolumetrics || underRuntimePressure) {
      return createVolumetricRayPlanes(new Vector3(4, 10, -6), 2, effectiveRayStrength);
    }
    const count = Math.max(2, Math.round(4 * effectiveRayStrength));
    return createVolumetricRayPlanes(new Vector3(4, 10, -6), count, effectiveRayStrength);
  }, [preset.id, preset.effectsScale, pressureRayScale, underRuntimePressure]);

  useEffect(() => {
    const unsub = onProceduralAaaParamsChange((p) => {
      applyHeightDistanceFog(scene, p, camera.position.y);
      if (groupRef.current) {
        const soft = resolveSoftWorkForQuality(preset.id, p);
        groupRef.current.visible = soft.volumetricRays * pressureRayScale > 0.05
          && (!soft.skipSoftVolumetrics || !underRuntimePressure);
      }
    });
    applyHeightDistanceFog(scene, getProceduralAaaParams(), camera.position.y);
    return unsub;
  }, [scene, camera, preset.id, pressureRayScale, underRuntimePressure]);

  useFrameTick('misc', () => {
    const p = getProceduralAaaParams();
    applyHeightDistanceFog(scene, p, camera.position.y);
    // Cheap auto-LUT: drift scene average toward fog-tinted night
    const target = computeAutoLutTarget(avg.current, p.autoLutStrength);
    avg.current.r = MathUtils.lerp(avg.current.r, 0.22 + target.lift.r, 0.02);
    avg.current.g = MathUtils.lerp(avg.current.g, 0.25 + target.lift.g, 0.02);
    avg.current.b = MathUtils.lerp(avg.current.b, 0.36 + target.lift.b, 0.02);
    void buildAtmosphereState(p);
  }, { priority: 15, label: 'proceduralAaa/atmosphere' });

  return (
    <group ref={groupRef}>
      <primitive object={rays} />
      {/* Neon key lights for hero readability */}
      <pointLight position={[4, 6, -4]} intensity={2.2} color="#9db3c8" distance={28} />
      <pointLight position={[-5, 4, 3]} intensity={1.4} color="#8d7fb5" distance={22} />
      <pointLight position={[0, 3, 2]} intensity={0.9} color="#aaccff" distance={14} />
      <directionalLight
        position={[6, 14, 4]}
        intensity={0.35}
        color="#8899cc"
        castShadow={atmosphereShadowSize > 0}
        shadow-mapSize-width={atmosphereShadowSize || 256}
        shadow-mapSize-height={atmosphereShadowSize || 256}
      />
    </group>
  );
}
