import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';
import {
  dispatchQualityGpuCleanup,
} from '@/engine/graphics/graphicsSettingsStorage';
import {
  evictQualityDependentGpuCache,
  registerQualityGpuCleanupListener,
  resetQualityGpuCleanupListenerForTests,
} from '@/engine/graphics/graphicsGpuCleanup';
import {
  clearCanvasTextureCacheForTests,
  getCachedCanvasTexture,
} from '@/engine/three/cachedCanvasTexture';

vi.mock('@react-three/drei', () => ({
  useGLTF: {
    clear: vi.fn(),
  },
}));

describe('graphicsGpuCleanup', () => {
  beforeEach(() => {
    resetQualityGpuCleanupListenerForTests();
    vi.mocked(useGLTF.clear).mockClear();
  });

  afterEach(() => {
    clearCanvasTextureCacheForTests();
    resetQualityGpuCleanupListenerForTests();
    vi.unstubAllGlobals();
  });

  it('evicts GLTF loader cache and module texture pools', () => {
    const dispose = vi.fn();
    getCachedCanvasTexture('test:floor', () => ({ dispose } as unknown as THREE.CanvasTexture));

    evictQualityDependentGpuCache();

    expect(useGLTF.clear).toHaveBeenCalled();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('evicts directly mounted room GLBs missing from the generic prop registry', () => {
    evictQualityDependentGpuCache();

    expect(useGLTF.clear).toHaveBeenCalledWith(POLYHAVEN_MODELS.oldBedFrame);
    expect(useGLTF.clear).toHaveBeenCalledWith(POLYHAVEN_MODELS.hangingPictureFrame);
  });

  it('removes the registered event listener before re-arming after HMR', () => {
    const listeners = new Map<string, Set<EventListener>>();
    vi.stubGlobal('window', {
      addEventListener(type: string, listener: EventListener) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(listener);
      },
      removeEventListener(type: string, listener: EventListener) {
        listeners.get(type)?.delete(listener);
      },
      dispatchEvent(event: Event) {
        for (const listener of listeners.get(event.type) ?? []) listener(event);
        return true;
      },
    });

    registerQualityGpuCleanupListener();
    expect(listeners.get('volodka:quality-gpu-cleanup')?.size).toBe(1);

    resetQualityGpuCleanupListenerForTests();

    expect(listeners.get('volodka:quality-gpu-cleanup')?.size).toBe(0);
    registerQualityGpuCleanupListener();
    expect(listeners.get('volodka:quality-gpu-cleanup')?.size).toBe(1);
  });

  it('registerQualityGpuCleanupListener reacts to dispatchQualityGpuCleanup', () => {
    const listeners = new Map<string, Set<EventListener>>();
    vi.stubGlobal('window', {
      addEventListener(type: string, listener: EventListener) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(listener);
      },
      removeEventListener(type: string, listener: EventListener) {
        listeners.get(type)?.delete(listener);
      },
      dispatchEvent(event: Event) {
        for (const listener of listeners.get(event.type) ?? []) {
          listener(event);
        }
        return true;
      },
    });

    registerQualityGpuCleanupListener();
    dispatchQualityGpuCleanup('low');

    expect(useGLTF.clear).toHaveBeenCalled();
  });
});
