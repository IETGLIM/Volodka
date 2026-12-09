/**
 * Bootstrap wiring — binds store↔engine host callbacks once at app startup.
 * Import from main entry so module init order is explicit (not via slice imports).
 */

import { bindStoreEngineHost } from '@/store/storeEngineHost';
import { bindStoreSubscribeProfiler } from '@/store/dev/storeSubscribeProfiler';
import { bindStoreLifecycleHost } from '@/shared/gameBridge/storeLifecycleHost';
import { resetPlayerXpBatch } from '@/store/playerXpBatch';
import { getGameStore } from '@/store/gameStore';
import { useCutsceneStore } from '@/store/stores/cutsceneStore';
import { getLiveGamePhase } from '@/store/stores/uiStore';
import { readGamePhase } from '@/shared/gamePhase';
import { requestSceneTransition } from '@/engine/scene/sceneTransition';
import { resetGuidedStoryManager, canStartQuest } from '@/engine/GuidedStoryManager';
import { resetEngineModuleRuntimeState } from '@/engine/engineRuntimeReset';
import { bindStoreMusicEvents } from '@/engine/audio/bindStoreMusicEvents';
import { registerDifficultySliceMultiplierGetter } from '@/engine/combat/combatDifficulty';
import { getDifficultyStore, getExplorationStore } from '@/store/storeBindings';
import { getPlayerRigidBody, isPlayerRigidBodyValid } from '@/engine/PlayerRigidBodyState';
import { sharedPlayerRotationRef } from '@/engine/PlayerRotationState';
import { eventBus } from '@/engine/EventBus';
import { bindAppEventBus, resetAppEventBusForTests } from '@/shared/events/appEventBus';
import { registerRelationMilestoneBridge } from '@/engine/npc/npcRelationMilestones';
import { bindSceneTransitionBridge, resetSceneTransitionBridgeForTests } from '@/shared/gameBridge/sceneTransitionBridge';
import { wrapStoreSubscribe } from '@/engine/frame/frameProfilerCounters';
import { isInteractionLocked } from '@/engine/interaction/interactionSession';
import { cancelPendingSceneLoaded } from '@/engine/core/sceneLoadedGate';

let bound = false;

export function bindApplicationLayers(): void {
  if (bound) return;
  bound = true;

  bindStoreEngineHost({
    requestSceneTransition,
    resetGuidedStoryManager,
    resetEngineModuleRuntimeState,
    canStartQuest,
    isInteractionLocked,
    resetSceneLoadedGate: cancelPendingSceneLoaded,
    syncPlayerTransformBeforeSave: () => {
      const rigidBody = getPlayerRigidBody();
      if (!rigidBody || !isPlayerRigidBodyValid(rigidBody)) return;

      const position = rigidBody.translation();
      const rotation = sharedPlayerRotationRef.current;
      if (
        !Number.isFinite(position.x) ||
        !Number.isFinite(position.y) ||
        !Number.isFinite(position.z) ||
        !Number.isFinite(rotation)
      ) {
        return;
      }

      // Read the actual Rapier body, not the lagging React/store snapshot.
      // Store writes happen only on explicit save, never in the render loop.
      const exploration = getExplorationStore();
      exploration.setPlayerPosition([position.x, position.y, position.z]);
      exploration.setPlayerRotation(rotation);
    },
  });

  bindStoreLifecycleHost({
    resetPlayerXpBatch,
    /* v4.48: поставщик флагов для locomotionFailsafe (движок не импортирует
     * @/store — архитектурное правило enforced eslint'ом). */
    readLiveGamePhase: () => getLiveGamePhase(),
    readLocomotionGateSnapshot: () => {
      try {
        const s = getGameStore();
        return {
          phase: readGamePhase(s),
          showStoryOverlay: Boolean(s.showStoryOverlay),
          diegeticNarrative: Boolean(s.diegeticNarrative),
          activeCutscene: Boolean(s.activeCutsceneId),
        };
      } catch {
        return null;
      }
    },
    /* v4.48.13: движковая катсцена (терминальный созвон) — живой срез
     * cutsceneStore минуя facade (см. комментарий к getActiveCutsceneId). */
    setActiveCutscene: (cutsceneId) => {
      useCutsceneStore.getState().setCutscene(cutsceneId, []);
    },
  });
  bindStoreSubscribeProfiler(wrapStoreSubscribe);
  bindSceneTransitionBridge(requestSceneTransition);

  bindAppEventBus({
    emit: (event, payload) => {
      eventBus.emit(event, payload as never);
    },
    on: (event, handler) => eventBus.on(event, handler as never),
  });

  bindStoreMusicEvents();

  // Wire store→engine milestone bridge: the store emits
  // `store:npc_relation_changed` via appEventBus; the engine listens and runs
  // `checkRelationMilestones` to emit `npc:relation_milestone` for any
  // threshold crossed. Kept out of the store to keep `@/engine/**` imports
  // out of store slices.
  registerRelationMilestoneBridge();

  // Wire the user-facing 5-level difficulty (difficultySlice) into the combat
  // damage scaler so the player's chosen difficulty affects ALL enemy damage
  // (basic attacks AND boss specials). Previously boss specials bypassed it.
  registerDifficultySliceMultiplierGetter(
    () => getDifficultyStore().difficultySettings.enemyDamageMultiplier,
  );
}

/** Test helper — allow re-bind between cases. */
export function resetApplicationLayerBindingsForTests(): void {
  bound = false;
  // Unregister the difficulty multiplier getter so unit tests of
  // scaleEnemyDamageByDifficulty fall back to the safe default (1.0) instead of
  // reading a possibly-unbound difficulty store.
  registerDifficultySliceMultiplierGetter(null);
  resetAppEventBusForTests();
  resetSceneTransitionBridgeForTests();
}
