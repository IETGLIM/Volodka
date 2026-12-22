/**
 * Runtime narrative pack registry — story acts and dialogue parts load on demand
 * instead of merging ~244KB story + ~239KB dialogue at preload time.
 */

import type { DialogueNode, StoryNode } from '@/shared/types/game';
import { devWarn } from '@/shared/utils/devLog';

export type StoryPackId = 'act1' | 'act2' | 'act3' | 'act4' | 'act5' | 'act6' | 'act7' | 'chk';

/** Satellite story files merged in buildStoryNodes but not act-sized — loaded with parent acts or on demand. */
export type StorySatellitePackId =
  | 'act1Extended'
  | 'act1CafeOffice'
  | 'act1OfficeAftermath'
  | 'act1RoomExpanded'
  | 'act2Expanded'
  | 'act3Expanded'
  | 'act4Expanded'
  | 'act5Expanded'
  | 'act6Expanded'
  | 'act7Expanded'
  | 'solnysh'
  | 'act4QuietHour'
  | 'act4SideQuests'
  | 'chkExtended'
  | 'pier'
  | 'library'
  | 'factory'
  | 'resistance'
  | 'epilogue'
  | 'phase5Quests'
  | 'expansionQuests'
  | 'aaaExpansion'
  | 'streetLegends'
  | 'pierVoices'
  | 'pierEcho'
  | 'factionContracts'
  | 'act5DreamWorld'
  | 'act34CaseExpansions'
  | 'zaryaFourthVoice';
export type DialoguePackId =
  | 'part1'
  | 'part1AlbertExpanded'
  | 'part2'
  | 'part2Expanded'
  | 'part3'
  | 'part3Expanded'
  | 'part4'
  | 'part4Expanded'
  | 'part5'
  | 'part5Expanded'
  | 'expanded'
  | 'exploration'
  | 'chk'
  | 'returns'
  | 'milestones'
  | 'act4New'
  | 'act3ExpandedDialogues'
  | 'act4ExpandedDialogues'
  | 'victoria'
  | 'satelliteBridges';

export const STORY_PACK_ORDER: readonly StoryPackId[] = [
  'act1',
  'act2',
  'act3',
  'act4',
  'act5',
  'act6',
  'act7',
  'chk',
] as const;

export const DIALOGUE_PACK_ORDER: readonly DialoguePackId[] = [
  // FIX (parity, аудит этап 96): порядок повторяет СТАТИЧЕСКОЕ слияние
  // src/data/dialogue/index.ts пакет-в-пакет (поздний пак выигрывает коллизии).
  // Ранее рантайм-порядок расходился со статикой: part1AlbertExpanded стоял
  // 3-м (после part1) вместо 11-го (после part5Expanded), а exploration/chk
  // были поменяны местами. Коллизий ключей не было, но расхождение было
  // не защищено тестом — narrativeDialogueRegistryParity.test.ts теперь
  // фиксирует эквивалентность (идентичность множеств и deep-equal узлов).
  'returns',
  'part1',
  'part2',
  'part2Expanded',
  'part3',
  'part3Expanded',
  'part4',
  'part4Expanded',
  'part5',
  'part5Expanded',
  'part1AlbertExpanded',
  'expanded',
  'chk',
  'exploration',
  // FIX (parity): паки ниже сливались только в статический DIALOGUE_NODES
  // (validate-content, тесты), но не были в runtime-лоадерах — 220 узлов
  // не попадали в кэш сессии. Видимый баг: milestone-диалоги Альберта /
  // Заремы / Марии / Солныш (relationMilestones @50/@80) не резолвились
  // через ensureDialogueNode.
  'milestones',
  'act4New',
  'act3ExpandedDialogues',
  'act4ExpandedDialogues',
  // FIX (аудит, этап 95): диалоговый пак Виктории — последним, зеркально
  // статическому слиянию dialogue/index.ts. ensureDialogueNode подгрузит
  // его по требованию при первом разговоре с хранительницей ключей.
  'victoria',
  // FIX (аудит, этап 84): мосты-темы к сателлитным веткам (202 «мёртвых»
  // узла глубоких разговоров) — последним, зеркально статике. Пак лёгкий
  // (14 хабов), подгружается вместе с любым NPC-разговором по требованию.
  'satelliteBridges',
] as const;

