import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { usePostFrameTick } from '@/engine/frame/useFrameTick';
import { getPhysicsStepMs } from '@/engine/frame/FrameBudgetRegistry';
import {
  getFrameProfilerSnapshot,
  setFrameProfilerSnapshot,
} from '@/engine/frame/FrameProfilerState';
import { useGameStore } from '@/store/gameStore';
import type { SceneId } from '@/shared/types/game';
import {
  getGpuResourceBudgetSnapshot,
  publishGpuRendererSnapshot,
} from '@/engine/performance/GpuResourceBudgetTracker';
import { publishRuntimeBudgetCheck, resetRuntimeBudgetFpsSamples } from '@/engine/performance/RuntimeBudgetMonitor';

/**
 * Always-on, low-overhead runtime budget sampling.
 *
 * Detailed per-system timing stays behind DevTools (FrameProfilerBridge), but
 * adaptive quality must receive FPS, draw-call and GPU-resource data for normal
 * players too. This bridge only reads renderer counters once after each active
 * gameplay frame; it does not arm per-tick performance.now() instrumentation.
 */
export function RuntimeBudgetBridge({ enabled }: { enabled: boolean }) {
  const gl = useThree((state) => state.gl);
  const dpr = useThree((state) => state.viewport.dpr);
  const lastFrameTimeRef = useRef(performance.now());
  const lastSceneIdRef = useRef<SceneId | null>(null);
  const frameNumberRef = useRef(0);

  useEffect(() => {
    lastFrameTimeRef.current = performance.now();
    lastSceneIdRef.current = null;
    resetRuntimeBudgetFpsSamples();
  }, [enabled]);

  usePostFrameTick(
    'misc',
    () => {
      const now = performance.now();
      const cpuFrameMs = Math.max(0, now - lastFrameTimeRef.current);
      lastFrameTimeRef.current = now;
      frameNumberRef.current += 1;

      const info = gl.info;
      publishGpuRendererSnapshot({
        geometryCount: info.memory.geometries,
        textureCount: info.memory.textures,
        triangleCount: info.render.triangles,
      });

      const frame = {
        ...getFrameProfilerSnapshot(),
        frameNumber: frameNumberRef.current,
        timestamp: now,
        cpuFrameMs,
        physicsStepMs: getPhysicsStepMs(),
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        textures: info.memory.textures,
        geometries: info.memory.geometries,
        programs: info.programs?.length ?? 0,
        dpr,
        gpuMemory: getGpuResourceBudgetSnapshot(),
      };
      setFrameProfilerSnapshot(frame);

      const sceneId = useGameStore.getState().exploration.currentSceneId as SceneId;
      if (lastSceneIdRef.current !== sceneId) {
        resetRuntimeBudgetFpsSamples();
        lastSceneIdRef.current = sceneId;
      }
      publishRuntimeBudgetCheck(frame, sceneId);
    },
    { label: 'RuntimeBudget', priority: 900, enabled },
  );

  return null;
}
