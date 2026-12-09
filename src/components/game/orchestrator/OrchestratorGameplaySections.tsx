import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { UI_LAYERS } from '@/shared/constants/uiLayers';
import { explorationToastStackBottomPx } from '@/shared/constants/hudLayout';
import { useMobileDetection } from './useMobileDetection';
import { useEffectiveReducedMotion } from '@/hooks/useEffectiveReducedMotion';
import { useSceneTransitionOverlayController } from '@/hooks/useSceneTransitionOverlayController';
import {
  isExplorationHudProfile,
  isMotionFxProfile,
  shouldMountSceneTransitionFx,
  useGameplayPresentationProfile,
} from '@/hooks/useGameplayPresentationProfile';
import { useCinematicNarrativePresentation } from '@/hooks/useCinematicNarrativePresentation';
import {
  CinematicShell,
  CinematicTitleCard,
  resolveSceneLocationPresentation,
} from '@/components/game/cinematic';
import type { SceneBannerPresentation } from '@/engine/world/worldAmbiencePresentation';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import {
  useActiveCutsceneId,
  useOrchestratorShell,
  useOrchestratorNarrativeOverlay,
} from '@/store/selectors';
import { usePanelStack } from './PanelStackContext';
import type { MinigamePanelSetters } from '@/shared/constants/minigames';
import type { ExamineData } from '@/shared/types/game';
import { NotificationToasts } from '../NotificationToasts';
import { ExaminePanel } from '../ExaminePanel';
import { InteractionHintPopup } from '../InteractionHintPopup';
import { NpcNoDialogueBark } from '../NpcNoDialogueBark';
const LazyNpcScheduleDisplay = lazy(() =>
  import('../NpcScheduleDisplay').then((m) => ({ default: m.NpcScheduleDisplay })),
);
import { MoralCompassHUD } from '../MoralCompassHUD';
import { TutorialOverlay } from '../TutorialOverlay';
import { FirstPlayTutorial } from '../FirstPlayTutorial';
import { StressIndicator } from '../StressIndicator';
import { AutoSaveIndicator } from '../AutoSaveIndicator';
import { QuickSaveIndicator } from '../QuickSaveIndicator';
/* v4.58.0: AmbientSoundMixer-кнопка снята с HUD — микшер доступен из меню паузы
 * (настройки звука). Постоянная круглая кнопка в углу — шум. */
import { SceneTransitionProgress } from '../SceneTransitionProgress';
import { SceneTransitionFailureBanner } from '../SceneTransitionFailureBanner';
import { WebglContextLostOverlay } from '../WebglContextLostOverlay';
import { NarrativeWorldDim } from '../NarrativeWorldDim';
import { QuickUseBar } from '../QuickUseBar';
import { EventNotificationPopup } from '../EventNotificationPopup';
import { LoreDiscoveryToast } from '../LoreDiscoveryToast';
import { WeatherAlertNotification } from '../WeatherAlertNotification';
import { TransientToastStack } from '@/components/game/toastQueue/TransientToastStack';
/* v4.58.0: CompassHUD снят (outdoor-only третий навигационный слой —
 * миникарта + ZoneNameLabel уже показывают всё). */
import { VirtualJoystick } from '../VirtualJoystick';
import { MobileActionButtons } from '../MobileActionButtons';
import { MinimapComponent } from '../MinimapComponent';
import {
  startVirtualJoystickBridge,
  stopVirtualJoystickBridge,
} from '@/engine/player/virtualJoystickBridge';
import { SceneTransitionOverlay } from '../SceneTransitionOverlay';
import { SceneEntryTextOverlay } from '../SceneEntryTextOverlay';
import '@/engine/audio/transitionSound';
// Событийная тактильная отдача: урон/уровень/квест → вибрация (module-side effect).
import '@/engine/feedback/hapticEventFeedback';
import { WeatherIndicator } from '../WeatherIndicator';
import { AmbientAtmosphereCaption } from '../AmbientAtmosphereCaption';
import { SceneDiscoveryCelebration } from '@/components/game/hud/parts/SceneDiscoveryCelebration';
/* v4.61.0 «Один WoW-экран»: флаг классического UI — гейтит филмик-виджеты
 * (вторая инфо-система поверх классического HUD — источник наложений). */
import { CLASSIC_UI } from '@/shared/constants/uiTheme';
import { HUDBootSequence } from '@/components/game/hud/parts/HUDBootSequence';
import { HUDNotificationFeed } from '@/components/game/hud/parts/HUDNotificationFeed';
import { DayNightCycleIndicator } from '../DayNightCycleIndicator';
import { FloatingTextLayer } from '../FloatingText';
const LazyScreenEffects = lazy(() =>
  import('../ScreenEffects').then((m) => ({ default: m.ScreenEffects })),
);
const LazyCutsceneOverlay = lazy(() =>
  import('@/components/game/CutsceneOverlay').then((m) => ({ default: m.CutsceneOverlay })),
);
// FIX-C1: IntroWakeOverlay import removed — CutsceneOverlay now handles
// the intro_wakeup cutscene's letterbox + skip + per-phase text. The
// standalone IntroWakeOverlay component was deleted as dead code.
import { PoetryPowerBar } from '@/components/game/PoetryPowerBar';
import { PoemActiveEffectsHud } from '@/components/game/poemActiveEffects/PoemActiveEffectsHud';
import { StatChangeLayer } from '@/components/game/microAnimations/StatChangeLayer';
import { KarmaShiftLayer } from '@/components/game/microAnimations/KarmaShiftLayer';
import { FloatingActionIndicator } from '@/components/game/hud/parts/FloatingActionIndicator';
/* v4.58.0: EmergencyHelpButton («?») снят — помощь живёт в меню паузы (Esc);
 * три слоя помощи (тост потерянности + панель подсказок + кнопка) — перебор. */