/** Minimal packs for a new game (Act 1 + early NPC / exploration dialogue). */
export const BOOTSTRAP_STORY_PACKS: readonly StoryPackId[] = ['act1'];
/** Акт-1 milestone-диалоги нужны сразу (порог отношения 50 достижим в акте 1). */
export const BOOTSTRAP_DIALOGUE_PACKS: readonly DialoguePackId[] = [
  'part1',
  'part1AlbertExpanded',
  'exploration',
  'milestones',
];

type PackChangeListener = () => void;

const storyLoaders: Record<StoryPackId, () => Promise<Record<string, StoryNode>>> = {
  act1: () => import('../story/act1').then((m) => m.STORY_NODES_ACT1),
  act2: () => import('../story/act2').then((m) => m.STORY_NODES_ACT2),
  act3: () => import('../story/act3').then((m) => m.STORY_NODES_ACT3),
  act4: () => import('../story/act4').then((m) => m.STORY_NODES_ACT4),
  act5: () => import('../story/act5').then((m) => m.STORY_NODES_ACT5),
  act6: () => import('../story/act6').then((m) => m.STORY_NODES_ACT6),
  act7: () => import('../story/act7').then((m) => m.STORY_NODES_ACT7),
  chk: () => import('../chkTolpa/storyNodes').then((m) => m.CHK_STORY_NODES),
};

const storySatelliteLoaders: Record<
  StorySatellitePackId,
  () => Promise<Record<string, StoryNode>>
