import type { Camera, Mesh, Object3D, Scene, WebGLRenderer } from 'three';
import { scheduleSceneIdleTask } from '@/engine/performance/sceneWorkScheduler';

type ShaderWarmupRenderer = Pick<WebGLRenderer, 'compileAsync'>;

/**
 * Return renderable meshes whose material and ancestor visibility allow them
 * to participate in the current scene. Compiling these individually bounds
 * the synchronous setup work performed by Three.js for each warm-up task.
 */
export function getSceneShaderWarmupTargets(scene: Scene): Mesh[] {
  const targets: Mesh[] = [];

  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;

    // Object3D.traverse does not skip invisible descendants.
    let ancestor: Object3D | null = mesh;
    while (ancestor && ancestor !== scene) {
      if (!ancestor.visible) return;
      ancestor = ancestor.parent;
    }
    if (ancestor !== scene || !scene.visible) return;

    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    if (!materials.some((material) => material && material.visible)) return;

    targets.push(mesh);
  });

  return targets;
}

/**
 * Warm scene shaders incrementally through the shared scene-work queue.
 * A single mesh is compiled at a time; the next one is enqueued only after
 * Three.js finishes the previous async compilation.
 *
 * The returned disposer removes a pending compile and prevents any further
 * work from being enqueued during a scene transition or Canvas teardown.
 */
export function warmSceneShadersInIdleSlices(
  renderer: ShaderWarmupRenderer,
  scene: Scene,
  camera: Camera,
): () => void {
  const targets = getSceneShaderWarmupTargets(scene);
  let nextTarget = 0;
  let compiling = false;
  let cancelled = false;
  let cancelScheduledCompile: (() => void) | null = null;

  const scheduleNext = () => {
    if (cancelled || compiling || nextTarget >= targets.length) return;

    const target = targets[nextTarget];
    if (!target) return;
    nextTarget += 1;

    cancelScheduledCompile = scheduleSceneIdleTask(() => {
      if (cancelled) return;
      compiling = true;

      const finish = () => {
        compiling = false;
        if (!cancelled) scheduleNext();
      };

      try {
        // Three's public declaration narrows the first argument to Scene,
        // while WebGLRenderer.compile traverses any Object3D root. The third
        // argument retains the actual scene for its lighting state.
        void renderer.compileAsync(target as unknown as Scene, camera, scene)
          .catch(() => {
            // One unsupported material must not prevent the rest of the scene
            // from receiving its shader warm-up.
          })
          .finally(finish);
      } catch {
        finish();
      }
    });
  };

  scheduleNext();

  return () => {
    cancelled = true;
    cancelScheduledCompile?.();
    cancelScheduledCompile = null;
  };
}
