/* ─── Preload next scene GPU assets on enter (unload owned by sceneGpuLifecycle) ─── */

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';

import { eventBus } from '@/engine/EventBus';
import { disposeRendererShadowMaps } from '@/engine/three/disposeThreeResources';
import { preloadSceneGpuAssets } from '@/engine/scene/sceneGpuLifecycle';
import { preloadSceneJsChunks } from '@/components/3d/sceneChunks/sceneChunkRegistry';
import { warmSceneShadersInIdleSlices } from '@/engine/performance/sceneShaderWarmup';

/**
 * Canvas-scoped enter warm-up. Scene:unload teardown is
 * `releaseSceneGpuOnUnload` via `bindSceneChunkGpuLifecycle` — do not ad-hoc
 * dispose module caches here.
 */
export function SceneGpuLifecycleBridge() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    let warmupCleanup: (() => void) | null = null;

    const cancelWarmup = () => {
      warmupCleanup?.();
      warmupCleanup = null;
    };

    const unsubEnter = eventBus.on('scene:enter', ({ sceneId }) => {
      // A previous location must not keep compiling against the shared Canvas
      // while the next location is loading its own models and textures.
      cancelWarmup();
      disposeRendererShadowMaps(gl, scene);
      preloadSceneGpuAssets(sceneId);
      preloadSceneJsChunks(sceneId);
    });

    const unsubLoaded = eventBus.on('scene:loaded', () => {
      // scene:loaded may be emitted again after a fast transition/retry.
      cancelWarmup();

      let active = true;
      let firstFrame: number | null = null;
      let secondFrame: number | null = null;
      let cancelMeshWarmup: (() => void) | null = null;

      const start = () => {
        if (!active) return;
        cancelMeshWarmup = warmSceneShadersInIdleSlices(gl, scene, camera);
      };

      // Let the final scene components mount before collecting renderables.
      // Shader compilation then advances one visible mesh per shared idle
      // work slice instead of compiling the entire scene in one long task.
      firstFrame = requestAnimationFrame(() => {
        firstFrame = null;
        if (!active) return;
        secondFrame = requestAnimationFrame(() => {
          secondFrame = null;
          start();
        });
      });

      warmupCleanup = () => {
        active = false;
        if (firstFrame !== null) cancelAnimationFrame(firstFrame);
        if (secondFrame !== null) cancelAnimationFrame(secondFrame);
        cancelMeshWarmup?.();
        cancelMeshWarmup = null;
      };
    });

    return () => {
      unsubEnter();
      unsubLoaded();
      cancelWarmup();
    };
  }, [gl, scene, camera]);

  return null;
}
