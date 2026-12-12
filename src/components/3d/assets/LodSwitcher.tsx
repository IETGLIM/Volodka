import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { useFrameTick } from '@/engine/frame/useFrameTick';
import { Group, Vector3 } from 'three';
import { resolveAssetUrl, resolveAssetUrlsForQuality, type GltfAssetDefinition } from '@/config/assetManifest';
import { extendGltfLoader } from '@/engine/assets/gltfPipeline';
import { scheduleGltfPreload, GltfPreloadPriority } from '@/engine/assets/gltfPreloadScheduler';
import { useGraphicsQuality } from '@/engine/graphics/useGraphicsQuality';

const extendLoader = extendGltfLoader as unknown as NonNullable<Parameters<typeof useGLTF>[3]>;

export interface LodSwitcherRenderInfo {
  activeUrlRef: React.MutableRefObject<string>;
  distanceRef: React.MutableRefObject<number>;
  urls: readonly string[];
}

export interface LodSwitcherProps {
  asset: GltfAssetDefinition;
  /** All LOD urls are preloaded; read activeUrlRef each frame for visibility swaps */
  children: (info: LodSwitcherRenderInfo) => React.ReactNode;
}

/**
 * Distance-based LOD selector — preloads only the distinct LOD URLs used by
 * the active quality tier; only one LOD scene is mounted at a time.
 */
export function LodSwitcher({ asset, children }: LodSwitcherProps) {
  const anchorRef = useRef<Group>(null);
  const worldPosRef = useRef(new Vector3());
  const { preset } = useGraphicsQuality();
  const activeUrlRef = useRef(resolveAssetUrl(asset, preset.compression, 0, preset.lodBias));
  const distanceRef = useRef(0);
  const camera = useThree((s) => s.camera);

  const urls = useMemo(
    () => resolveAssetUrlsForQuality(asset, preset.compression, preset.lodBias),
    [asset, preset.compression, preset.lodBias],
  );

  useEffect(() => {
    // Session 9 perf: route through gltfPreloadScheduler to avoid a sync parse-batch
    // when several LOD assets mount at once (5 NPCs × 3 LODs = 15 parses).
    const selectedUrl = resolveAssetUrl(
      asset,
      preset.compression,
      distanceRef.current,
      preset.lodBias,
    );
    if (selectedUrl) activeUrlRef.current = selectedUrl;

    for (const url of urls) {
      scheduleGltfPreload(
        url,
        () => useGLTF.preload(url, true, true, extendLoader),
        GltfPreloadPriority.Low,
      );
    }
  }, [asset, preset.compression, preset.lodBias, urls]);

  useFrameTick(
    'misc',
    () => {
      if (!anchorRef.current || urls.length === 0) return;
      const dist = camera.position.distanceTo(
        anchorRef.current.getWorldPosition(worldPosRef.current),
      );
      distanceRef.current = dist;
      const next = resolveAssetUrl(asset, preset.compression, dist, preset.lodBias);
      if (next && next !== activeUrlRef.current) activeUrlRef.current = next;
    },
    { label: 'LodSwitcher' },
  );

  return (
    <group ref={anchorRef}>
      {children({ activeUrlRef, distanceRef, urls })}
    </group>
  );
}
