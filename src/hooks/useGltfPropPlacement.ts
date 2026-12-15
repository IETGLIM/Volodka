import { useEffect, useMemo, useState } from 'react';
import { Object3D } from 'three';
import {
  fitPropGltf,
  measureGltfBounds,
  type PropFitAxis,
} from '@/engine/assets/gltfScale';
import { scheduleSceneIdleTask } from '@/engine/performance/sceneWorkScheduler';

export interface GltfPropPlacementOptions {
  manualScale?: number;
  targetSizeM?: readonly [number, number, number];
  fitAxis?: PropFitAxis;
  /** Y-якорь: 'min' — стоит на полу, 'max' — подвес (верх в origin). См. fitPropGltf. */
  anchorY?: 'min' | 'max';
}

export interface GltfPropPlacement {
  scale: number;
  footY: number;
}

/** Measure a loaded GLB clone and resolve AAA metre-scale placement. */
export function useGltfPropPlacement(
  scene: Object3D,
  options: GltfPropPlacementOptions,
): GltfPropPlacement {
  const { manualScale = 1, targetSizeM, fitAxis, anchorY } = options;

  // v4.8.1 FIX: measure synchronously on first render to avoid the
  // "floating props" flash — requestIdleCallback deferred the bounds
  // measurement, so footY=0 on first frame put tall models (bookshelves,
  // shelves with books, cabinets) with their origin at floor level:
  // bottom half underground, top half (where books sit) floating.
  // Now we try synchronous measurement first; if bounds aren't valid
  // (empty scene / not yet loaded), fall back to idle scheduling.
  const initial = useMemo(() => {
    try {
      const bounds = measureGltfBounds(scene);
      if (bounds.size.x > 0 || bounds.size.y > 0 || bounds.size.z > 0) {
        return {
          placement: fitPropGltf(bounds, { manualScale, targetSizeM, fitAxis, anchorY }),
          measured: true,
        };
      }
    } catch {
      // scene may be a placeholder Object3D before GLB loads
    }
    return {
      placement: { scale: manualScale, footY: 0 },
      measured: false,
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, manualScale, fitAxis, anchorY, targetSizeM?.[0], targetSizeM?.[1], targetSizeM?.[2]]);

  const [placement, setPlacement] = useState<GltfPropPlacement>(initial.placement);

  useEffect(() => {
    // A valid synchronous measurement is already authoritative. Repeating
    // the full world-bounds traversal here doubled scene setup cost for every
    // mounted GLB prop and created one unnecessary idle callback per prop.
    if (initial.measured) {
      setPlacement((previous) =>
        previous.scale === initial.placement.scale && previous.footY === initial.placement.footY
          ? previous
          : initial.placement,
      );
      return;
    }

    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      const bounds = measureGltfBounds(scene);
      const fit = fitPropGltf(bounds, { manualScale, targetSizeM, fitAxis, anchorY });
      setPlacement(fit);
    };

    const cancelScheduledMeasure = scheduleSceneIdleTask(measure);
    return () => {
      cancelled = true;
      cancelScheduledMeasure();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, manualScale, fitAxis, anchorY, targetSizeM?.[0], targetSizeM?.[1], targetSizeM?.[2], initial]);

  return placement;
}
