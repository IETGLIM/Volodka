import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isSceneEntryNodeCompatible,
  openLinkedStory,
  peekPendingEntryBeatFromZoneInteraction,
  triggerSceneEntryStoryIfNeeded,
} from './narrativeOpenHelpers';
import { SCENE_ENTRY_NODE_TO_HUB } from '@/shared/sceneExploreHubRegistry';
import { resetEntryBeatState } from './entryBeatState';

const dispatchStateAction = vi.fn();
const closeNarrativeOverlay = vi.fn();
const requestSceneTransition = vi.fn();

let mockSnapshot: {
  activeCutsceneId: string | null;
  currentNodeId: string;
  triggeredCutscenes: string[];
  playerState: { visitedNodes: string[] };
  exploration: { currentSceneId: string };
};

vi.mock('@/engine/StateDispatcher', () => ({
  getGameSnapshot: () => mockSnapshot,
  dispatchStateAction: (...args: unknown[]) => dispatchStateAction(...args),
}));

vi.mock('@/engine/GameActionDispatcher', () => ({
  getGameSnapshot: () => mockSnapshot,
  dispatchGameAction: (...args: unknown[]) => dispatchStateAction(...args),
}));

vi.mock('@/store/gameStore', () => ({
  getGameStore: () => mockSnapshot,
}));

vi.mock('@/data/gameDataLoader', () => ({
  ensureStoryNode: vi.fn().mockResolvedValue(undefined),
  getStoryNodes: () => ({
    corridor_door: { id: 'corridor_door', sceneId: 'volodka_corridor', choices: [] },
    go_to_cafe: { id: 'go_to_cafe', sceneId: 'street_night', choices: [] },
    cafe_enter: { id: 'cafe_enter', sceneId: 'cafe_evening', choices: [] },
  }),
}));

vi.mock('@/data/cutscenes', () => ({
  getCutsceneForNode: (nodeId: string) =>
    nodeId === 'corridor_door' ? { id: 'act1_corridor_solnysh' } : undefined,
}));

vi.mock('@/store/visitedNodesIndex', () => ({
  hasVisitedNode: (visited: string[], nodeId: string) => visited.includes(nodeId),
}));

vi.mock('@/engine/scene/narrativeOverlay', () => ({
  openNarrativeOverlay: vi.fn(),
  closeNarrativeOverlay: () => closeNarrativeOverlay(),
  closeDiegeticNarrative: vi.fn(),
}));

vi.mock('@/engine/scene/sceneTransition', () => ({
  requestSceneTransition: (...args: unknown[]) => requestSceneTransition(...args),
}));

vi.mock('@/engine/guidedStory/createGuidedStoryDeps', () => ({
  getStoryNodeSceneId: (nodeId: string) => {
    const map: Record<string, string> = {
      corridor_door: 'volodka_corridor',
      go_to_cafe: 'street_night',
      cafe_enter: 'cafe_evening',
      act2_albert_hint: 'cafe_evening',
      start_diagnosis: 'office_day',
    };
    return map[nodeId];
  },
}));

vi.mock('@/shared/sceneExploreHubRegistry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/sceneExploreHubRegistry')>();
  return {
    ...actual,
    isExploreHubNode: (nodeId: string) => nodeId.endsWith('_explore_mode') || nodeId === 'explore_mode',
  };
});

describe('scene-entry node ownership', () => {
  it('keeps the street handoff out of the cafe arrival registry', () => {
    expect(SCENE_ENTRY_NODE_TO_HUB.go_to_cafe).toBeUndefined();
    expect(SCENE_ENTRY_NODE_TO_HUB.cafe_enter).toBe('cafe_explore_mode');
  });

  it('rejects loaded entry nodes whose authored scene differs from the destination', () => {
    expect(isSceneEntryNodeCompatible('go_to_cafe', 'cafe_evening')).toBe(false);
    expect(isSceneEntryNodeCompatible('cafe_enter', 'cafe_evening')).toBe(true);
    // An unresolved lazy-pack node is not rejected before its pack is loaded.
    expect(isSceneEntryNodeCompatible('not_loaded_yet', 'cafe_evening')).toBe(true);
  });
});

