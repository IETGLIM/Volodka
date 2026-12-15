import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import {
  getSceneShaderWarmupTargets,
  warmSceneShadersInIdleSlices,
} from './sceneShaderWarmup';

function addMesh(scene: Scene, material = new MeshBasicMaterial()): Mesh {
  const mesh = new Mesh(new BoxGeometry(), material);
  scene.add(mesh);
  return mesh;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sceneShaderWarmup', () => {
  it('collects only meshes with visible material and visible ancestors', () => {
    const scene = new Scene();
    const visible = addMesh(scene);
    const hiddenMaterial = new MeshBasicMaterial();
    hiddenMaterial.visible = false;
    addMesh(scene, hiddenMaterial);

    const hiddenParent = new Group();
    hiddenParent.visible = false;
    const hiddenChild = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    hiddenParent.add(hiddenChild);
    scene.add(hiddenParent);

    expect(getSceneShaderWarmupTargets(scene)).toEqual([visible]);
  });

  it('starts one mesh compile at a time and waits before scheduling the next', async () => {
    vi.useFakeTimers();
    const scene = new Scene();
    const first = addMesh(scene);
    const second = addMesh(scene);
    const camera = new PerspectiveCamera();
    const compileAsync = vi.fn(async () => undefined);
    const renderer = { compileAsync } as unknown as Parameters<typeof warmSceneShadersInIdleSlices>[0];

    const cancel = warmSceneShadersInIdleSlices(renderer, scene, camera);
    expect(compileAsync).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(96);
    expect(compileAsync).toHaveBeenCalledTimes(1);
    expect(compileAsync).toHaveBeenNthCalledWith(1, first, camera, scene);

    await vi.advanceTimersByTimeAsync(96);
    expect(compileAsync).toHaveBeenCalledTimes(2);
    expect(compileAsync).toHaveBeenNthCalledWith(2, second, camera, scene);

    cancel();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not start another mesh after cancellation', async () => {
    vi.useFakeTimers();
    const scene = new Scene();
    addMesh(scene);
    addMesh(scene);
    const camera = new PerspectiveCamera();
    let resolveCompile!: () => void;
    const compileAsync = vi.fn(
      () => new Promise<void>((resolve) => {
        resolveCompile = resolve;
      }),
    );
    const renderer = { compileAsync } as unknown as Parameters<typeof warmSceneShadersInIdleSlices>[0];

    const cancel = warmSceneShadersInIdleSlices(renderer, scene, camera);
    await vi.advanceTimersByTimeAsync(96);
    expect(compileAsync).toHaveBeenCalledTimes(1);

    cancel();
    resolveCompile();
    await Promise.resolve();
    await Promise.resolve();

    expect(vi.getTimerCount()).toBe(0);
    expect(compileAsync).toHaveBeenCalledTimes(1);
  });
});
