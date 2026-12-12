/**
 * Хук идеального пролога — оркестрация загрузки + фаз.
 * Единственный владелец фаз пролога: boot → film → title → handoff.
 * Прогресс загрузки отражает завершённые этапы preloading, а не таймерную имитацию.
 */

import { useCallback, useEffect, useState } from 'react';
import { PROLOGUE_PERFECTION, type ProloguePhase } from './prologuePerfectionConstants';

import { devWarn } from '@/shared/utils/devLog';
interface UseProloguePerfectionReturn {
  phase: ProloguePhase;
  progress: number;
  preloadFailed: boolean;
  innerText: string;
  goNext: () => void;
  skipAll: () => void;
}

export function useProloguePerfection(onComplete: () => void, startInFilm = false): UseProloguePerfectionReturn {
  const [phase, setPhase] = useState<ProloguePhase>(startInFilm ? 'film' : 'boot');
  const [progress, setProgress] = useState(0);
  const [preloadFailed, setPreloadFailed] = useState(false);
  const [innerIdx, setInnerIdx] = useState(0);
  useEffect(() => {
    let cancelled = false;

    // Preloads are warm-up work for the playable scene after the film. They
    // must never gate the opening movie: the film uses its own Three.js Canvas
    // and does not depend on Rapier or the first-reading overlay.
    const runPreloadTask = async (
      label: string,
      weight: number,
      task: () => Promise<unknown>,
    ) => {
      try {
        await task();
      } catch (error) {
        devWarn(`[ProloguePerfection] ${label} preload failed; film continues`, error);
        if (!cancelled) setPreloadFailed(true);
      } finally {
        if (!cancelled) {
          // Progress represents completed attempts, including a visibly
          // degraded task; the film has already been allowed to proceed.
          setProgress((current) => Math.min(1, current + weight));
        }
      }
    };

    void Promise.all([
      runPreloadTask('story', 0.35, async () => {
        const { prefetchStoryNodes } = await import('@/data/gameDataLoader');
        await prefetchStoryNodes([...PROLOGUE_PERFECTION.preloadStoryNodes]);
      }),
      runPreloadTask('physics', 0.4, async () => {
        // Let the first authored shot mount and paint before parsing the large
        // gameplay scene chunk and initializing Rapier WASM in the background.
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 8_000);
        });
        const { preloadPhysicsChunk } = await import('@/engine/physics/preloadPhysicsChunk');
        await preloadPhysicsChunk();
      }),
      runPreloadTask('first-reading presentation', 0.25, async () => {
        await import('@/components/game/FirstReadingCelebration');
      }),
    ]);

    return () => {
      cancelled = true;
    };
  }, []);

  const goNext = useCallback(() => {
    setPhase((prev) => {
      if (prev === 'boot') return 'film';
      if (prev === 'film') return 'title';
      if (prev === 'breath') return 'title'; // legacy fallback
      if (prev === 'title') return 'handoff';
      if (prev === 'eyeOpen') return 'title'; // legacy fallback
      return prev;
    });
  }, []);

  const skipAll = useCallback(() => {
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    if (phase === 'film') {
      // PrologueFilm owns the twenty-five-shot, 180-second edit and advances only after its final shot.
      return;
    }
    if (phase === 'eyeOpen') {
      const t = setTimeout(() => setPhase('title'), 1200);
      return () => clearTimeout(t);
    }
    if (phase === 'title') {
      const t = setTimeout(() => setPhase('handoff'), PROLOGUE_PERFECTION.titleCardDurationMs);
      return () => clearTimeout(t);
    }
    if (phase === 'handoff') {
      const t = setTimeout(onComplete, 600);
      return () => clearTimeout(t);
    }
  }, [phase, onComplete]);

  const innerText = PROLOGUE_PERFECTION.innerMonologue[innerIdx] ?? PROLOGUE_PERFECTION.innerMonologue[0];

  useEffect(() => {
    if (phase !== 'breath') return;
    const id = setInterval(() => {
      setInnerIdx((i) => (i + 1) % PROLOGUE_PERFECTION.innerMonologue.length);
    }, 2800);
    return () => clearInterval(id);
  }, [phase]);

  return {
    phase,
    progress,
    preloadFailed,
    innerText,
    goNext,
    skipAll,
  };
}