describe('triggerSceneEntryStoryIfNeeded', () => {
  beforeEach(() => {
    dispatchStateAction.mockClear();
    closeNarrativeOverlay.mockClear();
    requestSceneTransition.mockClear();
    resetEntryBeatState();
    mockSnapshot = {
      activeCutsceneId: null,
      currentNodeId: 'explore_mode',
      triggeredCutscenes: [],
      playerState: { visitedNodes: [] },
      exploration: { currentSceneId: 'volodka_corridor' },
    };
  });

  it('starts corridor_door entry when walking from room to corridor', async () => {
    triggerSceneEntryStoryIfNeeded('volodka_corridor', 'volodka_room');
    await Promise.resolve();
    expect(dispatchStateAction).toHaveBeenCalledWith({
      type: 'story/setCurrentNodeId',
      nodeId: 'corridor_door',
    });
  });

  it('skips corridor_door when entering from the street', () => {
    triggerSceneEntryStoryIfNeeded('volodka_corridor', 'street_night');
    expect(dispatchStateAction).not.toHaveBeenCalled();
  });

  it('promotes to corridor hub when already on entry node after cutscene played', () => {
    mockSnapshot.currentNodeId = 'corridor_door';
    mockSnapshot.triggeredCutscenes = ['act1_corridor_solnysh'];
    triggerSceneEntryStoryIfNeeded('volodka_corridor', 'volodka_room');
    expect(dispatchStateAction).toHaveBeenCalledWith({
      type: 'story/setCurrentNodeId',
      nodeId: 'corridor_explore_mode',
    });
  });

  it('re-arms corridor_door cutscene when already on entry node with pending cinematic', async () => {
    mockSnapshot.currentNodeId = 'corridor_door';
    triggerSceneEntryStoryIfNeeded('volodka_corridor', 'volodka_room');
    await Promise.resolve();
    expect(dispatchStateAction).toHaveBeenCalledWith({
      type: 'story/setCurrentNodeId',
      nodeId: 'corridor_explore_mode',
    });
    await Promise.resolve();
    expect(dispatchStateAction).toHaveBeenCalledWith({
      type: 'story/setCurrentNodeId',
      nodeId: 'corridor_door',
    });
  });

  it('does not let a stale street node redirect a cafe entry after its lazy pack loads', async () => {
    mockSnapshot.currentNodeId = 'street_bench_view';
    mockSnapshot.exploration.currentSceneId = 'cafe_evening';

    const opened = await openLinkedStory('go_to_cafe', 'cafe_evening');

    expect(opened).toBe(false);
    expect(requestSceneTransition).not.toHaveBeenCalled();
    expect(dispatchStateAction).not.toHaveBeenCalled();
  });

  it('replays an untriggered corridor arrival cutscene even when its story node is already visited', async () => {
    mockSnapshot.currentNodeId = 'corridor_explore_mode';
    mockSnapshot.playerState.visitedNodes = ['corridor_door'];
    mockSnapshot.triggeredCutscenes = [];
    mockSnapshot.exploration.currentSceneId = 'volodka_corridor';

    await openLinkedStory('corridor_door');

    expect(peekPendingEntryBeatFromZoneInteraction()).toBe('corridor_door');
    expect(dispatchStateAction).toHaveBeenCalledWith({
      type: 'story/visitNode',
      nodeId: 'corridor_door',
    });
    expect(dispatchStateAction).toHaveBeenCalledWith({
      type: 'story/setCurrentNodeId',
      nodeId: 'corridor_door',
    });
    expect(dispatchStateAction).not.toHaveBeenCalledWith({
      type: 'story/setCurrentNodeId',
      nodeId: 'corridor_explore_mode',
    });
  });

  it('publishes the zone entry node before the synchronous scene transition', async () => {
    mockSnapshot.currentNodeId = 'explore_mode';
    mockSnapshot.exploration.currentSceneId = 'volodka_room';
    requestSceneTransition.mockImplementation(() => {
      // SceneTransitionManager calls triggerSceneEntryStoryIfNeeded inline.
      // It must observe corridor_door already selected, so it consumes the
      // existing zone arm instead of starting a duplicate async story open.
      expect(dispatchStateAction).toHaveBeenLastCalledWith({
        type: 'story/setCurrentNodeId',
        nodeId: 'corridor_door',
      });
    });

    await openLinkedStory('corridor_door');

    expect(requestSceneTransition).toHaveBeenCalledWith('volodka_corridor');
  });

  it('skips hub re-arm when openLinkedStory armed corridor_door from zone', async () => {
    mockSnapshot.currentNodeId = 'explore_mode';
    mockSnapshot.exploration.currentSceneId = 'volodka_room';

    await openLinkedStory('corridor_door');

    expect(peekPendingEntryBeatFromZoneInteraction()).toBe('corridor_door');
    dispatchStateAction.mockClear();

    mockSnapshot.currentNodeId = 'corridor_door';
    mockSnapshot.exploration.currentSceneId = 'volodka_corridor';
    triggerSceneEntryStoryIfNeeded('volodka_corridor', 'volodka_room');

    expect(peekPendingEntryBeatFromZoneInteraction()).toBeNull();
    expect(dispatchStateAction).not.toHaveBeenCalledWith({
      type: 'story/setCurrentNodeId',
      nodeId: 'corridor_explore_mode',
    });
  });

  it('promotes to corridor hub on revisit after cutscene played', () => {
    mockSnapshot.playerState.visitedNodes = ['corridor_door'];
    mockSnapshot.triggeredCutscenes = ['act1_corridor_solnysh'];
    mockSnapshot.currentNodeId = 'explore_mode';

    triggerSceneEntryStoryIfNeeded('volodka_corridor', 'volodka_room');

    expect(dispatchStateAction).toHaveBeenCalledWith({
      type: 'story/setCurrentNodeId',
      nodeId: 'corridor_explore_mode',
    });
  });

  it('promotes to home_evening hub on kitchen revisit after cutscene played', () => {
    mockSnapshot.playerState.visitedNodes = ['kitchen_table'];
    mockSnapshot.triggeredCutscenes = ['zarema_first_meeting'];
    mockSnapshot.currentNodeId = 'corridor_explore_mode';
    mockSnapshot.exploration.currentSceneId = 'home_evening';

    triggerSceneEntryStoryIfNeeded('home_evening', 'volodka_corridor');

    expect(dispatchStateAction).toHaveBeenCalledWith({
      type: 'story/setCurrentNodeId',
      nodeId: 'home_evening_explore_mode',
    });
  });

  it('skips door auto-entry when already on a deliberate story beat for the scene', async () => {
    mockSnapshot.currentNodeId = 'act2_albert_hint';
    mockSnapshot.exploration.currentSceneId = 'cafe_evening';

    triggerSceneEntryStoryIfNeeded('cafe_evening', 'street_night');
    await Promise.resolve();

    expect(dispatchStateAction).not.toHaveBeenCalled();
  });

  it('skips door auto-entry for mid-scene office beats not in entry list', () => {
    mockSnapshot.currentNodeId = 'start_diagnosis';
    mockSnapshot.exploration.currentSceneId = 'office_day';

    triggerSceneEntryStoryIfNeeded('office_day', 'cafe_evening');

    expect(dispatchStateAction).not.toHaveBeenCalled();
  });
});
