/* ─── Volodka RPG – Firefly / Fairy-tale Ambient Particles ───
 *  Softly pulsing warm light motes for evening/forest/dream scenes.
 *  Glows slowly, drifts organically, fades in and out — fairy-tale atmosphere.
 */

import { useRef, useMemo, useEffect } from 'react';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, PointsMaterial } from 'three';
import { useIsMobileVisual, useMobileVisualPerf } from '@/hooks/use-mobile';
import { useEffectiveReducedMotion } from '@/hooks/useEffectiveReducedMotion';
import { getParticleCount } from '@/shared/utils/mobileParticleScale';
import { FIREFLY_CONFIGS, type FireflyConfig } from './fireflyConfigs';

export function FireflyParticles({ sceneId }: { sceneId: string }) {
  const baseConfig = FIREFLY_CONFIGS[sceneId];
  const isMobile = useIsMobileVisual();
  const { visualLite, effectsScale } = useMobileVisualPerf();
  const reducedMotion = useEffectiveReducedMotion();

  const config = useMemo(() => {
    if (!baseConfig) return null;
    return {
      ...baseConfig,
      count: getParticleCount(baseConfig.count, isMobile, visualLite, effectsScale, reducedMotion),
    };
  }, [baseConfig, isMobile, visualLite, effectsScale, reducedMotion]);

  if (!config) return null;
  return <FireflySystem config={config} />;
}

function FireflySystem({ config }: { config: FireflyConfig }) {
  const pointsRef = useRef<Points>(null);
  const materialRef = useRef<PointsMaterial>(null);
  const timeRef = useRef(0);

  const { positions, phases, sizes: _sizes, pulsePhases: _pulsePhases } = useMemo(() => {
    const count = config.count;
    const pos = new Float32Array(count * 3);
    const pha = new Float32Array(count);
    const siz = new Float32Array(count);
    const pul = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] = config.position[0] + (Math.random() - 0.5) * config.spread[0];
      pos[i3 + 1] = config.position[1] + (Math.random() - 0.5) * config.spread[1];
      pos[i3 + 2] = config.position[2] + (Math.random() - 0.5) * config.spread[2];

      pha[i] = Math.random() * Math.PI * 2;
      siz[i] = config.sizeRange[0] + Math.random() * (config.sizeRange[1] - config.sizeRange[0]);
      pul[i] = Math.random() * Math.PI * 2;
    }

    return { positions: pos, phases: pha, sizes: siz, pulsePhases: pul };
  }, [config]);

  const geometry = useMemo(() => {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(positions.slice(), 3));
    return geo;
  }, [positions]);

  useEffect(() => {
    return () => { geometry.dispose(); };
  }, [geometry]);

  useFrameTick('weather', ({ delta }) => {
    if (!pointsRef.current) return;
    timeRef.current += delta;
    const t = timeRef.current;

    const posAttr = pointsRef.current.geometry.getAttribute('position') as BufferAttribute;
    const posArray = posAttr.array as Float32Array;
    const count = config.count;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const phase = phases[i];

      // Slow organic drift — figure-8 Lissajous path
      const driftT = t * config.driftSpeed + phase;
      posArray[i3] += Math.sin(driftT * 0.7 + phase) * 0.004 * delta;
      posArray[i3 + 1] += Math.sin(driftT * 0.4 + phase * 2.1) * 0.003 * delta;
      posArray[i3 + 2] += Math.cos(driftT * 0.6 + phase * 1.3) * 0.004 * delta;

      // Wrap within bounds
      for (let axis = 0; axis < 3; axis++) {
        const center = config.position[axis];
        const halfSpread = config.spread[axis] / 2;
        if (posArray[i3 + axis] > center + halfSpread) {
          posArray[i3 + axis] = center - halfSpread;
        } else if (posArray[i3 + axis] < center - halfSpread) {
          posArray[i3 + axis] = center + halfSpread;
        }
      }
    }

    posAttr.needsUpdate = true;

    // Firefly glow: pulsing opacity simulates bioluminescence
    if (materialRef.current) {
      // Overall slow breathe + individual pulse
      const breathe = 0.4 + 0.2 * Math.sin(t * config.pulseSpeed);
      materialRef.current.opacity = breathe;
      // Size pulsing for glow effect
      const avgSize = (config.sizeRange[0] + config.sizeRange[1]) / 2;
      const sizePulse = avgSize * (1 + config.pulseAmp * 0.3 * Math.sin(t * config.pulseSpeed * 1.5));
      materialRef.current.size = sizePulse;
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        ref={materialRef}
        color={config.color}
        size={(config.sizeRange[0] + config.sizeRange[1]) / 2}
        transparent
        opacity={0.4}
        depthWrite={false}
        sizeAttenuation
        blending={AdditiveBlending}
      />
    </points>
  );
}