import { ActiveQuestMiniTracker } from '@/components/game/hud/parts/ActiveQuestMiniTracker';
import { PoemPowerEffect } from '@/components/game/PoemPowerEffect';
import { PoemWorldEffect } from '@/components/game/poemWorldEffect/PoemWorldEffect';
import { PoemRevealHost } from '@/components/game/poemReveal/PoemRevealHost';
import { QuickTimeEventHost } from '@/components/game/hud/parts/QuickTimeEventHost';
import { QuickTimeEventTriggers } from '@/components/game/hud/parts/QuickTimeEventTriggers';
import { DirectionalDamageIndicator } from '@/components/game/DirectionalDamageIndicator';
import { DamageNumberFloat } from '@/components/game/DamageNumberFloat';
import { LevelUpSummary } from '../LevelUpSummary';
import { AchievementNotification } from '../AchievementNotification';
import {
  LazyStoryRenderer,
  LazyDialogueRenderer,
  LazyCombatUI,
  LazyHUD,
  LazyQuestNotificationSystem,
  LazyLevelUpEffect,
  LazyPhotoMode,
} from './lazyPanels';
/* v4.58.0 «Ровный экран»: LazyStoryGuidanceHUD и LazyPlayerLostHintToast
 * сняты с экрана. Цель квеста живёт в ОДНОМ месте — трекере справа
 * (QuestObjectiveCard, vk-classic-tracker); «подсказка о потерянности» —
 * мета-шум («показывай, не рассказывай»). Компоненты спят в lazyPanels. */
import { OrchestratorMinigameOverlays } from './OrchestratorMinigameOverlays';
import { DiegeticDialogueHud } from '@/components/game/diegetic/DiegeticDialogueHud';
import { VoiceLineSubtitleHud } from '@/components/game/voiceOver/VoiceLineSubtitleHud';
import { IntroWakeNarrationDirector } from '@/components/game/prologue/PrologueNarrationDirectors';
import { InnerMonologueOverlay } from '@/components/game/InnerMonologueOverlay';
const LazyDataTerminalOverlay = lazy(() =>
  import('@/components/game/DataTerminalOverlay').then((m) => ({ default: m.DataTerminalOverlay })),
);
const LazyTerminalCallCutscene = lazy(() =>
  import('@/components/game/terminal/TerminalCallCutscene').then((m) => ({ default: m.TerminalCallCutscene })),
);
import { EncounterBeatOverlay } from '../EncounterBeatOverlay';
/* v4.58.0: ScenePoiCompass (радар с обрезанными подписями «КОРидор…») снят —
 * имя зоны теперь одно, под миникартой (ZoneNameLabel). */
import EnvironmentalEffectsOverlay from '@/components/game/hud/parts/EnvironmentalEffectsOverlay';
import BuffDebuffTracker from '@/components/game/hud/parts/BuffDebuffTracker';
import { SkillRechargeHUD } from '@/components/game/hud/parts/SkillRechargeHUD';
import { useRollSkillSlot } from '@/components/game/hud/parts/useRollSkillSlot';
import { ScoreHUD } from '@/components/game/hud/parts/ScoreHUD';
import { useTrophyAchievementWatcher } from '@/engine/achievements/achievementWatcher';
import { OrchestratorStatsPanel } from './OrchestratorPanelSlots';
import { useGameStore } from '@/store/gameStore';
import { toggleExplorationPerspective, useCinematicPresentationMode } from '@/engine/camera/cinematicPresentation';
import { getGameSnapshot } from '@/engine/GameActionDispatcher';
import { isInteractionLocked } from '@/engine/interaction/interactionSession';
import { isGameplayOverlayLocomotionLocked } from '@/engine/player/playerLocomotionGate';
import { getSceneLocationCategory } from '@/config/sceneLocationCategories';
import {
  useEnvironmentalEffectsOverlayProps,
  useActiveEffects,
  useIsInitialHudFocus,
  useSkillSlots,
} from '@/store/selectors/hudMountSelectors';
import { isAct1DiegeticScene } from '@/engine/narrative/narrativePresentationPolicy';
const LazyAudioVisualizer = lazy(() =>
  import('../AudioVisualizer').then((m) => ({ default: m.AudioVisualizer })),
);
import { LocationAtmosphereOverlay } from '../LocationAtmosphereOverlay';
import { CyberpunkGlowEffects } from '../CyberpunkGlowEffects';
import { QuickAccessToolbar } from '../QuickAccessToolbar';
import { AchievementUnlockCelebration } from '../AchievementUnlockCelebration';
/* v4.58.0: AudioInfoDisplay остался без потребителей (см. хвост файла). */
import type { PanelCloseHandlers } from './useStablePanelClosers';
import type { HudSecondaryPanelOpeners } from './useStableHudPanelOpeners';

/** Trophy achievement layer: mounts the watcher hook. FIX (dedup):
 *  <AchievementPopup /> убран — трофейный unlock и так рендерит
 *  полноэкранную кат-сцену AchievementUnlockCelebration (GameplayAchievementCelebration),
 *  читающую те же trophyNotifications; карточка была дублем на том же экране.
 *  Watcher остаётся — он единственный триггер оценки трофеев. */
function TrophyAchievementLayer() {
  useTrophyAchievementWatcher();
  return null;
}

