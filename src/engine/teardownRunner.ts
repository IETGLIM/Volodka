/** Run every teardown action even when an individual subsystem fails. */
export interface EngineLifecycleStep {
  label: string;
  run: () => void;
}

function runLifecycleSteps(
  operation: 'disposeGameEngine' | 'reviveGameEngine',
  steps: readonly EngineLifecycleStep[],
): void {
  for (const { label, run } of steps) {
    try {
      run();
    } catch (error) {
      // Lifecycle is best-effort: one subsystem must not block all remaining actions.
      try {
        console.error(`[${operation}] ${label} lifecycle step failed:`, error);
      } catch {
        // A broken logger must never interrupt resource cleanup or recovery.
      }
    }
  }
}

export function runEngineLifecycleSteps(steps: readonly EngineLifecycleStep[]): void {
  runLifecycleSteps('disposeGameEngine', steps);
}

export function runEngineReviveSteps(steps: readonly EngineLifecycleStep[]): void {
  runLifecycleSteps('reviveGameEngine', steps);
}