> = {
  act1Extended: () => import('../story/act1Extended').then((m) => m.STORY_NODES_ACT1_EXTENDED),
  act1CafeOffice: () =>
    import('../story/act1ExtendedCafeOffice').then((m) => m.STORY_NODES_ACT1_CAFE_OFFICE),
  act1OfficeAftermath: () =>
    import('../story/act1ExtendedOfficeAftermath').then((m) => m.STORY_NODES_ACT1_OFFICE_AFTERMATH),
  act1RoomExpanded: () =>
    import('../story/act1-room-expanded').then((m) => m.ACT1_ROOM_EXPANDED_NODES),
  act2Expanded: () =>
    import('../story/act2-story-expanded').then((m) => m.ACT2_STORY_EXPANDED_NODES),
  act3Expanded: () =>
    import('../story/act3-story-expanded').then((m) => m.ACT3_STORY_EXPANDED_NODES),
  act4Expanded: () =>
    import('../story/act4-story-expanded').then((m) => m.ACT4_STORY_EXPANDED_NODES),
  act5Expanded: () =>
    import('../story/act5-story-expanded').then((m) => m.ACT5_STORY_EXPANDED_NODES),
  act6Expanded: () =>
    import('../story/act6-story-expanded').then((m) => m.ACT6_STORY_EXPANDED_NODES),
  act7Expanded: () =>
    import('../story/act7-story-expanded').then((m) => m.ACT7_STORY_EXPANDED_NODES),
  solnysh: () => import('../story/solnyshStory').then((m) => m.STORY_NODES_SOLNYSH),
  act4QuietHour: () =>
    import('../story/act4QuietHour').then((m) => m.STORY_NODES_ACT4_QUIET_HOUR),
  act4SideQuests: () =>
    import('../story/act4SideQuestStory').then((m) => m.STORY_NODES_ACT4_SIDE_QUESTS),
  chkExtended: () =>
    import('../chkTolpa/storyNodesExtended').then((m) => m.CHK_STORY_NODES_EXTENDED),
  pier: () => import('../story/pierStory').then((m) => m.STORY_NODES_PIER),
  library: () => import('../story/libraryStory').then((m) => m.STORY_NODES_LIBRARY),
  factory: () => import('../story/factoryStory').then((m) => m.STORY_NODES_FACTORY),
  resistance: () => import('../story/resistanceStory').then((m) => m.STORY_NODES_RESISTANCE),
  epilogue: () => import('../story/epilogueStory').then((m) => m.STORY_NODES_EPILOGUE),
  phase5Quests: () => import('../story/phase5QuestStory').then((m) => m.STORY_NODES_PHASE5_QUESTS),
  expansionQuests: () => import('../story/expansionQuestStory').then((m) => m.STORY_NODES_EXPANSION_QUESTS),
  // FIX (parity): AAA expansion story nodes (aaaExpansionStory.ts — 8 side-quest
  // chains referenced by aaaExpansionQuests.ts linkedStoryNodeId(s)) were merged
  // in the static buildStoryNodes() but had NO lazy loader here — at runtime
  // ensureStoryNode() threw "Story node not found" for all 38 nodes.
  aaaExpansion: () => import('../story/aaaExpansionStory').then((m) => m.AAA_EXPANSION_STORY_NODES),
  // «Уличные легенды» — 5 сайд-квест цепочек (streetLegendsQuests.ts).
  // Same pattern as aaaExpansion: merged in static buildStoryNodes(), needs a
  // lazy loader here so ensureStoryNode() can resolve sl_* nodes at runtime.
  streetLegends: () => import('../story/streetLegendsStory').then((m) => m.STREET_LEGENDS_STORY_NODES),
  pierVoices: () => import('../story/pierVoicesStory').then((m) => m.PIER_VOICES_STORY_NODES),
  // «Эхо пирса» (v4.25.0) — 7 узлов квеста ep_pier_echo (pierEchoQuest.ts).
  // Same parity pattern: static merge + lazy loader, иначе ensureStoryNode
  // бросит «not found» в рантайме (урок v4.8.9).
  pierEcho: () => import('../story/pierEchoStory').then((m) => m.PIER_ECHO_STORY_NODES),
  // ZF-пак «Заря-М — четвёртый голос» (v4.48.20) — 15 узлов вертикального
  // среза эпизода (zaryaFourthVoiceStory.ts). Same parity pattern: static
  // merge + lazy loader, иначе ensureStoryNode бросит «not found» в рантайме.
  zaryaFourthVoice: () =>
    import('../story/zaryaFourthVoiceStory').then((m) => m.ZARYA_FOURTH_VOICE_STORY_NODES),
  // «Фракционные поручения» (v4.18.0) — 28 узлов 5 фракционных квестов
  // (factionContracts.ts). Same parity pattern: static merge + lazy loader,
  // иначе ensureStoryNode бросит «not found» в рантайме (урок v4.8.9).
  factionContracts: () =>
    import('../story/factionContractsStory').then((m) => m.FACTION_CONTRACTS_STORY_NODES),
  // «Мир Снов» (v4.10.0) — 11 узлов сна/пустоты для dreamworld_lost_child и
  // void_echo_poem. Same parity pattern: static merge + lazy loader, иначе
  // ensureStoryNode бросит «not found» в рантайме (урок v4.8.9).
  act5DreamWorld: () => import('../story/act5DreamWorld').then((m) => m.ACT5_DREAM_WORLD_STORY_NODES),
  // Acts 3–4 Case Expansions (v4.17.0) — 19 узлов многобитовых кейсов
  // (roof/vault/maria/thread). Same parity pattern: static merge + lazy loader.
  act34CaseExpansions: () =>
    import('../story/act34CaseExpansions').then((m) => m.ACT34_CASE_EXPANSION_STORY_NODES),
};

/** Satellites loaded automatically when their parent act pack loads. */
const ACT_STORY_SATELLITES: Partial<Record<StoryPackId, readonly StorySatellitePackId[]>> = {
  act1: ['act1Extended', 'act1CafeOffice', 'act1OfficeAftermath', 'act1RoomExpanded', 'solnysh'],
  act2: ['act2Expanded'],
  act3: ['act3Expanded'],
  act4: ['act4Expanded', 'act4QuietHour'],
  act5: ['act5Expanded', 'act5DreamWorld'],
  act6: ['act6Expanded'],
  act7: ['act7Expanded'],
  chk: ['chkExtended'],
};

/** Side-story satellites loaded on demand after main acts when resolving a node id. */
export const STANDALONE_STORY_SATELLITE_ORDER: readonly StorySatellitePackId[] = [
  'pier',
  'library',
  'factory',
  'resistance',
  'epilogue',
  'phase5Quests',
  'expansionQuests',
  'act5DreamWorld',
  'act4SideQuests',
  'aaaExpansion',
  'streetLegends',
  'pierVoices',
  'pierEcho',
  'zaryaFourthVoice',
  'factionContracts',
  'act34CaseExpansions',
] as const;