/** Environmental effects overlay — wrapper that calls hooks at the top level. */
function MountedEnvironmentalEffectsOverlay() {
  const overlayProps = useEnvironmentalEffectsOverlayProps();
  return <EnvironmentalEffectsOverlay {...overlayProps} />;
}

/** Buff/debuff tracker — wrapper that calls hooks at the top level. */
function MountedBuffDebuffTracker() {
  const effects = useActiveEffects();
  return <BuffDebuffTracker effects={effects} position="top-right" showTimers />;
}

/** Skill recharge HUD — wrapper that calls hooks at the top level.
 *  v4.55.0: слот кувырка (Q) с живым recharge-оверлеем — P1 судьи, раунд 2. */
function MountedSkillRechargeHUD() {
  const skills = useSkillSlots();
  const rollSlot = useRollSkillSlot();
  const merged = rollSlot ? [rollSlot, ...skills] : skills;
  return <SkillRechargeHUD skills={merged} orientation="horizontal" compact />;
}

/** v4.55.0: чип очков «Стихосложение» — только в exploration/combat HUD. */
function MountedScoreHUD() {
  return <ScoreHUD />;
}

/** HUD boot sequence — once-per-session guard so the boot animation only plays
 *  on the first exploration-HUD mount and does NOT replay on every combat-exit.
 *  Uses sessionStorage so a refresh re-runs it (intentional — a fresh session
 *  should feel like a fresh boot), but in-app navigations between combat and
 *  exploration do not. */
function MountedHUDBootSequence() {
  const [show, setShow] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !sessionStorage.getItem('volodka:hud:boot:seen');
  });
  const seen = useRef(false);
  useEffect(() => {
    if (seen.current) return;
    seen.current = true;
    if (sessionStorage.getItem('volodka:hud:boot:seen')) {
      setShow(false);
      return;
    }
    sessionStorage.setItem('volodka:hud:boot:seen', '1');
  }, []);
  if (!show) return null;
  return <HUDBootSequence />;
}

export type GameplayHudPanelOpeners = {
  onOpenQuests: () => void;
  onOpenInventory: () => void;
  onOpenPoetry: () => void;
  onOpenJournal: () => void;
  onToggleTutorials: () => void;
  onOpenMenu: () => void;
};

export type GameplayExamineProps = {
  open: boolean;
  data: ExamineData | null;
  hasLinkedContent: boolean;
  onContinue: () => void;
  onReset: () => void;
  onClearPendingTriggerZone: () => void;
};

export type GameplayMinigameProps = {
  codebreakerOpen: boolean;
  openstackTerminalOpen: boolean;
  bashTerminalOpen: boolean;
  poetryGameOpen: boolean;
  hackingGameOpen: boolean;
  memoryGameOpen: boolean;
  quizGameOpen: boolean;
  rhythmGameOpen: boolean;
  minigameSetters: MinigamePanelSetters;
};

function isAnyMinigameOpen(props: GameplayMinigameProps): boolean {
  return (
    props.codebreakerOpen
    || props.openstackTerminalOpen
    || props.bashTerminalOpen
    || props.poetryGameOpen
    || props.hackingGameOpen
    || props.memoryGameOpen
    || props.quizGameOpen
    || props.rhythmGameOpen
  );
}

/** Exploration-only notification toasts and guidance. */
export const GameplayExplorationNotifications = memo(function GameplayExplorationNotifications() {
  const profile = useGameplayPresentationProfile();
  const isMobile = useMobileDetection();
  if (!isExplorationHudProfile(profile)) return null;

  return (
    <>
      {/* FIX (v4.48, overlap): единый нижне-левый flex-стек транзиентных
        * тостов (стат-пипсы → крафт → лут). Раньше у лута и стат-тостов
        * были собственные fixed-позиции, налегавшие на фид (top 66) и
        * квест-карту (top 462), а крафт делил слот с режиссурой первых
        * минут (188/186). Flex-стек исключает наложения по построению. */}
      <div
        className="fixed left-3 sm:left-4 flex flex-col-reverse items-start gap-2 pointer-events-none"
        data-exploration-ui
        style={{
          bottom: `calc(${explorationToastStackBottomPx(isMobile)}px + env(safe-area-inset-bottom, 0px))`,
          zIndex: UI_LAYERS.TOASTS,
        }}
      >
        <NotificationToasts />
        {/* FIX (v4.48.5 фаза 1 + v4.48.6 фаза 2, консолидация): крафт +
         * системные алерты + лут — одна очередь (toastQueueStore) и один
         * рендерер вместо трёх компонентов с дублированным
         * useState/таймерами (CraftingDiscoveryToast, GameSystemToast,
         * LootNotification/useLootNotifications удалены). */}
        <TransientToastStack />
      </div>
      <Suspense fallback={null}>
        <LazyQuestNotificationSystem />
      </Suspense>
      {/* v4.58.0: StoryGuidanceHUD (полоса «ПЕРЕЙДИТЕ: …» + цель сверху по центру)
          и PlayerLostHintToast сняты — цель дублировала правый трекер. */}
      <WeatherAlertNotification />
      {/* MUST stay mounted during exploration: listens for ui:loot_notification on EventBus. */}
      {/* LootNotification перенесён в стек выше (FIX v4.48) — рендер там. */}
      {/* ItemGainedPopupLayer удалён (v4.48.5): ни одного продюсера showItemGained
       * в кодовой базе — слой не срабатывал никогда (мёртвая система). */}
      {/* Localized stat-change pips (karma/energy/stress/XP) — pool-based, TTL-bounded.
          Complements the FloatingText layer with anchor-positioned, color-coded feedback. */}
      <StatChangeLayer />
      {/* Floating XP/quest/karma acknowledgement chips — EventBus-driven, auto-dismissing.
          Pure show-don't-tell feedback: the player senses progression without opening a journal. */}
      <FloatingActionIndicator />
    </>
  );
});

