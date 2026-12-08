/**
 * Engine listeners for store-emitted UI events (music volume / enable toggle).
 * Keeps MusicEngine out of store slices.
 */

import { eventBus } from '@/engine/EventBus';
import { musicEngine } from '@/engine/MusicEngine';
import { applyAudioSettings } from './AudioSettings';
import { registerHmrDispose } from '@/shared/dev/hmrDispose';
import { isGameplayPhase } from '@/shared/gamePhase';
import { readLocomotionGateSnapshotFromEngine } from '@/shared/gameBridge/storeLifecycleHost';

let bound = false;
let unsubs: Array<() => void> = [];

export function bindStoreMusicEvents(): void {
  if (bound) return;
  bound = true;

  unsubs.push(
    eventBus.on('ui:music_volume', () => {
      // applyAudioSettings re-reads all settings (including musicEnabled) and
      // applies the correct volume to all engines. Simpler than computing the
      // multiplier here.
      applyAudioSettings();
    }),
  );

  unsubs.push(
    eventBus.on('ui:music_enabled', ({ enabled, sceneId }) => {
      // Persist the same value AudioSettings reads, then apply it to every bus.
      if (!enabled) {
        musicEngine.stopMusic(1);
        applyAudioSettings();
        return;
      }

      applyAudioSettings();
      // Re-enable immediately in the currently owned phase. Waiting for the
      // next phase transition left the menu/game silent after toggling music on.
      // Read the phase through the shared store→engine bridge. This keeps the
      // engine independent from store slices and remains safe during HMR/tests.
      const phase = readLocomotionGateSnapshotFromEngine()?.phase;
      if (phase === 'menu') {
        musicEngine.playMenuMusic();
      } else if (isGameplayPhase(phase)) {
        musicEngine.resumeSceneMusic(sceneId);
      }
    }),
  );
}

/** Test helper — allow re-bind after reset. */
export function resetStoreMusicEventsForTests(): void {
  for (const u of unsubs) u();
  unsubs = [];
  bound = false;
}

// HMR: dispose old listeners so the new module instance can re-bind cleanly.
// Without this, editing this file in dev silently breaks music volume/enable
// toggles (old listeners cleared by eventBus.resetForHmr, new module never re-binds).
registerHmrDispose(() => {
  for (const u of unsubs) u();
  unsubs = [];
  bound = false;
});