const dialogueLoaders: Record<DialoguePackId, () => Promise<Record<string, DialogueNode>>> = {
  part1: () => import('../dialogue/part1-albert').then((m) => m.DIALOGUE_PART1),
  part1AlbertExpanded: () => import('../dialogue/part1-albert-expanded').then((m) => m.ALBERT_EXPANDED_DIALOGUE),
  part2: () => import('../dialogue/part2-npcs').then((m) => m.DIALOGUE_PART2),
  part2Expanded: () => import('../dialogue/part2-npcs-expanded').then((m) => m.DIALOGUE_PART2_EXPANDED),
  part3: () => import('../dialogue/part3-mid').then((m) => m.DIALOGUE_PART3),
  part3Expanded: () => import('../dialogue/part3-mid-expanded').then((m) => m.DIALOGUE_PART3_EXPANDED),
  part4: () => import('../dialogue/part4-late').then((m) => m.DIALOGUE_PART4),
  part4Expanded: () => import('../dialogue/part4-late-expanded').then((m) => m.DIALOGUE_PART4_EXPANDED),
  part5: () => import('../dialogue/part5-final').then((m) => m.DIALOGUE_PART5),
  part5Expanded: () => import('../dialogue/part5-final-expanded').then((m) => m.DIALOGUE_PART5_EXPANDED),
  expanded: () => import('../expandedDialogueNodes').then((m) => m.EXPANDED_DIALOGUE_NODES),
  exploration: () => import('../explorationDialogueNodes').then((m) => m.EXPLORATION_DIALOGUE_NODES),
  chk: () => import('../chkTolpa/dialogues').then((m) => m.CHK_DIALOGUE_NODES),
  returns: () => import('../dialogue/returnDialogues').then((m) => m.RETURN_DIALOGUE_NODES),
  milestones: () => import('../dialogue/milestoneDialogues').then((m) => m.MILESTONE_DIALOGUE_NODES),
  act4New: () => import('../dialogue/act4_newDialogues').then((m) => m.DIALOGUE_ACT4_NEW),
  act3ExpandedDialogues: () =>
    import('../dialogue/act3_expandedDialogues').then((m) => m.DIALOGUE_ACT3_EXPANDED),
  act4ExpandedDialogues: () =>
    import('../dialogue/act4_expandedDialogues').then((m) => m.DIALOGUE_ACT4_EXPANDED),
  victoria: () => import('../dialogue/victoriaDialogues').then((m) => m.DIALOGUE_VICTORIA),
  satelliteBridges: () => import('../dialogue/satelliteBridges').then((m) => m.SATELLITE_BRIDGE_NODES),
};

const storyNodes: Record<string, StoryNode> = {};
const dialogueNodes: Record<string, DialogueNode> = {};

const loadedStoryPacks = new Set<StoryPackId>();
const loadedStorySatellitePacks = new Set<StorySatellitePackId>();
const loadedDialoguePacks = new Set<DialoguePackId>();
const loadingStoryPacks = new Map<StoryPackId, Promise<void>>();
const loadingStorySatellitePacks = new Map<StorySatellitePackId, Promise<void>>();
const loadingDialoguePacks = new Map<DialoguePackId, Promise<void>>();

const packChangeListeners = new Set<PackChangeListener>();

let sceneExploreHubsLoaded = false;

async function loadSceneExploreHubsInternal(): Promise<void> {
  if (sceneExploreHubsLoaded) return;
  const { STORY_NODES_SCENE_EXPLORE_HUBS } = await import('../story/sceneExploreHubs');
  mergeNodesIntoCache(storyNodes, STORY_NODES_SCENE_EXPLORE_HUBS, 'sceneExploreHubs', 'story');
  sceneExploreHubsLoaded = true;
  notifyPackChange();
}

/** Merge pack nodes into the session cache; later packs win (same as Object.assign). */
function mergeNodesIntoCache<T>(
  cache: Record<string, T>,
  nodes: Record<string, T>,
  packLabel: string,
  kind: 'story' | 'dialogue',
): void {
  for (const [nodeId, node] of Object.entries(nodes)) {
    if (Object.prototype.hasOwnProperty.call(cache, nodeId)) {
      devWarn(
        `[narrativePackRegistry] ${kind} node "${nodeId}" from pack "${packLabel}" overwrites an earlier definition`,
      );
    }
    cache[nodeId] = node;
  }
}

