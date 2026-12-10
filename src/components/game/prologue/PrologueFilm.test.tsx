import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrthographicCamera, PerspectiveCamera as ThreePerspectiveCamera } from 'three';
import { applyDirectedCameraFov, PrologueFilm, PROLOGUE_FILM_DURATION_MS, PROLOGUE_FILM_REDUCED_MOTION_SHOT_MS } from './PrologueFilm';

vi.mock('@/engine/AudioEngine', () => ({
  audioEngine: { playSfx: vi.fn(), playCinematicSignal: vi.fn() },
}));

vi.mock('@/engine/MusicEngine', () => ({
  musicEngine: {
    getIntensityLayer: vi.fn(() => 'exploration'),
    setMusicDuckFactor: vi.fn(),
    setVoiceOverDuckFactor: vi.fn(),
    setIntensityLayer: vi.fn(),
    playSceneMusic: vi.fn(),
  },
}));

import { audioEngine } from '@/engine/AudioEngine';
import { musicEngine } from '@/engine/MusicEngine';

describe('PrologueFilm', () => {
  it('updates only a real Three.js perspective camera without invoking the Drei component as a constructor', () => {
    const perspective = new ThreePerspectiveCamera();
    applyDirectedCameraFov(perspective, 29, true, 0.016);
    expect(perspective.fov).toBe(29);

    const orthographic = new OrthographicCamera();
    const originalZoom = orthographic.zoom;
    expect(() => applyDirectedCameraFov(orthographic, 29, true, 0.016)).not.toThrow();
    expect(orthographic.zoom).toBe(originalZoom);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('plays the complete one-minute thirteen-shot thriller in editorial order', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    expect(PROLOGUE_FILM_DURATION_MS).toBe(65_000);
    render(<PrologueFilm onComplete={onComplete} reducedMotion />);

    const beats = [
      /В 06:47 город погас/,
      /Но в одном окне экран продолжал работать/,
      /Володька должен был спать/,
      /А его компьютер включился сам/,
      /На экране появилось входящее сообщение/,
      /Отправитель: Володька/,
      /Подпись совпала/,
      /Но сообщение было отправлено завтра/,
      /Запись с камеры отставала/,
      /На записи Володька уже стоял/,
      /Он ещё не открыл глаза/,
      /Появились два слова/,
      /И тут постучали/,
    ];

    expect(screen.getByText(beats[0])).toBeInTheDocument();
    for (let index = 1; index < beats.length; index += 1) {
      act(() => vi.advanceTimersByTime(PROLOGUE_FILM_REDUCED_MOTION_SHOT_MS));
      expect(screen.getByText(beats[index])).toBeInTheDocument();
      if (index === 6) {
        expect(audioEngine.playSfx).toHaveBeenCalledWith('notify');
        expect(audioEngine.playCinematicSignal).toHaveBeenLastCalledWith('first');
      }
      if (index === 7) expect(audioEngine.playCinematicSignal).toHaveBeenLastCalledWith('repeat');
      if (index === 7) expect(audioEngine.playSfx).toHaveBeenCalledTimes(2);
      if (index === 11) {
        expect(audioEngine.playSfx).toHaveBeenCalledTimes(3);
        expect(audioEngine.playCinematicSignal).toHaveBeenLastCalledWith('final');
      }
      expect(onComplete).not.toHaveBeenCalled();
    }

    act(() => vi.advanceTimersByTime(700));
    expect(audioEngine.playSfx.mock.calls.filter(([name]) => name === 'interaction_door')).toHaveLength(2);
    act(() => vi.advanceTimersByTime(PROLOGUE_FILM_REDUCED_MOTION_SHOT_MS - 700));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(vi.mocked(musicEngine.playSceneMusic).mock.calls.map(([sceneId]) => sceneId)).toEqual([
      'street_night',
      'volodka_corridor',
      'volodka_room',
      'sleep_dream',
      'volodka_room',
    ]);
  });

  it('lets the viewer advance one shot with Space and screen clicks', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(<PrologueFilm onComplete={onComplete} reducedMotion />);

    expect(screen.getByText(/В этом городе утро наступает/)).toBeInTheDocument();
    fireEvent.keyDown(document.body, { code: 'Space', key: ' ' });
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText(/На шестом этаже горит одно окно/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('prologue-film'));
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText(/За этими стенами начинается самое обычное утро/)).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('hands music to the room score when the film is skipped before the room shots', () => {
    const view = render(<PrologueFilm onComplete={vi.fn()} reducedMotion />);
    expect(musicEngine.playSceneMusic).toHaveBeenLastCalledWith('street_night');

    view.unmount();

    expect(musicEngine.playSceneMusic).toHaveBeenLastCalledWith('volodka_room');
    expect(musicEngine.setMusicDuckFactor).toHaveBeenLastCalledWith(1, 1.0);
  });
});
