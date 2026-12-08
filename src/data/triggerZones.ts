/* ─── Volodka RPG – trigger zones for interactive objects ─── */

import type { SceneId, StoryEffect, InteractionType, ExamineData, TrainablePlayerSkill } from '@/shared/types/game';
import type { ActiveTTLFlagMap } from '@/shared/activeTTLFlags';
import { isActiveTTLFlagLive } from '@/shared/activeTTLFlags';
import type { QTEDifficulty, QTEEventType } from '@/engine/qte/qteTypes';
import { CHK_TRIGGER_ZONES } from './chkTolpa/triggerZones';
import { NARRATIVE_EXPANSION_TRIGGER_ZONES } from './narrativeExpansionTriggerZones';

export interface TriggerZone {
  id: string;
  sceneId: SceneId;
  position: [number, number, number];
  size: [number, number, number]; // width, height, depth
  enterToast?: string;
  linkedStoryNodeId?: string;
  linkedDialogueNodeId?: string;
  linkedQuestId?: string;
  effects?: StoryEffect[];
  /** Flag that must be set for this trigger zone to be active */
  requiredFlag?: string;
  /** Hide this zone once the flag is set (e.g. casual NPC talk → story beat). */
  hiddenWhenFlag?: string;
  /** Context-sensitive interaction label (replaces generic [E]) */
  interactionLabel?: string;
  /** Context-sensitive interaction type — determines the [E] prompt verb */
  interactionType?: InteractionType;
  /** Data for the examination panel (shown when interactionType is 'examine') */
  examineData?: ExamineData;
  /** Linked mini-game type (replaces hardcoded ID checks in useInteractionOrchestrator) */
  linkedMinigame?: 'codebreaker' | 'openstack_terminal' | 'bash_terminal' | 'poetry';
  /** v4.31 QTE-гейт перед открытием миниигры (см. engine/qte/qteTriggers.ts):
   *  «стабилизация канала» — успех даёт бонус XP, провал НЕ блокирует взлом
   *  (терминал открывается с помехами). Без поля миниигра открывается сразу. */
  linkedQte?: {
    eventType: QTEEventType;
    duration: number;
    difficulty: QTEDifficulty;
  };
  /** Optional GLB prop id from propModelRegistry — rendered at zone position */
  propModelId?: string;
  /** Per-zone prop placement: offset from zone position (metres) */
  propOffset?: [number, number, number];
  /** Per-zone prop Y rotation (radians) — e.g. doors standing in X-walls */
  propRotationY?: number;
  /** Whether this trigger can only be used once per playthrough */
  isOneTime?: boolean;
  /** NPC explicitly linked to this zone (staged talk routing — no substring heuristics). */
  linkedNpcId?: string;
  /** Minimum act required for this trigger zone to be active (1 or 2) */
  requiredAct?: number;
  /** Hide until this poem-power TTL flag is live (e.g. child_gaze_active). */
  hiddenUntilPoemFlag?: string;
  /** Automatically trigger effects on zone enter (for combat encounters, traps, etc.) */
  autoTrigger?: boolean;
  /** Interaction splash preset id from interactionSplashes.ts — overrides type defaults */
  splashProfile?: string;
  /** Player flag that skips splash on repeat (defaults to first interacted_* / examined_* effect) */
  splashRepeatSkipFlag?: string;
  /** Container loot contents — when set, 'open' interaction shows a loot panel
   *  instead of firing effects. Each entry is an item + quantity the player
   *  can take individually or all at once (Gothic-style ransack). */
  containerContents?: Array<{ itemId: string; quantity: number }>;
  /** Item ID required to unlock this container. If set and player doesn't have
   *  the key, the container shows a "locked" message instead of loot. */
  lockedKeyId?: string;
  /** Flag set when the container has been fully looted (all contents taken).
   *  Used to track empty containers across save/load. */
  lootedFlag?: string;
  /** Skill required to interact with this zone. Emits skill:check event. */
  requiredSkill?: TrainablePlayerSkill;
  /** Minimum skill level needed to pass the check (default 3). */
  skillThreshold?: number;
}