function notifyPackChange(): void {
  for (const listener of packChangeListeners) listener();
}

/** Test hook — merge without going through dynamic import. */
export function mergeStoryNodesIntoCacheForTests(
  nodes: Record<string, StoryNode>,
  packLabel: string,
): void {
  mergeNodesIntoCache(storyNodes, nodes, packLabel, 'story');
}

/** Test hook — merge without going through dynamic import. */
export function mergeDialogueNodesIntoCacheForTests(
  nodes: Record<string, DialogueNode>,
  packLabel: string,
): void {
  mergeNodesIntoCache(dialogueNodes, nodes, packLabel, 'dialogue');
}

export function onNarrativePacksChanged(listener: PackChangeListener): () => void {
  packChangeListeners.add(listener);
  return () => packChangeListeners.delete(listener);
}

export function getLoadedStoryPackIds(): readonly StoryPackId[] {
  return [...loadedStoryPacks];
}

export function getLoadedStorySatellitePackIds(): readonly StorySatellitePackId[] {
  return [...loadedStorySatellitePacks];
}

export function getLoadedDialoguePackIds(): readonly DialoguePackId[] {
  return [...loadedDialoguePacks];
}

export function getStoryNodesCache(): Readonly<Record<string, StoryNode>> {
  // Readonly = consumer contract; cache grows until session reset (lazy pack loads).
  return storyNodes;
}

export function getDialogueNodesCache(): Readonly<Record<string, DialogueNode>> {
  return dialogueNodes;
}

export function hasStoryNode(nodeId: string): boolean {
  return nodeId in storyNodes;
}

export function hasDialogueNode(nodeId: string): boolean {
  return nodeId in dialogueNodes;
}

async function loadStorySatellitePackInternal(id: StorySatellitePackId): Promise<void> {
  if (loadedStorySatellitePacks.has(id)) return;

  let pending = loadingStorySatellitePacks.get(id);
  if (!pending) {
    pending = storySatelliteLoaders[id]()
      .then((nodes) => {
        mergeNodesIntoCache(storyNodes, nodes, id, 'story');
        loadedStorySatellitePacks.add(id);
        notifyPackChange();
      })
      .finally(() => {
        loadingStorySatellitePacks.delete(id);
      });
    loadingStorySatellitePacks.set(id, pending);
  }

  await pending;
}

async function loadActStorySatellites(actId: StoryPackId): Promise<void> {
  const satellites = ACT_STORY_SATELLITES[actId];
  if (!satellites?.length) return;

  // Preserve the same merge order as STORY_NODE_SOURCES in buildStoryNodes.ts.
  // Concurrent imports that write on completion make duplicate IDs race-dependent.
  for (const satellite of satellites) {
    await loadStorySatellitePackInternal(satellite);
  }
}

async function loadStoryPackInternal(id: StoryPackId): Promise<void> {
  if (loadedStoryPacks.has(id)) return;

  let pending = loadingStoryPacks.get(id);
  if (!pending) {
    pending = storyLoaders[id]()
      .then(async (nodes) => {
        mergeNodesIntoCache(storyNodes, nodes, id, 'story');
        loadedStoryPacks.add(id);
        notifyPackChange();
        await loadActStorySatellites(id);
      })
      .finally(() => {
        loadingStoryPacks.delete(id);
      });
    loadingStoryPacks.set(id, pending);
  }

  await pending;
}

async function loadAllStorySatellitePacksInternal(): Promise<void> {
  // Standalone sources follow the same declared order as STORY_NODE_SOURCES.
  for (const satellite of STANDALONE_STORY_SATELLITE_ORDER) {
    await loadStorySatellitePackInternal(satellite);
  }
}

async function loadDialoguePackInternal(id: DialoguePackId): Promise<void> {
  if (loadedDialoguePacks.has(id)) return;

  let pending = loadingDialoguePacks.get(id);
  if (!pending) {
    pending = dialogueLoaders[id]()
      .then((nodes) => {
        mergeNodesIntoCache(dialogueNodes, nodes, id, 'dialogue');
        loadedDialoguePacks.add(id);
        notifyPackChange();
      })
      .finally(() => {
        loadingDialoguePacks.delete(id);
      });
    loadingDialoguePacks.set(id, pending);
  }

  await pending;
}