/** EventBus-driven toasts — must stay mounted during gameplay to receive payloads. */
export const GameplayEventNotifications = memo(function GameplayEventNotifications() {
  const profile = useGameplayPresentationProfile();
  const suppressNarrativeToasts = profile === 'narrative';

  return (
    <>
      <EventNotificationPopup />
      {!suppressNarrativeToasts && (
        <>
          <LoreDiscoveryToast />
          <AchievementNotification />
        </>
      )}
      <Suspense fallback={null}>
        <LazyDataTerminalOverlay />
      </Suspense>
      {/* v4.48.13: кат-сцена созвона перед терминальным QTE/миниигром (bash-зелёная схема). */}
      <Suspense fallback={null}>
        <LazyTerminalCallCutscene />
      </Suspense>
    </>
  );
});

/** Level-up full-screen effects — exploration and combat only (not encounter/transition beats). */
export const GameplayLevelUpEffects = memo(function GameplayLevelUpEffects() {
  const profile = useGameplayPresentationProfile();
  if (!isMotionFxProfile(profile)) return null;

  return (
    <>
      <LevelUpSummary />
      <Suspense fallback={null}>
        <LazyLevelUpEffect />
      </Suspense>
    </>
  );
});

/** Floating combat/exploration numbers and edge flashes. */
export const GameplayCombatVisualFx = memo(function GameplayCombatVisualFx() {
  const profile = useGameplayPresentationProfile();
  if (!isMotionFxProfile(profile)) return null;

  return (
    <>
      <FloatingTextLayer />
      <DirectionalDamageIndicator />
      <DamageNumberFloat />
    </>
  );
});

/** FX flash/shake/vignette — all gameplay modes (cutscene drama, combat hits). */
export const GameplayScreenEffectsLayer = memo(function GameplayScreenEffectsLayer() {
  return (
    <Suspense fallback={null}>
      <LazyScreenEffects />
    </Suspense>
  );
});

// FIX-C1 (Phase 7.2 — Prologue/IntroWake duplicate-frame cleanup):
// GameplayIntroWakeOverlay REMOVED. It was a pre-timeline standalone
// overlay that rendered 7dvh letterbox bars + hardcoded "03:47 — писк
// терминала" text + an ESC skip button during the intro_wakeup cutscene.
// When CinematicTimelineRunner was added, CutsceneOverlay became the
// generic handler for cutscene:overlay events and already renders 4dvh
// 'thin' letterbox bars + the timeline's sparse text beats + a "Пропустить"
// skip button. Both overlays were mounted simultaneously during the entire
// 29s intro_wakeup cutscene, producing the visible "double-thick letterbox +
// duplicate skip button" the user reported as "duplicate frames in the
// prologue". The IntroWakeOverlay file itself is also deleted as dead code.

/**
 * Cutscene text overlay — mounted while a cutscene is active.
 * MUST stay mounted for the full cutscene: listens on cutscene:overlay EventBus.
 */
export const GameplayCutsceneOverlay = memo(function GameplayCutsceneOverlay() {
  const { mode } = useOrchestratorShell();
  const cutsceneId = useActiveCutsceneId();
  if (mode !== 'cutscene' && cutsceneId == null) return null;

  return (
    <Suspense fallback={null}>
      <LazyCutsceneOverlay />
    </Suspense>
  );
});

/** Scene transition progress bar and wipe overlay. */
export const GameplaySceneTransitionFx = memo(function GameplaySceneTransitionFx() {
  const profile = useGameplayPresentationProfile();
  if (!shouldMountSceneTransitionFx(profile)) return null;

  return (
    <>
      <SceneTransitionProgress />
      <SceneTransitionFailureBanner />
      <SceneTransitionOverlay />
      <SceneEntryTextOverlay />
      {/* v4.65.0: OOM на iGPU убивал WebGL-контекст → белый экран без UI */}
      <WebglContextLostOverlay />
    </>
  );
});

/** Unified poem reveal — discovery | power_ritual | explicit_read (one shell, FIFO). */
export const GameplayPoemReveal = memo(function GameplayPoemReveal() {
  return <PoemRevealHost />;
});

/** @deprecated Prefer GameplayPoemReveal */
export const GameplayPoemReadingCutscene = GameplayPoemReveal;
/** @deprecated Prefer GameplayPoemReveal */
export const GameplayPoemDiscoveryReveal = GameplayPoemReveal;

/** Poem world-event ambient layer — tint, epigraph, letterbox (below power title FX). */
export const GameplayPoemWorldFx = memo(function GameplayPoemWorldFx() {
  const profile = useGameplayPresentationProfile();
  if (!isMotionFxProfile(profile)) return null;

  return <PoemWorldEffect />;
});

/** Poem power activation VFX — exploration and combat. */
export const GameplayPoemPowerFx = memo(function GameplayPoemPowerFx() {
  const profile = useGameplayPresentationProfile();
  if (!isMotionFxProfile(profile)) return null;

  return <PoemPowerEffect />;
});

/** Photo mode viewfinder — exploration only (Ctrl+P / HUD button). */
export const GameplayPhotoMode = memo(function GameplayPhotoMode() {
  const profile = useGameplayPresentationProfile();
  if (!isExplorationHudProfile(profile)) return null;

  return (
    <Suspense fallback={null}>
      <LazyPhotoMode />
    </Suspense>
  );
});

