/**
 * Ordered teardown of module-level game engine singletons on GameOrchestrator unmount.
 * Idempotent — safe when child hook cleanups and this central dispose overlap.
 *
 * Child React effects unmount before the orchestrator cleanup that calls this.
 * EventBus is cleared last so scoped listener disposes can still run.
 */

import { disposeEventBus, reviveEventBus } from '@/engine/EventBus';
import { disposeGuidedStoryManager, reviveGuidedStoryManager } from '@/engine/GuidedStoryManager';
import { disposeQuestTracker, reviveQuestTracker } from '@/engine/QuestTracker';
import { disposeCombatSystemLazy, reviveCombatSystemLazy } from '@/engine/combat/lazyCombatSystem';
import { disposeWorldEventDirector, reviveWorldEventDirector } from '@/engine/world/WorldEventDirector';
import { disposeNavMeshLayer, reviveNavMeshLayer } from '@/engine/world/NavMeshLayer';
import { disposeWorldStreamManager, reviveWorldStreamManager } from '@/engine/world/WorldStreamManager';
import { disposeSceneAudioController, getSceneAudioController } from '@/engine/audio/SceneAudioController';
import { disposeMusicEngine, reviveMusicEngine } from '@/engine/MusicEngine';
import { disposeAmbientEngine, reviveAmbientEngine } from '@/engine/audio/AmbientEngine';
import { disposeAudioEngine, reviveAudioEngine } from '@/engine/audio/AudioEngine';
import { disposeSharedAudioContext, reviveSharedAudioContext } from '@/engine/SharedAudioContext';
import { resetInteractionSession, bindInteractionSessionListeners, unbindInteractionSessionListeners } from '@/engine/interaction/interactionSession';
import {
  resumeAutoCloseTimers,
  suspendAutoCloseTimers,
} from '@/shared/explorationAutoCloseTimers';
import { resetPlayerXpBatchFromEngine } from '@/shared/gameBridge/storeLifecycleHost';
import { resetEngineModuleRuntimeState } from '@/engine/engineRuntimeReset';
import {
  disposeFrameVisibility,
  reviveFrameVisibility,
} from '@/engine/frame/frameVisibility';
import {
  clearPlayerExternalVelocity,
  clearPlayerRigidBody,
} from '@/engine/PlayerRigidBodyState';
import { invalidateCanvasFirstFrame } from '@/engine/canvas/canvasFirstFrameSession';
import { disposeAllEngineGpuResources } from '@/engine/three/gpuResourceLifecycle';
import { disposeWorldComputeWorker, reviveWorldComputeWorker } from '@/engine/workers/computeWorkerClient';
import { registerHmrDispose } from '@/shared/dev/hmrDispose';
import {
  resetGlobalCleanupRegistry,
  reviveModuleGlobalCleanupBindings,
  runGlobalUnmountCleanup,
} from '@/engine/core/GlobalCleanupService';
import { getGameSnapshot } from '@/engine/GameActionDispatcher';
import { bindPoemResetListener } from '@/engine/PoemPowerSystem';
import {
  bindPoemRevealLifecycleListeners,
  unbindPoemRevealLifecycleListeners,
} from '@/engine/poemReveal/poemRevealOrchestrator';
import {
  bindPoemReadingCutsceneLifecycleListeners,
  unbindPoemReadingCutsceneLifecycleListeners,
} from '@/engine/poemReading/poemReadingOrchestrator';
import {
  bindAdaptiveQualityBridge,
  unbindAdaptiveQualityBridge,
} from '@/engine/graphics/adaptiveQualityBridge';
import { bindSoftWorkBudget } from '@/engine/graphics/softWorkBudget';
import { clearAllSessionQualityOverrides } from '@/engine/graphics/autoQualitySession';
import {
  bindPoemWorldEventBridge,
  unbindPoemWorldEventBridge,
} from '@/engine/poemWorld/poemWorldEventBridge';
import {
  bindCombatStartGateTimeout,
  bindDeferredCombatStartListener,
  bindSceneTransitionGuardListeners,
  unbindDeferredCombatStartListener,
  unbindSceneTransitionGuardListeners,
} from '@/engine/core/SceneTransitionManager';
import { bindSceneLoadedBridge, cancelPendingSceneLoaded } from '@/engine/core/sceneLoadedGate';
import {
  bindGpuResourceBaselineBridge,
  unbindGpuResourceBaselineBridge,
} from '@/engine/performance/gpuResourceBaselineBridge';
import {
  bindSceneChunkGpuLifecycle,
  unbindSceneChunkGpuLifecycle,
} from '@/components/3d/sceneChunks/sceneChunkGpuLifecycle';
import {
  disposeTransitionDirector,
  reviveTransitionDirector,
} from '@/engine/scene/TransitionDirector';
import { disposeCinematicTimelineOrchestrator } from '@/engine/cinematic/cinematicTimelineOrchestrator';
import {
  bindGpuContextRestoreListener,
  unbindGpuContextRestoreListener,
} from '@/engine/three/gpuResourceLifecycle';
import {
  bindFreeExplorationHubListeners,
  unbindFreeExplorationHubListeners,
} from '@/engine/scene/freeExplorationHub';
import { detachKeyboardListeners } from '@/engine/keyboardInputState';
import { clearNpcRegistry } from '@/engine/interaction/npcRegistry';
import { runEngineLifecycleSteps, runEngineReviveSteps } from '@/engine/teardownRunner';
import type { SceneId } from '@/shared/types/game';

