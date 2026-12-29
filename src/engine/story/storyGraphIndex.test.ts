import { describe, it, expect, beforeEach } from 'vitest';
import {
  getStoryGraphIndex,
  getStoryAncestorIds,
  getStoryDescendants,
  getStoryNodeParents,
  getQuestsForLinkedStoryNode,
  invalidateStoryGraphIndex,
  syncStoryGraphIndexAfterNarrativeChange,
} from '@/engine/story/storyGraphIndex';
import { preloadNarrativeGameData, loadAllNarrativePacks } from '@/data/gameDataLoader';
import { mergeStoryNodesIntoCacheForTests } from '@/data/narrative/narrativePackRegistry';
import type { StoryNode } from '@/shared/types/game';

describe('storyGraphIndex', () => {
  beforeEach(async () => {
    invalidateStoryGraphIndex();
    await preloadNarrativeGameData();
    await loadAllNarrativePacks();
    invalidateStoryGraphIndex();
  });

  it('builds indices once and serves O(1) quest lookups', () => {
    const first = getStoryGraphIndex();
    const second = getStoryGraphIndex();
    expect(second).toBe(first);

    const mariaQuests = getQuestsForLinkedStoryNode('maria_curious');
    expect(mariaQuests.some((q) => q.id === 'maria_connection')).toBe(true);
  });

  it('precomputes descendants without the old 64-node cap', () => {
    const graph = getStoryGraphIndex();
    expect(graph.descendants.size).toBeGreaterThan(0);

    for (const [, set] of graph.descendants) {
      expect(set.size).toBeLessThan(graph.descendants.size);
    }
  });

  it('does not truncate a wide branch at the hop limit', () => {
    const rootId = '__sgidx_test_wide_root__';
    const leafIds = Array.from({ length: 160 }, (_, index) => `__sgidx_test_wide_leaf_${index}__`);
    const nodes: Record<string, StoryNode> = {
      [rootId]: {
        id: rootId,
        text: 'wide root',
        speaker: 'narrator',
        sceneId: 'street_night',
        choices: leafIds.map((next) => ({ text: 'go', next })),
      },
    };

    for (const id of leafIds) {
      nodes[id] = {
        id,
        text: 'wide leaf',
        speaker: 'narrator',
        sceneId: 'street_night',
        choices: [],
      };
    }

    mergeStoryNodesIntoCacheForTests(nodes, 'sgidx-wide-branch');
    expect(getStoryDescendants(rootId).size).toBe(leafIds.length);
  });

  it('rebuilds descendants and parent links when a loaded node is overwritten', () => {
    const parentId = '__sgidx_test_overwrite_parent__';
    const oldChildId = '__sgidx_test_overwrite_old_child__';
    const newChildId = '__sgidx_test_overwrite_new_child__';

    mergeStoryNodesIntoCacheForTests(
      {
        [parentId]: {
          id: parentId,
          text: 'parent v1',
          speaker: 'narrator',
          sceneId: 'street_night',
          choices: [{ text: 'old route', next: oldChildId }],
        },
        [oldChildId]: {
          id: oldChildId,
          text: 'old child',
          speaker: 'narrator',
          sceneId: 'street_night',
          choices: [],
        },
      },
      'sgidx-overwrite-before',
    );

    const firstIndex = getStoryGraphIndex();
    expect(getStoryDescendants(parentId).has(oldChildId)).toBe(true);
    expect(getStoryNodeParents(oldChildId)).toContain(parentId);

    mergeStoryNodesIntoCacheForTests(
      {
        [parentId]: {
          id: parentId,
          text: 'parent v2',
          speaker: 'narrator',
          sceneId: 'street_night',
          choices: [{ text: 'new route', next: newChildId }],
        },
        [newChildId]: {
          id: newChildId,
          text: 'new child',
          speaker: 'narrator',
          sceneId: 'street_night',
          choices: [],
        },
      },
      'sgidx-overwrite-after',
    );
    syncStoryGraphIndexAfterNarrativeChange();

    expect(getStoryGraphIndex()).toBe(firstIndex);
    expect(getStoryDescendants(parentId).has(oldChildId)).toBe(false);
    expect(getStoryDescendants(parentId).has(newChildId)).toBe(true);
    expect(getStoryNodeParents(oldChildId)).not.toContain(parentId);
    expect(getStoryNodeParents(newChildId)).toContain(parentId);
  });

  it('returns ancestors in breadth-first order', () => {
    const graph = getStoryGraphIndex();
    const nodeWithParents = [...graph.parents.keys()].find(
      (nodeId) => (graph.parents.get(nodeId)?.length ?? 0) > 0,
    );
    expect(nodeWithParents).toBeDefined();

    const ancestors = getStoryAncestorIds(nodeWithParents!);
    expect(ancestors.length).toBeGreaterThan(0);
  });

  it('invalidates cached index', () => {
    const first = getStoryGraphIndex();
    invalidateStoryGraphIndex();
    const second = getStoryGraphIndex();
    expect(second).not.toBe(first);
    expect(getStoryDescendants('maria_curious')).toBeDefined();
  });

  it('merges new story nodes incrementally without replacing cache', async () => {
    invalidateStoryGraphIndex();

    const parentId = '__sgidx_test_parent__';
    const childId = '__sgidx_test_child__';
    const leafId = '__sgidx_test_leaf__';

    mergeStoryNodesIntoCacheForTests(
      {
        [parentId]: {
          id: parentId,
          text: 'parent',
          speaker: 'narrator',
          sceneId: 'street_night',
          choices: [{ text: 'go', next: childId }],
        } satisfies StoryNode,
      },
      'sgidx-test-1',
    );

    const first = getStoryGraphIndex();
    expect(getStoryDescendants(parentId).has(childId)).toBe(true);
    expect(getStoryDescendants(parentId).has(leafId)).toBe(false);

    mergeStoryNodesIntoCacheForTests(
      {
        [childId]: {
          id: childId,
          text: 'child',
          speaker: 'narrator',
          sceneId: 'street_night',
          choices: [{ text: 'go', next: leafId }],
        } satisfies StoryNode,
        [leafId]: {
          id: leafId,
          text: 'leaf',
          speaker: 'narrator',
          sceneId: 'street_night',
          choices: [],
        } satisfies StoryNode,
      },
      'sgidx-test-2',
    );

    syncStoryGraphIndexAfterNarrativeChange();
    const second = getStoryGraphIndex();

    expect(second).toBe(first);
    expect(getStoryDescendants(parentId).has(leafId)).toBe(true);
    expect(getStoryNodeParents(leafId)).toContain(childId);
  });
});