/** Cross-mode HUD effects — conditionally mounted sub-layers. */
export const GameplaySharedEffects = memo(function GameplaySharedEffects() {
  return (
    <>
      <GameplayLevelUpEffects />
      {/* FIX (dedup): <LevelUpNotification /> убран — он дублировал " +X XP "
          тостом справа-снизу; XP теперь показывается в двух недублирующихся
          каналах: плавающее число у прицела (DamageNumberFloat) и
          ambient-лента (HUDNotificationFeed). Полноэкранное празднование
          левел-апа по-прежнему в LevelUpEffect/LevelUpBanner. */}
      <GameplayEventNotifications />
      <GameplayCombatVisualFx />
      <GameplayScreenEffectsLayer />
      {/* FIX-C1: <GameplayIntroWakeOverlay /> removed — CutsceneOverlay
          below already handles the intro_wakeup letterbox + skip + text. */}
      <EncounterBeatOverlay />
      {/* QTE (v4.30): быстрое событие как кросс-режимный оверлей — гейт занятости
          экрана и локомоция-гейт внутри хоста (паттерн PoemRevealHost). */}
      <QuickTimeEventHost />
      {/* QTE-триггеры (v4.31): контентный слой — хак-гейт терминалов
          (linkedQte) и финишер-усилитель; слушатели EventBus, null-рендер. */}
      <QuickTimeEventTriggers />
      <GameplayCutsceneOverlay />
      <GameplayPoemReveal />
      <GameplaySceneTransitionFx />
      <GameplayPoemWorldFx />
      <GameplayPoemPowerFx />
      <GameplayPhotoMode />
      {/* v4.62.0 «Один WoW-экран», волна 2: неон-декор снят при
          CLASSIC_UI. AudioVisualizer (canvas «АУДИО/СПЕКТР» внизу справа)
          и LocationAtmosphere (glass-плашка «сцена · время» top-center,
          дублирующая SceneBanner + color wash на весь экран) — филмик-слой
          поверх классического HUD; в WoW-классике звук не визуализируют,
          имя локации показывает кинематографичный баннер, время — мир. */}
      {!CLASSIC_UI && <GameplayAudioVisualizer />}
      {!CLASSIC_UI && <GameplayLocationAtmosphere />}
      {/* v4.62.0: неоновая кайма экрана (cpglow-neon-edge) — филмик-декор,
          в классике WoW рамку экрана не подсвечивают; стресс и так виден
          в юнит-фрейме (красный бар + пипсы). */}
      {!CLASSIC_UI && <GameplayCyberpunkGlow />}
      <GameplayAchievementCelebration />
      {/* v4.58.0: GameplayAudioInfoWidget (чип «Комната» внизу справа) снят —
          имя зоны показывает ZoneNameLabel, громкость — меню паузы. */}
    </>
  );
});

/** Scene title banner on location change — AAA cinematic card.
 *  Suppressed while SceneTransitionOverlay is active to prevent overlap. */
export const GameplaySceneBanner = memo(function GameplaySceneBanner({
  sceneBanner,
}: {
  sceneBanner: SceneBannerPresentation | null;
}) {
  const reducedMotion = useEffectiveReducedMotion();
  const accentColor = sceneBanner?.accentColor ?? '#88aacc';
  const presentation = resolveSceneLocationPresentation(accentColor);
  /** Don't show banner while cinematic transition overlay is active — prevents title overlap. */
  const { isActive: transitionActive } = useSceneTransitionOverlayController();
  const visible = sceneBanner != null && !transitionActive;
  useCinematicNarrativePresentation(visible);

  return (
    <AnimatePresence>
      {sceneBanner && (
        <motion.div
          key={sceneBanner.bannerKey}
          className="fixed inset-0 flex items-center justify-center pointer-events-none"
          style={{ zIndex: UI_LAYERS.SCENE_BANNER }}
          data-testid="scene-banner"
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.5 }}
        >
          <CinematicShell presentation={presentation} backdropVariant="transition">
            <CinematicTitleCard
              title={sceneBanner.title}
              subtitle={sceneBanner.subtitle ?? undefined}
              accentColor={presentation.accentColor}
              reducedMotion={reducedMotion}
              size="location"
            />
          </CinematicShell>
        </motion.div>
      )}
    </AnimatePresence>
  );
});

/** Stress, compass, quick-use — exploration only (widgets no-op in cutscene). */
export const GameplayAmbientExplorationHud = memo(function GameplayAmbientExplorationHud() {
  const profile = useGameplayPresentationProfile();
  const initialHudFocus = useIsInitialHudFocus();
  if (!isExplorationHudProfile(profile)) return null;

  return (
    <>
      <AutoSaveIndicator />
      <QuickSaveIndicator />
      {!initialHudFocus ? (
        <>
          <StressIndicator />
          <QuickUseBar />
          {/* FIX (dedup + overlap): <QuickInventoryBar /> убран — он дублировал
              QuickUseBar (оба — быстрые расходники внизу-центру), перекрывал
              [E]-промпт (низ 234 vs бар 190–258) и crafting-тосты (188–244).
              Быстрое использование предметов — в QuickUseBar (с DnD); полный
              инвентарь — по Tab. */}
          {/* v4.58.0: CompassHUD снят — см. комментарий у импортов. */}
          {/* FIX S13-23: SceneTopBarHud moved INTO ExplorationHUD (inside game-hud div)
              so E2E tests can find the scene name via getByTestId('game-hud').toContainText().
              Was a sibling in GameplayAmbientExplorationHud — game-hud had empty textContent. */}
          <MountedSkillRechargeHUD />
          <MountedScoreHUD />
        </>
      ) : null}
    </>
  );
});