/** Russian labels for each interaction type — used in [E] prompts */
export const INTERACTION_LABELS: Record<InteractionType, string> = {
  examine: 'Осмотреть',
  read: 'Прочитать',
  take: 'Взять',
  hack: 'Взломать',
  open: 'Открыть',
  talk: 'Поговорить',
  use: 'Использовать',
  push: 'Толкнуть',
  default: 'Взаимодействовать',
};

export function findTriggerZoneByNpcId(
  zones: readonly TriggerZone[],
  npcId: string,
  sceneId?: string,
): TriggerZone | undefined {
  if (sceneId) {
    return zones.find((z) => z.linkedNpcId === npcId && z.sceneId === sceneId);
  }
  return zones.find((z) => z.linkedNpcId === npcId);
}

export function findTriggerZoneByDialogueNodeId(
  zones: readonly TriggerZone[],
  dialogueNodeId: string,
): TriggerZone | undefined {
  return zones.find((z) => z.linkedDialogueNodeId === dialogueNodeId);
}

/** Whether a trigger zone is visible/interactable for the current player state. */
export function isTriggerZoneAvailable(
  zone: TriggerZone,
  flags: Record<string, boolean | undefined>,
  currentAct: number,
  activeTTLFlags?: ActiveTTLFlagMap,
  interactiveObjectStates?: Record<string, boolean | undefined>,
): boolean {
  if (zone.isOneTime && interactiveObjectStates?.[zone.id]) return false;
  if (zone.requiredAct && currentAct < zone.requiredAct) return false;
  if (zone.requiredFlag && !flags[zone.requiredFlag]) return false;
  if (zone.hiddenWhenFlag && flags[zone.hiddenWhenFlag]) return false;
  if (zone.hiddenUntilPoemFlag && !isActiveTTLFlagLive(activeTTLFlags, zone.hiddenUntilPoemFlag)) {
    return false;
  }
  return true;
}

export const TRIGGER_ZONES: TriggerZone[] = [
  /* ─────────────── VOLODKA ROOM ─────────────── */
  {
    id: 'room_desk',
    sceneId: 'volodka_room',
    position: [0, 0.55, -2.35],
    size: [1.85, 1.2, 0.85],
    // enterToast removed — it duplicated examineData.description and the
    // explore_room_table dialogue text. Three layers of "три монитора"
    // showed simultaneously. Now the player gets one clean description on
    // examine (E key) instead of three overlapping toasts.
    linkedDialogueNodeId: 'explore_room_table',
    interactionType: 'examine',
    examineData: {
      title: 'Рабочий стол',
      description: 'Клавиатура со стёртыми клавишами и остывший кофе в кружке «Я ♥ БАГи».',
      detailText: 'На экранах — терминальные сессии, логи ошибок и недописанное стихотворение. Кофе остыл час назад. Стандартная ночь Володьки.',
      icon: '🖥️',
      relatedLoreIds: ['lore_volodka_engineer'],
    },
    effects: [
      { type: 'setFlag', flag: 'interacted_desk', flagValue: true },
      // The morning ritual explicitly accepts the desk as an alternative to
      // the room terminal for its first objective.
      { type: 'setFlag', flag: 'morning_ritual_terminal', flagValue: true },
    ],
    // The desk volume spatially contains the center-monitor interaction zone.
    // Once the desk has been examined, retire this broad zone so E can target
    // the newly revealed monitor instead of repeatedly selecting the desk.
    hiddenWhenFlag: 'interacted_desk',
    propModelId: 'ai3dgen_encrypted_scroll',
    splashProfile: 'encrypted_scroll',
    propOffset: [0.42, 0.1, 0.12],
  },