import { eventBus } from '@/engine/EventBus';

/**
 * Re-evaluate the current story node whenever a temporary cutscene gate clears.
 * Scene entry nodes can be committed before scene:loaded; the controller's
 * first attempt then correctly waits for the transition, so it must retry when
 * the destination's first composited frame arrives.
 */
export function bindCutsceneControllerRetryListeners(onRetry: () => void): () => void {
  const unsubs = [
    eventBus.on('scene:loaded', onRetry),
    eventBus.on('scene:transition_failed', onRetry),
    eventBus.on('cinematic:timeline_complete', onRetry),
    eventBus.on('cinematic:timeline_stop', onRetry),
  ];

  return () => {
    unsubs.forEach((unsubscribe) => unsubscribe());
  };
}
