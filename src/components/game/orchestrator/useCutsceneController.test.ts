import { describe, expect, it, beforeEach, vi } from 'vitest';
import { eventBus } from '@/engine/EventBus';
import { bindCutsceneControllerRetryListeners } from './cutsceneControllerRetry';
import {
  resetCinematicTimelineOrchestratorForTests,
  startCinematicTimeline,
} from '@/engine/cinematic/cinematicTimelineOrchestrator';
import {
  armEntryBeatFromZone,
  getEntryBeatPhase,
  isEntryBeatInFlight,
  markEntryBeatCutscenePlaying,
  markEntryBeatHubPromoted,
  resetEntryBeatState,
} from '@/engine/interaction/entryBeatState';

/**
 * Cutscene controller relies on entryBeatState to avoid canceling in-flight door beats.
 * These tests document the contract useCutsceneController depends on.
 */
describe('useCutsceneController entry beat contract', () => {
  beforeEach(() => {
    resetEntryBeatState();
    resetCinematicTimelineOrchestratorForTests();
  });

  it('hub promotion clears in-flight state so cleanup may cancel stale sessions', () => {
    armEntryBeatFromZone('corridor_door');
    markEntryBeatCutscenePlaying('corridor_door');
    expect(isEntryBeatInFlight('corridor_door')).toBe(true);

    markEntryBeatHubPromoted();
    expect(getEntryBeatPhase()).toBe('hubPromoted');
    expect(isEntryBeatInFlight('corridor_door')).toBe(false);
  });

  it('does not treat idle as in-flight after reset', () => {
    armEntryBeatFromZone('corridor_door');
    resetEntryBeatState();
    expect(isEntryBeatInFlight()).toBe(false);
  });
});

describe('useCutsceneController skipActiveCutscene', () => {
  it('placeholder for hook integration — covered by entryBeatState + cutsceneDefToTimeline + narrativeOpenHelpers', () => {
    expect(true).toBe(true);
  });
});

describe('useCutsceneController retry signals', () => {
  it('retries deferred entry cutscenes when the scene transition gate clears', () => {
    const onRetry = vi.fn();
    const unsubscribe = bindCutsceneControllerRetryListeners(onRetry);

    eventBus.emit('scene:loaded', {
      sceneId: 'volodka_corridor',
      fromSceneId: 'volodka_room',
    });
    eventBus.emit('scene:transition_failed', {
      reason: 'test',
      targetScene: 'volodka_corridor',
      fromScene: 'volodka_room',
      errorCode: 'test',
    });
    eventBus.emit('cinematic:timeline_complete', { timelineId: 'test' });
    eventBus.emit('cinematic:timeline_stop', { timelineId: 'test' });

    expect(onRetry).toHaveBeenCalledTimes(4);
    unsubscribe();

    eventBus.emit('scene:loaded', {
      sceneId: 'volodka_corridor',
      fromSceneId: 'volodka_room',
    });
    expect(onRetry).toHaveBeenCalledTimes(4);
  });
});

describe('useCutsceneController timeline wiring', () => {
  it('receives synchronous completion from reduced-motion timelines when subscribed before start', async () => {
    const { cutsceneDefToTimeline } = await import('@/engine/cinematic/cutsceneToTimeline');
    const { CUTSCENES } = await import('@/data/cutscenes');
    const corridorCutscene = Object.values(CUTSCENES).find(
      (def) => def.triggerStoryNode === 'corridor_door',
    );
    expect(corridorCutscene).toBeDefined();
    const timeline = cutsceneDefToTimeline(corridorCutscene!);
    const completed: string[] = [];
    const unsubscribe = eventBus.on('cinematic:timeline_complete', ({ timelineId }) => {
      if (timelineId === timeline.id) completed.push(timelineId);
    });

    startCinematicTimeline({ def: timeline, options: { skipMotion: true } });

    expect(completed).toEqual([timeline.id]);
    unsubscribe();
  });

  it('cutsceneDefToTimeline ids match story cutscene playback contract', async () => {
    const { cutsceneDefToTimeline } = await import('@/engine/cinematic/cutsceneToTimeline');
    const { CUTSCENES } = await import('@/data/cutscenes');
    const cutscene = CUTSCENES.act1_prologue;
    const def = cutsceneDefToTimeline(cutscene);
    expect(def.id).toBe(`cutscene_${cutscene.id}`);
    expect(def.fallbackMs).toBeGreaterThan(cutscene.textDurationMs);
    expect(def.phases.length).toBeGreaterThan(0);
  });
});