/** Primary exploration HUD — gated on game data preload. */
export const GameplayExplorationHud = memo(function GameplayExplorationHud({
  gameDataReady,
  panelOpeners,
  hudSecondaryOpeners,
}: {
  gameDataReady: boolean;
  panelOpeners: GameplayHudPanelOpeners;
  hudSecondaryOpeners: HudSecondaryPanelOpeners;
}) {
  const profile = useGameplayPresentationProfile();
  const initialHudFocus = useIsInitialHudFocus();
  if (!isExplorationHudProfile(profile) || !gameDataReady) return null;

  return (
    <>
      {/* v4.58.0: AmbientSoundMixer-кнопка снята — см. комментарий у импортов. */}
      {/* HUD boot sequence — once-per-session intro animation. Wrapper gates on
          sessionStorage so it only plays on the very first exploration-HUD
          mount of a session (refresh re-plays; combat-exit does NOT). */}
      <MountedHUDBootSequence />
      <Suspense fallback={null}>
        <LazyHUD
          onOpenQuests={panelOpeners.onOpenQuests}
          onOpenInventory={panelOpeners.onOpenInventory}
          onOpenPoetry={panelOpeners.onOpenPoetry}
          onOpenJournal={panelOpeners.onOpenJournal}
          onToggleTutorials={panelOpeners.onToggleTutorials}
          onOpenMenu={panelOpeners.onOpenMenu}
          {...hudSecondaryOpeners}
        />
      </Suspense>
      {/* Ambient slide-in feed (left side) — recent XP gains, quest updates, karma
          shifts, poems collected, lore discovered. Self-positions `fixed left-3`.
          Complements NotificationToasts (which shows poem:power_used + combat:defeat);
          the two subscribe to disjoint event sets — no overlap. MoralCompassHUD and
          KarmaShiftLayer were moved inside <LazyHUD> by the progressive-reveal
          refactor (commit 3c92c50); HUDNotificationFeed stays outside so it remains
          always-visible ambient context. */}
      <HUDNotificationFeed />
      <InteractionHintPopup />
      <NpcNoDialogueBark />
      <Suspense fallback={null}>
        <LazyNpcScheduleDisplay />
      </Suspense>
      {/* v4.58.0: ExplorationHintsPanel («ПОДСКАЗКИ / Неисследованные пути»)
          снята — мир сам показывает выходы (двери, маркеры, луч света);
          постоянный список «что ещё не сделано» — учебник, а не RPG. */}
      {/* v4.61.0: при CLASSIC_UI каптион атмосферы снят — постоянный текстовый
          блок под центром экрана конкурировал с подсказками взаимодействия
          и квест-трекером; атмосферу в классике передают мир и музыка. */}
      {!CLASSIC_UI && <AmbientAtmosphereCaption />}
      {/* Filmic scene-discovery celebration — единственный попап открытия локации.
          Старый неоновый SceneDiscoveryToast удалён из монтирования: он дублировал
          то же событие exploration:scene_discovered, и игрок видел две плашки на
          каждую новую локацию. Subscribes to exploration:scene_discovered, renders
          a {count}/{total} kicker with hud-filmic-caption styling.
          DayNightCycleIndicator was moved inside <LazyHUD> by the progressive-reveal
          refactor (commit 3c92c50). */}
      {/* v4.61.0 «Один WoW-экран»: при CLASSIC_UI филмик-виджеты сняты —
          карму показывает юнит-фрейм (бар кармы + тир), время суток и
          погоду — минимапта/мир, настроение среды — сам мир. Вторая
          параллельная инфо-система поверх классического UI — источник
          «всё смешалось» (репорт игрока). */}
      {!CLASSIC_UI && <SceneDiscoveryCelebration />}
      <TutorialOverlay />
      <FirstPlayTutorial />
      <TrophyAchievementLayer />
      {/* Emergency help button — self-contained popover with current objective +
          nearby zones + reset-interaction. Idle-pulses after 15s of no input to
          draw attention. Show-don't-tell guidance: no tutorial popups, just a
          discrete '?' button bottom-right that the player can ignore or tap. */}
      {/* v4.58.0: EmergencyHelpButton снят — см. комментарий у импортов. */}
      {/* Active quest mini-tracker — self-gating: renders nothing on desktop
          (line 204: `if (!isTouchDevice) return null;`). Only activates on touch
          devices, giving mobile players a pinnable quest tracker with cycle /
          expand / show-on-map actions that desktop gets via StoryGuidanceHUD. */}
      <ActiveQuestMiniTracker />
      {!initialHudFocus ? (
        <>
          {/* v4.61.0: MoralCompassHUD/KarmaShiftLayer/WeatherIndicator/
              DayNightCycleIndicator сняты при CLASSIC_UI — карма уже в
              юнит-фрейме слева, погода/время — в мире и миникарте;
              KarmaShiftLayer дублировал флоат-числа кармы. */}
          {!CLASSIC_UI && <MoralCompassHUD />}
          {!CLASSIC_UI && <KarmaShiftLayer />}
          {!CLASSIC_UI && <WeatherIndicator />}
          {!CLASSIC_UI && <DayNightCycleIndicator />}
          <PoetryPowerBar />
          <PoemActiveEffectsHud />
          <MountedEnvironmentalEffectsOverlay />
          <MountedBuffDebuffTracker />
        </>
      ) : null}
    </>
  );
});

