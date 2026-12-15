import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import {
  acquireSharedTexture,
  releaseSharedTexture,
  clearTextureReuseMapForTests,
} from '@/engine/three/textureReuseMap';
import { ObjectPool } from '@/engine/three/objectPool';
import { getScenePropDressingIds } from '@/config/scenePropDressing';
import { getPropModelDefinition } from '@/config/propModelRegistry';
import { getSceneStreetDressingUrls } from '@/config/streetDressingGpuUrls';
import { POLYHAVEN_MODELS } from '@/config/polyhavenAssets';
import {
  handleSceneGpuTransition,
  getSceneGltfAssetIds,
  getScheduleBackedNpcIdsForScene,
  evictSceneGpuCache,
  releaseSceneGpuOnUnload,
  shouldUnloadSceneGpuOnTransition,
} from '@/engine/scene/sceneGpuLifecycle';

describe('textureReuseMap', () => {
  it('ref-counts textures and disposes at zero', () => {
    const dispose = vi.fn();
    const texture = { dispose } as unknown as THREE.Texture;

    acquireSharedTexture('test', () => texture);
    acquireSharedTexture('test', () => texture);
    releaseSharedTexture('test');
    expect(dispose).not.toHaveBeenCalled();

    releaseSharedTexture('test');
    expect(dispose).toHaveBeenCalledTimes(1);
    clearTextureReuseMapForTests();
  });
});

