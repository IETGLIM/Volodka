import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrologueFilm } from './PrologueFilm';

vi.mock('@/engine/AudioEngine', () => ({
  audioEngine: { playSfx: vi.fn() },
}));

import { audioEngine } from '@/engine/AudioEngine';

describe('PrologueFilm', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('plays the five authored 3D shots in order and completes after the final reaction', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    render(<PrologueFilm onComplete={onComplete} reducedMotion />);

    expect(screen.getByText(/В одном окне всё ещё горит свет/)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByText(/За дверью №14 — тишина/)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByText(/Володька уснул прямо за работой/)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByText(/На одном из экранов вспыхивает новое уведомление/)).toBeInTheDocument();
    expect(audioEngine.playSfx).toHaveBeenCalledWith('notify');
    expect(onComplete).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByText(/Свет экрана касается его лица/)).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1800));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