export async function loadStoryPack(id: StoryPackId): Promise<void> {
  await loadStoryPackInternal(id);
}

export async function loadDialoguePack(id: DialoguePackId): Promise<void> {
  await loadDialoguePackInternal(id);
}

export async function loadSceneExploreHubs(): Promise<void> {
  await loadSceneExploreHubsInternal();
}

export async function loadBootstrapNarrativePacks(): Promise<void> {
  // Preserve source precedence: Act 1 + satellites, exploration hubs, then
  // dialogue packs in their canonical bootstrap order.
  for (const pack of BOOTSTRAP_STORY_PACKS) {
    await loadStoryPackInternal(pack);
  }
  await loadSceneExploreHubsInternal();
  for (const pack of BOOTSTRAP_DIALOGUE_PACKS) {
    await loadDialoguePackInternal(pack);
  }
}

export async function loadAllNarrativePacks(): Promise<void> {
  // A node ID can be defined by more than one pack. Merging as imports finish
  // made the active text depend on network/cache timing instead of source order.
  // Load each ordered source before advancing to the next one.
  for (const pack of STORY_PACK_ORDER) {
    await loadStoryPackInternal(pack);
    // buildStoryNodes places scene exploration hubs directly after Act 1.
    if (pack === 'act1') {
      await loadSceneExploreHubsInternal();
    }
  }
  await loadAllStorySatellitePacksInternal();
  for (const pack of DIALOGUE_PACK_ORDER) {
    await loadDialoguePackInternal(pack);
  }
}

export async function ensureStoryNode(nodeId: string): Promise<void> {
  if (hasStoryNode(nodeId)) return;

  for (const pack of STORY_PACK_ORDER) {
    await loadStoryPackInternal(pack);
    if (hasStoryNode(nodeId)) return;
  }

  await loadSceneExploreHubsInternal();
  if (hasStoryNode(nodeId)) return;

  for (const satellite of STANDALONE_STORY_SATELLITE_ORDER) {
    await loadStorySatellitePackInternal(satellite);
    if (hasStoryNode(nodeId)) return;
  }

  throw new Error(`[narrativePackRegistry] Story node "${nodeId}" not found`);
}

export async function ensureDialogueNode(nodeId: string): Promise<void> {
  if (hasDialogueNode(nodeId)) return;

  for (const pack of DIALOGUE_PACK_ORDER) {
    await loadDialoguePackInternal(pack);
    if (hasDialogueNode(nodeId)) return;
  }

  throw new Error(`[narrativePackRegistry] Dialogue node "${nodeId}" not found`);
}

/** Ensure every referenced node id is available (save load / journal). */
export async function ensureNarrativeNodeIds(nodeIds: readonly string[]): Promise<void> {
  const unique = [...new Set(nodeIds.filter(Boolean))];
  if (unique.length === 0) return;

  await Promise.all(
    unique.map(async (nodeId) => {
      if (hasStoryNode(nodeId) || hasDialogueNode(nodeId)) return;

      for (const pack of STORY_PACK_ORDER) {
        await loadStoryPackInternal(pack);
        if (hasStoryNode(nodeId)) return;
      }
      for (const pack of DIALOGUE_PACK_ORDER) {
        await loadDialoguePackInternal(pack);
        if (hasDialogueNode(nodeId)) return;
      }
      for (const satellite of STANDALONE_STORY_SATELLITE_ORDER) {
        await loadStorySatellitePackInternal(satellite);
        if (hasStoryNode(nodeId)) return;
      }
    }),
  );
}

function scheduleIdleWork(fn: () => void, fallbackMs: number): void {
  if (typeof requestIdleCallback !== 'undefined') {
    requestIdleCallback(fn, { timeout: fallbackMs });
    return;
  }
  globalThis.setTimeout(fn, fallbackMs);
}

export function prefetchStoryNodes(nodeIds: readonly (string | null | undefined)[]): void {
  const pending = nodeIds.filter((id): id is string => !!id && !hasStoryNode(id));
  if (pending.length === 0) return;

  scheduleIdleWork(() => {
    void (async () => {
      for (const nodeId of pending) {
        try {
          await ensureStoryNode(nodeId);
        } catch {
          /* choice may point to dialogue-only id — ignore */
        }
      }
    })().catch((err) => {
      devWarn('[narrativePackRegistry] prefetchStoryNodes failed:', err);
    });
  }, 50);
}