let engineDisposed = false;

function getSceneIdForCleanup(): SceneId {
  try {
    return getGameSnapshot().exploration.currentSceneId;
  } catch {
    return 'volodka_room';
  }
}

export function isGameEngineDisposed(): boolean {
  return engineDisposed;
}

/** Tear down all engine singletons. Safe to call multiple times. */
export function disposeGameEngine(): void {
  if (engineDisposed) return;
  engineDisposed = true;

  // Each teardown action is isolated: one faulty subsystem must never prevent
  // later systems (especially EventBus) from releasing their listeners/resources.
  runEngineLifecycleSteps([
    { label: 'keyboard input', run: detachKeyboardListeners },
    { label: 'runtime state', run: resetEngineModuleRuntimeState },
    { label: 'frame visibility', run: disposeFrameVisibility },
    { label: 'player external velocity', run: clearPlayerExternalVelocity },
    { label: 'player rigid body', run: clearPlayerRigidBody },
    { label: 'interaction session', run: resetInteractionSession },
    { label: 'NPC registry', run: clearNpcRegistry },
    { label: 'auto-close timers', run: suspendAutoCloseTimers },
    { label: 'player XP batch', run: resetPlayerXpBatchFromEngine },
    { label: 'combat system', run: disposeCombatSystemLazy },
    { label: 'quest tracker', run: disposeQuestTracker },
    { label: 'guided story manager', run: disposeGuidedStoryManager },
    { label: 'world event director', run: disposeWorldEventDirector },
    { label: 'nav mesh layer', run: disposeNavMeshLayer },
    { label: 'world stream manager', run: disposeWorldStreamManager },
    { label: 'world compute worker', run: disposeWorldComputeWorker },
    { label: 'canvas first frame', run: invalidateCanvasFirstFrame },
    { label: 'GPU resources', run: () => disposeAllEngineGpuResources('engine') },
    { label: 'scene audio controller', run: disposeSceneAudioController },
    { label: 'music engine', run: disposeMusicEngine },
    { label: 'ambient engine', run: disposeAmbientEngine },
    { label: 'audio engine', run: disposeAudioEngine },
    { label: 'shared audio context', run: disposeSharedAudioContext },
    { label: 'global unmount cleanup', run: () => runGlobalUnmountCleanup(getSceneIdForCleanup()) },
    { label: 'global cleanup registry', run: resetGlobalCleanupRegistry },
    { label: 'adaptive quality bridge', run: unbindAdaptiveQualityBridge },
    { label: 'session quality overrides', run: clearAllSessionQualityOverrides },
    { label: 'poem world event bridge', run: unbindPoemWorldEventBridge },
    { label: 'GPU resource baseline bridge', run: unbindGpuResourceBaselineBridge },
    { label: 'scene chunk GPU lifecycle', run: unbindSceneChunkGpuLifecycle },
    { label: 'interaction session listeners', run: unbindInteractionSessionListeners },
    { label: 'GPU context restore listener', run: unbindGpuContextRestoreListener },
    { label: 'free exploration hub listeners', run: unbindFreeExplorationHubListeners },
    { label: 'deferred combat listener', run: unbindDeferredCombatStartListener },
    { label: 'scene transition guard listeners', run: unbindSceneTransitionGuardListeners },
    { label: 'poem reading listeners', run: unbindPoemReadingCutsceneLifecycleListeners },
    { label: 'poem reveal listeners', run: unbindPoemRevealLifecycleListeners },
    { label: 'pending scene-loaded event', run: cancelPendingSceneLoaded },
    { label: 'transition director', run: disposeTransitionDirector },
    { label: 'cinematic timeline orchestrator', run: disposeCinematicTimelineOrchestrator },
    // EventBus remains last, after every owner had a chance to unsubscribe.
    { label: 'EventBus', run: disposeEventBus },
  ]);
}