/** Stack-driven stats panel slot — mount only while stats panel is open. */
export const GameplayStatsPanel = memo(function GameplayStatsPanel({
  onClose,
}: {
  onClose: PanelCloseHandlers;
}) {
  const { isPanelOpen } = usePanelStack();
  if (!isPanelOpen('stats')) return null;

  return <OrchestratorStatsPanel onClose={onClose} />;
});

/** Touch-управление исследованием — VirtualJoystick + MobileActionButtons
 *  (D-pad-обёртка ExplorationMobileHud удалена: не монтировалась и конфликтовала
 *  с плавающим джойстиком). */

/** Virtual analog joystick for touch devices — bridges to shared virtual controls. */
export const GameplayVirtualJoystick = memo(function GameplayVirtualJoystick() {
  const profile = useGameplayPresentationProfile();
  const isMobile = useMobileDetection();
  const [isPortrait, setIsPortrait] = useState(false);
  // A fixed, visible pad is easier to discover and operate on narrow portrait
  // screens; landscape keeps the floating pad so the left half stays flexible.
  useEffect(() => {
    const media = window.matchMedia('(orientation: portrait)');
    const syncOrientation = () => setIsPortrait(media.matches);
    syncOrientation();
    media.addEventListener('change', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);
    return () => {
      media.removeEventListener('change', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
    };
  }, []);

  // Hooks must run unconditionally — keep a derived `active` flag and gate the effect body,
  // so hook order is stable across mobile↔desktop transitions (Rules of Hooks).
  const active = isMobile && isExplorationHudProfile(profile);

  useEffect(() => {
    if (!active) return;
    startVirtualJoystickBridge();
    return () => { stopVirtualJoystickBridge(); };
  }, [active]);

  if (!active) return null;
  return <VirtualJoystick floating={!isPortrait} />;
});

/** Cross-device first/third-person view switch. Z is the desktop shortcut. */
export const GameplayPerspectiveToggle = memo(function GameplayPerspectiveToggle() {
  const { mode } = useOrchestratorShell();
  const perspective = useCinematicPresentationMode();
  const toggle = useCallback(() => {
    if ((mode !== 'exploration' && mode !== 'combat') || getGameSnapshot().showStoryOverlay || isInteractionLocked() || isGameplayOverlayLocomotionLocked()) return;
    toggleExplorationPerspective();
  }, [mode]);

  useEffect(() => {
    if (mode !== 'exploration' && mode !== 'combat') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyZ' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || target?.matches('input, textarea, select, [role="textbox"]')) return;
      if (getGameSnapshot().showStoryOverlay || isInteractionLocked() || isGameplayOverlayLocomotionLocked()) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, toggle]);

  if (mode !== 'exploration' && mode !== 'combat') return null;
  const firstPerson = perspective === 'first_person';
  return (
    <button
      type="button"
      data-exploration-ui
      data-testid="camera-perspective-toggle"
      aria-label={firstPerson ? 'Переключить на вид от третьего лица' : 'Переключить на вид от первого лица'}
      aria-pressed={firstPerson}
      title={firstPerson ? 'Вид от первого лица · Z / R3' : 'Вид от третьего лица · Z / R3'}
      onClick={toggle}
      style={{
        position: 'fixed',
        top: 'calc(env(safe-area-inset-top, 0px) + 76px)',
        right: 'max(14px, env(safe-area-inset-right, 0px) + 10px)',
        zIndex: UI_LAYERS.MOBILE_CONTROLS,
        minWidth: 48,
        minHeight: 44,
        padding: '0 12px',
        borderRadius: 12,
        border: '1px solid rgba(135, 205, 220, 0.42)',
        background: 'rgba(7, 18, 28, 0.82)',
        color: '#e8f4f7',
        fontSize: 12,
        fontWeight: 700,
        letterSpacing: '0.04em',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        touchAction: 'manipulation',
      }}
    >
      {firstPerson ? '1-е ЛИЦО' : '3-е ЛИЦО'}
    </button>
  );
});

/** Mobile action buttons (Interact, Use Item, Sprint) — right-side touch cluster. */
export const GameplayMobileActionButtons = memo(function GameplayMobileActionButtons() {
  const profile = useGameplayPresentationProfile();
  const isMobile = useMobileDetection();
  if (!isMobile || !isExplorationHudProfile(profile)) return null;

  return <MobileActionButtons />;
});

/** Circular minimap with NPC dots, quest markers, and scene boundaries.
 *  v4.45.0: скрыт в тесных интерьерах (комнаты/коридоры/кафе/офис/библиотека) —
 *  там карта пуста и занимает четверть экрана (жалоба арт-ревью HUD). */
const MINIMAP_HIDDEN_CATEGORIES = new Set(['home', 'corridor', 'cafe', 'office', 'library']);

export const GameplayMinimap = memo(function GameplayMinimap() {
  const profile = useGameplayPresentationProfile();
  const sceneId = useGameStore((s) => s.exploration.currentSceneId);
  if (!isExplorationHudProfile(profile)) return null;
  if (MINIMAP_HIDDEN_CATEGORIES.has(getSceneLocationCategory(sceneId))) return null;

  return <MinimapComponent />;
});

/** Story and dialogue overlays — store selectors avoid stale narrative flags. */
export const GameplayNarrativeOverlay = memo(function GameplayNarrativeOverlay() {
  const { mode } = useOrchestratorShell();
  const { showStoryOverlay, narrativeKind } = useOrchestratorNarrativeOverlay();

  const cinematicActive =
    mode !== 'combat' &&
    showStoryOverlay &&
    (narrativeKind === 'story' || narrativeKind === 'dialogue');
  useCinematicNarrativePresentation(cinematicActive);

  if (mode === 'combat') return null;

  const isStoryActive = showStoryOverlay && narrativeKind === 'story';
  const isDialogueActive = showStoryOverlay && narrativeKind === 'dialogue';
  const isResolvingNarrativeKind = showStoryOverlay && narrativeKind == null;

  return (
    <>
      <NarrativeWorldDim />
      {isResolvingNarrativeKind && (
        <div
          className="fixed inset-0 flex items-end justify-center pb-28 pointer-events-none"
          style={{ zIndex: UI_LAYERS.DIALOGUE }}
          aria-busy="true"
          aria-live="polite"
          data-testid="narrative-kind-recovery"
        >
          {/* Visible skeleton placeholder + screen-reader text so assistive tech
              announces *what* is loading (the bare skeleton announces only "busy"). */}
          <span className="sr-only">Загрузка диалога…</span>
          <span className="text-xs font-mono tracking-widest text-cyan-300/55 cyber-loading-skeleton inline-block w-32 h-3.5"></span>
        </div>
      )}
      {isStoryActive && (
        <ErrorBoundary name="story">
          <Suspense
            fallback={
              <div
                className="fixed inset-0 flex items-end justify-center pb-28 pointer-events-none"
                style={{ zIndex: UI_LAYERS.DIALOGUE }}
                aria-hidden
              >
                <span className="cyber-loading-skeleton inline-block w-40 h-4"></span>
              </div>
            }
          >
            <LazyStoryRenderer />
          </Suspense>
        </ErrorBoundary>
      )}
      {isDialogueActive && (
        <ErrorBoundary name="dialogue">
          <Suspense fallback={null}>
            <LazyDialogueRenderer />
          </Suspense>
        </ErrorBoundary>
      )}
      <DiegeticDialogueHud />
      {/* Субтитры голосовых линий (VO / opt-in синтез речи) */}
      <IntroWakeNarrationDirector />
      <VoiceLineSubtitleHud />
      <InnerMonologueOverlay />
    </>
  );
});

/** Minigame overlay stack — mount only while a minigame panel is open. */
export const GameplayMinigameLayer = memo(function GameplayMinigameLayer(props: GameplayMinigameProps) {
  if (!isAnyMinigameOpen(props)) return null;

  return <OrchestratorMinigameOverlays {...props} />;
});

/** Combat UI shell. */
export const GameplayCombatLayer = memo(function GameplayCombatLayer() {
  const { mode } = useOrchestratorShell();
  if (mode !== 'combat') return null;

  return (
    <ErrorBoundary name="combat">
      <Suspense fallback={null}>
        <LazyCombatUI />
      </Suspense>
    </ErrorBoundary>
  );
});

/** Examine interaction — cinematic object beat. */
export const GameplayExamineOverlay = memo(function GameplayExamineOverlay({
  open,
  data,
  hasLinkedContent,
  onContinue,
  onReset,
  onClearPendingTriggerZone,
}: GameplayExamineProps) {
  const sceneId = useGameStore((s) => s.exploration.currentSceneId);
  const diegeticExamine = isAct1DiegeticScene(sceneId);
  useCinematicNarrativePresentation(open, { preserveExplorationCamera: diegeticExamine });

  const handleClose = useCallback(() => {
    onReset();
    onClearPendingTriggerZone();
  }, [onReset, onClearPendingTriggerZone]);

  if (!open) return null;

  return (
    <ExaminePanel
      open={open}
      data={data}
      hasLinkedContent={hasLinkedContent}
      onContinue={onContinue}
      onClose={handleClose}
    />
  );
});

/** Audio visualizer — reactive waveform/spectrum, bottom-right corner. */
export const GameplayAudioVisualizer = memo(function GameplayAudioVisualizer() {
  return (
    <Suspense fallback={null}>
      <LazyAudioVisualizer />
    </Suspense>
  );
});

/** Location atmosphere overlay — color wash based on scene type + time. */
export const GameplayLocationAtmosphere = memo(function GameplayLocationAtmosphere() {
  return <LocationAtmosphereOverlay />;
});

/** Cyberpunk ambient glow effects — neon edge, stress, location, combat. */
export const GameplayCyberpunkGlow = memo(function GameplayCyberpunkGlow() {
  return <CyberpunkGlowEffects />;
});

/** Context-sensitive quick access toolbar — exploration, combat, dialogue, menu. */
export const GameplayQuickAccessToolbar = memo(function GameplayQuickAccessToolbar({
  panelOpeners,
}: {
  panelOpeners: GameplayHudPanelOpeners;
}) {
  return (
    <ErrorBoundary name="QuickAccessToolbar" fallback={null}>
      <QuickAccessToolbar
        onOpenQuests={panelOpeners.onOpenQuests}
        onOpenInventory={panelOpeners.onOpenInventory}
        onOpenPoetry={panelOpeners.onOpenPoetry}
        onOpenJournal={panelOpeners.onOpenJournal}
        onOpenMenu={panelOpeners.onOpenMenu}
      />
    </ErrorBoundary>
  );
});

/** Full-screen achievement celebration overlay — shows on trophy unlock. */
export const GameplayAchievementCelebration = memo(function GameplayAchievementCelebration() {
  return <AchievementUnlockCelebration />;
});

/* v4.58.0: GameplayAudioInfoWidget удалён вместе с маунтом — единственный
 * потребитель AudioInfoDisplay. Компонент AudioInfoDisplay остаётся в кодовой
 * базе (dormant) на случай возврата в настройках. */
