/**
 * Хук идеального пролога — оркестрация загрузки + фаз.
 * Единственный владелец фаз пролога: boot → film → title → handoff.
 * Прогресс загрузки отражает завершённые этапы preloading, а не таймерную имитацию.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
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

export function useProloguePerfection(onComplete: () => void): UseProloguePerfectionReturn {
  const [phase, setPhase] = useState<ProloguePhase>('boot');
  const [progress, setProgress] = useState(0);
  const [preloadFailed, setPreloadFailed] = useState(false);
  const [innerIdx, setInnerIdx] = useState(0);
  const progressRef = useRef(progress);
  const bootAdvancePendingRef = useRef(false);
  progressRef.current = progress;

  useEffect(() => {
    let cancelled = false;

    const preload = async () => {
      try {
        const { prefetchStoryNodes } = await import('@/data/gameDataLoader');
        await prefetchStoryNodes([...PROLOGUE_PERFECTION.preloadStoryNodes]);
        if (!cancelled) {
          setProgress(0.35);
        }

        const { preloadPhysicsChunk } = await import('@/engine/physics/preloadPhysicsChunk');
        await preloadPhysicsChunk();
        if (!cancelled) {
          setProgress(0.75);
        }

        await import('@/components/game/FirstReadingCelebration');
        if (!cancelled) {
          setProgress(1);
        }
      } catch (e) {
        devWarn('[ProloguePerfection] preload failed, will fallback', e);
        if (!cancelled) {
          // Allow the authored film to continue in degraded mode, but never
          // present a failed preload as a successful load to the player.
          setPreloadFailed(true);
          setProgress(1);
        }
      }
    };

    void preload();

    return () => {
      cancelled = true;
    };
  }, []);

  const goNext = useCallback(() => {
    setPhase((prev) => {
      if (prev === 'boot') {
        if (progressRef.current < 1) {
          bootAdvancePendingRef.current = true;
          return prev;
        }
        return 'film';
      }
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
    if (phase !== 'boot' || progress < 1 || !bootAdvancePendingRef.current) return;
    bootAdvancePendingRef.current = false;
    setPhase('film');
  }, [phase, progress]);

  useEffect(() => {
    if (phase === 'film') {
      // PrologueFilm owns the five-shot edit and advances only after its final shot.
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
