/**
 * Editorial cue scheduling for the authored opening voice-over.
 * Shot boundaries, not dialogue typewriter events, own these lines.
 */
import { useEffect } from 'react';
import { eventBus } from '@/engine/EventBus';
import type { ProloguePhase } from './prologuePerfectionConstants';
import {
  INTRO_WAKE_NARRATION,
  PROLOGUE_FILM_NARRATION,
} from '@/engine/audio/prologueNarration';
import {
  playPrologueNarration,
  preloadPrologueNarration,
  stopPrologueNarration,
} from '@/engine/audio/prologueNarrationPlayer';

export function PrologueFilmNarrationDirector({ sceneIndex, ready }: { sceneIndex: number; ready: boolean }) {
  useEffect(() => {
    if (!ready) {
      stopPrologueNarration();
      return;
    }

    const cue = PROLOGUE_FILM_NARRATION[sceneIndex];
    if (!cue) {
      stopPrologueNarration();
      return;
    }

    const nextCue = PROLOGUE_FILM_NARRATION
      .slice(sceneIndex + 1)
      .find((item): item is NonNullable<typeof item> => item !== null);
    if (nextCue) preloadPrologueNarration([nextCue.cueId]);

    const timer = window.setTimeout(
      () => playPrologueNarration(cue.cueId),
      cue.startAtMs,
    );

    return () => {
      window.clearTimeout(timer);
      stopPrologueNarration();
    };
  }, [sceneIndex, ready]);

  return null;
}

/** Title card and unmount boundaries belong to the outer prologue phase owner. */
export function ProloguePhaseNarrationDirector({ phase }: { phase: ProloguePhase }) {
  useEffect(() => {
    let bootCueTimer: ReturnType<typeof window.setTimeout> | null = null;

    if (phase === 'boot') {
      stopPrologueNarration();
      preloadPrologueNarration(['boot_open', 'film_city']);
      bootCueTimer = window.setTimeout(() => playPrologueNarration('boot_open'), 180);
    } else if (phase === 'film') {
      preloadPrologueNarration(['film_city', 'film_window', 'film_corridor']);
    } else if (phase === 'title' || phase === 'handoff') {
      stopPrologueNarration();
    }

    return () => {
      if (bootCueTimer !== null) window.clearTimeout(bootCueTimer);
    };
  }, [phase]);

  return null;
}

/** Bridges the same narrator into the gameplay-owned workstation handoff timeline. */
export function IntroWakeNarrationDirector() {
  useEffect(() => {
    const onPhase = (payload: { timelineId: string; phaseId: string }) => {
      if (payload.timelineId !== 'intro_wakeup') return;
      const cueId = INTRO_WAKE_NARRATION[payload.phaseId];
      if (cueId) playPrologueNarration(cueId);
    };
    const onEnd = (payload: { timelineId: string }) => {
      if (payload.timelineId === 'intro_wakeup') stopPrologueNarration(0.9);
    };

    const offPhase = eventBus.on('cinematic:timeline_phase', onPhase);
    const offStop = eventBus.on('cinematic:timeline_stop', onEnd);
    const offSkip = eventBus.on('cinematic:timeline_skip', onEnd);
    const offComplete = eventBus.on('cinematic:timeline_complete', onEnd);

    preloadPrologueNarration(['wake_terminal', 'wake_monitor', 'wake_handoff']);
    return () => {
      offPhase();
      offStop();
      offSkip();
      offComplete();
      stopPrologueNarration(0.25);
    };
  }, []);

  return null;
}
