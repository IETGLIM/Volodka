import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useProloguePerfection } from './useProloguePerfection';

vi.mock('@/data/gameDataLoader', () => ({
  prefetchStoryNodes: vi.fn(() => new Promise<void>(() => {})),
}));

vi.mock('@/engine/physics/preloadPhysicsChunk', () => ({
  preloadPhysicsChunk: vi.fn(async () => undefined),
}));

vi.mock('@/components/game/FirstReadingCelebration', () => ({
  FirstReadingCelebration: () => null,
}));

vi.mock('@/shared/utils/devLog', () => ({
  devWarn: vi.fn(),
}));

function PrologueHarness() {
  const flow = useProloguePerfection(vi.fn());

  return (
    <>
      <output data-testid="prologue-phase">{flow.phase}</output>
      <button type="button" onClick={flow.goNext}>Finish boot</button>
    </>
  );
}

describe('useProloguePerfection boot handoff', () => {
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('starts the 3D film even when narrative preload never settles', () => {
    vi.useFakeTimers();
    render(<PrologueHarness />);

    expect(screen.getByTestId('prologue-phase')).toHaveTextContent('boot');
    fireEvent.click(screen.getByRole('button', { name: 'Finish boot' }));

    expect(screen.getByTestId('prologue-phase')).toHaveTextContent('film');
  });
});
