import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPrologueCaptureFrameStyle, ProloguePerfectionOverlay } from './ProloguePerfectionOverlay';

const prologueState = vi.hoisted(() => ({
  phase: 'film' as 'boot' | 'film' | 'breath' | 'eyeOpen' | 'title' | 'handoff',
  startInFilm: false,
}));

vi.mock('@/hooks/useEffectiveReducedMotion', () => ({
  useEffectiveReducedMotion: () => true,
}));

vi.mock('./useProloguePerfection', () => ({
  useProloguePerfection: (_onComplete: () => void, startInFilm = false) => {
    prologueState.startInFilm = startInFilm;
    return ({
    phase: prologueState.phase,
    progress: 1,
    preloadFailed: false,
    innerText: '',
    goNext: vi.fn(),
    skipAll: vi.fn(),
  });
  },
}));

vi.mock('./PrologueBootConsole', () => ({ PrologueBootConsole: () => null }));
vi.mock('./PrologueFilm', () => ({
  PrologueFilm: ({ captureMode }: { captureMode?: boolean }) => <div data-testid="prologue-film" data-capture-mode={String(captureMode)} />,
}));
vi.mock('./PrologueBreathVoid', () => ({ PrologueBreathVoid: () => null }));
vi.mock('@/components/game/cinematic/CinematicTitleCard', () => ({ CinematicTitleCard: () => null }));
vi.mock('@/components/game/cinematic/CinematicBars', () => ({
  CinematicBars: () => <div data-testid="cinematic-bars" />,
}));
vi.mock('./PrologueAudioDirector', () => ({ PrologueAudioDirector: () => null }));
vi.mock('./PrologueVolumetric', () => ({ PrologueVolumetric: () => null }));

describe('ProloguePerfectionOverlay viewport host', () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', '/');
    prologueState.phase = 'film';
    prologueState.startInFilm = false;
  });

  it('portals the 3D film to the viewport and does not double-letterbox it', () => {
    render(<ProloguePerfectionOverlay onComplete={vi.fn()} />);

    const root = document.querySelector('[aria-label="Пролог — сигнал из завтрашнего дня"]');
    expect(root).toBeInTheDocument();
    expect(root?.parentElement).toBe(document.body);
    expect(root).toHaveClass('fixed', 'inset-0', 'w-screen', 'h-[100dvh]');
    expect(root).toHaveAttribute('data-prologue-viewport', 'true');
    expect(prologueState.startInFilm).toBe(false);
    expect(screen.getByTestId('prologue-film')).toBeInTheDocument();
    expect(screen.queryByTestId('cinematic-bars')).not.toBeInTheDocument();
  });

  it('starts a clean vertical trailer capture without skip or phase controls', () => {
    window.history.replaceState({}, '', '/?trailer=1&format=vertical');
    render(<ProloguePerfectionOverlay onComplete={vi.fn()} />);

    const frame = screen.getByTestId('prologue-capture-frame');
    expect(prologueState.startInFilm).toBe(true);
    expect(frame).toHaveAttribute('data-capture-format', 'vertical');
    expect(getPrologueCaptureFrameStyle('vertical')).toEqual({
      width: 'min(56.25vh, 100vw)',
      height: 'min(177.7778vw, 100vh)',
    });
    expect(screen.queryByTestId('prologue-skip')).not.toBeInTheDocument();
    expect(screen.getByTestId('prologue-film')).toHaveAttribute('data-capture-mode', 'true');
  });

  it('uses story-facing end-card copy instead of internal build telemetry', () => {
    prologueState.phase = 'title';
    render(<ProloguePerfectionOverlay onComplete={vi.fn()} />);

    expect(screen.getByText('ИСТОЧНИК: ЗАВТРА · ПОЛУЧАТЕЛЬ: ВОЛОДЬКА')).toBeInTheDocument();
    expect(screen.queryByText(/MEM 37% FRAG|PHYSICS WASM STREAMED|L2 CACHE/)).not.toBeInTheDocument();
  });

  it('keeps the authored letterbox for the title phase', () => {
    prologueState.phase = 'title';
    render(<ProloguePerfectionOverlay onComplete={vi.fn()} />);

    expect(screen.getByTestId('cinematic-bars')).toBeInTheDocument();
  });
});
