import { useMemo } from 'react';
import { useOrchestratorShell } from '@/store/selectors';
import type { SceneBannerPresentation } from '@/engine/world/worldAmbiencePresentation';
import type { OrchestratorRuntime } from './useOrchestratorRuntime';
import type { PanelCloseHandlers } from './useStablePanelClosers';
import type { HudSecondaryPanelOpeners } from './useStableHudPanelOpeners';
import {
  GameplayAmbientExplorationHud,
  GameplayCombatLayer,
  GameplayExamineOverlay,
  GameplayExplorationHud,
  GameplayExplorationNotifications,
  GameplayMinigameLayer,
  GameplayNarrativeOverlay,
  GameplaySceneBanner,
  GameplaySharedEffects,
  GameplayStatsPanel,
  GameplayVirtualJoystick,
  GameplayMobileActionButtons,
  GameplayPerspectiveToggle,
  GameplayMinimap,
  GameplayQuickAccessToolbar,
} from './OrchestratorGameplaySections';
import { ContainerLootPanel } from '@/components/game/ContainerLootPanel';
import { InteractionRippleEffect } from '@/components/game/InteractionRippleEffect';
import { SkillCheckDisplay } from '@/components/game/SkillCheckDisplay';
/* v4.58.0 «Ровный экран»: FirstMinutesDirector снят с экрана — карточка
 * режиссуры первых минут + пулля «[WASD] ОСМОТРЕТЬСЯ / [E] ВЗАИМОДЕЙСТВИЕ»
 * дублировали InteractionHintPopup и застилали центр. Управление игрок
 * осваивает за первые 10 секунд сам («показывай, не рассказывай»).
 * Компонент остаётся в кодовой базе (его FirstWakeControlsHint использует
 * ProloguePerfectionOverlay). */
import { useNpcMilestoneDialogueOpener } from '@/hooks/useNpcMilestoneDialogueOpener';

type Props = {
  gameDataReady: boolean;
  sceneBanner: SceneBannerPresentation | null;
  interaction: OrchestratorRuntime['interaction'];
  panels: Pick<
    OrchestratorRuntime['panels'],
    | 'handleOpenQuests'
    | 'handleOpenInventory'
    | 'handleOpenPoetry'
    | 'handleOpenJournal'
    | 'handleToggleTutorials'
    | 'handleOpenMenu'
  >;
  panelClosers: PanelCloseHandlers;
  hudSecondaryOpeners: HudSecondaryPanelOpeners;
};

function isGameplayMode(mode: string): boolean {
  return mode === 'exploration' || mode === 'cutscene' || mode === 'combat';
}

/** Exploration / cutscene / combat HUD, narrative overlays, minigames. */
export function OrchestratorGameplayLayer({
  gameDataReady,
  sceneBanner,
  interaction,
  panels,
  panelClosers,
  hudSecondaryOpeners,
}: Props) {
  const { mode } = useOrchestratorShell();
  // Always-mounted listener for `npc:relation_milestone` events — opens the
  // milestone dialogue node when a gift or out-of-dialogue relation change
  // crosses a threshold. Mid-dialogue milestones are queued by the
  // DialogueRenderer's own listener (both share the dedup utility).
  useNpcMilestoneDialogueOpener();

  const panelOpeners = useMemo(
    () => ({
      onOpenQuests: panels.handleOpenQuests,
      onOpenInventory: panels.handleOpenInventory,
      onOpenPoetry: panels.handleOpenPoetry,
      onOpenJournal: panels.handleOpenJournal,
      onToggleTutorials: panels.handleToggleTutorials,
      onOpenMenu: panels.handleOpenMenu,
    }),
    [
      panels.handleOpenQuests,
      panels.handleOpenInventory,
      panels.handleOpenPoetry,
      panels.handleOpenJournal,
      panels.handleToggleTutorials,
      panels.handleOpenMenu,
    ],
  );

  if (!isGameplayMode(mode)) return null;

  return (
    <>
      <GameplayExplorationNotifications />
      <GameplaySharedEffects />
      {/* v4.58.0: FirstMinutesDirector снят — см. комментарий у импортов. */}
      <GameplaySceneBanner sceneBanner={sceneBanner} />
      <GameplayAmbientExplorationHud />
      <GameplayExplorationHud
        gameDataReady={gameDataReady}
        panelOpeners={panelOpeners}
        hudSecondaryOpeners={hudSecondaryOpeners}
      />
      <GameplayStatsPanel onClose={panelClosers} />
      <GameplayPerspectiveToggle />
      {/* Mobile controls: VirtualJoystick (circular) + action buttons only.
          D-pad (GameplayMobileExplorationHud) removed — it overlapped with
          VirtualJoystick causing UI collision. Joystick is the primary control. */}
      <GameplayVirtualJoystick />
      <GameplayMobileActionButtons />
      <GameplayMinimap />
      <GameplayQuickAccessToolbar panelOpeners={panelOpeners} />
      <GameplayNarrativeOverlay />
      <GameplayMinigameLayer
        codebreakerOpen={interaction.codebreakerOpen}
        openstackTerminalOpen={interaction.openstackTerminalOpen}
        bashTerminalOpen={interaction.bashTerminalOpen}
        poetryGameOpen={interaction.poetryGameOpen}
        hackingGameOpen={interaction.hackingGameOpen}
        memoryGameOpen={interaction.memoryGameOpen}
        quizGameOpen={interaction.quizGameOpen}
        rhythmGameOpen={interaction.rhythmGameOpen}
        minigameSetters={interaction.minigameSetters}
      />
      <GameplayCombatLayer />
      <GameplayExamineOverlay
        open={interaction.examineOpen}
        data={interaction.examineData}
        hasLinkedContent={interaction.examineHasLinkedContent}
        onContinue={interaction.handleExamineContinue}
        onReset={interaction.resetExamine}
        onClearPendingTriggerZone={interaction.clearPendingTriggerZone}
      />
      <ContainerLootPanel
        open={interaction.containerLootOpen}
        contents={interaction.containerLootContents}
        lockedKeyId={interaction.containerLootLockedKeyId}
        lootedFlag={interaction.containerLootLootedFlag}
        onClose={interaction.closeContainerLoot}
        onTakeItem={interaction.takeItemFromContainer}
      />
      <InteractionRippleEffect />
      <SkillCheckDisplay />
    </>
  );
}
