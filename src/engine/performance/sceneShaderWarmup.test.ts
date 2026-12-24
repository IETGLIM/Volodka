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

  it('compiles one mesh per idle slice and schedules the next after the current compile returns', async () => {
    vi.useFakeTimers();
    const scene = new Scene();
    const first = addMesh(scene);
    const second = addMesh(scene);
    const camera = new PerspectiveCamera();
    const compile = vi.fn();
    const renderer = { compile } as unknown as Parameters<typeof warmSceneShadersInIdleSlices>[0];

    const cancel = warmSceneShadersInIdleSlices(renderer, scene, camera);
    expect(compile).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(96);
    expect(compile).toHaveBeenCalledTimes(1);
    expect(compile).toHaveBeenNthCalledWith(1, first, camera, scene);

    await vi.advanceTimersByTimeAsync(96);
    expect(compile).toHaveBeenCalledTimes(2);
    expect(compile).toHaveBeenNthCalledWith(2, second, camera, scene);

    cancel();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('continues warming later meshes when one material fails synchronous compilation', async () => {
    vi.useFakeTimers();
    const scene = new Scene();
    const first = addMesh(scene);
    const second = addMesh(scene);
    const camera = new PerspectiveCamera();
    const compile = vi.fn()
      .mockImplementationOnce(() => {
        throw new Error('unsupported shader');
      })
      .mockImplementation(() => undefined);
    const renderer = { compile } as unknown as Parameters<typeof warmSceneShadersInIdleSlices>[0];

    const cancel = warmSceneShadersInIdleSlices(renderer, scene, camera);
    await vi.advanceTimersByTimeAsync(96);
    expect(compile).toHaveBeenNthCalledWith(1, first, camera, scene);

    await vi.advanceTimersByTimeAsync(96);
    expect(compile).toHaveBeenCalledTimes(2);
    expect(compile).toHaveBeenNthCalledWith(2, second, camera, scene);

    cancel();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not start another mesh after cancellation', async () => {
    vi.useFakeTimers();
    const scene = new Scene();
    addMesh(scene);
    addMesh(scene);
    const camera = new PerspectiveCamera();
    const compile = vi.fn();
    const renderer = { compile } as unknown as Parameters<typeof warmSceneShadersInIdleSlices>[0];

    const cancel = warmSceneShadersInIdleSlices(renderer, scene, camera);
    await vi.advanceTimersByTimeAsync(96);
    expect(compile).toHaveBeenCalledTimes(1);

    cancel();
    await vi.advanceTimersByTimeAsync(96);

    expect(vi.getTimerCount()).toBe(0);
    expect(compile).toHaveBeenCalledTimes(1);
  });
});
