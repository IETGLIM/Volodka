import { getQuestDefinitions } from '@/data/gameDataLoader';
import { NPC_QUEST_BARKS } from '@/data/npcQuestBarks';
import { getGameSnapshot } from '@/engine/GameActionDispatcher';
import type { QuestDefinition } from '@/shared/types/game';
import { resolveCanonicalNpcId } from '@/shared/npcIdAliases';
import { findNextRequiredQuestObjective } from '@/shared/quest/questObjectives';

function firstIncompleteObjective(
  def: QuestDefinition,
  completed: Record<string, boolean>,
): (typeof def.objectives)[number] | undefined {
  return findNextRequiredQuestObjective(def.objectives, completed);
}

/** Proximity bark hint when the player has an active side quest involving this NPC. */
export function resolveNpcQuestBark(npcId: string): string | null {
  const canonicalId = resolveCanonicalNpcId(npcId);
  const quests = getGameSnapshot().quests;
  const definitions = getQuestDefinitions();

  for (const entry of NPC_QUEST_BARKS[canonicalId] ?? []) {
    const questState = quests.find((q) => q.questId === entry.questId && q.status === 'active');
    if (!questState) continue;

    const definition = definitions.find((d) => d.id === entry.questId);
    if (!definition || definition.questType !== 'side') continue;

    const entryObjective = entry.objectiveId
      ? definition.objectives.find((objective) => objective.id === entry.objectiveId)
      : undefined;
    if (entryObjective?.optional === true) continue;
    if (entry.objectiveId && questState.objectives[entry.objectiveId]) continue;

    return entry.text;
  }

  for (const questState of quests) {
    if (questState.status !== 'active') continue;

    const definition = definitions.find((d) => d.id === questState.questId);
    if (!definition || definition.questType !== 'side') continue;

    const incomplete = firstIncompleteObjective(definition, questState.objectives);
    if (!incomplete) continue;

    if (incomplete.type === 'npc_talked' && resolveCanonicalNpcId(incomplete.target ?? '') === canonicalId) {
      return incomplete.poemPowerHint ?? incomplete.description;
    }

    if (
      definition.questGiverNpcId
      && resolveCanonicalNpcId(definition.questGiverNpcId) === canonicalId
      && definition.hint
      && incomplete.id === definition.objectives[0]?.id
    ) {
      return definition.hint;
    }
  }

  return null;
}