/** Low-priority sequential prefetch of unloaded story acts after bootstrap. */
export function prefetchRemainingStoryPacksInIdle(): void {
  scheduleIdleWork(() => {
    void (async () => {
      for (const pack of STORY_PACK_ORDER) {
        if (loadedStoryPacks.has(pack)) continue;
        await loadStoryPackInternal(pack);
      }
    })().catch((err) => {
      devWarn('[narrativePackRegistry] prefetchRemainingStoryPacksInIdle failed:', err);
    });
  }, 200);
}

/** Warm dialogue choice targets so the next talk does not hitch on pack load. */
export function prefetchDialogueNodes(nodeIds: readonly (string | null | undefined)[]): void {
  const pending = nodeIds.filter((id): id is string => !!id && !hasDialogueNode(id));
  if (pending.length === 0) return;

  scheduleIdleWork(() => {
    void (async () => {
      for (const nodeId of pending) {
        try {
          await ensureDialogueNode(nodeId);
        } catch {
          /* choice may point to story-only id — ignore */
        }
      }
    })().catch((err) => {
      devWarn('[narrativePackRegistry] prefetchDialogueNodes failed:', err);
    });
  }, 50);
}

const DEFAULT_DIALOGUE_FRONTIER_DEPTH = 2;
const DEFAULT_DIALOGUE_FRONTIER_MAX_NODES = 24;

/**
 * BFS prefetch of dialogue choice frontiers (depth 2 by default).
 * Safe: caps node count, ignores missing/story-only ids, idle-scheduled.
 */
export function prefetchDialogueFrontier(
  rootNodeIds: readonly (string | null | undefined)[],
  depth: number = DEFAULT_DIALOGUE_FRONTIER_DEPTH,
  maxNodes: number = DEFAULT_DIALOGUE_FRONTIER_MAX_NODES,
): void {
  const seeds = [...new Set(rootNodeIds.filter((id): id is string => !!id))];
  if (seeds.length === 0 || depth < 1) return;

  scheduleIdleWork(() => {
    void (async () => {
      const visited = new Set<string>();
      let frontier = seeds;
      let remaining = Math.max(1, Math.floor(depth));

      while (frontier.length > 0 && remaining > 0 && visited.size < maxNodes) {
        const nextFrontier: string[] = [];
        for (const nodeId of frontier) {
          if (visited.has(nodeId) || visited.size >= maxNodes) continue;
          visited.add(nodeId);
          try {
            await ensureDialogueNode(nodeId);
          } catch {
            continue;
          }
          const node = dialogueNodes[nodeId];
          if (!node?.choices?.length) continue;
          for (const choice of node.choices) {
            if (choice.next && !visited.has(choice.next)) {
              nextFrontier.push(choice.next);
            }
          }
        }
        frontier = nextFrontier;
        remaining -= 1;
      }
    })().catch((err) => {
      devWarn('[narrativePackRegistry] prefetchDialogueFrontier failed:', err);
    });
  }, 50);
}

/** Low-priority sequential prefetch of unloaded dialogue packs after bootstrap. */
export function prefetchRemainingDialoguePacksInIdle(): void {
  scheduleIdleWork(() => {
    void (async () => {
      for (const pack of DIALOGUE_PACK_ORDER) {
        if (loadedDialoguePacks.has(pack)) continue;
        await loadDialoguePackInternal(pack);
      }
    })().catch((err) => {
      devWarn('[narrativePackRegistry] prefetchRemainingDialoguePacksInIdle failed:', err);
    });
  }, 250);
}

/** Test / dev reset — not used in production hot path. */
export function resetNarrativePackRegistryForTests(): void {
  for (const key of Object.keys(storyNodes)) delete storyNodes[key];
  for (const key of Object.keys(dialogueNodes)) delete dialogueNodes[key];
  loadedStoryPacks.clear();
  loadedStorySatellitePacks.clear();
  loadedDialoguePacks.clear();
  loadingStoryPacks.clear();
  loadingStorySatellitePacks.clear();
  loadingDialoguePacks.clear();
  sceneExploreHubsLoaded = false;
}