describe('ObjectPool', () => {
  it('reuses released items', () => {
    const factory = vi.fn(() => ({ id: factory.mock.calls.length }));
    const pool = new ObjectPool(factory, undefined, 0);

    const a = pool.acquire();
    expect(a).not.toBeNull();
    pool.release(a!);
    const b = pool.acquire();

    expect(factory).toHaveBeenCalledTimes(1);
    expect(b).toBe(a);
  });

  it('caps burst acquire at maxSize instead of unbounded factory calls', () => {
    let nextId = 1;
    const factory = vi.fn(() => ({ id: nextId++ }));
    const pool = new ObjectPool(factory, undefined, 0, 2);

    const a = pool.acquire();
    const b = pool.acquire();
    const c = pool.acquire();

    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(c).toBeNull();
    expect(factory).toHaveBeenCalledTimes(2);
    expect(pool.inUseCount).toBe(2);
    expect(pool.totalLive).toBe(2);
  });

  it('allows acquire again after release when at capacity', () => {
    let nextId = 1;
    const factory = vi.fn(() => ({ id: nextId++ }));
    const pool = new ObjectPool(factory, undefined, 0, 2);

    const a = pool.acquire()!;
    pool.acquire();
    expect(pool.acquire()).toBeNull();

    pool.release(a);
    const c = pool.acquire();

    expect(c).toBe(a);
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('disposes overflow on release when idle pool is full', () => {
    let nextId = 1;
    const factory = vi.fn(() => ({ id: nextId++ }));
    const disposed: number[] = [];
    const pool = new ObjectPool(
      factory,
      undefined,
      0,
      2,
      (item) => {
        disposed.push(item.id);
      },
    );

    const a = pool.acquire()!;
    const b = pool.acquire()!;
    expect(pool.acquire()).toBeNull();
    pool.release(a);
    pool.release(b);
    pool.release({ id: 99 } as { id: number });

    expect(pool.size).toBe(2);
    expect(pool.capacity).toBe(2);
    expect(disposed).toEqual([99]);
  });

  it('warns when overflow is dropped without disposeOverflow', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let nextId = 1;
    const pool = new ObjectPool(() => ({ id: nextId++ }), undefined, 0, 1);

    const a = pool.acquire()!;
    expect(pool.acquire()).toBeNull();
    pool.release(a);
    pool.release({ id: 99 } as { id: number });

    expect(warn).toHaveBeenCalledWith(
      '[ObjectPool] Pool at capacity and disposeOverflow is unset — item was dropped and may leak GPU resources.',
    );
    warn.mockRestore();
  });
});


function getScenePropModelUrls(sceneId: Parameters<typeof getScenePropDressingIds>[0]): string[] {
  return getScenePropDressingIds(sceneId).flatMap((propId) => {
    const definition = getPropModelDefinition(propId);
    return definition ? [definition.url] : [];
  });
}

describe('sceneGpuLifecycle', () => {
  it('maps only mounted scene GLTF assets and excludes retired procedural-shell impostors', () => {
    expect(getSceneGltfAssetIds('cafe_evening')).toContain('env_cafe_props');
    expect(getSceneGltfAssetIds('volodka_room')).toContain('player_volodka');
    expect(getSceneGltfAssetIds('cafe_evening')).not.toContain('interior_cafe');
    expect(getSceneGltfAssetIds('office_day')).not.toContain('interior_office');
    expect(getSceneGltfAssetIds('library_day')).not.toContain('interior_library');
    expect(getSceneGltfAssetIds('river_pier')).not.toContain('interior_pier');
  });

  it('does not preload High-only manifest environment bundles on Low/Medium', () => {
    expect(getSceneGltfAssetIds('cafe_evening', 'lite')).not.toContain('env_cafe_props');
    expect(getSceneGltfAssetIds('cafe_evening', 'highUltra')).toContain('env_cafe_props');
    expect(getSceneGltfAssetIds('volodka_room', 'lite')).toContain('player_volodka');
  });

  it('handleSceneGpuTransition does not throw for unknown scenes', () => {
    expect(() => handleSceneGpuTransition('battle', 'office_day')).not.toThrow();
  });

  describe('evictSceneGpuCache', () => {
    beforeEach(() => {
      vi.spyOn(useGLTF, 'clear').mockImplementation(() => {});
      vi.spyOn(THREE.Cache, 'remove').mockImplementation(() => {});
    });

    it('evicts GLTF assets, prop GLBs, and NPC GLBs for the scene being left', () => {
      evictSceneGpuCache('volodka_room');

      // player_volodka GLTF asset (multiple LOD/variant URLs)
      expect(useGLTF.clear).toHaveBeenCalledWith('/models/characters/volodka/volodka_runtime.meshopt.glb');
      expect(THREE.Cache.remove).toHaveBeenCalledWith('/models/characters/volodka/volodka_runtime.meshopt.glb');
      // FIX S13-10: ai3dgen deferred props (poetic_compiler/neural_filter/
      // digital_amulet) were removed from volodka_room prop dressing — they
      // overlapped the bed. No longer expected in eviction. Room furniture GLBs
      // (gothicBed, paintedWoodenTable, etc.) are loaded via AuthoredRoomProp
      // Suspense, not the prop-dressing preload path, so they aren't in the
      // eviction spy list either.
      // viktor shares the male_02 Quaternius rig (npcMeshShare) — eviction clears the shared URL
      expect(useGLTF.clear).toHaveBeenCalledWith('/models/npcs/_rigs/male_02.glb');
    });

    it('evicts NPC GLBs for the scene being left', () => {
      evictSceneGpuCache('cafe_evening');

      expect(useGLTF.clear).toHaveBeenCalledWith('/models/npcs/cafe_barista.glb');
      expect(useGLTF.clear).toHaveBeenCalledWith('/models/npcs/albert.glb');
      expect(THREE.Cache.remove).toHaveBeenCalledWith('/models/npcs/cafe_barista.glb');
    });

    it('preloads schedule-backed Quaternius NPCs for cafe_evening', () => {
      const ids = getScheduleBackedNpcIdsForScene('cafe_evening');
      expect(ids).toContain('albert');
      expect(ids).toContain('zarema');
      expect(ids).toContain('cafe_barista');
    });

    it('keeps prop GLBs shared between from and keep scenes', () => {
      const sourceUrls = new Set(getScenePropModelUrls('office_day'));
      const keepUrls = new Set(getScenePropModelUrls('library_day'));
      const sharedUrls = [...sourceUrls].filter((url) => keepUrls.has(url));
      const sourceOnlyUrls = [...sourceUrls].filter((url) => !keepUrls.has(url));

      expect(sharedUrls.length).toBeGreaterThan(0);
      expect(sourceOnlyUrls.length).toBeGreaterThan(0);

      evictSceneGpuCache('office_day', 'library_day');

      for (const url of sharedUrls) {
        expect(useGLTF.clear).not.toHaveBeenCalledWith(url);
        expect(THREE.Cache.remove).not.toHaveBeenCalledWith(url);
      }
      for (const url of sourceOnlyUrls) {
        expect(useGLTF.clear).toHaveBeenCalledWith(url);
        expect(THREE.Cache.remove).toHaveBeenCalledWith(url);
      }
    });
  });


  it('evicts high-only prop and street resources when destination quality is Lite', () => {
    // The source set is intentionally unfiltered: it may contain resources
    // loaded before a High → Low/Medium preset change.
    const sourcePropIds = getScenePropDressingIds('street_night');
    const destinationPropIds = new Set(getScenePropDressingIds('street_night', 'lite'));
    expect(sourcePropIds).toContain('polyhaven_street_lamp');
    expect([...sourcePropIds].filter((id) => !destinationPropIds.has(id))).toContain('polyhaven_street_lamp');

    const sourceStreetUrls = getSceneStreetDressingUrls('street_night');
    const destinationStreetUrls = new Set(getSceneStreetDressingUrls('street_night', 'lite'));
    expect(sourceStreetUrls).toContain(POLYHAVEN_MODELS.streetLamp);
    expect([...sourceStreetUrls].filter((url) => !destinationStreetUrls.has(url))).toContain(POLYHAVEN_MODELS.streetLamp);
  });

  it('evicts direct room furniture that has no active consumer in the destination scene', () => {
    evictSceneGpuCache('volodka_room', 'cafe_evening');

    expect(useGLTF.clear).toHaveBeenCalledWith(POLYHAVEN_MODELS.oldBedFrame);
    expect(useGLTF.clear).toHaveBeenCalledWith(POLYHAVEN_MODELS.hangingPictureFrame);
  });

  it('keeps GLBs shared across scene-prop and street-visual owners', () => {
    evictSceneGpuCache('street_night', 'city_square');

    // street_night owns these through ScenePropDressing, while city_square
    // consumes the same model URLs through AuthoredPlazaProp/preload URLs.
    expect(useGLTF.clear).not.toHaveBeenCalledWith(POLYHAVEN_MODELS.streetLamp);
    expect(THREE.Cache.remove).not.toHaveBeenCalledWith(POLYHAVEN_MODELS.streetLamp);
    expect(useGLTF.clear).not.toHaveBeenCalledWith(POLYHAVEN_MODELS.utilityBox);
    expect(useGLTF.clear).not.toHaveBeenCalledWith(POLYHAVEN_MODELS.powerBox);
  });

  describe('releaseSceneGpuOnUnload', () => {
    beforeEach(() => {
      vi.spyOn(useGLTF, 'clear').mockImplementation(() => {});
      vi.spyOn(THREE.Cache, 'remove').mockImplementation(() => {});
    });

    it('skips derived-variant hops (same GPU pool family)', () => {
      expect(shouldUnloadSceneGpuOnTransition('pier_evening', 'river_pier')).toBe(false);
      releaseSceneGpuOnUnload('pier_evening', 'river_pier');
      expect(useGLTF.clear).not.toHaveBeenCalled();
    });

    it('evicts cafe-only prop GLBs while retaining models shared with the street', () => {
      const sourceUrls = new Set(getScenePropModelUrls('cafe_evening'));
      const keepUrls = new Set([
        ...getScenePropModelUrls('street_night'),
        ...getSceneStreetDressingUrls('street_night'),
      ]);
      const sharedUrls = [...sourceUrls].filter((url) => keepUrls.has(url));
      const sourceOnlyUrls = [...sourceUrls].filter((url) => !keepUrls.has(url));

      expect(sharedUrls.length).toBeGreaterThan(0);
      expect(sourceOnlyUrls.length).toBeGreaterThan(0);

      releaseSceneGpuOnUnload('cafe_evening', 'street_night');

      for (const url of sharedUrls) {
        expect(useGLTF.clear).not.toHaveBeenCalledWith(url);
        expect(THREE.Cache.remove).not.toHaveBeenCalledWith(url);
      }
      for (const url of sourceOnlyUrls) {
        expect(useGLTF.clear).toHaveBeenCalledWith(url);
        expect(THREE.Cache.remove).toHaveBeenCalledWith(url);
      }
    });
  });
});
