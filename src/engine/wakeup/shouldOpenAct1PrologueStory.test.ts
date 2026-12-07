import { describe, expect, it } from 'vitest';
import {
  shouldOpenAct1PrologueStory,
  shouldReassertAct1PrologueStory,
} from './shouldOpenAct1PrologueStory';

describe('shouldOpenAct1PrologueStory', () => {
  it('opens only at start before explore_mode is visited', () => {
    expect(shouldOpenAct1PrologueStory({ currentNodeId: 'start', showStoryOverlay: false, visitedNodes: [] })).toBe(true);
  });
  it('blocks when explore_mode is already visited', () => {
    expect(shouldOpenAct1PrologueStory({ currentNodeId: 'start', showStoryOverlay: false, visitedNodes: ['start', 'explore_mode'] })).toBe(false);
  });
  it('blocks when player already left the start node', () => {
    expect(shouldOpenAct1PrologueStory({ currentNodeId: 'corridor_door', showStoryOverlay: false, visitedNodes: ['start'] })).toBe(false);
  });
  it('blocks when start overlay is already open', () => {
    expect(shouldOpenAct1PrologueStory({ currentNodeId: 'start', showStoryOverlay: true, visitedNodes: [] })).toBe(false);
  });
  it('blocks after e2e bridge promotes closed overlay hub', () => {
    expect(shouldOpenAct1PrologueStory({ currentNodeId: 'explore_mode', showStoryOverlay: false, visitedNodes: ['start', 'explore_mode'] })).toBe(false);
  });
});

describe('shouldReassertAct1PrologueStory', () => {
  const base = {
    currentNodeId: 'explore_mode',
    diegeticNarrativeNodeId: null,
    activeTimelineId: null,
    choiceLog: [] as string[],
  };

  it('repairs a lost start plate after an automatic hub promotion', () => {
    expect(shouldReassertAct1PrologueStory(base)).toBe(true);
  });
  it('does not reopen the start plate after the player chose from it', () => {
    expect(shouldReassertAct1PrologueStory({
      ...base,
      choiceLog: [JSON.stringify({ n: 'start', t: 'Осмотреться по сторонам', k: 'story' })],
    })).toBe(false);
  });
  it('does not duplicate a start plate that is already visible', () => {
    expect(shouldReassertAct1PrologueStory({ ...base, diegeticNarrativeNodeId: 'start' })).toBe(false);
  });
  it('does not interrupt the active wake timeline', () => {
    expect(shouldReassertAct1PrologueStory({ ...base, activeTimelineId: 'intro_wakeup' })).toBe(false);
  });
  it('does not reassert after the player has moved to another story node', () => {
    expect(shouldReassertAct1PrologueStory({ ...base, currentNodeId: 'room_terminal_wake' })).toBe(false);
  });
  it('ignores malformed choice-log entries', () => {
    expect(shouldReassertAct1PrologueStory({ ...base, choiceLog: ['not-json'] })).toBe(true);
  });
});
