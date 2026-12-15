import { renderHook } from '@testing-library/react';
import { BoxGeometry, Mesh, MeshStandardMaterial, Scene } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as gltfScale from '@/engine/assets/gltfScale';
import { useGltfPropPlacement } from './useGltfPropPlacement';

describe('useGltfPropPlacement', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not schedule a second bounds traversal after a valid synchronous measurement', () => {
    const scene = new Scene();
    scene.add(new Mesh(new BoxGeometry(2, 3, 4), new MeshStandardMaterial()));
    const measureSpy = vi.spyOn(gltfScale, 'measureGltfBounds');
    const idleCallback = vi.fn(() => 1);
    vi.stubGlobal('requestIdleCallback', idleCallback);

    const { result } = renderHook(() => useGltfPropPlacement(scene, {}));

    expect(measureSpy).toHaveBeenCalledTimes(1);
    expect(idleCallback).not.toHaveBeenCalled();
    expect(result.current.scale).toBeGreaterThan(0);
    expect(Number.isFinite(result.current.footY)).toBe(true);
  });
});