/**
 * Re-arm singletons after dispose so React StrictMode remount works.
 * Call at GameOrchestrator mount before sub-orchestrator hooks run.
 */
export function reviveGameEngine(): void {
  engineDisposed = false;

  runEngineReviveSteps([
    { label: 'auto-close timers', run: resumeAutoCloseTimers },
    { label: 'frame visibility', run: reviveFrameVisibility },
    { label: 'EventBus', run: reviveEventBus },
    // Module binders may subscribe to EventBus, so revive it before binders.
    { label: 'module cleanup bindings', run: reviveModuleGlobalCleanupBindings },
    { label: 'scene-loaded bridge', run: bindSceneLoadedBridge },
    { label: 'interaction session listeners', run: bindInteractionSessionListeners },
    { label: 'GPU context restore listener', run: bindGpuContextRestoreListener },
    { label: 'free exploration hub listeners', run: bindFreeExplorationHubListeners },
    { label: 'GPU resource baseline bridge', run: bindGpuResourceBaselineBridge },
    { label: 'scene chunk GPU lifecycle', run: bindSceneChunkGpuLifecycle },
    { label: 'scene transition guard listeners', run: bindSceneTransitionGuardListeners },
    { label: 'deferred combat listener', run: bindDeferredCombatStartListener },
    { label: 'combat start timeout', run: bindCombatStartGateTimeout },
    { label: 'poem reset listener', run: bindPoemResetListener },
    { label: 'poem reading listeners', run: bindPoemReadingCutsceneLifecycleListeners },
    { label: 'poem reveal listeners', run: bindPoemRevealLifecycleListeners },
    { label: 'poem world event bridge', run: bindPoemWorldEventBridge },
    { label: 'adaptive quality bridge', run: bindAdaptiveQualityBridge },
    { label: 'soft work budget', run: bindSoftWorkBudget },
    { label: 'quest tracker', run: reviveQuestTracker },
    { label: 'guided story manager', run: reviveGuidedStoryManager },
    { label: 'combat system', run: reviveCombatSystemLazy },
    { label: 'world event director', run: reviveWorldEventDirector },
    { label: 'nav mesh layer', run: reviveNavMeshLayer },
    { label: 'world stream manager', run: reviveWorldStreamManager },
    { label: 'world compute worker', run: reviveWorldComputeWorker },
    { label: 'shared audio context', run: reviveSharedAudioContext },
    { label: 'music engine', run: reviveMusicEngine },
    { label: 'audio engine', run: reviveAudioEngine },
    { label: 'ambient engine', run: reviveAmbientEngine },
    { label: 'transition director', run: reviveTransitionDirector },
    { label: 'scene audio controller', run: () => getSceneAudioController().init() },
  ]);
}

registerHmrDispose(disposeGameEngine);
