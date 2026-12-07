import { hasVisitedNode } from '@/shared/visitedNodesIndex';

export interface Act1PrologueGateState {
  currentNodeId: string | null;
  showStoryOverlay: boolean;
  visitedNodes: readonly string[];
}

/** Gate deferred wake handoff so cutscene end / timers cannot reopen start after Act I exploration. */
export function shouldOpenAct1PrologueStory(state: Act1PrologueGateState): boolean {
  if (state.currentNodeId !== 'start') return false;
  if (hasVisitedNode(state.visitedNodes, 'explore_mode')) return false;
  if (state.showStoryOverlay) return false;
  return true;
}

export interface Act1PrologueReassertState {
  currentNodeId: string | null;
  diegeticNarrativeNodeId: string | null;
  activeTimelineId: string | null;
  choiceLog: readonly string[];
}

/** True when the wake handoff lost its opening beat before the player made a choice. */
export function shouldReassertAct1PrologueStory(state: Act1PrologueReassertState): boolean {
  if (state.currentNodeId !== 'start' && state.currentNodeId !== 'explore_mode') return false;
  if (state.diegeticNarrativeNodeId === 'start') return false;
  if (state.activeTimelineId === 'intro_wakeup') return false;

  // A fast player (or an automated accessibility/test input) can choose before
  // the delayed handoff watchdog fires. The first choice is logged synchronously
  // before the hub is entered, so never resurrect the opening plate afterwards.
  return !state.choiceLog.some((entry) => {
    try {
      const parsed = JSON.parse(entry) as { n?: unknown; k?: unknown };
      return parsed.n === 'start' && parsed.k === 'story';
    } catch {
      return false;
    }
  });
}
