/** Run every teardown action even when an individual subsystem fails. */
export interface EngineTeardownStep {
  label: string;
  run: () => void;
}

export function runEngineTeardownSteps(steps: readonly EngineTeardownStep[]): void {
  for (const { label, run } of steps) {
    try {
      run();
    } catch (error) {
      // Teardown is best-effort: logging must not stop later cleanup actions.
      try {
        console.error(`[disposeGameEngine] ${label} teardown failed:`, error);
      } catch {
        // A broken logger must never interrupt resource cleanup.
      }
    }
  }
}
