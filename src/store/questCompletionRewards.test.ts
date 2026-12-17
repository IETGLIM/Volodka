import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchGameAction } from '@/shared/gameBridge/gameActionBridge';
import { useGameStore } from './gameStore';
import { createDefaultPlayerState } from './shared';
import type { QuestDefinition, QuestState } from '@/shared/types/game';
import {
  computeQuestCreditReward,
  getDefaultQuestXp,
} from '@/shared/utils/questRewards';

const TEST_QUEST_DEF: QuestDefinition = {
  id: 'reward_test_quest',
  title: 'Reward Test',
  description: 'Test',
  questType: 'side',
  objectives: [
    {
      id: 'step',
      description: 'Step',
      type: 'flag_set',
      target: 'done',
      completed: false,
    },
  ],
  rewards: [
    { type: 'addKarma', value: 5 },
    { type: 'addXp', value: 10 },
    { type: 'setFlag', flag: 'quest_reward_flag', flagValue: true },
  ],
};

/** v4.19.1: регрессия npcChange-наград — раньше молча отбрасывались. */
const OPTIONAL_QUEST_DEF: QuestDefinition = {
  id: 'optional_reward_test_quest',
  title: 'Optional Reward Test',
  description: 'Required goal with a bonus',
  questType: 'side',
  objectives: [
    { id: 'required', description: 'Required', type: 'flag_set', target: 'required_done', completed: false },
    { id: 'bonus', description: 'Bonus', type: 'flag_set', target: 'bonus_done', completed: false, optional: true },
  ],
};

const OPTIONAL_ACTIVE_QUEST: QuestState = {
  questId: 'optional_reward_test_quest',
  status: 'active',
  objectives: { required: true, bonus: false },
  startedAtTime: 12,
};

const NPC_REWARD_QUEST_DEF: QuestDefinition = {
  id: 'npc_reward_test_quest',
  title: 'NPC Reward Test',
  description: 'Test',
  questType: 'side',
  objectives: [
    {
      id: 'step',
      description: 'Step',
      type: 'flag_set',
      target: 'done',
      completed: false,
    },
  ],
  rewards: [
    { type: 'npcChange', npcId: 'quest_reward_npc', npcChange: { relation: 8 } },
  ],
};

vi.mock('@/data/gameDataLoader', () => ({
  getQuestDefinitions: vi.fn(() => [TEST_QUEST_DEF, NPC_REWARD_QUEST_DEF, OPTIONAL_QUEST_DEF]),
  getItemDefinition: vi.fn(),
  createInventoryItem: vi.fn(),
  findNpcById: vi.fn(),
}));

vi.mock('./storeEffects', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./storeEffects')>();
  return {
    ...actual,
    runAfterStoreCommit: (fn: () => void) => fn(),
    scheduleQuestRewardApplied: vi.fn(),
    scheduleQuestCompleted: vi.fn(),
  };
});

const ACTIVE_QUEST: QuestState = {
  questId: 'reward_test_quest',
  status: 'active',
  objectives: { step: true },
  startedAtTime: 12,
};

const ACTIVE_NPC_QUEST: QuestState = {
  questId: 'npc_reward_test_quest',
  status: 'active',
  objectives: { step: true },
  startedAtTime: 12,
};

describe('quest completion reward invariant', () => {
  beforeEach(() => {
    useGameStore.setState({
      playerState: createDefaultPlayerState(),
      quests: [ACTIVE_QUEST],
    });
  });

  it('quest/complete grants XP, karma, credits, and flags from quest definition', () => {
    const initialKarma = useGameStore.getState().playerState.karma;
    const initialXp = useGameStore.getState().playerState.progression.xp;
    const initialCredits = useGameStore.getState().playerState.credits;

    dispatchGameAction({ type: 'quest/complete', questId: 'reward_test_quest' });

    const state = useGameStore.getState();
    expect(state.quests.find((q) => q.questId === 'reward_test_quest')?.status).toBe(
      'completed',
    );
    expect(state.playerState.karma).toBe(initialKarma + 5);
    expect(state.playerState.progression.xp).toBe(
      initialXp + 10 + getDefaultQuestXp('side'),
    );
    expect(state.playerState.credits).toBe(
      initialCredits + computeQuestCreditReward(TEST_QUEST_DEF),
    );
    expect(state.playerState.flags.quest_reward_flag).toBe(true);
  });

  it('quest/completeAndApplyRewards matches quest/complete (deprecated alias)', () => {
    const initialXp = useGameStore.getState().playerState.progression.xp;

    dispatchGameAction({
      type: 'quest/completeAndApplyRewards',
      questId: 'reward_test_quest',
    });

    const state = useGameStore.getState();
    expect(state.quests[0]?.status).toBe('completed');
    expect(state.playerState.progression.xp).toBe(
      initialXp + 10 + getDefaultQuestXp('side'),
    );
  });

  it('does not double-apply rewards when completion is dispatched twice', () => {
    dispatchGameAction({ type: 'quest/complete', questId: 'reward_test_quest' });
    const afterFirst = useGameStore.getState().playerState;

    dispatchGameAction({ type: 'quest/complete', questId: 'reward_test_quest' });
    const afterSecond = useGameStore.getState().playerState;

    expect(afterSecond.progression.xp).toBe(afterFirst.progression.xp);
    expect(afterSecond.karma).toBe(afterFirst.karma);
    expect(afterSecond.credits).toBe(afterFirst.credits);
  });

  it('preserves an uncompleted optional objective when the required quest is completed', () => {
    useGameStore.setState({
      playerState: createDefaultPlayerState(),
      quests: [OPTIONAL_ACTIVE_QUEST],
    });

    dispatchGameAction({ type: 'quest/complete', questId: 'optional_reward_test_quest' });

    const completed = useGameStore.getState().quests.find((q) => q.questId === 'optional_reward_test_quest');
    expect(completed?.status).toBe('completed');
    expect(completed?.objectives.required).toBe(true);
    expect(completed?.objectives.bonus).toBe(false);

    dispatchGameAction({
      type: 'quest/completeObjective',
      questId: 'optional_reward_test_quest',
      objectiveId: 'bonus',
    });

    expect(useGameStore.getState().quests.find((q) => q.questId === 'optional_reward_test_quest')?.objectives.bonus).toBe(true);
  });

  it('v4.19.1: npcChange-награда начисляет отношение NPC (fairmath от 50)', () => {
    // Раньше кейс npcChange отсутствовал в switch completeQuestAndApplyRewards —
    // 35 наград (включая все фракционные выплаты) молча отбрасывались,
    // хотя UI обещал их игроку в карточках принятия/завершения.
    useGameStore.setState({
      playerState: createDefaultPlayerState(),
      quests: [ACTIVE_NPC_QUEST],
      npcRelations: [],
    });

    dispatchGameAction({ type: 'quest/complete', questId: 'npc_reward_test_quest' });

    const relation = useGameStore
      .getState()
      .npcRelations.find((r) => r.npcId === 'quest_reward_npc');
    // Fairmath от нейтрального 50: 50 + round(8 × 50 / 100) = 54.
    expect(relation?.value).toBe(54);
  });
});
