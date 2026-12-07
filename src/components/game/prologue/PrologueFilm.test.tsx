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

  it('plays the four authored shots in order and completes after the terminal signal', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    render(<PrologueFilm onComplete={onComplete} reducedMotion />);

    expect(screen.getByText(/Дождь смывает с улиц вчерашний день/)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByText(/Володька уснул за компьютером/)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByText(/За дверью просыпается дом/)).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByText(/Терминал подаёт короткий сигнал/)).toBeInTheDocument();
    expect(audioEngine.playSfx).toHaveBeenCalledWith('notify');
    expect(onComplete).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1800));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
